// Regras puras (sem I/O) usadas pelo servidor e pela tela, testadas em src/test.
import { breakEvenRates } from "./card-costs";
import { money } from "./format";
export type ShippingSettings = {
  free_shipping_radius_km: number;
  road_factor: number;
  pay_on_delivery_max_km: number;
  extra_km_price_cents: number | null;
};
export type FreightMode = "free" | "paid" | "arrange" | "unknown";

/**
 * Frete da entrega. `roadKm` = km por estrada do galpão mais perto do cliente (que tenha a moto).
 * Até o raio é grátis; passando dele, cobra todos os km rodados, ida e volta.
 */
export function freightFor(roadKm: number | null, s: ShippingSettings): { mode: FreightMode; freightCents: number | null } {
  if (roadKm == null || !Number.isFinite(roadKm)) return { mode: "unknown", freightCents: null };
  if (roadKm <= s.free_shipping_radius_km) return { mode: "free", freightCents: 0 };
  if (s.extra_km_price_cents != null) return { mode: "paid", freightCents: Math.round(roadKm * 2 * s.extra_km_price_cents) };
  return { mode: "arrange", freightCents: null };
}

/** Km por estrada de cada galpão (slug) até o cliente. */
export type DepotKms = Record<string, number>;
/** Galpão mais perto do cliente entre os que têm o modelo. */
export function nearestDepot(kms: DepotKms | null | undefined, allowed: readonly string[]): { slug: string; km: number } | null {
  let best: { slug: string; km: number } | null = null;
  for (const slug of allowed) {
    const km = kms?.[slug];
    if (km != null && Number.isFinite(km) && (!best || km < best.km)) best = { slug, km };
  }
  return best;
}
/** Frete saindo do galpão mais perto que tem o modelo. */
export function freightFromDepots(kms: DepotKms | null | undefined, allowed: readonly string[], s: ShippingSettings) {
  const near = nearestDepot(kms, allowed);
  return { ...freightFor(near?.km ?? null, s), depot: near?.slug ?? null, km: near?.km ?? null };
}

/** Como explicar ao cliente o que acontece fora do raio de frete grátis. */
export const freightBeyondText = (perKmCents: number | null) =>
  perKmCents != null ? `o frete é de ${money(perKmCents)} por km rodado, ida e volta, saindo do galpão mais perto de você` : "o frete é combinado com a loja";

/** `cartao_vega` só existe em pedidos antigos; os novos usam `cartao` (Asaas). */
export type PaymentMethod = "pix" | "cartao" | "pagar_na_entrega" | "pagar_na_loja";
export type PaymentContext = {
  pixEnabled: boolean; cardEnabled: boolean; codEnabled: boolean;
  /** Asaas pronto para cobrar (chave + endereço do site). */
  gatewayReady: boolean;
  delivery: "full" | "pickup";
  distanceKm: number | null;
  payOnDeliveryMaxKm: number;
  /** Sinal cobrado no Pix para "pague na entrega". 0 = sem sinal. Retirada na loja nunca tem sinal. */
  depositCents?: number;
};
export type PaymentAvailability = Record<PaymentMethod, { ok: boolean; reason?: string }>;

export function paymentAvailability(c: PaymentContext): PaymentAvailability {
  const codInRange = c.delivery === "full" && c.distanceKm != null && c.distanceKm <= c.payOnDeliveryMaxKm;
  const depositReady = (c.depositCents ?? 0) <= 0 || c.gatewayReady;
  return {
    pix: c.pixEnabled && c.gatewayReady ? { ok: true } : { ok: false, reason: "Pix indisponível no momento" },
    cartao: c.cardEnabled && c.gatewayReady ? { ok: true } : { ok: false, reason: "Cartão indisponível no momento" },
    pagar_na_entrega: !c.codEnabled ? { ok: false, reason: "Indisponível" }
      : c.delivery !== "full" ? { ok: false, reason: "Só para entrega no endereço" }
      : !codInRange ? { ok: false, reason: `Disponível só para entregas até ${c.payOnDeliveryMaxKm} km da loja` }
      : !depositReady ? { ok: false, reason: "Indisponível no momento" }
      : { ok: true },
    pagar_na_loja: !c.codEnabled || c.delivery !== "pickup" ? { ok: false, reason: "Só para retirada na loja" }
      : { ok: true },
  };
}

/** Sinal efetivo de um pedido (nunca maior que o total). */
export const depositFor = (totalCents: number, depositCents: number) => Math.max(0, Math.min(totalCents, Math.round(depositCents)));
/** Sinal conforme a forma de receber: só quem recebe em casa paga antes. */
export const depositForDelivery = (delivery: string, totalCents: number, depositCents: number) => (delivery === "pickup" ? 0 : depositFor(totalCents, depositCents));

export type OrderStatus = "aguardando_sinal" | "aguardando_pagamento" | "pago" | "recusado" | "expirado" | "estornado" | "aguardando_entrega" | "aguardando_retirada" | "entregue" | "cancelado";

