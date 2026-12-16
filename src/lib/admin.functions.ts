import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { OrderStatus } from "./order-rules";
import type { PaidAlert } from "./paid-alerts";
import { guardChange, parseEmailList, passwordProblem, pickRole, type PanelRole, type PanelUser } from "./users";

/** Painel: qualquer usuário com nível (administrador ou vendedor). O nível vai em `context.role`. */
const requireStaff = createMiddleware({ type: "function" }).middleware([requireSupabaseAuth]).server(async ({ next, context }) => {
  const has = async (r: PanelRole) => (await context.supabase.rpc("has_role", { _user_id: context.userId, _role: r })).data === true;
  const role: PanelRole | null = (await has("admin")) ? "admin" : (await has("vendedor")) ? "vendedor" : null;
  if (!role) throw new Error("Acesso negado.");
  return next({ context: { role } });
});
/** Só administrador: produtos, preços, configurações, credenciais e usuários. */
const requireAdmin = createMiddleware({ type: "function" }).middleware([requireStaff]).server(async ({ next, context }) => {
  if (context.role !== "admin") throw new Error("Acesso negado.");
  return next();
});
// As funções de vendedor usam o cliente de serviço depois da conferência de nível acima
// (as regras do banco só liberam administradores).
const serviceDb = async () => (await import("./store.server")).db;
const actorEmail = (claims: unknown) => String((claims as { email?: unknown } | null)?.email ?? "").trim() || "usuário do painel";

export const whoAmI = createServerFn({ method: "GET" }).middleware([requireStaff]).handler(async ({ context }) => {
  // Lê do cadastro (e não do token) para o nome novo aparecer logo depois de um administrador editar.
  const db = await serviceDb();
  const { data } = await db.auth.admin.getUserById(context.userId);
  const meta = data.user?.user_metadata as { name?: unknown } | undefined;
  return { userId: context.userId, role: context.role, email: data.user?.email ?? actorEmail(context.claims), name: typeof meta?.name === "string" ? meta.name : "" };
});

const DASH_COLS = "order_number, customer_name, customer_phone, product_name, quantity, total_cents, deposit_cents, balance_cents, status, payment_method, delivery_method, city, uf, created_at, paid_at, deposit_paid_at, delivered_at";

export const adminDashboard = createServerFn({ method: "GET" }).middleware([requireStaff]).handler(async () => {
  const db = await serviceDb();
  const { groupOf, soldAt, summarize } = await import("./dashboard");
  const now = new Date();
  const since = new Date(now.getTime() - 30 * 86400_000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 86400_000).toISOString();
  const [recent, open, low, unmatched, unfinished] = await Promise.all([
    db.from("orders").select(DASH_COLS).or(`created_at.gte.${since},paid_at.gte.${since},deposit_paid_at.gte.${since}`).order("created_at", { ascending: false }).limit(500),
    db.from("orders").select(DASH_COLS).in("status", ["aguardando_sinal", "aguardando_pagamento", "aguardando_entrega", "aguardando_retirada", "pago"]).is("delivered_at", null).order("created_at", { ascending: false }).limit(200),
    db.from("products").select("slug, name, stock").eq("active", true).lte("stock", 1).order("stock").order("name").limit(30),
    db.from("webhook_events").select("id", { count: "exact", head: true }).eq("result", "sem_correspondencia").gte("created_at", weekAgo),
    // Deixaram contato, não fizeram o pedido e ninguém chamou ainda: os mais perto de comprar primeiro.
    db.from("visitors").select("id, name, phone, email, product_slug, color, delivery_method, payment_method, funnel, last_seen_at")
      .eq("is_staff", false).eq("automated", false).is("order_number", null).is("contacted_at", null).or("phone.not.is.null,email.not.is.null")
      .gte("last_seen_at", weekAgo).order("funnel", { ascending: false }).order("last_seen_at", { ascending: false }).limit(20),
  ]);
  if (recent.error || open.error) throw new Error("Erro ao carregar o resumo.");
  const byNumber = new Map([...(recent.data ?? []), ...(open.data ?? [])].map((o) => [o.order_number, o]));
  const all = [...byNumber.values()];
  const openRows = open.data ?? [];
  const since0 = (o: (typeof openRows)[number]) => soldAt(o) ?? o.created_at;
  return {
    now: now.toISOString(),
    summary: summarize(all, now),
    toDeliver: openRows.filter((o) => groupOf(o.status, o.delivered_at) === "a_entregar").sort((x, y) => since0(x).localeCompare(since0(y))).slice(0, 20),
    awaitingPay: openRows.filter((o) => groupOf(o.status, o.delivered_at) === "a_pagar").slice(0, 10),
    lowStock: low.data ?? [],
    unmatched: unmatched.count ?? 0,
    unfinished: unfinished.data ?? [],
    latest: (recent.data ?? []).slice(0, 8),
  };
});

