import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { WhatsAppIcon } from "@/components/lima/WhatsAppIcon";
import { products } from "@/data/products";
import { settingsQuery, waLink } from "@/lib/api";
import { useNearestStore } from "@/lib/location";
import { track, useConsent } from "@/lib/meta-pixel";
import { cn } from "@/lib/utils";

/** Botão flutuante do WhatsApp no canto inferior direito das páginas da loja (não aparece no painel). */
export function WhatsAppFab() {
  const pathname = useRouterState({ select: (st) => st.location.pathname });
  const { data: s } = useQuery(settingsQuery);
  const near = useNearestStore();
  const consent = useConsent();
  if (pathname.startsWith("/admin") || pathname.startsWith("/lovable")) return null;
  const slug = pathname.startsWith("/moto/") ? (pathname.split("/")[2] ?? null) : null;
  const moto = slug ? (products.find((p) => p.slug === slug) ?? null) : null;
  const href = waLink(near.whatsapp || s?.whatsapp_number || "", moto ? `Olá, Lima! Tenho interesse na ${moto.name}.` : "Olá, Lima! Vim pelo site.");
  if (!href) return null;
  // No celular, sobe para não cobrir a barra fixa do rodapé nem o aviso de cookies.
  const bar = pathname === "/" || !!slug;
  const banner = !!s?.meta_pixel_id && consent === null;
  const bottom = banner ? "bottom-[calc(env(safe-area-inset-bottom)+228px)]" : bar ? "bottom-[calc(env(safe-area-inset-bottom)+84px)]" : "bottom-[calc(env(safe-area-inset-bottom)+16px)]";
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label="Falar no WhatsApp"
      onClick={() => track("Contact", moto ? { content_name: moto.name } : {})}
      className={cn("fixed right-3 z-40 flex h-14 w-14 items-center justify-center gap-2 rounded-full bg-[#25D366] text-white shadow-[0_6px_20px_rgba(0,0,0,0.25)] transition-transform hover:scale-105 active:scale-95 md:bottom-6 md:right-6 md:w-auto md:px-5", bottom)}>
      <WhatsAppIcon className="h-7 w-7" />
      <span className="hidden text-[15px] font-semibold md:inline">Fale no WhatsApp</span>
    </a>
  );
}
