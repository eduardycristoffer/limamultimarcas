import { describe, expect, it } from "vitest";
import { buildPublicSales, timeAgo, type SaleOrderRow } from "@/lib/sales";

const order = (o: Partial<SaleOrderRow>): SaleOrderRow => ({
  id: "1", product_slug: "foston-x15-max", status: "pago", stock_reserved: true, city: "Anápolis", uf: "go",
  delivery_method: "full", store_slug: null, paid_at: "2026-11-28T10:00:00Z", deposit_paid_at: null, delivered_at: null, created_at: "2026-11-28T09:00:00Z", ...o,
});
const storeCity = (slug: string | null) => (slug === "goianesia" ? { city: "Goianésia", uf: "GO" } : null);

describe("vendas para o aviso", () => {
  it("só conta pedido com pagamento ou sinal recebido", () => {
    const r = buildPublicSales([
      order({ id: "a" }),
      order({ id: "b", status: "aguardando_pagamento", paid_at: null }),
      order({ id: "c", status: "aguardando_entrega", paid_at: null, deposit_paid_at: null }), // reservado, sem pagamento
      order({ id: "d", status: "aguardando_entrega", paid_at: null, deposit_paid_at: "2026-11-27T10:00:00Z" }),
      order({ id: "e", status: "cancelado" }),
      order({ id: "f", stock_reserved: false }),
    ], [], storeCity);
    expect(r.map((s) => s.id)).toEqual(["p-a", "p-d"]);
    expect(r[0]).toMatchObject({ city: "Anápolis", uf: "GO", source: "site" });
  });

  it("retirada usa a cidade da loja; junta vendas da loja e ordena da mais nova", () => {
    const r = buildPublicSales(
      [order({ id: "a", delivery_method: "pickup", store_slug: "goianesia", paid_at: "2026-11-26T10:00:00Z" })],
      [{ id: "x", product_slug: "cappuccino", city: "Posse", uf: "GO", sold_at: "2026-11-28T12:00:00Z" }],
      storeCity,
    );
    expect(r.map((s) => [s.id, s.city, s.source])).toEqual([["l-x", "Posse", "loja"], ["p-a", "Goianésia", "site"]]);
  });

  it("escreve o tempo de forma natural", () => {
    const now = new Date("2026-11-29T12:00:00Z").getTime();
    expect(timeAgo("2026-11-29T11:59:30Z", now)).toBe("agora há pouco");
    expect(timeAgo("2026-11-29T11:20:00Z", now)).toBe("há 40 minutos");
    expect(timeAgo("2026-11-29T09:00:00Z", now)).toBe("há 3 horas");
    expect(timeAgo("2026-11-28T10:00:00Z", now)).toBe("ontem");
    expect(timeAgo("2026-11-24T12:00:00Z", now)).toBe("há 5 dias");
  });
});
