import { createServerFn } from "@tanstack/react-start";
import { getRequest, getRequestHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { isPhone, isValidCpf, onlyDigits, phoneDigits } from "./format";
import {
  AWAITING_PIX, depositForDelivery, freightFromDepots, installmentPlan, maskCpfPublic, newOrderNumber, newToken, paymentAvailability, sanitizeRates, timingSafeEqualStr,
  type DepotKms, type FreightMode, type InstallmentRates, type PaymentMethod,
} from "./order-rules";
import { getProduct, productDepots } from "@/data/products";

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: { fetch: (input, init) => {
      const h = new Headers(init?.headers);
      if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
      h.set("apikey", key);
      return fetch(input, { ...init, headers: h });
    } },
  });
}

export type CatalogItem = { slug: string; price_cents: number; stock: number };

export const getCatalog = createServerFn({ method: "GET" }).handler(async (): Promise<CatalogItem[]> => {
  const { data, error } = await publicClient().from("products").select("slug, price_cents, stock");
  if (error) throw new Error("Não foi possível carregar os produtos.");
  return (data ?? []).map((p) => ({ slug: p.slug, price_cents: p.price_cents, stock: p.stock }));
});

export type PublicSettings = {
  whatsapp_number: string; free_shipping_radius_km: number; road_factor: number; pay_on_delivery_max_km: number;
  extra_km_price_cents: number | null; delivery_estimate_text: string;
  /** Pix e cartão só aparecem com o Asaas conectado. */
  pix_available: boolean; card_enabled: boolean; cod_enabled: boolean; cod_methods: string[];
  /** Sinal do "pague na entrega/na loja" em centavos (0 = sem sinal). */
  deposit_cents: number;
  /** O Asaas está pronto para cobrar o sinal no Pix. */
  deposit_available: boolean;
  installments_max: number;
  installment_rates: InstallmentRates;
  meta_pixel_id: string;
  /** Projeto do Microsoft Clarity (gravação de tela). */
  clarity_id: string;
  /** Endereço público do site (para links absolutos de compartilhamento). */
  site_url: string;
};

export const getPublicSettings = createServerFn({ method: "GET" }).handler(async (): Promise<PublicSettings> => {
  const { getSettings, asaasConfig } = await import("./store.server");
  const s = await getSettings();
  const ready = (await asaasConfig(s)).ready;
  return {
    whatsapp_number: s.whatsapp_number, free_shipping_radius_km: Number(s.free_shipping_radius_km), road_factor: Number(s.road_factor),
    pay_on_delivery_max_km: Number(s.pay_on_delivery_max_km), extra_km_price_cents: s.extra_km_price_cents, delivery_estimate_text: s.delivery_estimate_text,
    pix_available: s.pix_enabled && ready, card_enabled: s.card_enabled && ready, cod_enabled: s.cod_enabled, cod_methods: s.cod_methods,
    deposit_cents: s.deposit_cents, deposit_available: ready,
    installments_max: s.installments_max, installment_rates: sanitizeRates(s.installment_rates),
    meta_pixel_id: s.meta_pixel_id, clarity_id: s.clarity_id,
    site_url: s.site_url.replace(/\/+$/, ""),
  };
});

const shippingSettings = (s: { free_shipping_radius_km: unknown; road_factor: unknown; pay_on_delivery_max_km: unknown; extra_km_price_cents: number | null }) => ({
  free_shipping_radius_km: Number(s.free_shipping_radius_km), road_factor: Number(s.road_factor),
  pay_on_delivery_max_km: Number(s.pay_on_delivery_max_km), extra_km_price_cents: s.extra_km_price_cents,
});

export const quoteShipping = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ cep: z.string().regex(/^\d{5}-?\d{3}$/), productSlug: z.string().max(60).optional() }).parse(d))
  .handler(async ({ data }) => {
    const { getSettings } = await import("./store.server");
    const { computeQuote, ShippingError } = await import("./shipping");
    const s = await getSettings();
    try { return { ok: true as const, quote: await computeQuote(data.cep, shippingSettings(s), data.productSlug) }; }
    catch (e) { return { ok: false as const, error: e instanceof ShippingError ? e.message : "Não conseguimos calcular o frete agora." }; }
  });

