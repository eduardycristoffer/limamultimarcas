import { describe, expect, it, vi } from "vitest";
import { freightFor, mapAsaasEvent, canTransition, paymentAvailability, parseAsaasWebhook, type PaymentContext } from "@/lib/order-rules";
import { computeQuote, haversineKm, isPublicIp, nearestStore, parseGeoJs, storesByDistance } from "@/lib/shipping";
import { depots, stores } from "@/config/store";
import { isValidCpf, money } from "@/lib/format";

const ship = { free_shipping_radius_km: 100, road_factor: 1.2, pay_on_delivery_max_km: 100, extra_km_price_cents: null };

describe("frete", () => {
  it("grátis até 100 km", () => expect(freightFor(100, ship)).toEqual({ mode: "free", freightCents: 0 }));
  it("acima de 100 km sem preço por km fica a combinar", () => expect(freightFor(101, ship)).toEqual({ mode: "arrange", freightCents: null }));
  it("acima de 100 km cobra todos os km, ida e volta", () => expect(freightFor(150, { ...ship, extra_km_price_cents: 60 })).toEqual({ mode: "paid", freightCents: 18000 }));
  it("com preço por km, dentro de 100 km continua grátis", () => expect(freightFor(100, { ...ship, extra_km_price_cents: 60 })).toEqual({ mode: "free", freightCents: 0 }));
  it("sem distância é desconhecido", () => expect(freightFor(null, ship).mode).toBe("unknown"));
  it("a entrega sai do galpão mais perto do cliente (Anápolis, Montes Claros ou Luís Eduardo Magalhães)", async () => {
    const dest = { lat: -15.33, lon: -49.12 }; // perto de Goianésia, GO
    const f = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes("viacep") ? { localidade: "X", uf: "GO" } : { location: { coordinates: { latitude: dest.lat, longitude: dest.lon } } })));
    const q = await computeQuote("76380-000", ship, undefined, f as unknown as typeof fetch);
    const anapolis = depots.find((x) => x.slug === "anapolis")!;
    expect(q.storeSlug).toBe("anapolis");
    expect(q.distanceKm).toBe(Math.round(haversineKm({ lat: anapolis.lat, lon: anapolis.lon }, dest) * 1.2));
    expect(q.depotKms).toHaveProperty("montes-claros");
    expect(q.mode).toBe("arrange"); // ~135 km de Anápolis, fora do raio, sem preço por km
    const pago = await computeQuote("76380-000", { ...ship, extra_km_price_cents: 60 }, undefined, f as unknown as typeof fetch);
    expect(pago.freightCents).toBe(Math.round(pago.distanceKm! * 2 * 60));
  });
  it("modelo que só tem estoque em MG sai sempre de Montes Claros", async () => {
    const dest = { lat: -16.33, lon: -48.95 }; // Anápolis
    const f = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes("viacep") ? { localidade: "Anápolis", uf: "GO" } : { location: { coordinates: { latitude: dest.lat, longitude: dest.lon } } })));
    const q = await computeQuote("75020-010", { ...ship, extra_km_price_cents: 60 }, "bike-blulory-800w", f as unknown as typeof fetch);
    expect(q.storeSlug).toBe("montes-claros");
    expect(q.mode).toBe("paid");
    expect(q.distanceKm).toBeGreaterThan(500);
    const livre = await computeQuote("75020-010", { ...ship, extra_km_price_cents: 60 }, "cappuccino", f as unknown as typeof fetch);
    expect(livre.storeSlug).toBe("anapolis");
    expect(livre.mode).toBe("free");
  });
});

const ctx: PaymentContext = { pixEnabled: true, cardEnabled: true, codEnabled: true, gatewayReady: true, delivery: "full", distanceKm: 50, payOnDeliveryMaxKm: 100 };
describe("regras de pagamento", () => {
  it("Pix exige o Asaas conectado", () => expect(paymentAvailability({ ...ctx, gatewayReady: false }).pix.ok).toBe(false));
  it("cartão exige o Asaas conectado", () => expect(paymentAvailability({ ...ctx, gatewayReady: false }).cartao.ok).toBe(false));
  it("cartão exige cartão ligado", () => expect(paymentAvailability({ ...ctx, cardEnabled: false }).cartao.ok).toBe(false));
  it("pagar na entrega até 100 km", () => expect(paymentAvailability(ctx).pagar_na_entrega.ok).toBe(true));
  it("pagar na entrega recusado acima de 100 km", () => expect(paymentAvailability({ ...ctx, distanceKm: 101 }).pagar_na_entrega.ok).toBe(false));
  it("pagar na entrega recusado na retirada; pagar na loja liberado", () => {
    const a = paymentAvailability({ ...ctx, delivery: "pickup" });
    expect(a.pagar_na_entrega.ok).toBe(false); expect(a.pagar_na_loja.ok).toBe(true);
  });
});

