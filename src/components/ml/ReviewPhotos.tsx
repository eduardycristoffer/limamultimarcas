import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Miniaturas das fotos que compradores enviaram nas opiniões do Mercado Livre.
 * Tocar abre a foto grande, com setas para passar as outras.
 */
export function ReviewPhotos({ photos, max = photos.length, className, thumb = "h-20 w-20", label = "Foto de comprador no Mercado Livre" }: {
  photos: string[]; max?: number; className?: string; thumb?: string; label?: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (photos.length === 0) return null;
  const shown = photos.slice(0, max);
  const rest = photos.length - shown.length;
  const go = (d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length));
  return (
    <>
      <ul className={cn("flex flex-wrap gap-2", className)}>
        {shown.map((src, i) => (
          <li key={src}>
            <button type="button" onClick={() => setOpen(i)} aria-label={`${label} ${i + 1} de ${photos.length}`}
              className={cn("relative block overflow-hidden rounded-xl bg-surface ring-1 ring-black/5 transition-opacity hover:opacity-90", thumb)}>
              <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
              {rest > 0 && i === shown.length - 1 && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-[15px] font-semibold text-white">+{rest}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={open !== null} onOpenChange={(o) => { if (!o) setOpen(null); }}>
        <DialogContent className="max-w-lg rounded-3xl p-3 sm:p-4">
          <DialogTitle className="sr-only">{label}</DialogTitle>
          <DialogDescription className="sr-only">Foto {open !== null ? open + 1 : 0} de {photos.length}</DialogDescription>
          {open !== null && (
            <div className="relative">
              <img src={photos[open]} alt={`${label} ${open + 1} de ${photos.length}`} className="max-h-[75vh] w-full rounded-2xl bg-surface object-contain" />
              {photos.length > 1 && (
                <>
                  <button type="button" onClick={() => go(-1)} aria-label="Foto anterior" className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"><ChevronLeft className="h-5 w-5" /></button>
                  <button type="button" onClick={() => go(1)} aria-label="Próxima foto" className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"><ChevronRight className="h-5 w-5" /></button>
                </>
              )}
              <p className="mt-2 text-center text-[12px] text-muted-foreground">{label} · {open + 1} de {photos.length}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