export const adminListOrders = createServerFn({ method: "POST" }).middleware([requireStaff])
  .inputValidator((d: unknown) => z.object({ status: z.string().max(40).optional(), method: z.string().max(40).optional(), q: z.string().max(100).optional() }).parse(d))
  .handler(async ({ data }) => {
    const db = await serviceDb();
    let q = db.from("orders").select(DASH_COLS).order("created_at", { ascending: false }).limit(300);
    if (data.status) q = q.eq("status", data.status);
    if (data.method) q = q.eq("payment_method", data.method);
    if (data.q) { const s = data.q.replace(/[%,()]/g, ""); q = q.or(`order_number.ilike.%${s}%,customer_name.ilike.%${s}%,customer_email.ilike.%${s}%,customer_phone.ilike.%${s}%`); }
    const { data: rows, error } = await q;
    if (error) throw new Error("Erro ao listar pedidos.");
    return rows ?? [];
  });

export const adminGetOrder = createServerFn({ method: "POST" }).middleware([requireStaff])
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().max(20) }).parse(d))
  .handler(async ({ data }) => {
    const db = await serviceDb();
    const { data: o } = await db.from("orders").select("*").eq("order_number", data.orderNumber).maybeSingle();
    if (!o) return null;
    const { data: events } = await db.from("webhook_events").select("created_at, result").eq("order_number", o.order_number).order("created_at");
    return { order: o, events: events ?? [] };
  });

const MANUAL_LABEL = { pago: "pago", entregue: "entregue", cancelado: "cancelado" } as const;
export const adminSetStatus = createServerFn({ method: "POST" }).middleware([requireStaff])
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().max(20), status: z.enum(["pago", "entregue", "cancelado"]), note: z.string().max(500).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, applyStatus } = await import("./store.server");
    const { data: o } = await db.from("orders").select("*").eq("order_number", data.orderNumber).maybeSingle();
    if (!o) return { ok: false, error: "Pedido não encontrado." };
    // Fica registrado quem mexeu no pedido pelo painel.
    const when = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    const line = `[${when}] ${actorEmail(context.claims)} marcou como ${MANUAL_LABEL[data.status]} no painel.`;
    const extra = { admin_notes: [o.admin_notes, line].filter(Boolean).join("\n").slice(-4000) };
    const r = await applyStatus(o, data.status as OrderStatus, extra);
    return r.applied ? { ok: true } : { ok: false, error: "Essa mudança de status não é permitida para este pedido." };
  });

export const adminSaveNotes = createServerFn({ method: "POST" }).middleware([requireStaff])
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().max(20), notes: z.string().max(4000) }).parse(d))
  .handler(async ({ data }) => {
    const db = await serviceDb();
    const { error } = await db.from("orders").update({ admin_notes: data.notes }).eq("order_number", data.orderNumber);
    return { ok: !error };
  });

export const adminListProducts = createServerFn({ method: "GET" }).middleware([requireStaff]).handler(async () => {
  const db = await serviceDb();
  const { data } = await db.from("products").select("slug, name, price_cents, stock, active").order("price_cents");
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
    clarity_id: z.string().trim().regex(/^[a-z0-9]{0,20}$/i, "O ID do Clarity tem só letras e números"),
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

export const adminListStoreSales = createServerFn({ method: "GET" }).middleware([requireStaff]).handler(async () => {
  const db = await serviceDb();
  const { data } = await db.from("store_sales").select("id, product_slug, quantity, city, uf, store_slug, sold_at").order("sold_at", { ascending: false }).limit(100);
  return data ?? [];
});

export const adminAddStoreSale = createServerFn({ method: "POST" }).middleware([requireStaff])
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
    const { error } = await db.from("store_sales").insert({
      product_slug: data.slug, quantity: data.quantity, store_slug: data.storeSlug, city: data.city, uf: data.uf.toUpperCase(), sold_at: soldAt, created_by: context.userId,
    });
    if (error) { await db.rpc("adjust_stock", { _slug: data.slug, _delta: data.quantity }); return { ok: false as const, error: "Não foi possível lançar a venda." }; }
    return { ok: true as const };
  });

