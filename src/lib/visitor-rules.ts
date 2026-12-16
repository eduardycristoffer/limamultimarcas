// Rastreio próprio da loja: quem entrou, o que fez e o que preencheu. Regras puras, testadas em src/test.
import { z } from "zod";

/** Até onde a pessoa chegou (o índice vai em `visitors.funnel` e só sobe). De 4 em diante, só pelo checkout. */
export const FUNNEL = ["Entrou no site", "Viu uma moto", "Tocou em comprar", "Abriu o checkout", "Preencheu o contato", "Escolheu o pagamento", "Fez o pedido"] as const;
export const EVENT_TYPES = ["page", "click", "scroll", "step", "field", "choice", "error", "order", "whatsapp", "human", "leave"] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const CHECKOUT_STEPS = ["Identificação", "Entrega", "Pagamento"] as const;

/** Só números, sem o 55 do país, no máximo DDD + 9 dígitos. */
export const phoneDigits = (v: string) => {
  const d = v.replace(/\D/g, "");
  return (d.length > 11 && d.startsWith("55") ? d.slice(2) : d).slice(0, 11);
};
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

const text = (max: number) => z.string().max(1000).transform((v) => v.trim().slice(0, max));
export const leadSchema = z.object({
  name: text(100), email: text(255), phone: z.string().max(40), cep: z.string().max(20),
  street: text(150), number: text(20), complement: text(80), district: text(100), city: text(100), uf: text(2),
  product_slug: text(60), color: text(40), delivery_method: z.enum(["full", "pickup"]),
  payment_method: z.enum(["pix", "cartao", "pagar_na_entrega", "pagar_na_loja"]),
  checkout_step: z.number().int().min(0).max(2), order_number: text(20),
}).partial();
export type Lead = z.input<typeof leadSchema>;

export const batchSchema = z.object({
  v: z.string().uuid(),
  first: z.object({ referrer: text(300), landing: text(200), device: z.enum(["celular", "computador"]), utm: z.record(z.string().max(40), z.string().max(200)) }).partial().optional(),
  staff: z.boolean().optional(),
  /** Toque, clique, tecla ou rolagem feitos por uma mão de verdade. */
  touched: z.boolean().optional(),
  /** O navegador se declara controlado por programa. */
  webdriver: z.boolean().optional(),
  seconds: z.number().int().min(0).max(600).optional(),
  geo: z.object({ city: text(100), uf: text(2) }).optional(),
  events: z.array(z.object({ t: z.enum(EVENT_TYPES), p: text(200).optional(), l: text(120).optional(), ago: z.number().min(0).max(3_600_000).optional() })).max(50).default([]),
  lead: leadSchema.optional(),
});
export type Batch = z.output<typeof batchSchema>;

/** O que gravar do que foi digitado: nada vazio, e celular ou e-mail pela metade não contam como contato. */
type ParsedLead = NonNullable<Batch["lead"]>;
export type LeadPatch = { [K in keyof ParsedLead]?: Exclude<ParsedLead[K], undefined> };
export function leadPatch(lead: ParsedLead): LeadPatch {
  const out: ParsedLead = { ...lead };
  if (out.phone !== undefined) { const d = phoneDigits(out.phone); out.phone = d.length >= 10 ? d : ""; }
  if (out.email !== undefined) { const e = out.email.toLowerCase(); out.email = isEmail(e) ? e : ""; }
  if (out.cep !== undefined) { const d = out.cep.replace(/\D/g, ""); out.cep = d.length === 8 ? d : ""; }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && v !== "")) as LeadPatch;
}

export function funnelOf(
  current: number,
  events: Batch["events"],
  v: { phone?: string | null | undefined; email?: string | null | undefined; checkout_step?: number | null | undefined; payment_method?: string | null | undefined; order_number?: string | null | undefined },
): number {
  let f = current;
  const up = (n: number) => { if (n > f) f = n; };
  for (const e of events) {
    if (e.p?.startsWith("/moto/")) up(1);
    if (e.t === "click" && /comprar/i.test(e.l ?? "")) up(2);
    if (e.p === "/checkout") up(3);
  }
  // O formulário do WhatsApp deixa contato sem passar pelo checkout: isso não conta como etapa da compra.
  if (v.checkout_step != null && (v.phone || v.email)) up(4);
  if (v.payment_method) up(5);
  if (v.order_number) up(6);
  return f;
}

