// Somente servidor. Importar apenas com `await import()` dentro de handlers.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { canTransition, newToken, resolveTarget, type OrderStatus } from "./order-rules";
import type { AsaasEnv } from "./asaas.server";
import type { Database } from "@/integrations/supabase/types";

export const db = supabaseAdmin;
export type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
export type SettingsRow = Database["public"]["Tables"]["store_settings"]["Row"];

export async function getSettings(): Promise<SettingsRow> {
  const { data, error } = await db.from("store_settings").select("*").eq("id", 1).single();
  if (error || !data) throw new Error("settings unavailable");
  return data;
}

export async function getSecret(key: string): Promise<string | null> {
  const { data } = await db.from("app_secrets").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}
export async function setSecret(key: string, value: string) {
  const { error } = await db.from("app_secrets").upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw new Error("secret save failed");
}
/** Token que o Asaas envia no cabeçalho `asaas-access-token` do webhook. Gerado uma vez e mostrado no painel. */
export async function ensureAsaasWebhookToken(): Promise<string> {
  const cur = await getSecret("asaas_webhook_token");
  if (cur) return cur;
  const t = newToken() + newToken();
  await setSecret("asaas_webhook_token", t);
  return t;
}

/** Asaas pronto quando há chave da API e o endereço público do site (para o retorno do cartão). */
export async function asaasConfig(settings?: SettingsRow) {
  const s = settings ?? (await getSettings());
  const apiKey = await getSecret("asaas_api_key");
  const env: AsaasEnv = s.asaas_env === "sandbox" ? "sandbox" : "production";
  const siteUrl = s.site_url.replace(/\/+$/, "");
  return { ready: !!(apiKey && siteUrl), apiKey, env, siteUrl };
}

export const asaasWebhookUrl = (siteUrl: string) => (siteUrl ? `${siteUrl.replace(/\/+$/, "")}/api/public/asaas-webhook` : "");

async function notifyMeta(order: OrderRow) {
  const { sendPurchase } = await import("./meta.server");
  await sendPurchase(order, {
    getSettings,
    getSecret,
    markSent: async (id) => { await db.from("orders").update({ capi_purchase_sent_at: new Date().toISOString() }).eq("id", id); },
  });
}

/** E-mail para a loja quando a venda é confirmada. Nunca derruba o webhook nem o painel. */
async function notifySale(order: OrderRow, change: { depositPaid: boolean; fullyPaid: boolean }) {
  try {
    const { buildSaleAlert, saleAlertKey, saleAlertKind } = await import("./sale-alert");
    const kind = saleAlertKind(order, change);
    if (!kind) return;
    const to = ((await getSecret("sale_alert_emails")) ?? "").split(",").map((e) => e.trim()).filter(Boolean);
    if (!to.length) return;
    const data = buildSaleAlert(order, kind, (await getSettings()).site_url);
    const { sendSaleAlertEmail } = await import("./sale-email.server");
    const sent = await Promise.all(to.map((email) => sendSaleAlertEmail(email, data, `${saleAlertKey(order.order_number, kind)}-${email}`)));
    const failed = sent.find((r) => !r.ok);
    if (failed) console.error(`[aviso-venda] ${order.order_number}: ${failed.error ?? "falhou"}`);
  } catch (e) {
    console.error(`[aviso-venda] ${order.order_number}: ${(e as Error).message}`);
  }
}

/**
 * Aplica uma mudança de status respeitando transições, estoque e sinal. Idempotente.
 * "pago" num pedido com sinal vira "aguardando_entrega"/"aguardando_retirada" (o restante é pago na entrega).
 */
export async function applyStatus(order: OrderRow, requested: OrderStatus, extra: Partial<OrderRow> = {}): Promise<{ applied: boolean; order: OrderRow }> {
  const from = order.status as OrderStatus;
  const to = resolveTarget(order, requested);
  if (!canTransition(from, to)) return { applied: false, order };
  const patch: Partial<OrderRow> = { ...extra, status: to };
  const notes: string[] = [];
  const depositPaid = from === "aguardando_sinal" && (to === "aguardando_entrega" || to === "aguardando_retirada");
  const fullyPaid = to === "pago";
  if (depositPaid) patch.deposit_paid_at = new Date().toISOString();
  if (fullyPaid) patch.paid_at = new Date().toISOString();
  if ((depositPaid || fullyPaid) && !order.stock_reserved) {
    const { data: ok } = await db.rpc("adjust_stock", { _slug: order.product_slug, _delta: -order.quantity });
    if (ok) patch.stock_reserved = true; else notes.push("Pago sem estoque disponível para baixa — conferir.");
  }
  if ((to === "cancelado" || to === "estornado") && order.stock_reserved) {
    await db.rpc("adjust_stock", { _slug: order.product_slug, _delta: order.quantity });
    patch.stock_reserved = false;
  }
  if (to === "cancelado") patch.canceled_at = new Date().toISOString();
  if (to === "entregue") patch.delivered_at = new Date().toISOString();
  if (notes.length) patch.admin_notes = [order.admin_notes, ...notes].filter(Boolean).join("\n");
  // Condição otimista no status atual evita corrida entre webhook e admin.
  const { data, error } = await db.from("orders").update(patch).eq("id", order.id).eq("status", from).select("*").maybeSingle();
  if (error || !data) return { applied: false, order };
  if (depositPaid || fullyPaid) {
    await notifySale(data, { depositPaid, fullyPaid });
    await notifyMeta(data);
  }
  return { applied: true, order: data };
}