export const adminDeleteStoreSale = createServerFn({ method: "POST" }).middleware([requireStaff])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await serviceDb();
    const { data: row } = await db.from("store_sales").delete().eq("id", data.id).select("product_slug, quantity").maybeSingle();
    if (!row) return { ok: false as const, error: "Venda não encontrada." };
    await db.rpc("adjust_stock", { _slug: row.product_slug, _delta: row.quantity });
    return { ok: true as const };
  });

// ---------- Alerta de pagamento no painel (sinal do pague na entrega ou venda paga) ----------

/** Pagamentos confirmados depois de `since`. Sem `since`, só devolve a hora do servidor para começar a contar. */
export const adminPaidAlerts = createServerFn({ method: "POST" }).middleware([requireStaff])
  .inputValidator((d: unknown) => z.object({ since: z.string().max(40).nullable() }).parse(d))
  .handler(async ({ data }) => {
    const db = await serviceDb();
    const now = new Date().toISOString();
    const since = data.since && !Number.isNaN(Date.parse(data.since)) ? new Date(data.since).toISOString() : null;
    if (!since) return { now, alerts: [] as PaidAlert[] };
    const cols = "order_number, customer_name, customer_phone, product_name, quantity, city, uf, delivery_method, payment_method, deposit_cents, balance_cents, total_cents, installment_count, paid_at, deposit_paid_at";
    const [dep, paid] = await Promise.all([
      db.from("orders").select(cols).gt("deposit_paid_at", since).order("deposit_paid_at").limit(20),
      db.from("orders").select(cols).gt("paid_at", since).order("paid_at").limit(20),
    ]);
    const { buildPaidAlerts } = await import("./paid-alerts");
    return { now, alerts: buildPaidAlerts([...(dep.data ?? []), ...(paid.data ?? [])], since) };
  });

// ---------- Usuários do painel (só administrador) ----------

async function listPanelUsers(): Promise<PanelUser[]> {
  const db = await serviceDb();
  const [{ data: roles }, { data: page }] = await Promise.all([
    db.from("user_roles").select("user_id, role"),
    db.auth.admin.listUsers({ page: 1, perPage: 500 }),
  ]);
  const byUser = new Map<string, string[]>();
  for (const r of roles ?? []) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), String(r.role)]);
  const out: PanelUser[] = [];
  for (const u of page?.users ?? []) {
    const role = pickRole(byUser.get(u.id) ?? []);
    if (!role) continue;
    const name = typeof u.user_metadata?.["name"] === "string" ? (u.user_metadata["name"] as string) : "";
    out.push({ id: u.id, email: u.email ?? "", name, role, createdAt: u.created_at ?? null, lastSignInAt: u.last_sign_in_at ?? null });
  }
  return out.sort((a, b) => (a.role === b.role ? (a.name || a.email).localeCompare(b.name || b.email, "pt-BR") : a.role === "admin" ? -1 : 1));
}

export const adminListUsers = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async ({ context }) => ({ me: context.userId, users: await listPanelUsers() }));

const roleInput = z.enum(["admin", "vendedor"]);
const nameInput = z.string().trim().min(2, "Informe o nome").max(80);

export const adminCreateUser = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ name: nameInput, email: z.string().trim().toLowerCase().email().max(255), role: roleInput, password: z.string().max(72) }).parse(d))
  .handler(async ({ data }) => {
    const bad = passwordProblem(data.password);
    if (bad) return { ok: false as const, error: bad };
    const db = await serviceDb();
    const { data: u, error } = await db.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true, user_metadata: { name: data.name } });
    if (error || !u.user) {
      if (!/already|registered|exists/i.test(error?.message ?? "")) return { ok: false as const, error: "Não foi possível criar o usuário. Tente uma senha mais forte." };
      // E-mail já tem login. Se a pessoa já está no painel, avisa; se o login ficou sem nível (acesso removido antes), reativa.
      const { data: page } = await db.auth.admin.listUsers({ page: 1, perPage: 500 });
      const old = page?.users.find((x) => (x.email ?? "").toLowerCase() === data.email);
      const { data: has } = old ? await db.from("user_roles").select("id").eq("user_id", old.id).limit(1) : { data: null };
      if (!old || (has ?? []).length > 0) return { ok: false as const, error: "Já existe um usuário com este e-mail." };
      const { error: upErr } = await db.auth.admin.updateUserById(old.id, { password: data.password, user_metadata: { name: data.name } });
      if (upErr) return { ok: false as const, error: "Não foi possível reativar este e-mail. Tente uma senha mais forte." };
      const { error: roleErr } = await db.from("user_roles").insert({ user_id: old.id, role: data.role });
      return roleErr ? { ok: false as const, error: "Não foi possível criar o usuário." } : { ok: true as const };
    }
    const { error: rErr } = await db.from("user_roles").insert({ user_id: u.user.id, role: data.role });
    if (rErr) { await db.auth.admin.deleteUser(u.user.id); return { ok: false as const, error: "Não foi possível criar o usuário." }; }
    return { ok: true as const };
  });

