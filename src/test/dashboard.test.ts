import { describe, expect, it } from "vitest";
import { ago, groupOf, soldAt, startOfTodayBRT, summarize, type DashOrder } from "@/lib/dashboard";

const now = new Date("2026-12-16T15:00:00Z"); // 12:00 em Brasília
const o = (p: Partial<DashOrder>): DashOrder => ({ status: "aguardando_pagamento", total_cents: 399000, deposit_cents: 0, balance_cents: 0, paid_at: null, deposit_paid_at: null, delivered_at: null, created_at: "2026-12-16T12:00:00Z", ...p });

describe("resumo do painel", () => {
  it("o dia começa à meia-noite de Brasília (03:00 UTC)", () => {
    expect(startOfTodayBRT(now)).toBe("2026-12-16T03:00:00.000Z");
    expect(startOfTodayBRT(new Date("2026-12-16T02:30:00Z"))).toBe("2026-12-15T03:00:00.000Z");
  });
  it("venda = sinal ou pagamento confirmado; cancelado e estornado não contam", () => {
    expect(soldAt(o({ status: "aguardando_entrega", deposit_paid_at: "2026-12-16T10:00:00Z" }))).toBe("2026-12-16T10:00:00Z");
    expect(soldAt(o({ status: "pago", paid_at: "2026-12-16T11:00:00Z" }))).toBe("2026-12-16T11:00:00Z");
    expect(soldAt(o({ status: "estornado", paid_at: "2026-12-16T11:00:00Z" }))).toBeNull();
    expect(soldAt(o({ status: "cancelado", deposit_paid_at: "2026-12-16T11:00:00Z" }))).toBeNull();
    expect(soldAt(o({}))).toBeNull();
  });
  it("soma vendas de hoje, de 30 dias, o que falta receber e as filas", () => {
    const s = summarize([
      o({ status: "aguardando_entrega", deposit_cents: 30000, balance_cents: 369000, deposit_paid_at: "2026-12-16T13:00:00Z" }), // hoje, sinal
      o({ status: "pago", total_cents: 652170, paid_at: "2026-12-10T13:00:00Z" }), // há 6 dias, cartão, ainda não entregue
      o({ status: "entregue", total_cents: 799000, paid_at: "2026-12-01T13:00:00Z", delivered_at: "2026-12-03T13:00:00Z" }),
      o({ status: "pago", paid_at: "2026-10-01T13:00:00Z", delivered_at: "2026-10-02T13:00:00Z" }), // fora dos 30 dias
      o({ status: "aguardando_sinal", deposit_cents: 30000, balance_cents: 369000 }),
      o({ status: "aguardando_pagamento" }),
      o({ status: "cancelado", paid_at: "2026-12-15T13:00:00Z" }),
      o({ status: "expirado" }),
    ], now);
    expect(s.today).toEqual({ count: 1, cents: 399000 });
    expect(s.month).toEqual({ count: 3, cents: 399000 + 652170 + 799000 });
    expect(s.toReceive).toEqual({ count: 1, cents: 369000 });
    expect(s.awaitingPay).toBe(2);
    expect(s.toDeliver).toBe(2);
  });
  it("sinal pago ontem à noite (Brasília) não conta como venda de hoje", () => {
    const s = summarize([o({ status: "aguardando_retirada", deposit_cents: 30000, balance_cents: 100, deposit_paid_at: "2026-12-16T02:00:00Z" })], now);
    expect(s.today.count).toBe(0);
    expect(s.month.count).toBe(1);
  });
  it("agrupa os pedidos para os filtros", () => {
    expect(groupOf("aguardando_sinal")).toBe("a_pagar");
    expect(groupOf("aguardando_pagamento")).toBe("a_pagar");
    expect(groupOf("aguardando_retirada")).toBe("a_entregar");
    expect(groupOf("pago")).toBe("a_entregar");
    expect(groupOf("pago", "2026-12-01T00:00:00Z")).toBe("concluidos");
    expect(groupOf("entregue")).toBe("concluidos");
    for (const st of ["cancelado", "expirado", "recusado", "estornado"]) expect(groupOf(st)).toBe("perdidos");
  });
  it("tempo relativo", () => {
    expect(ago("2026-12-16T14:59:50Z", now)).toBe("agora");
    expect(ago("2026-12-16T14:35:00Z", now)).toBe("há 25 min");
    expect(ago("2026-12-16T12:00:00Z", now)).toBe("há 3 h");
    expect(ago("2026-12-15T12:00:00Z", now)).toBe("há 1 dia");
    expect(ago("2026-12-10T12:00:00Z", now)).toBe("há 6 dias");
  });
});
