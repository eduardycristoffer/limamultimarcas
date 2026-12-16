import { mapAsaasEvent, parseAsaasWebhook, timingSafeEqualStr } from "./order-rules";
import { chargeCents, isTestRef } from "./asaas.server";
import type { OrderRow } from "./store.server";

type Deps = typeof import("./store.server");

/**
 * Quanto o aviso representa no total. No parcelado cada aviso traz o valor de UMA parcela
 * (o total já tem o acréscimo, então nunca fica abaixo do preço); tolera 1 centavo de arredondamento por parcela.
 */
function paidCents(order: OrderRow, info: { valueCents: number | null; installmentGroup: string | null }) {
  const n = info.installmentGroup ? Math.max(1, order.installment_count ?? 1) : 1;
  return (info.valueCents ?? 0) * n + (n > 1 ? n : 0);
}

/**
 * Processa um webhook do Asaas. `token` é o cabeçalho `asaas-access-token`.
 * Sempre responde 200 quando autenticado (o Asaas pausa a fila depois de 15 falhas seguidas).
 * `deps` injetável para testes.
 */
export async function handleAsaasWebhook(token: string | null, payload: unknown, deps: Deps): Promise<{ status: number; result: string }> {
  const secret = await deps.getSecret("asaas_webhook_token");
  if (!secret || !token || !timingSafeEqualStr(token, secret)) return { status: 401, result: "unauthorized" };
  const info = parseAsaasWebhook(payload);
  const target = mapAsaasEvent(info.event);
  let result = "ignorado";
  let order: OrderRow | null = null;

  if (info.paymentId) {
    const { data } = await deps.db.from("orders").select("*").eq("asaas_payment_id", info.paymentId).maybeSingle();
    order = data;
  }
  // A referência externa é o número do pedido: tem que bater com a cobrança encontrada.
  if (order && info.externalReference && info.externalReference !== order.order_number) order = null;
  // Cartão parcelado: o pedido guarda só a 1ª parcela; as outras chegam com outro id, mesma referência.
  if (!order && info.externalReference && info.installmentGroup && info.billingType === "CREDIT_CARD") {
    const { data } = await deps.db.from("orders").select("*").eq("order_number", info.externalReference).maybeSingle();
    if (data && data.payment_method === "cartao" && data.asaas_payment_id) order = data;
  }

  if (!order && isTestRef(info.externalReference)) {
    // Pix de teste gerado no painel: só registra que o aviso chegou.
    result = "teste";
  } else if (!order) {
    // Cobrança antiga de um pedido que trocou de forma de pagamento: não é erro.
    result = info.externalReference ? "outra_cobranca" : "sem_correspondencia";
    if (info.externalReference) {
      const { data } = await deps.db.from("orders").select("order_number").eq("order_number", info.externalReference).maybeSingle();
      if (!data) result = "sem_correspondencia";
    }
  } else if (target) {
    // Pagamento a menor não confirma o pedido.
    if (target === "pago" && info.valueCents != null && paidCents(order, info) < chargeCents(order)) result = "valor_divergente";
    else {
      const r = await deps.applyStatus(order, target);
      result = r.applied ? "aplicado" : "ignorado";
    }
  }
  await deps.db.from("webhook_events").insert({ source: "asaas", payload: (payload ?? {}) as never, result, order_number: order?.order_number ?? info.externalReference });
  return { status: 200, result };
}