/** De onde a pessoa veio, em uma palavra. */
export function sourceOf(referrer: string, utm: Record<string, string>): string {
  let host = "";
  try { host = new URL(referrer).hostname.toLowerCase(); } catch { host = ""; }
  const paid = utm["utm_source"] === "meta";
  if (host.includes("instagram")) return paid ? "Anúncio no Instagram" : "Instagram";
  if (host.includes("facebook") || host === "fb.me") return paid ? "Anúncio no Facebook" : "Facebook";
  if (paid) return "Anúncio da Meta";
  if (host.includes("google.")) return "Google";
  if (utm["utm_source"]) return utm["utm_source"].slice(0, 40);
  if (utm["fbclid"]) return "Facebook ou Instagram";
  if (!host || host.includes("l1mamultimarcas") || host.includes("limamultimarcas")) return "Direto";
  return host.replace(/^www\./, "");
}

/** Robôs e leitores de link não são clientes. "Cubot" é marca de celular. */
export const isBot = (ua: string) => !ua || /(?<!cu)bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-external|headlesschrome|lighthouse|pingdom|curl\/|wget|python-requests/i.test(ua);

export type VisitorKind = "pessoa" | "sem_toque" | "robo";
export const KIND_LABEL: Record<VisitorKind, string> = { pessoa: "Pessoa", sem_toque: "Não tocou na tela", robo: "Robô" };
/** Pessoa mexe na tela; robô se declara. Quem abriu e saiu sem tocar fica à parte, porque não dá para afirmar. */
export const visitorKind = (v: { automated: boolean; interacted: boolean }): VisitorKind =>
  v.automated ? "robo" : v.interacted ? "pessoa" : "sem_toque";

/** Texto de botão ou erro, sem e-mail nem sequência longa de números. */
export const cleanLabel = (s: string) =>
  s.replace(/\s+/g, " ").trim().replace(/[^\s@]+@[^\s@]+/g, "(e-mail)").replace(/\(?\d[\d\s().-]{7,}\d/g, "(número)").slice(0, 80);

export function followUpLink(phone: string | null, name: string | null, productName: string | null): string | null {
  if (!phone || phone.length < 10) return null;
  const first = (name ?? "").trim().split(/\s+/)[0];
  const msg = `Olá${first ? `, ${first}` : ""}! Aqui é da Lima Multimarcas. Vi que você se interessou pela ${productName ?? "nossa moto elétrica"}. Posso te ajudar?`;
  return `https://wa.me/55${phone}?text=${encodeURIComponent(msg)}`;
}

/** Meia-noite de hoje no horário de Brasília (UTC-3), em ISO. */
export function startOfDayBrasilia(now: number): string {
  const d = new Date(now - 3 * 3600_000);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() + 3 * 3600_000).toISOString();
}

/** De qual anúncio ou site veio. Os anúncios da Meta mandam o nome em `utm_content`. */
export function originLabel(source: string | null, utm: unknown): string {
  const u = (utm && typeof utm === "object" ? utm : {}) as Record<string, unknown>;
  const ad = typeof u["utm_content"] === "string" ? u["utm_content"].replace(/_/g, " ").slice(0, 40) : "";
  return u["utm_source"] === "meta" && ad ? `Anúncio “${ad}”` : source || "Direto";
}

export type SummaryRow = {
  source: string | null; utm: unknown; funnel: number; interacted: boolean; automated: boolean; is_staff: boolean;
  country: string | null; phone: string | null; email: string | null; last_seen_at: string;
};
type Origin = { name: string; visitors: number; people: number; checkout: number; contacts: number; orders: number };

/** Números do topo do painel. A equipe fica fora; robô conta só como robô. */
export function summarizeVisitors(rows: readonly SummaryRow[], now: number) {
  const out = { visitors: 0, people: 0, noTouch: 0, robots: 0, abroad: 0, online: 0, funnel: FUNNEL.map(() => 0), origins: [] as Origin[] };
  const origins = new Map<string, Origin>();
  for (const r of rows) {
    if (r.is_staff) continue;
    const kind = visitorKind(r);
    if (kind === "robo") { out.robots++; continue; }
    out.visitors++;
    if (kind === "pessoa") out.people++; else out.noTouch++;
    if (r.country && r.country !== "BR") out.abroad++;
    if (now - Date.parse(r.last_seen_at) < 2 * 60_000) out.online++;
    for (let i = 0; i <= Math.min(r.funnel, FUNNEL.length - 1); i++) out.funnel[i]!++;
    const name = originLabel(r.source, r.utm);
    const o = origins.get(name) ?? { name, visitors: 0, people: 0, checkout: 0, contacts: 0, orders: 0 };
    o.visitors++;
    if (kind === "pessoa") o.people++;
    if (r.funnel >= 3) o.checkout++;
    if (r.phone || r.email) o.contacts++;
    if (r.funnel >= 6) o.orders++;
    origins.set(name, o);
  }
  out.origins = [...origins.values()].sort((a, b) => b.visitors - a.visitors);
  return out;
}
