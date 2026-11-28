import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Bike, Home, MapPin, MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import { store, storeMapsUrl, stores } from "@/config/store";
import { useNearestStore, useWhatsAppLink } from "@/lib/location";
import { catalogQuery, mergeCatalog } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Barra inferior (só no celular), translúcida: Início, Motos, Atendimento, Loja. */
export function BottomNav({ active }: { active?: "inicio" | "motos" }) {
  const near = useNearestStore();
  const wa = useWhatsAppLink("Olá, Lima! Vim pelo site.");
  const mapsUrl = storeMapsUrl(near);
  const item = "flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-foreground/70";
  const on = "text-primary font-semibold";
  return (
    <nav aria-label="Navegação principal" className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-black/5 bg-card/85 backdrop-blur-xl backdrop-saturate-150 md:hidden">
      <Link to="/" className={cn(item, active === "inicio" && on)}><Home className="h-[22px] w-[22px]" strokeWidth={1.75} />Início</Link>
      <Link to="/" hash="ofertas" className={cn(item, active === "motos" && on)}><Bike className="h-[22px] w-[22px]" strokeWidth={1.75} />Motos</Link>
      <a href={wa ?? mapsUrl} target="_blank" rel="noreferrer" className={item}><MessageCircle className="h-[22px] w-[22px]" strokeWidth={1.75} />Atendimento</a>
      <a href={mapsUrl} target="_blank" rel="noreferrer" className={item}><MapPin className="h-[22px] w-[22px]" strokeWidth={1.75} />Loja</a>
    </nav>
  );
}

/** Selo "Loja oficial Lima ✓". */
export function OfficialStore({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-[13px]", className)}>
      Loja oficial <span className="font-medium text-foreground">Lima Multimarcas</span><BadgeCheck className="h-4 w-4 fill-link text-card" aria-label="verificada" />
    </span>
  );
}

/** Rótulo pequeno em laranja, como o "Novo" das páginas da Apple. */
export const HotBadge = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn("inline-block text-[13px] font-semibold text-hot", className)}>{children}</span>
);

export function SiteFooter() {
  const near = useNearestStore();
  // Só os modelos à venda (com preço no painel).
  const { data } = useQuery(catalogQuery);
  const products = data ? mergeCatalog(data) : [];
  const byUf = ["MG", "GO", "BA"].map((uf) => ({ uf, list: stores.filter((x) => x.uf === uf) })).filter((g) => g.list.length);
  const head = "mb-2 text-[12px] font-semibold text-foreground";
  return (
    <footer className="mt-12 border-t border-black/5 bg-card pb-20 text-[12px] leading-relaxed text-muted-foreground md:pb-0">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <img src="/brand/lima-logo.png" alt="Lima Multimarcas" width={156} height={48} loading="lazy" className="h-10 w-auto" />
          <p className="mt-3 max-w-[260px]">Motos elétricas em {stores.length} lojas em Minas Gerais, Goiás e Bahia.</p>
        </div>
        <div>
          <p className={head}>Loja mais perto de você</p>
          <p>{near.name}</p><p>{near.address ? `${near.address} · ` : ""}{near.city} - {near.uf}</p>
          <a href={storeMapsUrl(near)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-link hover:underline">Como chegar</a>
        </div>
        <nav aria-label="Lojas do grupo">
          <p className={head}>Nossas lojas</p>
          {byUf.map((g) => <p key={g.uf}><span className="font-medium text-foreground/80">{g.uf}:</span> {g.list.map((x) => x.city).join(", ")}</p>)}
        </nav>
        <nav aria-label="Modelos">
          <p className={head}>Modelos</p>
          <ul className="space-y-1">{products.map((p) => <li key={p.slug}><Link to="/moto/$slug" params={{ slug: p.slug }} className="hover:text-foreground hover:underline">{p.name}</Link></li>)}</ul>
        </nav>
      </div>
      <div className="border-t border-black/5">
        <p className="mx-auto max-w-6xl px-5 py-4">© {new Date().getFullYear()} {store.name}. Todos os direitos reservados. · <Link to="/privacidade" className="hover:text-foreground hover:underline">Privacidade</Link></p>
      </div>
    </footer>
  );
}
