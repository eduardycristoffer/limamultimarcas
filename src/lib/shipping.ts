import { onlyDigits } from "./format";
import { freightFromDepots, nearestDepot, type DepotKms, type FreightMode, type ShippingSettings } from "./order-rules";
import { productDepots } from "@/data/products";
import { depotSlugs, depots, mainStore, stores, type GroupStore } from "@/config/store";

export type CepAddress = { cep: string; street: string; district: string; city: string; uf: string };
export type Coords = { lat: number; lon: number };
/**
 * `distanceKm` e `storeSlug`: galpão mais perto que tem o modelo (base do frete, do pague na entrega e da retirada).
 * `depotKms`: km de cada galpão, para recalcular o frete de outros modelos. `coords`: do CEP, para ordenar as lojas na tela.
 */
export type ShippingQuote = {
  address: CepAddress; distanceKm: number | null; mode: FreightMode; freightCents: number | null; withinPayOnDelivery: boolean;
  depotKms: DepotKms | null;
  storeSlug: string; coords: Coords | null;
};

/** Loja principal, usada quando não há coordenadas. */
export const ORIGIN = { lat: mainStore.lat, lon: mainStore.lon };

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371, rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export class ShippingError extends Error {}

export async function lookupCep(cep: string, f: typeof fetch = fetch): Promise<CepAddress> {
  const d = onlyDigits(cep);
  if (d.length !== 8) throw new ShippingError("CEP inválido. Digite os 8 números.");
  let j: Record<string, string | boolean>;
  try { const r = await f(`https://viacep.com.br/ws/${d}/json/`); if (!r.ok) throw new Error(); j = await r.json(); }
  catch { throw new ShippingError("Não conseguimos consultar o CEP agora."); }
  if (j["erro"]) throw new ShippingError("CEP não encontrado. Confira os números.");
  return { cep: d, street: String(j["logradouro"] ?? ""), district: String(j["bairro"] ?? ""), city: String(j["localidade"] ?? ""), uf: String(j["uf"] ?? "") };
}

const UF: Record<string, string> = { AC:"Acre",AL:"Alagoas",AP:"Amapá",AM:"Amazonas",BA:"Bahia",CE:"Ceará",DF:"Distrito Federal",ES:"Espírito Santo",GO:"Goiás",MA:"Maranhão",MT:"Mato Grosso",MS:"Mato Grosso do Sul",MG:"Minas Gerais",PA:"Pará",PB:"Paraíba",PR:"Paraná",PE:"Pernambuco",PI:"Piauí",RJ:"Rio de Janeiro",RN:"Rio Grande do Norte",RS:"Rio Grande do Sul",RO:"Rondônia",RR:"Roraima",SC:"Santa Catarina",SP:"São Paulo",SE:"Sergipe",TO:"Tocantins" };

const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
// Nomes como os serviços de IP mandam (às vezes em inglês, sem acento).
const UF_BY_NAME: Record<string, string> = { ...Object.fromEntries(Object.entries(UF).map(([k, v]) => [norm(v), k])), "federal district": "DF", "distrito federal": "DF", "brasilia": "DF" };

export type IpPlace = { city: string; uf: string; lat: number; lon: number };
/** Lê a resposta do GeoJS (get.geojs.io/v1/ip/geo/{ip}.json). Só aceita Brasil com cidade, estado e coordenadas. */
export function parseGeoJs(raw: unknown): IpPlace | null {
  const j = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (String(j["country_code"] ?? "").toUpperCase() !== "BR") return null;
  const city = String(j["city"] ?? "").trim();
  const uf = UF_BY_NAME[norm(String(j["region"] ?? ""))] ?? "";
  const lat = Number(j["latitude"]), lon = Number(j["longitude"]);
  if (!city || !uf || !Number.isFinite(lat) || !Number.isFinite(lon) || (!lat && !lon)) return null;
  return { city, uf, lat, lon };
}

