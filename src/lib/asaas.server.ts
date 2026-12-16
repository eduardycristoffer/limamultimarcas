// Somente servidor. Integração com a API do Asaas (https://docs.asaas.com).
// Pix: a cobrança é criada aqui e o QR Code aparece na página do pedido.
// Cartão: a cobrança é criada aqui e o cliente paga na página segura do Asaas (invoiceUrl).
import type { OrderRow } from "./store.server";

export type AsaasEnv = "sandbox" | "production";
export type AsaasConfig = { apiKey: string; env: AsaasEnv; siteUrl: string };

export const asaasBaseUrl = (env: AsaasEnv) => (env === "sandbox" ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");

export class AsaasError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

type Json = Record<string, unknown>;

async function call(cfg: AsaasConfig, path: string, init: { method?: string; body?: unknown } = {}, f: typeof fetch = fetch): Promise<Json> {
  const res = await f(`${asaasBaseUrl(cfg.env)}${path}`, {
    method: init.method ?? "GET",
    headers: { access_token: cfg.apiKey, "Content-Type": "application/json", "User-Agent": "LimaMultimarcasLoja/1.0" },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  const json = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) {
    const errs = Array.isArray(json["errors"]) ? (json["errors"] as Json[]) : [];
    const msg = errs.map((e) => String(e["description"] ?? e["code"] ?? "")).filter(Boolean).join("; ");
    throw new AsaasError(msg || `asaas http ${res.status}`, res.status);
  }
  return json;
}

/** Data de vencimento (AAAA-MM-DD) no fuso de Brasília, `days` dias à frente. */
export function dueDate(days = 1, now = new Date()) {
  const brt = new Date(now.getTime() - 3 * 3600_000 + days * 86400_000);
  return brt.toISOString().slice(0, 10);
}

const reais = (cents: number) => Math.round(cents) / 100;

/** Valor que o cliente paga agora: o sinal (pague na entrega) ou o pedido inteiro. */
export const chargeCents = (o: Pick<OrderRow, "deposit_cents" | "total_cents">) => ((o.deposit_cents ?? 0) > 0 ? o.deposit_cents : o.total_cents);

export function buildCustomerBody(o: OrderRow) {
  return {
    name: o.customer_name,
    cpfCnpj: o.customer_cpf.replace(/\D/g, ""),
    email: o.customer_email,
    mobilePhone: o.customer_phone.replace(/\D/g, ""),
    postalCode: (o.cep ?? "").replace(/\D/g, "") || undefined,
    addressNumber: o.number ?? undefined,
    externalReference: o.order_number,
    notificationDisabled: true,
  };
}

export function chargeDescription(o: OrderRow) {
  const color = o.color ? ` (${o.color})` : "";
  const base = `${o.quantity}x ${o.product_name}${color} — pedido ${o.order_number}`;
  return (o.deposit_cents ?? 0) > 0 ? `Sinal de reserva: ${base}. Restante na entrega/retirada.` : base;
}

export function buildPixBody(o: OrderRow, customerId: string) {
  return { customer: customerId, billingType: "PIX", value: reais(chargeCents(o)), dueDate: dueDate(1), description: chargeDescription(o).slice(0, 500), externalReference: o.order_number };
}

/**
 * Cartão: `totalCents` já inclui o acréscimo do parcelamento escolhido.
 * `successUrl` (opcional) traz o cliente de volta ao pedido depois de pagar.
 */
export function buildCardBody(o: OrderRow, customerId: string, installments: number, totalCents: number, successUrl?: string | null) {
  const common = {
    customer: customerId, billingType: "CREDIT_CARD", dueDate: dueDate(1), description: chargeDescription(o).slice(0, 500), externalReference: o.order_number,
    ...(successUrl ? { callback: { successUrl: successUrl.slice(0, 255), autoRedirect: true } } : {}),
  };
  return installments > 1 ? { ...common, installmentCount: installments, totalValue: reais(totalCents) } : { ...common, value: reais(totalCents) };
}

/** Procura o cliente pelo CPF; se não existir, cria. */
export async function findOrCreateCustomer(cfg: AsaasConfig, o: OrderRow, f: typeof fetch = fetch): Promise<string> {
  const cpf = o.customer_cpf.replace(/\D/g, "");
  const found = await call(cfg, `/customers?cpfCnpj=${cpf}&limit=1`, {}, f);
  const first = Array.isArray(found["data"]) ? (found["data"] as Json[])[0] : undefined;
  if (first && typeof first["id"] === "string") return first["id"];
  const created = await call(cfg, "/customers", { method: "POST", body: buildCustomerBody(o) }, f);
  if (typeof created["id"] !== "string") throw new AsaasError("cliente sem id", 500);
  return created["id"];
}

export type PixCharge = { paymentId: string; invoiceUrl: string | null; pixCopyPaste: string };

export async function createPixCharge(cfg: AsaasConfig, o: OrderRow, f: typeof fetch = fetch): Promise<PixCharge> {
  const customer = await findOrCreateCustomer(cfg, o, f);
  const pay = await call(cfg, "/payments", { method: "POST", body: buildPixBody(o, customer) }, f);
  const id = String(pay["id"] ?? "");
  if (!id) throw new AsaasError("cobrança sem id", 500);
  const qr = await call(cfg, `/payments/${encodeURIComponent(id)}/pixQrCode`, {}, f);
  const payload = typeof qr["payload"] === "string" ? qr["payload"] : "";
  if (!payload) throw new AsaasError("Pix sem código copia e cola", 500);
  return { paymentId: id, invoiceUrl: typeof pay["invoiceUrl"] === "string" ? pay["invoiceUrl"] : null, pixCopyPaste: payload };
}

export type CardCharge = { paymentId: string; invoiceUrl: string };

/**
 * O Asaas só aceita o retorno ao site (callback.successUrl) se o domínio estiver cadastrado na conta
 * (Configurações da conta → Informações → Site). Sem ele, recusa a cobrança inteira.
 */
export const isCallbackDomainError = (e: unknown) => e instanceof AsaasError && /dom[ií]nio|successUrl|callback/i.test(e.message);

export async function createCardCharge(cfg: AsaasConfig, o: OrderRow, installments: number, totalCents: number, successUrl: string, f: typeof fetch = fetch): Promise<CardCharge> {
  const customer = await findOrCreateCustomer(cfg, o, f);
  let pay: Json;
  try {
    pay = await call(cfg, "/payments", { method: "POST", body: buildCardBody(o, customer, installments, totalCents, successUrl) }, f);
  } catch (e) {
    if (!isCallbackDomainError(e)) throw e;
    // Sem o domínio cadastrado no Asaas: cobra mesmo assim, só sem a volta automática ao site.
    // O aviso (webhook) continua marcando o pedido como pago.
    console.warn("asaas: site não cadastrado na conta; cartão sem retorno automático");
    pay = await call(cfg, "/payments", { method: "POST", body: buildCardBody(o, customer, installments, totalCents, null) }, f);
  }
  const id = String(pay["id"] ?? ""), url = typeof pay["invoiceUrl"] === "string" ? pay["invoiceUrl"] : "";
  if (!id || !url) throw new AsaasError("cobrança de cartão sem link", 500);
  return { paymentId: id, invoiceUrl: url };
}

/** Cancela uma cobrança ainda não paga (ex.: o cliente trocou para pagar na entrega). */
export async function deleteCharge(cfg: AsaasConfig, paymentId: string, f: typeof fetch = fetch) {
  await call(cfg, `/payments/${encodeURIComponent(paymentId)}`, { method: "DELETE" }, f);
}

/** Testa a chave: lista 1 cliente. */
export async function testConnection(cfg: AsaasConfig, f: typeof fetch = fetch) {
  await call(cfg, "/customers?limit=1", {}, f);
}

// ---------- Pix de teste (painel → Configurações → Asaas) ----------

/** Referência das cobranças de teste: o webhook reconhece e não mexe em pedido nenhum. */
export const TEST_REF_PREFIX = "TESTE-";
export const isTestRef = (ref: string | null | undefined) => !!ref && ref.startsWith(TEST_REF_PREFIX);

export type TestPix = { paymentId: string; invoiceUrl: string | null; pixCopyPaste: string; qrImage: string | null };

/**
 * Cobra um Pix pequeno do próprio dono, pelo mesmo caminho do checkout, para conferir a cobrança e o aviso (webhook).
 * Quem paga é o CPF/CNPJ da própria conta Asaas, ou o informado no painel.
 */
export async function createTestPix(cfg: AsaasConfig, valueCents: number, ref: string, cpfCnpjIn?: string, f: typeof fetch = fetch): Promise<TestPix> {
  let cpfCnpj = (cpfCnpjIn ?? "").replace(/\D/g, "");
  let name = "Teste do site Lima";
  if (!cpfCnpj) {
    const info = await call(cfg, "/myAccount/commercialInfo/", {}, f);
    cpfCnpj = String(info["cpfCnpj"] ?? "").replace(/\D/g, "");
    const owner = String(info["companyName"] ?? info["name"] ?? "").trim();
    if (owner) name = `${owner} (teste do site)`;
  }
  if (cpfCnpj.length !== 11 && cpfCnpj.length !== 14) throw new AsaasError("informe o CPF ou CNPJ de quem vai pagar", 400);
  const found = await call(cfg, `/customers?cpfCnpj=${cpfCnpj}&limit=1`, {}, f);
  const first = Array.isArray(found["data"]) ? (found["data"] as Json[])[0] : undefined;
  let customer = first && typeof first["id"] === "string" ? first["id"] : "";
  if (!customer) {
    const created = await call(cfg, "/customers", { method: "POST", body: { name, cpfCnpj, externalReference: "lima-teste", notificationDisabled: true } }, f);
    customer = String(created["id"] ?? "");
    if (!customer) throw new AsaasError("cliente sem id", 500);
  }
  const pay = await call(cfg, "/payments", { method: "POST", body: {
    customer, billingType: "PIX", value: reais(valueCents), dueDate: dueDate(1),
    description: "Teste do site Lima Multimarcas: Pix e aviso de pagamento", externalReference: ref,
  } }, f);
  const id = String(pay["id"] ?? "");
  if (!id) throw new AsaasError("cobrança sem id", 500);
  const qr = await call(cfg, `/payments/${encodeURIComponent(id)}/pixQrCode`, {}, f);
  const payload = typeof qr["payload"] === "string" ? qr["payload"] : "";
  if (!payload) throw new AsaasError("o Asaas não gerou o QR Code. Confira se a conta tem uma chave Pix cadastrada", 500);
  const img = typeof qr["encodedImage"] === "string" && qr["encodedImage"] ? `data:image/png;base64,${qr["encodedImage"]}` : null;
  return { paymentId: id, invoiceUrl: typeof pay["invoiceUrl"] === "string" ? pay["invoiceUrl"] : null, pixCopyPaste: payload, qrImage: img };
}