// ---------- Localização aproximada pelo IP ----------

/** `storeSlug`: galpão (loja) mais perto do visitante. `depotKms`: km de cada galpão, para calcular o frete de cada modelo. */
export type VisitorLocation = { city: string; uf: string; distanceKm: number | null; depotKms: DepotKms; freightCents: number | null; mode: FreightMode; codAvailable: boolean; storeSlug: string };
type CfGeo = { city?: string; regionCode?: string; country?: string; latitude?: string | number; longitude?: string | number };

const geoCache = new Map<string, { at: number; place: import("./shipping").IpPlace | null }>();

/**
 * Cidade aproximada do visitante. Primeiro usa a geolocalização que o Cloudflare anexa à requisição;
 * se a hospedagem não repassar, consulta o GeoJS com o IP (o IP não é gravado).
 */
export const getVisitorLocation = createServerFn({ method: "GET" }).handler(async (): Promise<VisitorLocation | null> => {
  const { lookupIp } = await import("./shipping");
  let geo: CfGeo | undefined;
  try { geo = (getRequest() as Request & { cf?: CfGeo }).cf; } catch { geo = undefined; }
  let city = decodeURIComponent(geo?.city ?? getRequestHeader("cf-ipcity") ?? "").trim();
  let uf = (geo?.regionCode ?? getRequestHeader("cf-region-code") ?? "").trim().toUpperCase();
  const country = (geo?.country ?? getRequestHeader("cf-ipcountry") ?? "").toUpperCase();
  let lat = Number(geo?.latitude ?? getRequestHeader("cf-iplatitude"));
  let lon = Number(geo?.longitude ?? getRequestHeader("cf-iplongitude"));
  const haveCf = country === "BR" && !!city && uf.length === 2 && Number.isFinite(lat) && Number.isFinite(lon) && !!(lat || lon);
  if (!haveCf) {
    const ip = (getRequestHeader("cf-connecting-ip") || getRequestHeader("x-real-ip") || getRequestHeader("x-forwarded-for") || "").split(",")[0]!.trim();
    const hit = geoCache.get(ip);
    const place = hit && Date.now() - hit.at < 3600_000 ? hit.place : await lookupIp(ip);
    if (ip) { if (geoCache.size > 5000) geoCache.clear(); geoCache.set(ip, { at: Date.now(), place }); }
    if (!place) return null;
    ({ city, uf, lat, lon } = place);
  }
  return locationFor(city, uf, lat, lon);
});

/** Loja mais perto, distância e frete para uma coordenada aproximada. */
async function locationFor(city: string, uf: string, lat: number, lon: number): Promise<VisitorLocation> {
  const { depotRoadKms } = await import("./shipping");
  const { getSettings } = await import("./store.server");
  const { depotSlugs, mainStore } = await import("@/config/store");
  const s = shippingSettings(await getSettings());
  const depotKms = depotRoadKms({ lat, lon }, s.road_factor);
  const { depot, km, mode, freightCents } = freightFromDepots(depotKms, depotSlugs, s);
  const distanceKm = km ?? 0;
  return { city, uf, distanceKm, depotKms, freightCents, mode, codAvailable: distanceKm <= s.pay_on_delivery_max_km, storeSlug: depot ?? mainStore.slug };
}

/**
 * Quando a hospedagem não repassa o IP, o navegador do visitante consulta o GeoJS
 * e manda só a cidade e as coordenadas aproximadas; aqui calculamos a loja e o frete.
 */
export const locateByCoords = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    city: z.string().trim().min(1).max(100), uf: z.string().trim().length(2),
    lat: z.number().min(-34).max(6), lon: z.number().min(-74).max(-34),
  }).parse(d))
  .handler(async ({ data }) => locationFor(data.city, data.uf.toUpperCase(), data.lat, data.lon));

// ---------- Pedido ----------

