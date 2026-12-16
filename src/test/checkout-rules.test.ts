import { describe, expect, it, vi } from "vitest";
import { anticipationCost, CARD_FEES, netAnticipatedCents } from "@/lib/card-costs";
import { canTransition, DEFAULT_RATES, depositFor, installmentPlan, paymentAvailability, resolveTarget, sanitizeRates, type PaymentContext, depositForDelivery } from "@/lib/order-rules";
import { buildCardBody, buildPixBody, chargeCents, dueDate } from "@/lib/asaas.server";
import { buildPurchaseEvent, sendPurchase, sha256 } from "@/lib/meta.server";

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));

const ctx: PaymentContext = { pixEnabled: true, cardEnabled: true, codEnabled: true, gatewayReady: true, delivery: "full", distanceKm: 50, payOnDeliveryMaxKm: 100, depositCents: 30000 };

describe("sinal do pague na entrega", () => {
  it("é R$ 300 e nunca maior que o total", () => { expect(depositFor(799000, 30000)).toBe(30000); expect(depositFor(20000, 30000)).toBe(20000); expect(depositFor(799000, 0)).toBe(0); });
  it("precisa do Asaas para cobrar o sinal", () => expect(paymentAvailability({ ...ctx, gatewayReady: false }).pagar_na_entrega.ok).toBe(false));
  it("sem sinal não depende do Asaas", () => expect(paymentAvailability({ ...ctx, gatewayReady: false, depositCents: 0 }).pagar_na_entrega.ok).toBe(true));
  it("vale também na retirada (pague na loja)", () => expect(paymentAvailability({ ...ctx, delivery: "pickup" }).pagar_na_loja.ok).toBe(true));
  it("retirada na loja não tem sinal nem depende do Asaas", () => {
    expect(depositForDelivery("pickup", 799900, 30000)).toBe(0);
    expect(depositForDelivery("full", 799900, 30000)).toBe(30000);
    expect(paymentAvailability({ ...ctx, delivery: "pickup", gatewayReady: false }).pagar_na_loja.ok).toBe(true);
  });
  it("sinal pago leva para entrega ou retirada, não para pago", () => {
    expect(resolveTarget({ status: "aguardando_sinal", delivery_method: "full" }, "pago")).toBe("aguardando_entrega");
    expect(resolveTarget({ status: "aguardando_sinal", delivery_method: "pickup" }, "pago")).toBe("aguardando_retirada");
    expect(resolveTarget({ status: "aguardando_pagamento", delivery_method: "full" }, "pago")).toBe("pago");
    expect(canTransition("aguardando_sinal", "aguardando_entrega")).toBe(true);
    expect(canTransition("aguardando_sinal", "pago")).toBe(false);
    expect(canTransition("aguardando_entrega", "pago")).toBe(true);
  });
});

describe("parcelamento", () => {
  it("padrão cobre taxa do cartão + antecipação: a loja recebe o preço à vista em qualquer parcela", () => {
    expect(Object.keys(DEFAULT_RATES)).toHaveLength(18);
    for (const price of [399000, 529000, 799000, 1529000]) {
      for (const it of installmentPlan(price, DEFAULT_RATES, 18)) expect(netAnticipatedCents(it.totalCents, it.n)).toBeGreaterThanOrEqual(price);
    }
  });
  it("padrão não cobra além do necessário (até R$ 5 acima do preço na moto de referência)", () => {
    for (const it of installmentPlan(399000, DEFAULT_RATES, 18)) expect(netAnticipatedCents(it.totalCents, it.n) - 399000).toBeLessThan(500);
  });
  it("tabela antiga (23% em 21x) dava prejuízo com antecipação", () => {
    expect(netAnticipatedCents(Math.round(529000 * 1.0219), 2)).toBeLessThan(529000);
    expect(netAnticipatedCents(Math.round(529000 * 1.1971), 18)).toBeLessThan(529000);
  });
  it("antecipação: à vista 1,15% a.m. por 32 dias; 18x 1,6% a.m. pela média de 287 dias", () => {
    expect(anticipationCost(1)).toBeCloseTo(0.0115 * (32 / 30), 6);
    expect(anticipationCost(18)).toBeCloseTo(0.016 * (287 / 30), 6);
    expect(CARD_FEES.feePct(1)).toBe(2.99); expect(CARD_FEES.feePct(6)).toBe(3.49); expect(CARD_FEES.feePct(12)).toBe(3.99); expect(CARD_FEES.feePct(18)).toBe(4.29);
  });
  it("calcula total e parcela em centavos", () => {
    const plan = installmentPlan(799000, { "1": 0, "18": 19.71 }, 18);
    expect(plan[0]).toEqual({ n: 1, ratePct: 0, totalCents: 799000, perCents: 799000 });
    const p18 = plan.at(-1)!;
    expect(p18.n).toBe(18); expect(p18.totalCents).toBe(Math.round(799000 * 1.1971)); expect(p18.perCents).toBe(Math.round(p18.totalCents / 18));
  });
  it("respeita o máximo de parcelas", () => expect(installmentPlan(399000, DEFAULT_RATES, 12).at(-1)!.n).toBe(12));
  it("descarta lixo vindo do banco", () => {
    expect(sanitizeRates({ "1": 0, "2": "3", "99": 5, x: 1, "3": -1 })).toEqual({ "1": 0, "2": 3 });
    expect(sanitizeRates(null)).toEqual(DEFAULT_RATES);
  });
});

