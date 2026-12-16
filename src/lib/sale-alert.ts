// Aviso de venda por e-mail para a loja. Monta o conteúdo a partir do pedido (regras puras, testadas em src/test).
import { maskPhone, money } from "./format";

export type SaleAlertKind = "sinal" | "pago";
export type SaleAlertOrder = {
  order_number: string; customer_name: string; customer_phone: string; product_name: string; quantity: number; color: string | null;
  city: string | null; uf: string | null; street: string | null; number: string | null; district: string | null; cep: string | null; complement: string | null;
  delivery_method: string; payment_method: string; cod_method: string | null;
  deposit_cents: number; balance_cents: number; total_cents: number; installment_count: number | null;
};
/** Mesmo formato do template "aviso-venda". */
export type SaleAlertData = { titulo: string; pedido: string; produto: string; cliente: string; telefone: string; cidade: string; pagamento: string; falta?: string; entrega?: string; linkPainel: string };

/**
 * Que aviso este pagamento gera? Sinal pago → "sinal". Venda paga inteira (Pix/cartão, sem sinal) → "pago".
 * Receber o restante de um pedido que já pagou sinal não é venda nova: null.
 */
export function saleAlertKind(o: { deposit_cents: number }, change: { depositPaid: boolean; fullyPaid: boolean }): SaleAlertKind | null {
  if (change.depositPaid) return "sinal";
  if (change.fullyPaid && o.deposit_cents === 0) return "pago";
  return null;
}

export function buildSaleAlert(o: SaleAlertOrder, kind: SaleAlertKind, siteUrl: string): SaleAlertData {
  const pickup = o.delivery_method === "pickup";
  const where = pickup ? "na retirada" : "na entrega";
  const n = o.installment_count ?? 1;
  const card = o.payment_method === "cartao" || o.payment_method === "cartao_vega";
  const titulo = kind === "sinal" ? `Sinal de ${money(o.deposit_cents)} pago` : card ? "Venda paga no cartão" : o.payment_method === "pix" ? "Venda paga no Pix" : "Venda paga";
  const pagamento = kind === "sinal"
    ? `Sinal de ${money(o.deposit_cents)} no Pix · restante ${where}${o.cod_method ? ` (${o.cod_method})` : ""}`
    : card ? `${n > 1 ? `Cartão em ${n}x` : "Cartão à vista"} · total ${money(o.total_cents)}`
    : `${o.payment_method === "pix" ? "Pix" : "Pago"} · ${money(o.total_cents)}`;
  const address = [[o.street, o.number].filter(Boolean).join(", "), o.complement, o.district, o.cep ? `CEP ${o.cep}` : null].filter(Boolean).join(" · ");
  return {
    titulo,
    pedido: o.order_number,
    produto: `${o.quantity}× ${o.product_name}${o.color ? ` (${o.color})` : ""}`,
    cliente: o.customer_name.trim(),
    telefone: maskPhone(o.customer_phone),
    cidade: [o.city, o.uf].filter(Boolean).join("/"),
    pagamento,
    ...(kind === "sinal" ? { falta: `Falta receber ${money(o.balance_cents)} ${where}` } : {}),
    entrega: pickup ? "Retirada na loja" : `Entrega no endereço${address ? `: ${address}` : ""}`,
    linkPainel: `${siteUrl.replace(/\/+$/, "")}/admin/pedido/${o.order_number}`,
  };
}

/** Um e-mail por pagamento: o reenvio do mesmo aviso do Asaas não duplica. */
export const saleAlertKey = (orderNumber: string, kind: SaleAlertKind) => `aviso-venda-${kind}-${orderNumber}`;
