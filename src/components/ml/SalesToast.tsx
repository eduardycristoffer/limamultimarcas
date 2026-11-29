import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, X } from "lucide-react";
import { getRecentSales } from "@/lib/store.functions";
import { useProducts } from "@/lib/api";
import { timeAgo, type PublicSale } from "@/lib/sales";

const OFF = "lima:vendas-off";
const FIRST_MS = 6000;
const EVERY_MS = 24000;
const SHOW_MS = 7000;
const COLORS = ["#E3000F", "#ff8a00", "#f5c518", "#00a650", "#3483fa", "#ff4fa3"];

/**
 * Aviso no canto inferior esquerdo: "Cliente de Anápolis - GO comprou a Foston X15 Max · há 2 horas".
 * Só vendas reais e confirmadas (pedido pago no site ou venda lançada no painel). Uma venda nova
 * aparece na hora, na frente das outras. O cliente pode fechar e o aviso some até o fim da visita.
 */
export function SalesToast() {
  const products = useProducts();
  const { data } = useQuery({ queryKey: ["vendas"], queryFn: () => getRecentSales(), refetchInterval: 45_000, staleTime: 20_000 });
  const [current, setCurrent] = useState<PublicSale | null>(null);
  const [burst, setBurst] = useState(0);
  const [off, setOff] = useState(true);
  const sales = useRef<PublicSale[]>([]);
  const fresh = useRef<PublicSale[]>([]);
  const known = useRef<Set<string> | null>(null);
  const next = useRef(0);
  const hide = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const valid = (data ?? []).filter((s) => products.some((p) => p.slug === s.slug));
  sales.current = valid;

  useEffect(() => { try { setOff(!!sessionStorage.getItem(OFF)); } catch { setOff(false); } }, []);

  function show(s: PublicSale | undefined) {
    if (!s || document.hidden) return;
    clearTimeout(hide.current);
    setCurrent(s);
    setBurst((b) => b + 1);
    hide.current = setTimeout(() => setCurrent(null), SHOW_MS);
  }
  function showNext() {
    const list = sales.current;
    show(fresh.current.shift() ?? (list.length ? list[next.current++ % list.length] : undefined));
  }

  // Venda nova (que não estava na lista quando a página abriu): mostra na hora, com prioridade.
  useEffect(() => {
    if (!data) return;
    if (!known.current) { known.current = new Set(data.map((s) => s.id)); return; }
    const novas = data.filter((s) => !known.current!.has(s.id));
    novas.forEach((s) => known.current!.add(s.id));
    if (novas.length && !off) { fresh.current.unshift(...novas); showNext(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, off]);

  // Rodízio das vendas reais.
  const has = valid.length > 0;
  useEffect(() => {
    if (off || !has) return;
    const first = setTimeout(showNext, FIRST_MS);
    const every = setInterval(showNext, EVERY_MS);
    return () => { clearTimeout(first); clearInterval(every); clearTimeout(hide.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [off, has]);

  const close = () => { setCurrent(null); setOff(true); try { sessionStorage.setItem(OFF, "1"); } catch { /* sem armazenamento */ } };
  const p = current ? products.find((x) => x.slug === current.slug) : undefined;
  if (off || !current || !p) return null;

  return (
    <div className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom)+68px)] left-3 z-40 md:bottom-6 md:left-6" role="status" aria-live="polite">
      <div key={burst} className="pointer-events-auto relative w-[min(340px,calc(100vw-24px))] animate-[toast-in_.45s_cubic-bezier(.2,.8,.2,1)]">
        <Confetti />
        <Link to="/moto/$slug" params={{ slug: p.slug }}
          className="flex items-center gap-3 rounded-2xl border border-black/5 bg-card/95 p-3 pr-9 shadow-[0_12px_40px_rgba(0,0,0,0.18)] backdrop-blur-xl">
          <img src={p.images.white} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-xl bg-surface object-contain" />
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold tracking-tight">Cliente de {current.city} - {current.uf}</span>
            <span className="block truncate text-[13px]">comprou a <strong className="font-semibold">{p.name}</strong></span>
            <span className="mt-0.5 flex items-center gap-1 text-[12px] text-muted-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 text-success-strong" aria-hidden />Venda confirmada · {timeAgo(current.at)}{current.source === "loja" ? " · na loja" : ""}
            </span>
          </span>
        </Link>
        <button type="button" onClick={close} aria-label="Fechar avisos de compra" className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-black/5">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/** Confete que sai do aviso quando ele aparece (some sozinho; desligado para quem prefere menos movimento). */
function Confetti() {
  const [pieces] = useState(() => Array.from({ length: 30 }, (_, i) => ({
    dx: Math.round(-140 + Math.random() * 320), dy: Math.round(-90 - Math.random() * 170), rot: Math.round(Math.random() * 720 - 360),
    delay: Math.round(Math.random() * 140), color: COLORS[i % COLORS.length]!, w: 6 + Math.round(Math.random() * 4), round: Math.random() < 0.3,
  })));
  return (
    <span className="confete pointer-events-none absolute left-8 top-1/2" aria-hidden>
      {pieces.map((c, i) => (
        <span key={i} className="absolute block" style={{
          width: c.w, height: c.round ? c.w : c.w * 1.6, background: c.color, borderRadius: c.round ? 999 : 2,
          ["--dx" as string]: `${c.dx}px`, ["--dy" as string]: `${c.dy}px`, ["--rot" as string]: `${c.rot}deg`,
          animation: `confete 1.3s cubic-bezier(.2,.7,.4,1) ${c.delay}ms forwards`,
        }} />
      ))}
    </span>
  );
}
