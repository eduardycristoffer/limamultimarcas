// Números do Resumo do painel. Regras puras, testadas em src/test.
export type DashOrder = {
  status: string; total_cents: number; deposit_cents: number; balance_cents: number;
  paid_at: string | null; deposit_paid_at: string | null; delivered_at: string | null; created_at: string;
};
const LOST = ["cancelado", "estornado"];
const OPEN_DELIVERY = ["aguardando_entrega", "aguardando_retirada", "pago"];

/** Quando o pedido virou venda (sinal ou pagamento confirmado). null = ainda não é venda, ou foi cancelado/estornado. */
export function soldAt(o: Pick<DashOrder, "status" | "paid_at" | "deposit_paid_at">): string | null {
  if (LOST.includes(o.status)) return null;
  return o.deposit_paid_at ?? o.paid_at ?? null;
}

/** 00:00 de hoje no horário de Brasília, em ISO (UTC). */
export function startOfTodayBRT(now: Date): string {
  const brt = new Date(now.getTime() - 3 * 3600_000);
  return new Date(Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate(), 3)).toISOString();
}

export type DashSummary = {
  today: { count: number; cents: number };
  month: { count: number; cents: number };
  /** Restante a receber na entrega/retirada de quem já pagou o sinal (ou combinou pagar na entrega). */
  toReceive: { count: number; cents: number };
  awaitingPay: number;
  toDeliver: number;
};

export function summarize(orders: readonly DashOrder[], now: Date): DashSummary {
  const today0 = startOfTodayBRT(now);
  const month0 = new Date(now.getTime() - 30 * 86400_000).toISOString();
  const s: DashSummary = { today: { count: 0, cents: 0 }, month: { count: 0, cents: 0 }, toReceive: { count: 0, cents: 0 }, awaitingPay: 0, toDeliver: 0 };
  for (const o of orders) {
    const at = soldAt(o);
    if (at && at >= month0) { s.month.count++; s.month.cents += o.total_cents; }
    if (at && at >= today0) { s.today.count++; s.today.cents += o.total_cents; }
    if ((o.status === "aguardando_entrega" || o.status === "aguardando_retirada") && o.balance_cents > 0) { s.toReceive.count++; s.toReceive.cents += o.balance_cents; }
    if (o.status === "aguardando_pagamento" || o.status === "aguardando_sinal") s.awaitingPay++;
    if (OPEN_DELIVERY.includes(o.status) && !o.delivered_at) s.toDeliver++;
  }
  return s;
}

/** "há 5 min", "há 3 h", "há 2 dias". */
export function ago(iso: string, now: Date): string {
  const min = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "há 1 dia" : `há ${d} dias`;
}

export type OrderGroup = "todos" | "a_pagar" | "a_entregar" | "concluidos" | "perdidos";
export const GROUP_LABEL: Record<OrderGroup, string> = { todos: "Todos", a_pagar: "Aguardando pagamento", a_entregar: "A entregar / retirar", concluidos: "Entregues", perdidos: "Cancelados e expirados" };
export function groupOf(status: string, deliveredAt: string | null = null): Exclude<OrderGroup, "todos"> {
  if (status === "aguardando_pagamento" || status === "aguardando_sinal") return "a_pagar";
  if (status === "entregue" || (status === "pago" && deliveredAt)) return "concluidos";
  if (OPEN_DELIVERY.includes(status)) return "a_entregar";
  return "perdidos";
}
