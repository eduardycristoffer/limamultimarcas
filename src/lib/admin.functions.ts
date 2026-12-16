import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { OrderStatus } from "./order-rules";
import type { PaidAlert } from "./paid-alerts";

const requireAdmin = createMiddleware({ type: "function" }).middleware([requireSupabaseAuth]).server(async ({ next, context }) => {
  const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!isAdmin) throw new Error("Acesso negado.");
  return next();
});

export const amIAdmin = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async () => ({ ok: true }));

export const adminDashboard = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async ({ context }) => {
  const sb = context.supabase;
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const c = async (f: (q: ReturnType<typeof base>) => ReturnType<typeof base>) => (await f(base())).count ?? 0;
  const base = () => sb.from("orders").select("id", { count: "exact", head: true });
  const [today, awaitingPay, toDeliver, paid] = await Promise.all([
    c((q) => q.gte("created_at", start.toISOString())),
    c((q) => q.in("status", ["aguardando_pagamento", "aguardando_sinal"])),
    c((q) => q.in("status", ["aguardando_entrega", "aguardando_retirada", "pago"]).is("delivered_at", null)),
    c((q) => q.eq("status", "pago")),
  ]);
  const { data: latest } = await sb.from("orders").select("order_number, customer_name, product_name, total_cents, status, payment_method, created_at").order("created_at", { ascending: false }).limit(8);
  const { count: unmatched } = await sb.from("webhook_events").select("id", { count: "exact", head: true }).eq("result", "sem_correspondencia");
  return { today, awaitingPay, toDeliver, paid, unmatched: unmatched ?? 0, latest: latest ?? [] };
});

export const adminListOrders = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ status: z.string().max(40).optional(), method: z.string().max(40).optional(), q: z.string().max(100).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    let q = context.supabase.from("orders").select("order_number, customer_name, customer_phone, product_name, quantity, total_cents, status, payment_method, delivery_method, city, uf, created_at").order("created_at", { ascending: false }).limit(200);
    if (data.status) q = q.eq("status", data.status);
    if (data.method) q = q.eq("payment_method", data.method);
    if (data.q) { const s = data.q.replace(/[%,()]/g, ""); q = q.or(`order_number.ilike.%${s}%,customer_name.ilike.%${s}%,customer_email.ilike.%${s}%,customer_phone.ilike.%${s}%`); }
    const { data: rows, error } = await q;
    if (error) throw new Error("Erro ao listar pedidos.");
    return rows ?? [];
  });

export const adminGetOrder = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().max(20) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: o } = await context.supabase.from("orders").select("*").eq("order_number", data.orderNumber).maybeSingle();
    if (!o) return null;
    const { data: events } = await context.supabase.from("webhook_events").select("created_at, result").eq("order_number", o.order_number).order("created_at");
    return { order: o, events: events ?? [] };
  });

export const adminSetStatus = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().max(20), status: z.enum(["pago", "entregue", "cancelado"]), note: z.string().max(500).optional() }).parse(d))
  .handler(async ({ data }) => {
    const { db, applyStatus } = await import("./store.server");
    const { data: o } = await db.from("orders").select("*").eq("order_number", data.orderNumber).maybeSingle();
    if (!o) return { ok: false, error: "Pedido não encontrado." };
    const extra = data.note ? { admin_notes: [o.admin_notes, data.note].filter(Boolean).join("\n") } : {};
    const r = await applyStatus(o, data.status as OrderStatus, extra);
    return r.applied ? { ok: true } : { ok: false, error: "Essa mudança de status não é permitida para este pedido." };
  });

export const adminSaveNotes = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().max(20), notes: z.string().max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("orders").update({ admin_notes: data.notes }).eq("order_number", data.orderNumber);
    return { ok: !error };
  });

export const adminListProducts = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async ({ context }) => {
  const { data } = await context.supabase.from("products").select("slug, name, price_cents, stock, active").order("price_cents");
  return data ?? [];
});

const httpsUrl = z.string().trim().max(500).refine((v) => { try { return new URL(v).protocol === "https:"; } catch { return false; } }, "Use um link https:// válido");
export const adminUpdateProduct = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({
    slug: z.string().max(60), priceReais: z.number().positive().max(1_000_000), stock: z.number().int().min(0).max(100000), active: z.boolean(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("products").update({
      price_cents: Math.round(data.priceReais * 100), stock: data.stock, active: data.active,
    }).eq("slug", data.slug);
    return error ? { ok: false, error: "Não foi possível salvar." } : { ok: true };
  });

export const adminGetSettings = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async ({ context }) => {
  const { data } = await context.supabase.from("store_settings").select("*").eq("id", 1).single();
  return data!;
});

