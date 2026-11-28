// Para onde o cliente quer receber: começa pela cidade do IP (aproximada) e vira exata quando ele digita o CEP.
import { useSyncExternalStore } from "react";
import type { FreightMode } from "./order-rules";
import type { ShippingQuote } from "./shipping";
import { getVisitorLocation, useSettings, waLink } from "./api";
import { getStore, mainStore, type GroupStore } from "@/config/store";

export type DeliveryLocation = {
  source: "ip" | "cep";
  city: string; uf: string; cep?: string; street?: string; district?: string;
  distanceKm: number | null; mode: FreightMode; codAvailable: boolean;
  /** Loja do grupo mais próxima. */
  storeSlug?: string;
};

const KEY = "lima:local";
let current: DeliveryLocation | null = null;
let started = false;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

function read(): DeliveryLocation | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && typeof v.city === "string" ? v : null; } catch { return null; }
}

export function setDeliveryLocation(l: DeliveryLocation | null) {
  current = l;
  try { if (l) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); } catch { /* sem armazenamento */ }
  notify();
}

export function locationFromQuote(q: ShippingQuote): DeliveryLocation {
  return {
    source: "cep", cep: q.address.cep, city: q.address.city, uf: q.address.uf, street: q.address.street, district: q.address.district,
    distanceKm: q.distanceKm, mode: q.mode, codAvailable: q.withinPayOnDelivery, storeSlug: q.storeSlug,
  };
}

/** Chamado uma vez no navegador: recupera a escolha salva ou pergunta ao servidor a cidade do IP. */
export function startDeliveryLocation() {
  if (started || typeof window === "undefined") return;
  started = true;
  current = read();
  notify();
  if (current) return;
  getVisitorLocation()
    .then((l) => { if (l && !current) setDeliveryLocation({ source: "ip", ...l }); })
    .catch(() => { /* sem localização: o cliente informa o CEP */ });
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

/** Link do WhatsApp da loja mais próxima (ou do número geral do painel). null = sem número cadastrado. */
export function useWhatsAppLink(text: string, storeSlug?: string | null): string | null {
  const s = useSettings();
  const near = useNearestStore();
  const st = getStore(storeSlug) ?? near;
  return waLink(st.whatsapp || s.whatsapp_number, text);
}