const orderSchema = z.object({
  productSlug: z.string().min(1).max(60),
  quantity: z.number().int().min(1).max(50),
  color: z.string().trim().max(40).optional(),
  customer: z.object({
    name: z.string().trim().min(5).max(100),
    cpf: z.string().refine(isValidCpf),
    email: z.string().trim().email().max(255),
    phone: z.string().max(40).transform(phoneDigits).refine(isPhone),
  }),
  delivery: z.object({
    method: z.enum(["full", "pickup"]),
    cep: z.string().regex(/^\d{5}-?\d{3}$/),
    street: z.string().trim().min(1).max(150),
    number: z.string().trim().min(1).max(20),
    complement: z.string().trim().max(80).optional(),
    // Endereço completo sempre, também na retirada: vai para a nota fiscal.
    district: z.string().trim().min(1).max(100),
    city: z.string().trim().min(1).max(100),
    uf: z.string().trim().length(2),
    /** Loja escolhida para a retirada. */
    storeSlug: z.string().max(60).optional(),
  }),
  payment: z.object({
    method: z.enum(["pix", "cartao", "pagar_na_entrega", "pagar_na_loja"]),
    codMethod: z.string().max(40).optional(),
    installments: z.number().int().min(1).max(24).optional(),
  }),
  tracking: z.record(z.string().max(200)).optional(),
  meta: z.object({ consent: z.boolean(), fbp: z.string().max(200).optional(), fbc: z.string().max(400).optional() }).optional(),
  website: z.string().max(200).optional(), // honeypot
});
export type CreateOrderInput = z.input<typeof orderSchema>;
export type CreateOrderResult = { ok: true; orderNumber: string; token: string; next: "pix" | "redirect" | "done"; redirectUrl?: string } | { ok: false; error: string };

const orderLink = (siteUrl: string, orderNumber: string, token: string) => `${siteUrl}/pedido/${orderNumber}?t=${token}`;

