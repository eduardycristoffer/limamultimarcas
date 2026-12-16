import { describe, expect, it } from "vitest";
import { createCardCharge } from "@/lib/asaas.server";

const cfg = { apiKey: "k", env: "sandbox" as const, siteUrl: "https://l1mamultimarcas.com.br" };
const order = {
  order_number: "LM-CARD1", customer_cpf: "123.456.789-09", customer_name: "Cliente Teste", customer_email: "c@ex.com", customer_phone: "38999999999",
  product_name: "Cappuccino", quantity: 1, total_cents: 799000, deposit_cents: 0, cep: "39400000", street: "Rua A", number: "1", complement: null, district: "Centro", city: "Montes Claros", uf: "MG",
} as never;
const DOMAIN_ERR = "Não há nenhum domínio configurado em sua conta. Cadastre um site em Minha Conta na aba Informações.";

function fakeAsaas(paymentReplies: { status: number; body: unknown }[]) {
  const payments: Record<string, unknown>[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    if (url.includes("/customers?")) return json(200, { data: [{ id: "cus_1" }] });
    if (url.endsWith("/payments") && init?.method === "POST") {
      payments.push(JSON.parse(String(init.body)));
      const r = paymentReplies.shift()!;
      return json(r.status, r.body);
    }
    return json(404, {});
  }) as typeof fetch;
  return { f, payments };
}

describe("cobrança no cartão (Asaas)", () => {
  it("com o site cadastrado no Asaas, volta para o pedido depois de pagar", async () => {
    const { f, payments } = fakeAsaas([{ status: 200, body: { id: "pay_1", invoiceUrl: "https://www.asaas.com/i/1" } }]);
    const r = await createCardCharge(cfg, order, 10, 875800, "https://l1mamultimarcas.com.br/pedido/LM-CARD1?t=x", f);
    expect(r).toEqual({ paymentId: "pay_1", invoiceUrl: "https://www.asaas.com/i/1" });
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ billingType: "CREDIT_CARD", installmentCount: 10, callback: { autoRedirect: true } });
  });

  it("sem o site cadastrado, cobra mesmo assim, só sem a volta automática", async () => {
    const { f, payments } = fakeAsaas([
      { status: 400, body: { errors: [{ code: "invalid_action", description: DOMAIN_ERR }] } },
      { status: 200, body: { id: "pay_2", invoiceUrl: "https://www.asaas.com/i/2" } },
    ]);
    const r = await createCardCharge(cfg, order, 18, 529000, "https://l1mamultimarcas.com.br/pedido/LM-CARD1?t=x", f);
    expect(r.paymentId).toBe("pay_2");
    expect(payments).toHaveLength(2);
    expect(payments[1]).not.toHaveProperty("callback");
    expect(payments[1]).toMatchObject({ billingType: "CREDIT_CARD", installmentCount: 18, externalReference: "LM-CARD1" });
  });

  it("outro erro do Asaas não tenta de novo", async () => {
    const { f, payments } = fakeAsaas([{ status: 400, body: { errors: [{ code: "invalid_value", description: "Valor inválido." }] } }]);
    await expect(createCardCharge(cfg, order, 1, 799000, "https://x", f)).rejects.toThrow("Valor inválido.");
    expect(payments).toHaveLength(1);
  });
});
