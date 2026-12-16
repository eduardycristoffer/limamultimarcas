import { describe, expect, it } from "vitest";
import { buildPaidAlerts, type PaidAlertRow } from "@/lib/paid-alerts";

const base: PaidAlertRow = {
  order_number: "LM-AAA", customer_name: "Maria Souza", customer_phone: "62999990000", product_name: "Foston X15 Max", quantity: 1,
  city: "Anápolis", uf: "GO", delivery_method: "full", payment_method: "pagar_na_entrega",
  deposit_cents: 30000, balance_cents: 588999, total_cents: 618999, installment_count: null, paid_at: null, deposit_paid_at: "2026-12-16T12:00:10Z",
};
const SINCE = "2026-12-16T12:00:00Z";

describe("alerta de pagamento no painel", () => {
  it("sinal pago depois do início: alerta com o que falta receber", () => {
    const [a] = buildPaidAlerts([base], SINCE);
    expect(a).toMatchObject({ key: "sinal:LM-AAA", kind: "sinal", orderNumber: "LM-AAA" });
    expect(a!.title).toContain("Sinal de R$");
    expect(a!.body).toContain("Foston X15 Max · Maria Souza · Anápolis/GO");
    expect(a!.body).toContain("Falta receber R$");
    expect(a!.body).toContain("na entrega");
  });
  it("sinal pago antes do início não alerta", () => {
    expect(buildPaidAlerts([{ ...base, deposit_paid_at: "2026-12-16T11:59:00Z" }], SINCE)).toHaveLength(0);
  });
  it("pedido com sinal marcado como pago pelo admin não alerta de novo", () => {
    expect(buildPaidAlerts([{ ...base, deposit_paid_at: "2026-12-16T11:00:00Z", paid_at: "2026-12-16T12:05:00Z" }], SINCE)).toHaveLength(0);
  });
  it("venda no Pix ou cartão paga: alerta de venda", () => {
    const [a] = buildPaidAlerts([{ ...base, payment_method: "cartao", installment_count: 18, deposit_cents: 0, balance_cents: 0, deposit_paid_at: null, paid_at: "2026-12-16T12:01:00Z", delivery_method: "pickup" }], SINCE);
    expect(a).toMatchObject({ kind: "pago", key: "pago:LM-AAA" });
    expect(a!.body).toContain("Cartão em 18x");
    expect(a!.body).toContain("retira na loja");
  });
  it("mesmo pedido nas duas consultas vira um alerta só, em ordem de horário", () => {
    const other = { ...base, order_number: "LM-BBB", deposit_paid_at: "2026-12-16T12:00:05Z" };
    const r = buildPaidAlerts([base, base, other], SINCE);
    expect(r.map((a) => a.orderNumber)).toEqual(["LM-BBB", "LM-AAA"]);
  });
});