/** Mapeia o evento do webhook do Asaas para o nosso status. null = não altera. */
export function mapAsaasEvent(event: unknown): OrderStatus | null {
  switch (String(event ?? "")) {
    case "PAYMENT_RECEIVED": case "PAYMENT_CONFIRMED": return "pago";
    case "PAYMENT_OVERDUE": return "expirado";
    case "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED": case "PAYMENT_REPROVED_BY_RISK_ANALYSIS": return "recusado";
    case "PAYMENT_REFUNDED": case "PAYMENT_CHARGEBACK_REQUESTED": return "estornado";
    default: return null;
  }
}

/**
 * Pedido com sinal: quando o Pix do sinal é aprovado ("pago" no Asaas), o pedido não fica "pago" —
 * ele passa a aguardar a entrega/retirada, onde o restante é cobrado.
 */
export function resolveTarget(order: { status: string; delivery_method: string }, to: OrderStatus): OrderStatus {
  if (order.status === "aguardando_sinal" && to === "pago") return order.delivery_method === "pickup" ? "aguardando_retirada" : "aguardando_entrega";
  return to;
}

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  aguardando_sinal: ["aguardando_entrega", "aguardando_retirada", "recusado", "expirado", "cancelado"],
  aguardando_pagamento: ["pago", "recusado", "expirado", "cancelado"],
  recusado: ["pago", "cancelado"],
  expirado: ["pago", "cancelado"],
  pago: ["estornado", "entregue", "cancelado"],
  aguardando_entrega: ["pago", "entregue", "estornado", "cancelado"],
  aguardando_retirada: ["pago", "entregue", "estornado", "cancelado"],
  entregue: ["estornado"],
  estornado: [],
  cancelado: [],
};
export const canTransition = (from: OrderStatus, to: OrderStatus) => from !== to && (TRANSITIONS[from] ?? []).includes(to);

/** Status em que o cliente ainda precisa pagar um Pix. */
export const AWAITING_PIX: OrderStatus[] = ["aguardando_pagamento", "aguardando_sinal"];

export type AsaasWebhookInfo = { eventId: string | null; event: string | null; paymentId: string | null; externalReference: string | null; valueCents: number | null; status: string | null; installmentGroup: string | null; billingType: string | null };
/** Lê o corpo do webhook do Asaas ({ id, event, payment: { id, externalReference, value, status } }). */
export function parseAsaasWebhook(raw: unknown): AsaasWebhookInfo {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pay = (p["payment"] && typeof p["payment"] === "object" ? p["payment"] : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const value = Number(pay["value"]);
  return {
    eventId: str(p["id"]), event: str(p["event"]), paymentId: str(pay["id"]), externalReference: str(pay["externalReference"]),
    valueCents: Number.isFinite(value) ? Math.round(value * 100) : null, status: str(pay["status"]),
    // Cartão parcelado: o Asaas cria uma cobrança por parcela, todas com o mesmo `installment`.
    installmentGroup: str(pay["installment"]), billingType: str(pay["billingType"]),
  };
}

// ---------- Parcelamento no cartão ----------

export type InstallmentRates = Record<string, number>;
/** Acréscimo padrão: cobre a taxa do cartão no Asaas e a antecipação (ver card-costs.ts). A loja recebe o preço à vista. */
export const DEFAULT_RATES: InstallmentRates = breakEvenRates(18);

/** Limpa o JSON vindo do banco: só números entre 0 e 100, parcelas de 1 a 24. */
export function sanitizeRates(raw: unknown): InstallmentRates {
  const out: InstallmentRates = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const n = Number(k), r = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= 24 && Number.isFinite(r) && r >= 0 && r <= 100) out[String(n)] = r;
    }
  }
  return Object.keys(out).length ? out : { ...DEFAULT_RATES };
}

export type Installment = { n: number; ratePct: number; totalCents: number; perCents: number };
/** Tabela de parcelas para um preço (centavos). Só inclui parcelas com taxa cadastrada. */
export function installmentPlan(priceCents: number, rates: InstallmentRates, max: number): Installment[] {
  const plan: Installment[] = [];
  for (let n = 1; n <= Math.min(24, Math.max(1, max)); n++) {
    const r = rates[String(n)];
    if (r == null) continue;
    const totalCents = Math.round(priceCents * (1 + r / 100));
    plan.push({ n, ratePct: r, totalCents, perCents: Math.round(totalCents / n) });
  }
  return plan;
}

export function timingSafeEqualStr(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function randomString(len: number, alphabet = ALPHA) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
export const newOrderNumber = () => `LM-${randomString(6)}`;
export const newToken = () => randomString(32, "abcdefghijklmnopqrstuvwxyz0123456789");

export function maskCpfPublic(cpf: string) { const d = cpf.replace(/\D/g, ""); return d.length === 11 ? `***.${d.slice(3, 6)}.***-**` : "***"; }