export const createOrder = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => orderSchema.parse(d))
  .handler(async ({ data }): Promise<CreateOrderResult> => {
    const fail = (error: string): CreateOrderResult => ({ ok: false, error });
    if (data.website) return fail("Não foi possível concluir o pedido.");
    const srv = await import("./store.server");
    const { computeQuote } = await import("./shipping");
    const { purchaseEventId } = await import("./meta.server");
    const { getStore, mainStore } = await import("@/config/store");
    const db = srv.db;

    const ip = (getRequestHeader("cf-connecting-ip") || getRequestHeader("x-forwarded-for") || "unknown").split(",")[0]!.trim();
    const { data: limited } = await db.rpc("hit_rate_limit", { _key: `order:${ip}`, _max: 8, _window_seconds: 600 });
    if (limited) return fail("Muitas tentativas. Aguarde alguns minutos e tente de novo.");

    const { data: product } = await db.from("products").select("*").eq("slug", data.productSlug).maybeSingle();
    const stat = getProduct(data.productSlug);
    if (!product || !product.active || !stat) return fail("Produto indisponível.");
    if (product.stock < data.quantity) return fail("Estoque insuficiente para essa quantidade.");
    const colorNames = (stat.colors ?? []).map((c) => c.name);
    const color = colorNames.length ? (colorNames.includes(data.color ?? "") ? data.color! : colorNames[0]!) : stat.color;

    const s = await srv.getSettings();
    const asaas = await srv.asaasConfig(s);
    const quote = await computeQuote(data.delivery.cep, shippingSettings(s), product.slug).catch(() => null);
    if (data.delivery.method === "full" && (!quote || quote.mode === "unknown")) return fail("Não conseguimos calcular a entrega para esse CEP. Escolha retirar na loja.");
    // Retirada e entrega saem de um galpão que tenha o modelo.
    const depotsWithStock = productDepots(product.slug);
    const storeSlug = data.delivery.method === "pickup" && depotsWithStock.includes(data.delivery.storeSlug ?? "")
      ? data.delivery.storeSlug!
      : (quote?.storeSlug ?? depotsWithStock[0] ?? mainStore.slug);

    const avail = paymentAvailability({
      pixEnabled: s.pix_enabled, cardEnabled: s.card_enabled, codEnabled: s.cod_enabled, gatewayReady: asaas.ready,
      delivery: data.delivery.method, distanceKm: quote?.distanceKm ?? null, payOnDeliveryMaxKm: Number(s.pay_on_delivery_max_km), depositCents: s.deposit_cents,
    });
    const pm = data.payment.method as PaymentMethod;
    if (!avail[pm].ok) return fail(avail[pm].reason ?? "Forma de pagamento indisponível.");
    const isCod = pm === "pagar_na_entrega" || pm === "pagar_na_loja";
    if (isCod && data.payment.codMethod && !s.cod_methods.includes(data.payment.codMethod)) return fail("Forma de pagamento na entrega inválida.");

    const freight = data.delivery.method === "full" ? quote!.freightCents ?? 0 : 0;
    const subtotal = product.price_cents * data.quantity;
    const total = subtotal + freight;
    // Cartão: o total com o acréscimo do parcelamento sai da tabela do painel, nunca do navegador.
    let cardTotal = total, installments = 1;
    if (pm === "cartao") {
      installments = data.payment.installments ?? 1;
      const plan = installmentPlan(total, sanitizeRates(s.installment_rates), s.installments_max).find((i) => i.n === installments);
      if (!plan) return fail("Parcelamento indisponível. Escolha outra quantidade de parcelas.");
      cardTotal = plan.totalCents;
    }
    const deposit = isCod ? depositForDelivery(data.delivery.method, total, s.deposit_cents) : 0;
    const reserveNow = isCod && deposit === 0;
    if (reserveNow) {
      const { data: ok } = await db.rpc("adjust_stock", { _slug: product.slug, _delta: -data.quantity });
      if (!ok) return fail("Estoque insuficiente para essa quantidade.");
    }
    const status = pm === "pix" || pm === "cartao" ? "aguardando_pagamento"
      : deposit > 0 ? "aguardando_sinal"
      : pm === "pagar_na_entrega" ? "aguardando_entrega" : "aguardando_retirada";
    const t = data.tracking ?? {};
    const consent = data.meta?.consent === true;
    const orderNumber = newOrderNumber();
    const row = {
      order_number: orderNumber, public_token: newToken(), status,
      payment_method: pm, cod_method: isCod ? data.payment.codMethod ?? null : null,
      product_slug: product.slug, product_name: product.name, unit_price_cents: product.price_cents, quantity: data.quantity,
      subtotal_cents: subtotal, freight_cents: freight, freight_mode: data.delivery.method === "full" ? quote!.mode : "free", discount_cents: 0, total_cents: total,
      deposit_cents: deposit, balance_cents: isCod ? total - deposit : 0,
      color, store_slug: storeSlug, installment_count: pm === "cartao" ? installments : null,
      customer_name: data.customer.name, customer_cpf: onlyDigits(data.customer.cpf), customer_email: data.customer.email.toLowerCase(), customer_phone: data.customer.phone,
      delivery_method: data.delivery.method, cep: onlyDigits(data.delivery.cep), street: data.delivery.street, number: data.delivery.number,
      complement: data.delivery.complement ?? null, district: data.delivery.district,
      city: quote?.address.city ?? data.delivery.city ?? null, uf: quote?.address.uf ?? data.delivery.uf ?? null, distance_km: quote?.distanceKm ?? null,
      utm_source: t["utm_source"] ?? null, utm_medium: t["utm_medium"] ?? null, utm_campaign: t["utm_campaign"] ?? null,
      utm_content: t["utm_content"] ?? null, utm_term: t["utm_term"] ?? null, src: t["src"] ?? null,
      stock_reserved: reserveNow,
      // Dados para a API de Conversões da Meta: só guardados se o cliente aceitou os cookies.
      tracking_consent: consent, meta_event_id: purchaseEventId(orderNumber),
      fbp: consent ? data.meta?.fbp ?? null : null, fbc: consent ? data.meta?.fbc ?? null : null,
      client_ip: consent && ip !== "unknown" ? ip : null,
      client_user_agent: consent ? (getRequestHeader("user-agent") ?? "").slice(0, 400) || null : null,
    };
    const { data: order, error } = await db.from("orders").insert(row).select("*").single();
    if (error || !order) {
      if (reserveNow) await db.rpc("adjust_stock", { _slug: product.slug, _delta: data.quantity });
      console.error("order insert failed");
      return fail("Não foi possível registrar o pedido. Tente de novo.");
    }

    const cfg = { apiKey: asaas.apiKey!, env: asaas.env, siteUrl: asaas.siteUrl };
    const cancel = async (why: string) => {
      await db.from("orders").update({ status: "cancelado", canceled_at: new Date().toISOString(), admin_notes: why.slice(0, 500) }).eq("id", order.id);
    };
    if (pm === "pix" || deposit > 0) {
      try {
        const { createPixCharge } = await import("./asaas.server");
        const r = await createPixCharge(cfg, order);
        await db.from("orders").update({ asaas_payment_id: r.paymentId, asaas_invoice_url: r.invoiceUrl, pix_copy_paste: r.pixCopyPaste }).eq("id", order.id);
      } catch (e) {
        await cancel(`Falha ao criar Pix no Asaas: ${(e as Error).message}`);
        return fail("Não conseguimos gerar o Pix agora. Tente de novo em instantes ou escolha outra forma de pagamento.");
      }
      return { ok: true, orderNumber: order.order_number, token: order.public_token, next: "pix" };
    }
    if (pm === "cartao") {
      try {
        const { createCardCharge } = await import("./asaas.server");
        const r = await createCardCharge(cfg, order, installments, cardTotal, orderLink(asaas.siteUrl, order.order_number, order.public_token));
        await db.from("orders").update({ asaas_payment_id: r.paymentId, asaas_invoice_url: r.invoiceUrl }).eq("id", order.id);
        return { ok: true, orderNumber: order.order_number, token: order.public_token, next: "redirect", redirectUrl: r.invoiceUrl };
      } catch (e) {
        await cancel(`Falha ao criar cobrança de cartão no Asaas: ${(e as Error).message}`);
        return fail("Não conseguimos abrir o pagamento com cartão agora. Tente o Pix ou pague na entrega.");
      }
    }
    return { ok: true, orderNumber: order.order_number, token: order.public_token, next: "done" };
  });