export const adminUpdateUser = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid(), name: nameInput, role: roleInput }).parse(d))
  .handler(async ({ data, context }) => {
    const block = guardChange(await listPanelUsers(), context.userId, data.userId, data.role);
    if (block) return { ok: false as const, error: block };
    const db = await serviceDb();
    const { error } = await db.auth.admin.updateUserById(data.userId, { user_metadata: { name: data.name } });
    if (error) return { ok: false as const, error: "Não foi possível salvar." };
    // Grava o nível novo antes de apagar o antigo: o usuário nunca fica sem nível no meio do caminho.
    const { error: upErr } = await db.from("user_roles").upsert({ user_id: data.userId, role: data.role }, { onConflict: "user_id,role", ignoreDuplicates: true });
    if (upErr) return { ok: false as const, error: "Não foi possível mudar o nível de acesso." };
    await db.from("user_roles").delete().eq("user_id", data.userId).neq("role", data.role);
    return { ok: true as const };
  });

export const adminSetUserPassword = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid(), password: z.string().max(72) }).parse(d))
  .handler(async ({ data }) => {
    const bad = passwordProblem(data.password);
    if (bad) return { ok: false as const, error: bad };
    if (!(await listPanelUsers()).some((u) => u.id === data.userId)) return { ok: false as const, error: "Usuário não encontrado." };
    const db = await serviceDb();
    const { error } = await db.auth.admin.updateUserById(data.userId, { password: data.password });
    return error ? { ok: false as const, error: "Não foi possível trocar a senha. Tente uma senha mais forte." } : { ok: true as const };
  });

export const adminRemoveUser = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const block = guardChange(await listPanelUsers(), context.userId, data.userId, null);
    if (block) return { ok: false as const, error: block };
    const db = await serviceDb();
    // Primeiro tira o nível (o acesso cai na hora), depois apaga o login.
    const { error } = await db.from("user_roles").delete().eq("user_id", data.userId);
    if (error) return { ok: false as const, error: "Não foi possível remover o acesso." };
    await db.auth.admin.deleteUser(data.userId);
    return { ok: true as const };
  });

// ---------- Aviso de venda por e-mail ----------

const SALE_ALERT_KEY = "sale_alert_emails";
export const getSaleAlertConfig = createServerFn({ method: "GET" }).middleware([requireAdmin]).handler(async () => {
  const srv = await import("./store.server");
  const { SALE_EMAIL_READY } = await import("./sale-email.server");
  return { emails: (await srv.getSecret(SALE_ALERT_KEY)) ?? "", ready: SALE_EMAIL_READY };
});

export const saveSaleAlertEmails = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ emails: z.string().max(600) }).parse(d))
  .handler(async ({ data }) => {
    const { emails, invalid } = parseEmailList(data.emails);
    if (invalid.length) return { ok: false as const, error: `E-mail inválido: ${invalid[0]}` };
    if (emails.length > 5) return { ok: false as const, error: "Use no máximo 5 e-mails." };
    const srv = await import("./store.server");
    await srv.setSecret(SALE_ALERT_KEY, emails.join(", "));
    return { ok: true as const, emails: emails.join(", ") };
  });

/** Manda um aviso de exemplo para os e-mails cadastrados, para conferir se chega. */
export const sendSaleAlertTest = createServerFn({ method: "POST" }).middleware([requireAdmin]).handler(async () => {
  const srv = await import("./store.server");
  const { emails } = parseEmailList((await srv.getSecret(SALE_ALERT_KEY)) ?? "");
  if (!emails.length) return { ok: false as const, error: "Cadastre um e-mail primeiro." };
  const { sendSaleAlertEmail } = await import("./sale-email.server");
  const s = await srv.getSettings();
  const stamp = Date.now();
  const results = await Promise.all(emails.map((to) => sendSaleAlertEmail(to, {
    titulo: "Teste do aviso de venda", pedido: "LM-TESTE", produto: "1× Moto de exemplo", cliente: "Cliente de exemplo", telefone: "(62) 90000-0000", cidade: "Anápolis/GO",
    pagamento: "Este é só um teste. Nenhuma venda aconteceu.", entrega: "Retirada na loja", linkPainel: `${s.site_url.replace(/\/+$/, "")}/admin`,
  }, `aviso-venda-teste-${stamp}-${to}`)));
  const failed = results.find((r) => !r.ok);
  return failed ? { ok: false as const, error: failed.error ?? "O e-mail não saiu." } : { ok: true as const, sent: emails.length };
});