describe("webhook Asaas", () => {
  it("mapeia eventos", () => {
    expect(mapAsaasEvent("PAYMENT_RECEIVED")).toBe("pago"); expect(mapAsaasEvent("PAYMENT_CONFIRMED")).toBe("pago");
    expect(mapAsaasEvent("PAYMENT_OVERDUE")).toBe("expirado"); expect(mapAsaasEvent("PAYMENT_REFUNDED")).toBe("estornado");
    expect(mapAsaasEvent("PAYMENT_CREDIT_CARD_CAPTURE_REFUSED")).toBe("recusado");
    expect(mapAsaasEvent("PAYMENT_CREATED")).toBeNull(); expect(mapAsaasEvent("PAYMENT_DELETED")).toBeNull();
  });
  it("nunca volta de pago para aguardando e é idempotente", () => {
    expect(canTransition("pago", "aguardando_pagamento")).toBe(false);
    expect(canTransition("pago", "pago")).toBe(false);
    expect(canTransition("aguardando_pagamento", "pago")).toBe(true);
    expect(canTransition("cancelado", "pago")).toBe(false);
  });
  it("lê o corpo do webhook", () => {
    const w = parseAsaasWebhook({ id: "evt_1", event: "PAYMENT_RECEIVED", payment: { id: "pay_1", externalReference: "LM-AAA", value: 300, status: "RECEIVED" } });
    expect(w).toEqual({ eventId: "evt_1", event: "PAYMENT_RECEIVED", paymentId: "pay_1", externalReference: "LM-AAA", valueCents: 30000, status: "RECEIVED", installmentGroup: null, billingType: null });
  });
  it("lê a parcela do cartão", () => {
    const w = parseAsaasWebhook({ event: "PAYMENT_CONFIRMED", payment: { id: "pay_2", externalReference: "LM-AAA", value: 351.81, billingType: "CREDIT_CARD", installment: "grupo-1" } });
    expect(w).toMatchObject({ paymentId: "pay_2", valueCents: 35181, installmentGroup: "grupo-1", billingType: "CREDIT_CARD" });
  });
  it("corpo estranho não quebra", () => expect(parseAsaasWebhook(null)).toMatchObject({ event: null, paymentId: null }));
});

describe("lojas do grupo", () => {
  it("acha a loja mais perto", () => {
    expect(nearestStore({ lat: -12.1, lon: -45.0 }).slug).toBe("barreiras");
    expect(nearestStore({ lat: -16.73, lon: -43.86 }).slug).toBe("montes-claros");
    expect(nearestStore(null).slug).toBe("montes-claros");
    expect(storesByDistance({ lat: -15.76, lon: -48.28 })[0]!.store.slug).toBe("aguas-lindas");
  });
  it("lê a cidade do GeoJS (só Brasil)", () => {
    expect(parseGeoJs({ country_code: "BR", city: "Goianésia", region: "Goias", latitude: "-15.31", longitude: "-49.11" })).toEqual({ city: "Goianésia", uf: "GO", lat: -15.31, lon: -49.11 });
    expect(parseGeoJs({ country_code: "US", city: "X", region: "Texas", latitude: "1", longitude: "1" })).toBeNull();
    expect(parseGeoJs({ country_code: "BR", city: "", region: "Bahia", latitude: "1", longitude: "1" })).toBeNull();
  });
  it("não consulta IP local", () => { expect(isPublicIp("10.0.0.1")).toBe(false); expect(isPublicIp("127.0.0.1")).toBe(false); expect(isPublicIp("200.10.1.1")).toBe(true); });
});

describe("formatos", () => {
  it("CPF com dígito errado é recusado", () => { expect(isValidCpf("529.982.247-25")).toBe(true); expect(isValidCpf("529.982.247-24")).toBe(false); });
  it("preço em reais", () => expect(money(799000).replace(/\s/g, " ")).toBe("R$ 7.990"));
});

import { parseGeoJs as geo, parseIpApiCo, parseIpWho } from "@/lib/shipping";
describe("cidade pelo IP (vários serviços)", () => {
  it("GeoJS com o estado em inglês (Distrito Federal)", () => {
    expect(geo({ country_code: "BR", city: "Brasília", region: "Federal District", latitude: "-15.77", longitude: "-47.92" })).toEqual({ city: "Brasília", uf: "DF", lat: -15.77, lon: -47.92 });
  });
  it("ipwho.is e ipapi.co com a sigla do estado", () => {
    expect(parseIpWho({ success: true, country_code: "BR", city: "Goiania", region_code: "GO", latitude: -16.67, longitude: -49.25 })).toEqual({ city: "Goiania", uf: "GO", lat: -16.67, lon: -49.25 });
    expect(parseIpApiCo({ country_code: "BR", city: "Montes Claros", region_code: "MG", latitude: -16.73, longitude: -43.86 })?.uf).toBe("MG");
    expect(parseIpWho({ success: false })).toBeNull();
    expect(parseIpApiCo({ country_code: "US", city: "Austin", region_code: "TX", latitude: 30, longitude: -97 })).toBeNull();
  });
});