export type PublicOrder = {
  orderNumber: string; status: string; paymentMethod: string; codMethod: string | null;
  productSlug: string; productName: string; quantity: number; unitPriceCents: number; color: string | null;
  subtotalCents: number; freightCents: number; freightMode: string | null; totalCents: number;
  depositCents: number; balanceCents: number; depositPaidAt: string | null; installmentCount: number | null;
  customerName: string; customerCpf: string; deliveryMethod: string; storeSlug: string | null;
  address: { street: string | null; number: string | null; complement: string | null; district: string | null; city: string | null; uf: string | null; cep: string | null };
  pixCopyPaste: string | null; paidAt: string | null; createdAt: string;
  /** Link da página de pagamento do Asaas (cartão aguardando pagamento). */
  invoiceUrl: string | null;
  /** O cliente ainda pode trocar para pagar na entrega/retirada. */
  canSwitchToCod: boolean;
  /** Mesmo event_id do Purchase enviado pelo servidor (a Meta remove a duplicata). */
  metaEventId: string | null; trackingConsent: boolean;
};

type OrderRowLite = Awaited<ReturnType<typeof loadOrder>>;
async function loadOrder(orderNumber: string, token: string) {
  const { db } = await import("./store.server");
  const { data: o } = await db.from("orders").select("*").eq("order_number", orderNumber).maybeSingle();
  return o && timingSafeEqualStr(o.public_token, token) ? o : null;
}

/** Regras para trocar um pedido de Pix/cartão (ainda não pago) para pagar na entrega/retirada. */
function codSwitch(o: NonNullable<OrderRowLite>, s: { cod_enabled: boolean; pay_on_delivery_max_km: unknown; deposit_cents: number }, gatewayReady: boolean) {
  if (o.status !== "aguardando_pagamento" || (o.payment_method !== "pix" && o.payment_method !== "cartao")) return { ok: false as const, reason: "Este pedido não pode mais mudar a forma de pagamento." };
  const method: PaymentMethod = o.delivery_method === "pickup" ? "pagar_na_loja" : "pagar_na_entrega";
  const avail = paymentAvailability({
    pixEnabled: true, cardEnabled: true, codEnabled: s.cod_enabled, gatewayReady,
    delivery: o.delivery_method === "pickup" ? "pickup" : "full", distanceKm: o.distance_km, payOnDeliveryMaxKm: Number(s.pay_on_delivery_max_km), depositCents: s.deposit_cents,
  })[method];
  return avail.ok ? { ok: true as const, method } : { ok: false as const, reason: avail.reason ?? "Indisponível" };
}