/* ---------- Leads e visitantes ---------- */

const LEAD_COLS = "id, created_at, last_seen_at, source, utm, device, city, uf, country, is_staff, interacted, automated, funnel, seconds, pageviews, name, email, phone, cep, street, number, complement, district, product_slug, color, delivery_method, payment_method, checkout_step, order_number, contacted_at, contacted_by";

export const adminLeads = createServerFn({ method: "POST" }).middleware([requireStaff])
  .inputValidator((d: unknown) => z.object({ days: z.union([z.literal(1), z.literal(7), z.literal(30)]) }).parse(d))
  .handler(async ({ data }) => {
    const db = await serviceDb();
    const { startOfDayBrasilia, summarizeVisitors } = await import("./visitor-rules");
    const now = Date.now();
    const since = data.days === 1 ? startOfDayBrasilia(now) : new Date(now - data.days * 86400_000).toISOString();
    const page = 1000, max = 20;
    const rows: Parameters<typeof summarizeVisitors>[0][number][] = [];
    for (let i = 0; i < max; i++) {
      const r = await db.from("visitors").select("source, utm, funnel, interacted, automated, is_staff, country, phone, email, last_seen_at")
        .gte("last_seen_at", since).order("last_seen_at", { ascending: false }).range(i * page, i * page + page - 1);
      if (r.error) throw new Error("Erro ao carregar os visitantes.");
      rows.push(...r.data);
      if (r.data.length < page) break;
    }
    const [toCall, recent, errors] = await Promise.all([
      db.from("visitors").select(LEAD_COLS).gte("last_seen_at", since).is("order_number", null).or("phone.not.is.null,email.not.is.null").order("last_seen_at", { ascending: false }).limit(100),
      db.from("visitors").select(LEAD_COLS).gte("last_seen_at", since).order("last_seen_at", { ascending: false }).limit(50),
      db.from("visitor_events").select("visitor_id, label").eq("type", "error").gte("created_at", since).order("created_at", { ascending: false }).limit(1000),
    ]);
    if (toCall.error || recent.error || errors.error) throw new Error("Erro ao carregar os visitantes.");
    const problems = new Map<string, Set<string>>();
    for (const e of errors.data) { const k = e.label ?? "Erro"; problems.set(k, (problems.get(k) ?? new Set()).add(e.visitor_id)); }
    return {
      now, summary: summarizeVisitors(rows, now), truncated: rows.length >= page * max,
      toCall: toCall.data, recent: recent.data,
      problems: [...problems].map(([label, who]) => ({ label, people: who.size })).sort((a, b) => b.people - a.people).slice(0, 8),
    };
  });

const visitorInput = (d: unknown) => z.object({ id: z.string().uuid() }).parse(d);

export const adminVisitorEvents = createServerFn({ method: "POST" }).middleware([requireStaff])
  .inputValidator(visitorInput)
  .handler(async ({ data }) => {
    const db = await serviceDb();
    const r = await db.from("visitor_events").select("id, created_at, type, path, label").eq("visitor_id", data.id).order("created_at", { ascending: true }).order("id", { ascending: true }).limit(300);
    if (r.error) throw new Error("Erro ao carregar a jornada.");
    return r.data;
  });

export const adminMarkContacted = createServerFn({ method: "POST" }).middleware([requireStaff])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), contacted: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await serviceDb();
    const { error } = await db.from("visitors").update({ contacted_at: data.contacted ? new Date().toISOString() : null, contacted_by: data.contacted ? actorEmail(context.claims) : null }).eq("id", data.id);
    return { ok: !error };
  });

/** Apaga o visitante e a jornada dele (pedido de exclusão de dados, ou teste). */
export const adminDeleteVisitor = createServerFn({ method: "POST" }).middleware([requireAdmin])
  .inputValidator(visitorInput)
  .handler(async ({ data }) => {
    const db = await serviceDb();
    const { error } = await db.from("visitors").delete().eq("id", data.id);
    return { ok: !error };
  });