export const adminSaveSettings = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({
    whatsapp_number: z.string().transform((v) => v.replace(/\D/g, "")).refine((v) => v === "" || (v.length >= 12 && v.length <= 13), "Use DDI+DDD+número, ex.: 5538999999999"),
    free_shipping_radius_km: z.number().min(0).max(5000), road_factor: z.number().min(1).max(3), pay_on_delivery_max_km: z.number().min(0).max(5000),
    extra_km_price_cents: z.number().int().min(0).max(100000).nullable(), delivery_estimate_text: z.string().trim().min(1).max(80),
    pix_enabled: z.boolean(), card_enabled: z.boolean(), cod_enabled: z.boolean(), cod_methods: z.array(z.string().trim().min(1).max(40)).max(10),
    site_url: z.union([httpsUrl, z.literal("")]),
    deposit_cents: z.number().int().min(0).max(10_000_000),
    installments_max: z.number().int().min(1).max(24),
    installment_rates: z.record(z.string().regex(/^\d{1,2}$/), z.number().min(0).max(100))
      .refine((r) => Object.keys(r).every((k) => Number(k) >= 1 && Number(k) <= 24), "Parcelas de 1 a 24"),
    meta_pixel_id: z.string().trim().regex(/^\d{0,20}$/, "O ID do Pixel tem só números"),
    meta_test_event_code: z.string().trim().max(40),
  }).partial().parse(d))
  .handler(async ({ data, context }) => {
    const patch = { ...data, ...(data.site_url !== undefined ? { site_url: data.site_url.replace(/\/+$/, "") } : {}), updated_at: new Date().toISOString() };
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Record<string, never>;
    const { error } = await context.supabase.from("store_settings").update(clean).eq("id", 1);
    return error ? { ok: false, error: "Não foi possível salvar." } : { ok: true };
  });

export const getAsaasStatus = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async () => {
  const srv = await import("./store.server");
  const s = await srv.getSettings();
  const key = await srv.getSecret("asaas_api_key");
  const token = await srv.ensureAsaasWebhookToken();
  return {
    hasKey: !!key, last4: key ? key.slice(-4) : null, env: s.asaas_env === "sandbox" ? "sandbox" as const : "production" as const,
    siteUrl: s.site_url, webhookUrl: srv.asaasWebhookUrl(s.site_url), webhookToken: token,
  };
});

/** Chave da API do Asaas: somente escrita, nunca volta para o navegador. */
export const saveAsaasCredentials = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ apiKey: z.string().trim().min(20).max(500).optional(), env: z.enum(["sandbox", "production"]) }).parse(d))
  .handler(async ({ data }) => {
    const srv = await import("./store.server");
    if (data.apiKey) await srv.setSecret("asaas_api_key", data.apiKey);
    const { error } = await srv.db.from("store_settings").update({ asaas_env: data.env }).eq("id", 1);
    return error ? { ok: false } : { ok: true };
  });

/** Testa a chave salva no ambiente escolhido. */
export const testAsaasConnection = createServerFn({ method: "POST" }).middleware([requireAdmin]).handler(async () => {
  const srv = await import("./store.server");
  const { testConnection } = await import("./asaas.server");
  const a = await srv.asaasConfig();
  if (!a.apiKey) return { ok: false, error: "Cole a chave da API primeiro." };
  try { await testConnection({ apiKey: a.apiKey, env: a.env, siteUrl: a.siteUrl }); return { ok: true }; }
  catch (e) { return { ok: false, error: `O Asaas recusou a chave (${(e as Error).message}). Confira se ela é do ambiente ${a.env === "sandbox" ? "de testes (sandbox)" : "de produção"}.` }; }
});

/** Pix de teste de R$ 10 cobrado do próprio dono, para conferir a cobrança e o aviso do Asaas. */
export const adminCreateTestPix = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ cpfCnpj: z.string().trim().max(20).optional() }).parse(d ?? {}))
  .handler(async ({ data }) => {
    const srv = await import("./store.server");
    const { createTestPix, TEST_REF_PREFIX } = await import("./asaas.server");
    const a = await srv.asaasConfig();
    if (!a.apiKey) return { ok: false as const, error: "Cole a chave da API primeiro." };
    const ref = `${TEST_REF_PREFIX}${Date.now().toString(36).toUpperCase()}`;
    try {
      const pix = await createTestPix({ apiKey: a.apiKey, env: a.env, siteUrl: a.siteUrl }, 1000, ref, data.cpfCnpj);
      return { ok: true as const, ref, valueCents: 1000, ...pix };
    } catch (e) {
      return { ok: false as const, error: `O Asaas não gerou o Pix: ${(e as Error).message}.` };
    }
  });

