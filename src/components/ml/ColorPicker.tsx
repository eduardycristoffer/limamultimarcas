import type { Product, ProductColor } from "@/data/products";
import { cn } from "@/lib/utils";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Cor pedida na URL (?cor=Branca), ou a primeira. null quando o produto tem uma cor só. */
export function pickColor(p: Product, wanted?: string | null): ProductColor | null {
  if (!p.colors?.length) return null;
  return p.colors.find((c) => norm(c.name) === norm(wanted ?? "")) ?? p.colors[0]!;
}

/** Cores em círculos, como na Apple: "Cor — Branca". */
export function ColorPicker({ p, value, onChange, className }: { p: Product; value: ProductColor | null; onChange: (c: ProductColor) => void; className?: string }) {
  if (!p.colors?.length) return null;
  return (
    <fieldset className={className}>
      <legend className="text-[15px] font-semibold">Cor <span className="font-normal text-muted-foreground">— {value?.name ?? p.color}</span></legend>
      <div className="mt-3 flex flex-wrap gap-3" role="radiogroup" aria-label="Cor">
        {p.colors.map((c) => {
          const on = c.name === value?.name;
          return (
            <button key={c.name} type="button" role="radio" aria-checked={on} aria-label={c.name} title={c.name} onClick={() => onChange(c)}
              className={cn("h-9 w-9 rounded-full p-[3px] transition-shadow", on ? "ring-2 ring-foreground/80" : "ring-1 ring-transparent hover:ring-border")}>
              <span className="block h-full w-full rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.14)]" style={{ background: c.hex }} />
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
      {p.colors.map((c) => <span key={c.name} className="h-3 w-3 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.18)]" style={{ background: c.hex }} aria-hidden />)}
      <span className="text-[12px] text-muted-foreground">{p.colors.length} cores</span>
    </span>
  );
}
