// Alerta no painel quando um pagamento chega: sinal do pague na entrega ou venda paga no Pix/cartão.
// Só pagamentos confirmados pelo Asaas entram. Mudanças feitas pelo próprio admin (ex.: marcar
// "pago" na entrega de um pedido com sinal) não geram alerta.

export type PaidAlertRow = {
  order_number: string;
  customer_name: string | null;
  customer_phone: string | null;
  product_name: string | null;
  quantity: number | null;
  city: string | null;
  uf: string | null;
  delivery_method: string | null;
  payment_method: string | null;
  deposit_cents: number | null;
  balance_cents: number | null;
  total_cents: number | null;
  installment_count: number | null;
  paid_at: string | null;
  deposit_paid_at: string | null;
};

export type PaidAlert = {
  /** "sinal:LM-XXXX" ou "pago:LM-XXXX": um alerta por pagamento. */
  key: string;
  orderNumber: string;
  kind: "sinal" | "pago";
  /** Quando o pagamento foi confirmado (ISO). */
  at: string;
  title: string;
  body: string;
  phone: string | null;
};

const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ms = (iso: string | null) => (iso ? Date.parse(iso) : Number.NaN);

/** Pagamentos confirmados depois de `since`, do mais antigo para o mais novo. */
export function buildPaidAlerts(rows: PaidAlertRow[], since: string): PaidAlert[] {
  const from = Date.parse(since);
  const out = new Map<string, PaidAlert>();
  for (const r of rows) {
    const deposit = r.deposit_cents ?? 0;
    let kind: PaidAlert["kind"] | null = null;
    let at = "";
    if (deposit > 0 && ms(r.deposit_paid_at) > from) { kind = "sinal"; at = r.deposit_paid_at!; }
    else if (deposit === 0 && ms(r.paid_at) > from) { kind = "pago"; at = r.paid_at!; }
    if (!kind) continue;
    const key = `${kind}:${r.order_number}`;
    if (out.has(key)) continue;

    const pickup = r.delivery_method === "pickup";
    const qty = (r.quantity ?? 1) > 1 ? `${r.quantity}x ` : "";
    const place = r.city && r.uf ? `${r.city}/${r.uf}` : null;
    const who = [`${qty}${r.product_name ?? "Moto"}`, r.customer_name?.trim() || null, place].filter(Boolean).join(" · ");
    let detail: string;
    if (kind === "sinal") {
      detail = `Falta receber ${brl(r.balance_cents ?? 0)} ${pickup ? "na retirada" : "na entrega"}.`;
    } else {
      const n = r.installment_count ?? 1;
      const how = r.payment_method === "cartao" ? (n > 1 ? `Cartão em ${n}x` : "Cartão") : "Pix";
      detail = `${how} · ${brl(r.total_cents ?? 0)} · ${pickup ? "retira na loja" : "entrega"}`;
    }
    out.set(key, {
      key, orderNumber: r.order_number, kind, at,
      title: kind === "sinal" ? `Sinal de ${brl(deposit)} pago · ${r.order_number}` : `Venda paga · ${r.order_number}`,
      body: `${who}\n${detail}`,
      phone: r.customer_phone,
    });
  }
  return [...out.values()].sort((a, b) => a.at.localeCompare(b.at));
}
