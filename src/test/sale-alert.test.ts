import { describe, expect, it } from "vitest";
import { buildSaleAlert as build, saleAlertKey, saleAlertKind, type SaleAlertKind, type SaleAlertOrder } from "@/lib/sale-alert";

// O "R$" do Intl vem com espaço que não quebra linha (U+00A0); para comparar, vira espaço comum.
const buildSaleAlert = (o: SaleAlertOrder, kind: SaleAlertKind, site: string) =>
  Object.fromEntries(Object.entries(build(o, kind, site)).map(([k, v]) => [k, String(v).replace(/\u00a0/g, " ")])) as ReturnType<typeof build>;

const base: SaleAlertOrder = {
  order_number: "LM-AAA111", customer_name: " Maria Souza Lima ", customer_phone: "62998887777", product_name: "Scooter Elétrica 500 W", quantity: 1, color: "Branca",
  city: "Anápolis", uf: "GO", street: "Rua U", number: "9", district: "Bandeiras", cep: "75065390", complement: null,
  delivery_method: "full", payment_method: "pagar_na_entrega", cod_method: "Cartão (maquininha)",
  deposit_cents: 30000, balance_cents: 369000, total_cents: 399000, installment_count: null,
};

describe("aviso de venda por e-mail", () => {
  it("sinal pago vira aviso de sinal; venda inteira sem sinal vira aviso de venda", () => {
    expect(saleAlertKind({ deposit_cents: 30000 }, { depositPaid: true, fullyPaid: false })).toBe("sinal");
    expect(saleAlertKind({ deposit_cents: 0 }, { depositPaid: false, fullyPaid: true })).toBe("pago");
  });
  it("receber o restante de um pedido com sinal não avisa de novo", () => {
    expect(saleAlertKind({ deposit_cents: 30000 }, { depositPaid: false, fullyPaid: true })).toBeNull();
    expect(saleAlertKind({ deposit_cents: 0 }, { depositPaid: false, fullyPaid: false })).toBeNull();
  });
  it("sinal: mostra o que foi pago, quanto falta e o endereço de entrega", () => {
    const d = buildSaleAlert(base, "sinal", "https://loja.com/");
    expect(d).toEqual({
      titulo: "Sinal de R$ 300 pago", pedido: "LM-AAA111", produto: "1× Scooter Elétrica 500 W (Branca)", cliente: "Maria Souza Lima", telefone: "(62) 99888-7777", cidade: "Anápolis/GO",
      pagamento: "Sinal de R$ 300 no Pix · restante na entrega (Cartão (maquininha))", falta: "Falta receber R$ 3.690 na entrega",
      entrega: "Entrega no endereço: Rua U, 9 · Bandeiras · CEP 75065390", linkPainel: "https://loja.com/admin/pedido/LM-AAA111",
    });
  });
  it("cartão parcelado: total com acréscimo e número de parcelas, sem linha de 'falta'", () => {
    const d = buildSaleAlert({ ...base, payment_method: "cartao", cod_method: null, deposit_cents: 0, balance_cents: 0, total_cents: 492287, installment_count: 18, delivery_method: "pickup" }, "pago", "https://loja.com");
    expect(d.titulo).toBe("Venda paga no cartão");
    expect(d.pagamento).toBe("Cartão em 18x · total R$ 4.922,87");
    expect(d.falta).toBeUndefined();
    expect(d.entrega).toBe("Retirada na loja");
  });
  it("Pix à vista e pedido sem cidade", () => {
    const d = buildSaleAlert({ ...base, payment_method: "pix", cod_method: null, deposit_cents: 0, balance_cents: 0, city: null, uf: null, quantity: 2, color: null }, "pago", "https://loja.com");
    expect(d.titulo).toBe("Venda paga no Pix");
    expect(d.pagamento).toBe("Pix · R$ 3.990");
    expect(d.produto).toBe("2× Scooter Elétrica 500 W");
    expect(d.cidade).toBe("");
  });
  it("uma chave por pedido e tipo, para não mandar o mesmo aviso duas vezes", () => {
    expect(saleAlertKey("LM-AAA111", "sinal")).toBe("aviso-venda-sinal-LM-AAA111");
    expect(saleAlertKey("LM-AAA111", "pago")).not.toBe(saleAlertKey("LM-AAA111", "sinal"));
  });
});
