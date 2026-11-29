import { describe, expect, it, vi } from "vitest";
import { handleAsaasWebhook } from "@/lib/webhook.server";

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));

type Row = Record<string, unknown>;
function deps(orders: Row[]) {
  const events: Row[] = [];
  const applied: { order: Row; to: string }[] = [];
  const db = {
    from(table: string) {
      if (table === "webhook_events") return { insert: async (r: Row) => { events.push(r); return {}; } };
      const filters: [string, unknown][] = [];
      const q = {
        select() { return q; },
        eq(k: string, v: unknown) { filters.push([k, v]); return q; },
        async maybeSingle() { return { data: orders.find((o) => filters.every(([k, v]) => o[k] === v)) ?? null }; },
      };
      return q;
    },
  };
  return {
    events, applied,
    d: {
      db, getSecret: async (k: string) => (k === "asaas_webhook_token" ? "segredo-com-mais-de-32-caracteres-123" : null),
      applyStatus: async (order: Row, to: string) => { applied.push({ order, to }); return { applied: true, order }; },
    } as never,
  };
}

const order = { order_number: "LM-AAA", asaas_payment_id: "pay_1", deposit_cents: 30000, total_cents: 799000, status: "aguardando_sinal" };
const body = (event: string, value = 300, ref = "LM-AAA", id = "pay_1") => ({ id: "evt", event, payment: { id, externalReference: ref, value } });

describe("handleAsaasWebhook (banco mockado)", () => {
  it("401 com token errado", async () => {
    const { d } = deps([order]);
    expect((await handleAsaasWebhook("errado", body("PAYMENT_RECEIVED"), d)).status).toBe(401);
    expect((await handleAsaasWebhook(null, body("PAYMENT_RECEIVED"), d)).status).toBe(401);
  });
  it("pagamento recebido aplica pago e grava o evento", async () => {
    const { d, applied, events } = deps([order]);
    const r = await handleAsaasWebhook("segredo-com-mais-de-32-caracteres-123", body("PAYMENT_RECEIVED"), d);
    expect(r).toEqual({ status: 200, result: "aplicado" });
    expect(applied[0]!.to).toBe("pago");
    expect(events[0]).toMatchObject({ source: "asaas", result: "aplicado", order_number: "LM-AAA" });
  });
  it("valor menor que o cobrado não confirma", async () => {
    const { d, applied } = deps([order]);
    const r = await handleAsaasWebhook("segredo-com-mais-de-32-caracteres-123", body("PAYMENT_RECEIVED", 100), d);
    expect(r.result).toBe("valor_divergente"); expect(applied).toHaveLength(0);
  });
  it("referência diferente não casa", async () => {
    const { d, applied } = deps([order]);
    const r = await handleAsaasWebhook("segredo-com-mais-de-32-caracteres-123", body("PAYMENT_RECEIVED", 300, "LM-OUTRO"), d);
    expect(r.result).toBe("sem_correspondencia"); expect(applied).toHaveLength(0);
  });
  it("cobrança antiga de pedido que trocou a forma de pagamento", async () => {
    const { d } = deps([{ ...order, asaas_payment_id: "pay_2" }]);
    const r = await handleAsaasWebhook("segredo-com-mais-de-32-caracteres-123", body("PAYMENT_DELETED"), d);
    expect(r.result).toBe("outra_cobranca");
  });
  it("evento sem efeito é ignorado", async () => {
    const { d, applied } = deps([order]);
    const r = await handleAsaasWebhook("segredo-com-mais-de-32-caracteres-123", body("PAYMENT_CREATED"), d);
    expect(r.result).toBe("ignorado"); expect(applied).toHaveLength(0);
  });
});

describe("Pix de teste do painel", () => {
  it("referência TESTE- só registra o aviso, sem mexer em pedido", async () => {
    const { d, applied, events } = deps([order]);
    const r = await handleAsaasWebhook("segredo-com-mais-de-32-caracteres-123", body("PAYMENT_RECEIVED", 10, "TESTE-ABC123", "pay_teste"), d);
    expect(r).toEqual({ status: 200, result: "teste" });
    expect(applied).toHaveLength(0);
    expect(events[0]).toMatchObject({ result: "teste", order_number: "TESTE-ABC123" });
  });
});
