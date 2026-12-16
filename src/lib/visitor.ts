// Rastreio próprio no navegador: páginas, toques, rolagem, tempo e o que a pessoa preenche.
// Quem recusa os cookies não tem o caminho registrado; o contato digitado para comprar ou chamar a loja continua salvo.
import { getTracking } from "./checkout-store";
import { getConsent } from "./meta-pixel";
import { cleanLabel, type EventType, type Lead } from "./visitor-rules";

const URL_ = "/api/public/t";
const ID = "lima:vid";
type Ev = { t: EventType; p: string; l?: string; at: number };
let queue: Ev[] = [];
let pending: Record<string, unknown> = {};
const sent: Record<string, unknown> = {};
let timer: number | undefined;
let due = 0;
let visibleSince: number | null = null;
let memoryId: string | undefined;
let started = false;
let touched = false;

const inShop = () => typeof window !== "undefined" && !/^\/(admin|lovable|api)/.test(window.location.pathname);
/** Sem parâmetros nem número de pedido no endereço. */
const path = () => window.location.pathname.replace(/^\/pedido\/.*/, "/pedido");
const allowed = () => getConsent() !== "denied";

const uuid = () => crypto.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16));
function visitorId(): string {
  try {
    const box = allowed() ? localStorage : sessionStorage;
    let v = box.getItem(ID);
    if (!v) { v = uuid(); box.setItem(ID, v); }
    return v;
  } catch { return (memoryId ??= uuid()); }
}

/** Quem está logado no painel é da equipe: aparece marcado e fica fora das contagens. */
const isStaff = () => { try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch { return false; } };

function firstInfo() {
  const KEY = "lima:first";
  try { const s = sessionStorage.getItem(KEY); if (s) return JSON.parse(s); } catch { /* sem armazenamento */ }
  const utm: Record<string, string> = { ...getTracking() };
  if (new URLSearchParams(window.location.search).get("fbclid")) utm["fbclid"] = "1";
  const first = { referrer: document.referrer.slice(0, 300), landing: path(), device: window.matchMedia("(max-width: 767px)").matches ? "celular" : "computador", utm };
  try { sessionStorage.setItem(KEY, JSON.stringify(first)); } catch { /* sem armazenamento */ }
  return first;
}
function geo() {
  try { const l = JSON.parse(localStorage.getItem("lima:local") || "null"); return l?.city ? { city: String(l.city), uf: String(l.uf ?? "") } : undefined; } catch { return undefined; }
}
function takeSeconds() {
  if (visibleSince === null) return 0;
  const s = Math.floor((Date.now() - visibleSince) / 1000);
  visibleSince += s * 1000;
  return Math.min(s, 600);
}

export function flush(leaving = false) {
  if (!inShop() && !Object.keys(pending).length) return;
  window.clearTimeout(timer); timer = undefined;
  const events = queue.splice(0, 50);
  const lead = pending; pending = {};
  const seconds = allowed() ? takeSeconds() : 0;
  if (!events.length && !Object.keys(lead).length && !seconds) return;
  const now = Date.now();
  const body = JSON.stringify({
    // Sem o aceite, do "primeiro acesso" vai só o anúncio de origem.
    v: visitorId(), first: allowed() ? firstInfo() : { utm: firstInfo().utm }, staff: isStaff() || undefined, seconds, geo: geo(),
    touched: touched || undefined, webdriver: navigator.webdriver || undefined,
    events: events.map(({ at, ...e }) => ({ ...e, ago: Math.min(now - at, 3_600_000) })),
    lead: Object.keys(lead).length ? lead : undefined,
  });
  if (leaving && navigator.sendBeacon?.(URL_, new Blob([body], { type: "application/json" }))) return;
  void fetch(URL_, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
}
function schedule(ms: number) {
  const at = Date.now() + ms;
  if (timer !== undefined && due <= at) return;
  window.clearTimeout(timer); due = at;
  timer = window.setTimeout(() => flush(), ms);
}

export function logEvent(t: EventType, label?: string) {
  if (!inShop() || !allowed()) return;
  queue.push({ t, p: path(), at: Date.now(), ...(label ? { l: cleanLabel(label) } : {}) });
  if (queue.length >= 40) flush(); else schedule(t === "page" ? 300 : 2000);
}

/** Salva o que a pessoa digitou enquanto ela digita, mesmo que não envie o formulário. */
export function saveLead(data: Lead) {
  if (!inShop()) return;
  let changed = false;
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === "" || sent[k] === v) continue;
    sent[k] = v; pending[k] = v; changed = true;
  }
  if (changed) schedule(800);
}

type RouterLike = { subscribe: (event: "onResolved", fn: () => void) => () => void };
/** Chamado uma vez no layout. */
export function startTracking(router: RouterLike) {
  if (started || typeof window === "undefined") return;
  started = true;
  let lastActive = Date.now();
  let lastPage = "";
  const scrolled = new Set<number>();
  const page = () => { const p = path(); if (p === lastPage) return; lastPage = p; scrolled.clear(); logEvent("page"); };
  visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  page();
  router.subscribe("onResolved", page);

  document.addEventListener("click", (e) => {
    lastActive = Date.now();
    const el = (e.target as Element | null)?.closest?.("button, a, [role=radio], [role=tab], summary") as HTMLElement | null;
    if (!el) return;
    const label = el.getAttribute("aria-label") || el.innerText || "";
    if (label.trim()) logEvent("click", label);
  }, true);
  document.addEventListener("change", (e) => {
    if (e.target instanceof HTMLSelectElement) logEvent("choice", e.target.selectedOptions[0]?.text);
  }, true);
  window.addEventListener("scroll", () => {
    lastActive = Date.now();
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    if (max < 200) return;
    for (const m of [25, 50, 75, 100]) if ((window.scrollY / max) * 100 >= m - 1 && !scrolled.has(m)) { scrolled.add(m); logEvent("scroll", `${m}%`); }
  }, { passive: true });
  // `isTrusted` é falso quando o clique é disparado por programa.
  for (const ev of ["touchstart", "keydown", "pointerdown", "pointermove", "wheel"]) window.addEventListener(ev, (e) => {
    lastActive = Date.now();
    if (!touched && e.isTrusted) { touched = true; logEvent("human"); }
  }, { passive: true });

  const hide = () => { if (visibleSince === null) return; logEvent("leave"); flush(true); visibleSince = null; };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hide();
    else { visibleSince = Date.now(); lastActive = Date.now(); }
  });
  window.addEventListener("pagehide", hide);
  // Sinal de vida: mantém o "no site agora" e o tempo, sem contar aba esquecida aberta.
  window.setInterval(() => { if (document.visibilityState === "visible" && Date.now() - lastActive < 5 * 60_000) flush(); }, 20_000);
}