export const getMetaStatus = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async () => {
  const srv = await import("./store.server");
  const s = await srv.getSettings();
  const token = await srv.getSecret("meta_capi_token");
  return { hasToken: !!token, last4: token ? token.slice(-4) : null, pixelId: s.meta_pixel_id, testCode: s.meta_test_event_code };
});

/** Token da API de Conversões: somente escrita, nunca volta para o navegador. */
export const saveMetaToken = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ token: z.string().trim().min(20).max(600) }).parse(d))
  .handler(async ({ data }) => {
    const srv = await import("./store.server");
    await srv.setSecret("meta_capi_token", data.token);
    return { ok: true };
  });

export const adminWebhookEvents = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async ({ context }) => {
  const { data } = await context.supabase.from("webhook_events").select("id, result, order_number, created_at, payload").order("created_at", { ascending: false }).limit(30);
  return data ?? [];
});

// ---------- Vendas feitas na loja (entram no aviso de compras e baixam o estoque do site) ----------

export const adminListStoreSales = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async ({ context }) => {
  const { data } = await context.supabase.from("store_sales").select("id, product_slug, quantity, city, uf, store_slug, sold_at").order("sold_at", { ascending: false }).limit(100);
  return data ?? [];
});

export const adminAddStoreSale = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({
    slug: z.string().min(1).max(60), quantity: z.number().int().min(1).max(20),
    storeSlug: z.string().max(60).nullable(), city: z.string().trim().min(2).max(80), uf: z.string().trim().length(2),
    soldAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const day = new Date(`${data.soldAt}T12:00:00-03:00`);
    if (Number.isNaN(day.getTime()) || day.getTime() > Date.now() + 86400_000) return { ok: false as const, error: "Data inválida." };
    // Ao vivo e no mesmo dia: usa a hora de agora; dia passado: meio-dia daquele dia.
    const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
    const soldAt = data.soldAt === today ? new Date().toISOString() : day.toISOString();
    const { db } = await import("./store.server");
    // Baixa o estoque primeiro: a contagem do site sempre bate com as vendas.
    const { data: ok } = await db.rpc("adjust_stock", { _slug: data.slug, _delta: -data.quantity });
    if (!ok) return { ok: false as const, error: "O estoque do site dessa moto é menor que a quantidade. Ajuste o estoque em Produtos antes." };
    const { error } = await context.supabase.from("store_sales").insert({
      product_slug: data.slug, quantity: data.quantity, store_slug: data.storeSlug, city: data.city, uf: data.uf.toUpperCase(), sold_at: soldAt, created_by: context.userId,
    });
    if (error) { await db.rpc("adjust_stock", { _slug: data.slug, _delta: data.quantity }); return { ok: false as const, error: "Não foi possível lançar a venda." }; }
    return { ok: true as const };
  });

export const adminDeleteStoreSale = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase.from("store_sales").delete().eq("id", data.id).select("product_slug, quantity").maybeSingle();
    if (!row) return { ok: false as const, error: "Venda não encontrada." };
    const { db } = await import("./store.server");
    await db.rpc("adjust_stock", { _slug: row.product_slug, _delta: row.quantity });
    return { ok: true as const };
  });

// ---------- Alerta de pagamento no painel (sinal do pague na entrega ou venda paga) ----------

/** Pagamentos confirmados depois de `since`. Sem `since`, só devolve a hora do servidor para começar a contar. */
export const adminPaidAlerts = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ since: z.string().max(40).nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    const now = new Date().toISOString();
    const since = data.since && !Number.isNaN(Date.parse(data.since)) ? new Date(data.since).toISOString() : null;
    if (!since) return { now, alerts: [] as PaidAlert[] };
    const cols = "order_number, customer_name, customer_phone, product_name, quantity, city, uf, delivery_method, payment_method, deposit_cents, balance_cents, total_cents, installment_count, paid_at, deposit_paid_at";
    const [dep, paid] = await Promise.all([
      context.supabase.from("orders").select(cols).gt("deposit_paid_at", since).order("deposit_paid_at").limit(20),
      context.supabase.from("orders").select(cols).gt("paid_at", since).order("paid_at").limit(20),
    ]);
    const { buildPaidAlerts } = await import("./paid-alerts");
    return { now, alerts: buildPaidAlerts([...(dep.data ?? []), ...(paid.data ?? [])], since) };
  });
