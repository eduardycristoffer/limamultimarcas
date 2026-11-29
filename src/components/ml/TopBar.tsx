import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, MapPin, Search, Share2, Truck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { WhatsAppIcon } from "@/components/lima/WhatsAppIcon";
import { useSettings } from "@/lib/api";
import { useDeliveryLocation, useLocating, useNearestStore, useWhatsAppLink } from "@/lib/location";
import { cn } from "@/lib/utils";
import { openLocationSheet } from "./LocationSheet";

const iconBtn = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-primary-foreground transition-colors hover:bg-white/15";
/** Logo horizontal branca (ícone + "LIMA MULTIMARCAS"). */
const WORDMARK = "/brand/lima-logo-branca.png";
const nav = "whitespace-nowrap text-[13px] text-primary-foreground/85 transition-colors hover:text-primary-foreground";

/**
 * Cabeçalho vermelho da Lima, enxuto: logo, atalhos (no computador), busca e WhatsApp.
 * Logo abaixo, a faixa com a cidade do cliente e o prazo de entrega.
 * `page`: no celular ganha o botão de voltar e o de compartilhar.
 */
export function TopBar({ variant = "home", initialQuery = "", shareTitle, promise = true }: { variant?: "home" | "page"; initialQuery?: string; shareTitle?: string; promise?: boolean }) {
  const wa = useWhatsAppLink("Olá, Lima! Vim pelo site.");
  const router = useRouter();
  const navigate = useNavigate();
  const [q, setQ] = useState(initialQuery);
  const [searchOpen, setSearchOpen] = useState(!!initialQuery);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (window.location.hash === "#busca") { setSearchOpen(true); setTimeout(() => inputRef.current?.focus(), 50); } }, []);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: shareTitle ?? document.title, url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copiado!"); }
    } catch { /* cancelado */ }
  }
  const submit = (e: React.FormEvent) => { e.preventDefault(); navigate({ to: "/", search: { q: q.trim() || undefined }, hash: "ofertas" }); };
  const field = (id: string, autoFocus = false) => (
    <form role="search" className="flex min-w-0 flex-1" onSubmit={submit}>
      <label htmlFor={id} className="sr-only">Buscar na Lima</label>
      <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full bg-white/95 px-3.5 text-foreground">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <input id={id} ref={autoFocus ? inputRef : undefined} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar motos" enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] placeholder:text-muted-foreground focus:outline-none md:text-[14px]" />
      </div>
    </form>
  );

  return (
    <header className="sticky top-0 z-30 bg-primary text-primary-foreground">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-2 md:h-[60px] md:gap-6 md:px-5">
        {variant === "page" && (
          <button type="button" aria-label="Voltar" className={cn(iconBtn, "md:hidden")} onClick={() => (window.history.length > 1 ? router.history.back() : navigate({ to: "/" }))}>
            <ArrowLeft className="h-[22px] w-[22px]" />
          </button>
        )}
        <Link to="/" className={cn("flex shrink-0 items-center", variant === "home" && "pl-2 md:pl-0")} aria-label="Lima Multimarcas — início">
          <img src={WORDMARK} alt="Lima Multimarcas" width={130} height={40} className="h-8 w-auto md:h-9" />
        </Link>
        <nav aria-label="Atalhos da loja" className="hidden items-center gap-6 lg:flex">
          <Link to="/" hash="ofertas" className={nav}>Motos elétricas</Link>
          <Link to="/" hash="pague-na-entrega" className={nav}>Pague na entrega</Link>
          <Link to="/" hash="como-comprar" className={nav}>Como comprar</Link>
          <Link to="/" hash="lojas" className={nav}>Lojas</Link>
        </nav>
        <div className="ml-auto hidden w-full max-w-[300px] md:flex">{field("busca-desktop")}</div>
        <div className="ml-auto flex items-center md:ml-0">
          <button type="button" aria-label={searchOpen ? "Fechar busca" : "Buscar"} aria-expanded={searchOpen} className={cn(iconBtn, "md:hidden")}
            onClick={() => { setSearchOpen((o) => !o); setTimeout(() => inputRef.current?.focus(), 50); }}>
            {searchOpen ? <X className="h-[22px] w-[22px]" /> : <Search className="h-[22px] w-[22px]" />}
          </button>
          {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label="Falar no WhatsApp" className={iconBtn}><WhatsAppIcon className="h-[22px] w-[22px]" /></a>}
          {variant === "page" && <button type="button" aria-label="Compartilhar" className={cn(iconBtn, "md:hidden")} onClick={share}><Share2 className="h-5 w-5" /></button>}
        </div>
      </div>
      {searchOpen && <div className="px-3 pb-3 md:hidden">{field("busca", true)}</div>}
      {promise && <PromiseBar />}
    </header>
  );
}

/**
 * Faixa "Chega em 24 a 48 horas em Montes Claros" com a cidade do cliente (pelo IP ou pelo CEP).
 * Só promete o prazo onde a entrega existe; mais longe, mostra a retirada nas lojas.
 */
export function PromiseBar() {
  const loc = useDeliveryLocation();
  const locating = useLocating();
  const near = useNearestStore();
  const s = useSettings();
  const eta = s.delivery_estimate_text;
  const reach = !!loc && (loc.mode === "free" || loc.mode === "paid");
  return (
    <button type="button" onClick={openLocationSheet}
      className="flex w-full items-center justify-center gap-2 bg-[oklch(0.52_0.21_28.11)] px-4 py-2 text-[13px] text-primary-foreground transition-colors hover:bg-[oklch(0.49_0.2_28.11)] md:text-[14px]">
      {reach ? <Truck className="h-4 w-4 shrink-0" aria-hidden /> : <MapPin className="h-4 w-4 shrink-0" aria-hidden />}
      <span className="min-w-0 truncate">
        {!loc ? (locating ? <>Entrega {eta}</> : <>Entrega {eta} · <span className="underline underline-offset-2">informe seu CEP</span></>)
          : reach ? <>Chega {eta} em <strong className="font-semibold">{loc.city}</strong><span className="hidden md:inline"> · loja mais perto: <strong className="font-semibold">{near.name}</strong></span></>
          : <><strong className="font-semibold">{loc.city}</strong>: retire grátis na {near.name}<span className="hidden md:inline"> ({near.city} - {near.uf}) ou combine a entrega</span></>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
    </button>
  );
}
