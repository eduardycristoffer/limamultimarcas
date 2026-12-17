import { Link } from "@tanstack/react-router";
import { cardPlan, useSettings, type LiveProduct } from "@/lib/api";
import { useFreight } from "@/lib/location";
import { cn } from "@/lib/utils";
import { HotBadge } from "./Chrome";
import { ColorDots } from "./ColorPicker";
import { Price, moneyCents } from "./Price";

/** Card de produto limpo, estilo loja Apple: foto grande, nome, cores e preço. */
export function ProductTile({ p, rail = false }: { p: LiveProduct; rail?: boolean }) {
  const s = useSettings();
  const freight = useFreight(p.slug);
  const plan = cardPlan(p, s);
  const max = plan[plan.length - 1];
  const codOn = s.cod_enabled && (s.deposit_cents === 0 || s.deposit_available);
  return (
    <Link to="/moto/$slug" params={{ slug: p.slug }}
      className={cn("surface group flex flex-col overflow-hidden transition-shadow duration-300 hover:shadow-[var(--shadow-card-hover)]", rail ? "w-[200px] shrink-0 snap-start sm:w-[230px]" : "")}>
      <div className="relative aspect-square overflow-hidden bg-card">
        <img src={p.images.white} alt={p.title} width={600} height={600} loading="lazy" className="h-full w-full object-contain p-4 transition-transform duration-500 group-hover:scale-[1.04]" />
      </div>
      <div className="flex flex-1 flex-col px-4 pb-5 pt-1 sm:px-5">
        <HotBadge className="text-[12px]">Inauguração</HotBadge>
        <h3 className="mt-1 text-[16px] font-semibold leading-snug tracking-tight sm:text-[17px]">{p.name}</h3>
        <ColorDots p={p} className="mt-1.5" />
        {p.reviews && (
          <p className="mt-1 flex items-center gap-1 text-[12px] text-muted-foreground" aria-label={`Nota ${p.reviews.rating} do modelo, ${p.reviews.total} avaliações`}>
            <span className="text-hot" aria-hidden>★</span><span className="text-foreground">{p.reviews.rating.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</span>({p.reviews.total})
          </p>
        )}
        <div className="mt-auto pt-3">
          <Price cents={p.price} size={rail ? "sm" : "md"} />
          <p className="mt-0.5 text-[12px] text-muted-foreground">à vista</p>
          {max && max.n > 1 && (
            <p className="mt-1.5 leading-tight">
              <span className={cn("block whitespace-nowrap font-semibold tracking-tight text-success-strong", rail ? "text-[14px]" : "text-[15px]")}>{max.n}x {moneyCents(max.perCents)}</span>
              <span className="block text-[11px] leading-snug text-muted-foreground">no cartão</span>
            </p>
          )}
          {p.stock < 1 ? <p className="mt-2 text-[13px] font-semibold text-muted-foreground">Esgotado</p> : (
            <div className="mt-2 flex flex-wrap gap-x-2 gap-y-0.5 text-[12px] font-semibold">
              {p.stock <= 3 && <span className="text-primary">Só {p.stock === 1 ? "resta 1" : `restam ${p.stock}`}</span>}
              {codOn && <span className="text-primary">Pague na entrega</span>}
              {freight?.mode === "free" && <span className="text-success-strong">Frete grátis</span>}
              {freight?.mode === "paid" && freight.freightCents != null && <span className="text-muted-foreground">+ frete {moneyCents(freight.freightCents)}</span>}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
