// Para onde o cliente quer receber: começa pela cidade do IP (aproximada) e vira exata quando ele digita o CEP.
import { useMemo, useSyncExternalStore } from "react";
import { freightFromDepots, nearestDepot, type DepotKms, type FreightMode } from "./order-rules";
import { productDepots } from "@/data/products";
import type { ShippingQuote } from "./shipping";
import { getVisitorLocation, locateByCoords, useSettings, waLink } from "./api";
import { parseGeoJs, parseIpApiCo, parseIpWho, type IpPlace } from "./shipping";
import { getStore, mainStore, type GroupStore } from "@/config/store";

export type DeliveryLocation = {
  source: "ip" | "cep";
  city: string; uf: string; cep?: string; street?: string; district?: string;
  distanceKm: number | null; mode: FreightMode; codAvailable: boolean;
  /** Km de cada galpão até o cliente: com eles o frete é calculado por modelo (useFreight). `mode`/`freightCents` valem para o galpão mais perto. */
  depotKms?: DepotKms; freightCents?: number | null;
  /** Loja do grupo mais próxima. */
  storeSlug?: string;
  /** Quando foi calculada (ms). Cálculo velho é descartado: o frete depende das regras do painel. */
  at?: number;
};

// "3": o frete passou a sair do galpão mais perto que tem o modelo; quem tinha o cálculo antigo salvo recalcula.
const KEY = "lima:local3";
let current: DeliveryLocation | null = null;
let started = false;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

/** Pelo IP o cálculo vale 6 h; pelo CEP digitado, 24 h. Depois recalcula. */
const maxAgeMs = (l: DeliveryLocation) => (l.source === "cep" ? 24 : 6) * 3600_000;
function read(): DeliveryLocation | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!v || typeof v.city !== "string") return null;
    return typeof v.at === "number" && Date.now() - v.at <= maxAgeMs(v) ? v : null;
  } catch { return null; }
}

export function setDeliveryLocation(input: DeliveryLocation | null) {
  const l = input ? { ...input, at: Date.now() } : null;
  current = l;
  try { if (l) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); } catch { /* sem armazenamento */ }
  notify();
}

export function locationFromQuote(q: ShippingQuote): DeliveryLocation {
  return {
    source: "cep", cep: q.address.cep, city: q.address.city, uf: q.address.uf, street: q.address.street, district: q.address.district,
    distanceKm: q.distanceKm, ...(q.depotKms ? { depotKms: q.depotKms } : {}), freightCents: q.freightCents, mode: q.mode, codAvailable: q.withinPayOnDelivery, storeSlug: q.storeSlug,
  };
}

/** Procurando a cidade pelo IP agora (para não pedir o CEP antes da hora). */
let locating = false;
const setLocating = (v: boolean) => { locating = v; notify(); };

/** Chamado uma vez no navegador: recupera a escolha salva ou descobre a cidade pelo IP. */
export function startDeliveryLocation() {
  if (started || typeof window === "undefined") return;
  started = true;
  current = read();
  notify();
  if (current) return;
  setLocating(true);
  getVisitorLocation()
    .catch(() => null)
    .then(async (l) => l ?? (await locationFromBrowser()))
    .then((l) => { if (l && !current) setDeliveryLocation({ source: "ip", ...l }); })
    .catch(() => { /* sem localização: o cliente informa o CEP */ })
    .finally(() => setLocating(false));
}

/**
 * Plano B: o próprio navegador pergunta a cidade aproximada a vários serviços de IP ao mesmo tempo
 * (o primeiro que responder vale; bloqueador de anúncio costuma barrar um ou outro) e o servidor acha a loja.
 */
const IP_SERVICES: [string, (raw: unknown) => IpPlace | null][] = [
  ["https://get.geojs.io/v1/ip/geo.json", parseGeoJs],
  ["https://ipwho.is/?fields=success,country_code,city,region,region_code,latitude,longitude", parseIpWho],
  ["https://ipapi.co/json/", parseIpApiCo],
];
async function locationFromBrowser() {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  try {
    const place = await Promise.any(IP_SERVICES.map(async ([url, parse]) => {
      const r = await fetch(url, { signal: ctl.signal });
      const p = r.ok ? parse(await r.json()) : null;
      if (!p) throw new Error("sem cidade");
      return p;
    }));
    ctl.abort();
    return await locateByCoords(place);
  } catch { return null; } finally { clearTimeout(timer); }
}

export function useLocating(): boolean {
  return useSyncExternalStore(subscribe, () => locating, () => false);
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function useDeliveryLocation(): DeliveryLocation | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}

/** "Montes Claros - MG" */
export const placeLabel = (l: DeliveryLocation) => `${l.city} - ${l.uf}`;

/** Loja do grupo mais próxima do cliente (ou a principal, enquanto não sabemos onde ele está). */
export function useNearestStore(): GroupStore {
  const loc = useDeliveryLocation();
  return getStore(loc?.storeSlug) ?? mainStore;
}

/** Frete deste modelo para a localização do cliente: sai do galpão mais perto que tem o modelo. null = localização desconhecida. */
export function useFreight(slug: string) {
  const s = useSettings();
  const loc = useDeliveryLocation();
  return useMemo(() => {
    if (!loc) return null;
    if (!loc.depotKms) return { mode: loc.mode, freightCents: loc.freightCents ?? null, depot: null as string | null, km: loc.distanceKm };
    return freightFromDepots(loc.depotKms, productDepots(slug), s);
  }, [loc, s, slug]);
}

/** Galpão (loja) mais perto do cliente que tem o modelo: onde ele retira e de onde sai a entrega. */
export function useNearestStoreFor(slug: string): GroupStore {
  const loc = useDeliveryLocation();
  const allowed = productDepots(slug);
  const near = nearestDepot(loc?.depotKms, allowed);
  return getStore(near?.slug) ?? getStore(allowed[0]) ?? mainStore;
}

/** Link do WhatsApp da loja mais próxima (ou do número geral do painel). null = sem número cadastrado. */
export function useWhatsAppLink(text: string, storeSlug?: string | null): string | null {
  const s = useSettings();
  const near = useNearestStore();
  const st = getStore(storeSlug) ?? near;
  return waLink(st.whatsapp || s.whatsapp_number, text);
}
