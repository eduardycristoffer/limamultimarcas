// Somente servidor: grava o que o navegador mandou sobre o visitante. Importar com `await import()`.
import { db } from "./store.server";
import { funnelOf, leadPatch, sourceOf, type Batch } from "./visitor-rules";

async function shortHash(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d).slice(0, 8)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function ingest(b: Batch, from: { ip: string; country: string | null; bot: boolean }): Promise<"ok" | "limited"> {
  // Folga grande porque muita gente no celular divide o mesmo IP. O IP não é gravado, só um resumo dele.
  const { data: limited } = await db.rpc("hit_rate_limit", { _key: `trk:${await shortHash(from.ip)}`, _max: 1500, _window_seconds: 600 });
  if (limited) return "limited";
  const utm = b.first?.utm ?? {};
  const created = await db.from("visitors").upsert({
    id: b.v, referrer: b.first?.referrer || null, landing_path: b.first?.landing || null, device: b.first?.device ?? null,
    utm, source: sourceOf(b.first?.referrer ?? "", utm), country: from.country,
  }, { onConflict: "id", ignoreDuplicates: true });
  if (created.error) throw new Error("visitor insert failed");
  const { data: cur } = await db.from("visitors").select("funnel, pageviews, seconds, phone, email, payment_method, order_number, checkout_step, city").eq("id", b.v).single();
  if (!cur) throw new Error("visitor not found");

  const lead = leadPatch(b.lead ?? {});
  const pages = b.events.filter((e) => e.t === "page");
  const lastPath = b.events.at(-1)?.p;
  const moto = [...b.events].reverse().find((e) => e.p?.startsWith("/moto/"))?.p?.split("/")[2];
  const { error } = await db.from("visitors").update({
    ...lead,
    ...(!lead.city && !cur.city && b.geo?.city ? { city: b.geo.city, uf: b.geo.uf } : {}),
    ...(!lead.product_slug && moto ? { product_slug: moto } : {}),
    ...(b.staff ? { is_staff: true } : {}),
    ...(b.touched ? { interacted: true } : {}),
    ...(from.bot || b.webdriver ? { automated: true } : {}),
    ...(lastPath ? { last_path: lastPath } : {}),
    pageviews: cur.pageviews + pages.length,
    seconds: Math.min(cur.seconds + (b.seconds ?? 0), 86_400),
    funnel: funnelOf(cur.funnel, b.events, { ...cur, ...lead }),
    last_seen_at: new Date().toISOString(),
  }).eq("id", b.v);
  if (error) throw new Error("visitor update failed");

  // "human" só liga a marca de interação; não precisa aparecer na jornada.
  const journey = b.events.filter((e) => e.t !== "human");
  if (journey.length) {
    const now = Date.now();
    await db.from("visitor_events").insert(journey.map((e) => ({
      visitor_id: b.v, type: e.t, path: e.p ?? null, label: e.l ?? null, created_at: new Date(now - (e.ago ?? 0)).toISOString(),
    })));
  }
  return "ok";
}