/** Monta o lugar a partir dos campos de qualquer serviço de IP. Só Brasil, com cidade, UF e coordenadas. */
function placeFrom(country: unknown, city: unknown, region: unknown, lat: unknown, lon: unknown): IpPlace | null {
  if (String(country ?? "").toUpperCase() !== "BR") return null;
  const c = String(city ?? "").trim();
  const r = String(region ?? "").trim();
  const uf = r.length === 2 && UF[r.toUpperCase()] ? r.toUpperCase() : UF_BY_NAME[norm(r)] ?? "";
  const la = Number(lat), lo = Number(lon);
  if (!c || !uf || !Number.isFinite(la) || !Number.isFinite(lo) || (!la && !lo)) return null;
  return { city: c, uf, lat: la, lon: lo };
}
const obj = (raw: unknown) => (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
/** ipwho.is */
export const parseIpWho = (raw: unknown) => { const j = obj(raw); return j["success"] === false ? null : placeFrom(j["country_code"], j["city"], j["region_code"] || j["region"], j["latitude"], j["longitude"]); };
/** ipapi.co/json */
export const parseIpApiCo = (raw: unknown) => { const j = obj(raw); return j["error"] ? null : placeFrom(j["country_code"], j["city"], j["region_code"] || j["region"], j["latitude"], j["longitude"]); };

/** IPs locais/privados não têm localização. */
export const isPublicIp = (ip: string) => !!ip && !/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80|unknown)/i.test(ip);

/**
 * Cidade aproximada pelo IP do visitante, via GeoJS (gratuito, sem chave).
 * O IP é enviado só para essa consulta e não é gravado.
 */
export async function lookupIp(ip: string, f: typeof fetch = fetch): Promise<IpPlace | null> {
  if (!isPublicIp(ip)) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await f(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, { signal: ctl.signal });
    return r.ok ? parseGeoJs(await r.json()) : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

export async function coordsFor(addr: CepAddress, f: typeof fetch = fetch): Promise<{ lat: number; lon: number } | null> {
  try {
    const r = await f(`https://brasilapi.com.br/api/cep/v2/${addr.cep}`);
    if (r.ok) {
      const j = await r.json();
      const c = j?.location?.coordinates;
      if (c?.latitude && c?.longitude) return { lat: Number(c.latitude), lon: Number(c.longitude) };
    }
  } catch { /* fallback */ }
  try {
    const r = await f(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(addr.city)}&count=10&language=pt&countryCode=BR`);
    if (!r.ok) return null;
    const j = await r.json();
    const hit = (j.results ?? []).find((x: { admin1?: string }) => x.admin1 === UF[addr.uf]);
    return hit ? { lat: hit.latitude, lon: hit.longitude } : null;
  } catch { return null; }
}

/** Lojas ordenadas da mais próxima para a mais distante (distância em linha reta, km). */
export function storesByDistance(from: Coords, list: GroupStore[] = stores): { store: GroupStore; km: number }[] {
  return list.map((st) => ({ store: st, km: haversineKm(from, { lat: st.lat, lon: st.lon }) })).sort((a, b) => a.km - b.km);
}
export const nearestStore = (from: Coords | null) => (from ? storesByDistance(from)[0]!.store : mainStore);

/** Km por estrada (aproximado: linha reta × fator) de cada galpão até o cliente. */
export const depotRoadKms = (to: Coords, roadFactor: number): DepotKms =>
  Object.fromEntries(depots.map((d) => [d.slug, Math.round(haversineKm({ lat: d.lat, lon: d.lon }, to) * roadFactor)]));

/**
 * Cálculo completo (usado no servidor). A entrega sai do galpão mais perto do CEP entre os que têm o modelo
 * (`productSlug`; sem ele, qualquer galpão).
 */
export async function computeQuote(cep: string, s: ShippingSettings, productSlug?: string, f: typeof fetch = fetch): Promise<ShippingQuote> {
  const address = await lookupCep(cep, f);
  const coords = await coordsFor(address, f);
  const allowed = productSlug ? productDepots(productSlug) : [...depotSlugs];
  const depotKms = coords ? depotRoadKms(coords, s.road_factor) : null;
  const near = nearestDepot(depotKms, allowed);
  const { mode, freightCents } = freightFromDepots(depotKms, allowed, s);
  const distanceKm = near?.km ?? null;
  return {
    address, distanceKm, mode, freightCents, withinPayOnDelivery: distanceKm != null && distanceKm <= s.pay_on_delivery_max_km,
    depotKms, storeSlug: near?.slug ?? allowed[0] ?? mainStore.slug, coords,
  };
}