const baseOrder = {
  id: "o1", order_number: "LM-AAA", customer_name: "Maria Souza Lima", customer_cpf: "52998224725", customer_email: "M@X.com", customer_phone: "38999998888",
  street: "Rua A", number: "10", district: "Centro", cep: "39400001", city: "Montes Claros", uf: "MG", complement: null,
  product_slug: "cappuccino", product_name: "Cappuccino", unit_price_cents: 799000, quantity: 1, subtotal_cents: 799000, freight_cents: 0, discount_cents: 0, total_cents: 799000,
  deposit_cents: 30000, balance_cents: 769000, color: "Rosa", utm_source: null, src: null, utm_medium: null, utm_campaign: null, utm_content: null, utm_term: null,
  tracking_consent: true, capi_purchase_sent_at: null, meta_event_id: "purchase-LM-AAA", fbp: "fb.1.1.2", fbc: null, client_ip: "200.1.2.3", client_user_agent: "UA",
};

describe("cobranças no Asaas", () => {
  it("Pix do pague na entrega cobra só o sinal, em reais, com o número do pedido", () => {
    expect(chargeCents(baseOrder as never)).toBe(30000);
    const body = buildPixBody(baseOrder as never, "cus_1");
    expect(body).toMatchObject({ customer: "cus_1", billingType: "PIX", value: 300, externalReference: "LM-AAA" });
    expect(body.description).toContain("Sinal de reserva");
    expect(body.description).toContain("(Rosa)");
  });
  it("Pix à vista cobra o total", () => {
    const o = { ...baseOrder, deposit_cents: 0 };
    expect(buildPixBody(o as never, "cus_1").value).toBe(7990);
  });
  it("cartão parcelado manda installmentCount + totalValue com o acréscimo", () => {
    const o = { ...baseOrder, deposit_cents: 0 };
    const total = installmentPlan(799000, DEFAULT_RATES, 18).find((i) => i.n === 10)!.totalCents;
    const body = buildCardBody(o as never, "cus_1", 10, total, "https://loja.com/pedido/LM-AAA?t=x") as Record<string, unknown>;
    expect(body).toMatchObject({ billingType: "CREDIT_CARD", installmentCount: 10, totalValue: total / 100, callback: { successUrl: "https://loja.com/pedido/LM-AAA?t=x", autoRedirect: true } });
    expect(body["value"]).toBeUndefined();
  });
  it("cartão à vista manda value", () => {
    const body = buildCardBody({ ...baseOrder, deposit_cents: 0 } as never, "cus_1", 1, 799000, "https://x") as Record<string, unknown>;
    expect(body).toMatchObject({ value: 7990 }); expect(body["installmentCount"]).toBeUndefined();
  });
  it("vencimento é amanhã no horário de Brasília", () => {
    expect(dueDate(1, new Date("2026-11-28T02:00:00Z"))).toBe("2026-11-28"); // 23h de 27/11 em Brasília
    expect(dueDate(1, new Date("2026-11-28T15:00:00Z"))).toBe("2026-11-29");
  });
});

describe("API de Conversões da Meta", () => {
  it("normaliza e aplica SHA-256 nos dados pessoais", async () => {
    const e = await buildPurchaseEvent(baseOrder as never, "https://loja.com", 1000);
    expect(e.event_id).toBe("purchase-LM-AAA");
    expect(e.user_data["em"]).toEqual([await sha256("m@x.com")]);
    expect(e.user_data["ph"]).toEqual([await sha256("5538999998888")]);
    expect(e.user_data["ct"]).toEqual([await sha256("montesclaros")]);
    expect(e.user_data["client_ip_address"]).toBe("200.1.2.3");
    expect(e.custom_data).toMatchObject({ currency: "BRL", value: 7990, order_id: "LM-AAA" });
  });
  it("não envia sem consentimento nem duas vezes", async () => {
    const f = vi.fn();
    const deps = { getSettings: async () => ({ meta_pixel_id: "123456", meta_test_event_code: "", site_url: "https://loja.com" }), getSecret: async () => "tok", markSent: async () => {} };
    expect(await sendPurchase({ ...baseOrder, tracking_consent: false } as never, deps, f as never)).toBe("skipped");
    expect(await sendPurchase({ ...baseOrder, capi_purchase_sent_at: "2026-01-01" } as never, deps, f as never)).toBe("skipped");
    expect(f).not.toHaveBeenCalled();
  });
  it("envia para a Graph API com o pixel configurado", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    const marked: string[] = [];
    const deps = { getSettings: async () => ({ meta_pixel_id: "123456", meta_test_event_code: "TEST1", site_url: "https://loja.com" }), getSecret: async () => "tok", markSent: async (id: string) => { marked.push(id); } };
    expect(await sendPurchase(baseOrder as never, deps, f as never)).toBe("sent");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/graph\.facebook\.com\/v\d+\.0\/123456\/events$/);
    expect(JSON.parse(String(init.body))).toMatchObject({ test_event_code: "TEST1", access_token: "tok" });
    expect(marked).toEqual(["o1"]);
  });
});