export const getOrderPublic = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().max(20), token: z.string().max(64) }).parse(d))
  .handler(async ({ data }): Promise<PublicOrder | null> => {
    const o = await loadOrder(data.orderNumber, data.token);
    if (!o) return null;
    const { getSettings } = await import("./store.server");
    const s = await getSettings();
    const awaitingCard = o.status === "aguardando_pagamento" && o.payment_method === "cartao";
    return {
      orderNumber: o.order_number, status: o.status, paymentMethod: o.payment_method, codMethod: o.cod_method,
      productSlug: o.product_slug, productName: o.product_name, quantity: o.quantity, unitPriceCents: o.unit_price_cents, color: o.color,
      subtotalCents: o.subtotal_cents, freightCents: o.freight_cents, freightMode: o.freight_mode, totalCents: o.total_cents,
      depositCents: o.deposit_cents, balanceCents: o.balance_cents, depositPaidAt: o.deposit_paid_at, installmentCount: o.installment_count,
      customerName: o.customer_name.split(" ")[0] ?? "", customerCpf: maskCpfPublic(o.customer_cpf), deliveryMethod: o.delivery_method, storeSlug: o.store_slug,
      address: { street: o.street, number: o.number, complement: o.complement, district: o.district, city: o.city, uf: o.uf, cep: o.cep },
      pixCopyPaste: (AWAITING_PIX as string[]).includes(o.status) ? o.pix_copy_paste : null, paidAt: o.paid_at, createdAt: o.created_at,
      invoiceUrl: awaitingCard ? o.asaas_invoice_url : null,
      canSwitchToCod: codSwitch(o, s, true).ok,
      metaEventId: o.meta_event_id, trackingConsent: o.tracking_consent,
    };
  });

/**
 * O cliente desistiu do Pix/cartão e quer pagar na entrega (ou na retirada).
 * Cancela a cobrança no Asaas (se já foi paga, o Asaas recusa e nada muda) e:
 * - com sinal: gera o Pix do sinal e o pedido passa a "aguardando_sinal";
 * - sem sinal: reserva a moto e o pedido passa a aguardar a entrega/retirada.
 */
export const switchToPayOnDelivery = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().max(20), token: z.string().max(64), codMethod: z.string().max(40).optional() }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const o = await loadOrder(data.orderNumber, data.token);
    if (!o) return { ok: false, error: "Pedido não encontrado." };
    const srv = await import("./store.server");
    const asaas = await import("./asaas.server");
    const s = await srv.getSettings();
    const a = await srv.asaasConfig(s);
    const sw = codSwitch(o, s, a.ready);
    if (!sw.ok) return { ok: false, error: sw.reason };
    const codMethod = data.codMethod && s.cod_methods.includes(data.codMethod) ? data.codMethod : s.cod_methods[0] ?? null;
    const cfg = { apiKey: a.apiKey ?? "", env: a.env, siteUrl: a.siteUrl };
    if (o.asaas_payment_id) {
      try { await asaas.deleteCharge(cfg, o.asaas_payment_id); }
      catch { return { ok: false, error: "Não conseguimos trocar agora. Se você já pagou, aguarde a confirmação; se não, fale com a loja." }; }
    }
    const deposit = depositForDelivery(o.delivery_method, o.total_cents, s.deposit_cents);
    const base = {
      payment_method: sw.method, cod_method: codMethod, deposit_cents: deposit, balance_cents: o.total_cents - deposit,
      pix_copy_paste: null as string | null, asaas_payment_id: null as string | null, asaas_invoice_url: null as string | null, installment_count: null,
      admin_notes: [o.admin_notes, `Cliente trocou ${o.payment_method === "pix" ? "o Pix" : "o cartão"} por pagar ${sw.method === "pagar_na_loja" ? "na retirada" : "na entrega"}.`].filter(Boolean).join("\n"),
    };
    if (deposit > 0) {
      let pix: Awaited<ReturnType<typeof asaas.createPixCharge>>;
      try { pix = await asaas.createPixCharge(cfg, { ...o, ...base }); }
      catch { return { ok: false, error: "Não conseguimos gerar o Pix do sinal agora. Tente de novo em instantes." }; }
      const { data: up } = await srv.db.from("orders").update({ ...base, status: "aguardando_sinal", asaas_payment_id: pix.paymentId, asaas_invoice_url: pix.invoiceUrl, pix_copy_paste: pix.pixCopyPaste })
        .eq("id", o.id).eq("status", "aguardando_pagamento").select("id").maybeSingle();
      if (!up) { await asaas.deleteCharge(cfg, pix.paymentId).catch(() => {}); return { ok: false, error: "O pedido mudou enquanto trocávamos. Atualize a página." }; }
      return { ok: true };
    }
    const { data: reserved } = await srv.db.rpc("adjust_stock", { _slug: o.product_slug, _delta: -o.quantity });
    if (!reserved) return { ok: false, error: "Esta moto acabou de sair do estoque. Fale com a loja." };
    const { data: up } = await srv.db.from("orders").update({ ...base, status: o.delivery_method === "pickup" ? "aguardando_retirada" : "aguardando_entrega", stock_reserved: true })
      .eq("id", o.id).eq("status", "aguardando_pagamento").select("id").maybeSingle();
    if (!up) { await srv.db.rpc("adjust_stock", { _slug: o.product_slug, _delta: o.quantity }); return { ok: false, error: "O pedido mudou enquanto trocávamos. Atualize a página." }; }
    return { ok: true };
  });

