import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { settingsQuery } from "@/lib/api";
import { loadPixel, setConsent, useConsent } from "@/lib/meta-pixel";
import { loadClarity } from "@/lib/clarity";

/**
 * Aviso de cookies (LGPD). Só aparece quando há Pixel da Meta ou Clarity configurado no painel.
 * Os dois só são carregados depois do "Aceitar".
 */
export function ConsentBanner() {
  const { data: s } = useQuery(settingsQuery);
  const consent = useConsent();
  const pixelId = s?.meta_pixel_id ?? "";
  const clarityId = s?.clarity_id ?? "";
  useEffect(() => {
    if (consent !== "granted") return;
    if (pixelId) loadPixel(pixelId);
    if (clarityId) loadClarity(clarityId);
  }, [pixelId, clarityId, consent]);
  if ((!pixelId && !clarityId) || consent !== null) return null;
  return (
    <div role="region" aria-label="Aviso de cookies" className="fixed inset-x-2 bottom-[72px] z-40 mx-auto max-w-lg rounded-md bg-card p-4 text-[13px] shadow-[0_8px_30px_rgba(0,0,0,0.25)] md:bottom-4">
      <p>Usamos cookies para medir nossos anúncios e melhorar sua experiência. Veja a <Link to="/privacidade" className="text-link">política de privacidade</Link>.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setConsent("granted")} className="h-10 flex-1 rounded-md bg-primary font-semibold text-primary-foreground">Aceitar</button>
        <button type="button" onClick={() => setConsent("denied")} className="h-10 flex-1 rounded-md bg-primary-soft font-semibold text-primary">Recusar</button>
      </div>
    </div>
  );
}
