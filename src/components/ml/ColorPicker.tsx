import type { Product, ProductColor } from "@/data/products";
import { cn } from "@/lib/utils";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Cor pedida na URL (?cor=Branca), ou a primeira. null quando o produto tem uma cor só. */
export function pickColor(p: Product, wanted?: string | null): ProductColor | null {
  if (!p.colors?.length) return null;
  return p.colors.find((c) => norm(c.name) === norm(wanted ?? "")) ?? p.colors[0]!;
}

/** Miniaturas da primeira foto de cada cor, no padrão "Cor: Branca" do Mercado Livre. */
export function ColorPicker({ p, value, onChange, className }: { p: Product; value: ProductColor | null; onChange: (c: ProductColor) => void; className?: string }) {
  if (!p.colors?.length) return null;
  return (
    <fieldset className={className}>
      <legend className="text-[15px]">Cor: <strong className="font-semibold">{value?.name ?? p.color}</strong></legend>
      <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Cor">
        {p.colors.map((c) => {
          const on = c.name === value?.name;
          const thumb = c.photos?.[0] ?? p.images.white;
          return (
            <button key={c.name} type="button" role="radio" aria-checked={on} aria-label={c.name} title={c.name} onClick={() => onChange(c)}
              className={cn("relative h-16 w-16 overflow-hidden rounded-md border bg-card p-0.5", on ? "border-2 border-link" : "border-border hover:border-foreground/40")}>
              <img src={thumb} alt="" width={64} height={64} loading="lazy" className="h-full w-full object-contain" />
              <span className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border border-black/20" style={{ background: c.hex }} aria-hidden />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Bolinhas de cor para os cards da vitrine. */
export function ColorDots({ p, className }: { p: Product; className?: string }) {
  if (!p.colors || p.colors.length < 2) return null;
  return (
    <span className={cn("flex items-center gap-1", className)} aria-label={`${p.colors.length} cores: ${p.colors.map((c) => c.name).join(", ")}`}>
      {p.colors.map((c) => <span key={c.name} className="h-3 w-3 rounded-full border border-black/20" style={{ background: c.hex }} aria-hidden />)}
      <span className="text-[12px] text-muted-foreground">{p.colors.length} cores</span>
    </span>
  );
}