export const adminExists = createServerFn({ method: "GET" }).handler(async () => {
  const { db } = await import("./store.server");
  const { count } = await db.from("user_roles").select("id", { count: "exact", head: true }).eq("role", "admin");
  return { exists: (count ?? 0) > 0 };
});

export const bootstrapAdmin = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ email: z.string().trim().email().max(255), password: z.string().min(8).max(72) }).parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("./store.server");
    const { count } = await db.from("user_roles").select("id", { count: "exact", head: true }).eq("role", "admin");
    if ((count ?? 0) > 0) return { ok: false as const, error: "Já existe um administrador. Entre com e-mail e senha." };
    const { data: u, error } = await db.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true });
    if (error || !u.user) return { ok: false as const, error: "Não foi possível criar o administrador. Tente outra senha mais forte." };
    const { error: rErr } = await db.from("user_roles").insert({ user_id: u.user.id, role: "admin" });
    if (rErr) { await db.auth.admin.deleteUser(u.user.id); return { ok: false as const, error: "Não foi possível criar o administrador." }; }
    return { ok: true as const };
  });

// ---------- Vendas reais para o aviso "Cliente de tal cidade comprou" ----------

let salesCache: { at: number; data: import("./sales").PublicSale[] } | null = null;

/** Vendas confirmadas dos últimos 60 dias (pedidos pagos do site + vendas da loja). Sem nome de cliente. */
export const getRecentSales = createServerFn({ method: "GET" }).handler(async () => {
  if (salesCache && Date.now() - salesCache.at < 20_000) return salesCache.data;
  const { db } = await import("./store.server");
  const { buildPublicSales, CONFIRMED_STATUSES } = await import("./sales");
  const { getStore } = await import("@/config/store");
  const since = new Date(Date.now() - 60 * 86400_000).toISOString();
  const [o, s] = await Promise.all([
    db.from("orders").select("id, product_slug, status, stock_reserved, city, uf, delivery_method, store_slug, paid_at, deposit_paid_at, delivered_at, created_at")
      .in("status", [...CONFIRMED_STATUSES]).eq("stock_reserved", true).gte("created_at", since).order("created_at", { ascending: false }).limit(40),
    db.from("store_sales").select("id, product_slug, city, uf, sold_at").gte("sold_at", since).order("sold_at", { ascending: false }).limit(40),
  ]);
  const data = buildPublicSales(o.data ?? [], s.data ?? [], (slug) => { const st = getStore(slug); return st ? { city: st.city, uf: st.uf } : null; });
  salesCache = { at: Date.now(), data };
  return data;
});
