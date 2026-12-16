import { useEffect, useState } from "react";
import { WhatsAppIcon } from "@/components/lima/WhatsAppIcon";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { products } from "@/data/products";
import { isPhone, maskPhone, phoneDigits, motoArticle } from "@/lib/format";
import { track } from "@/lib/meta-pixel";
import { flush, logEvent, saveLead } from "@/lib/visitor";

const KEY = "lima:contato";
type Target = { url: string; slug: string | null };

/**
 * Antes de abrir o WhatsApp da loja, pede nome e número. Vale para qualquer link wa.me das páginas da loja
 * (não para quem já fez pedido nem para o painel). O contato é salvo enquanto a pessoa digita.
 */
export function WhatsAppGate() {
  const [target, setTarget] = useState<Target | null>(null);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (/^\/(admin|pedido|lovable)/.test(window.location.pathname) || e.ctrlKey || e.metaKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href^='https://wa.me/']") as HTMLAnchorElement | null;
      if (!a) return;
      e.preventDefault();
      const p = window.location.pathname;
      setTarget({ url: a.href, slug: p.startsWith("/moto/") ? p.split("/")[2] ?? null : null });
      logEvent("whatsapp", "Abriu o formulário do WhatsApp");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  const close = () => { logEvent("whatsapp", "Fechou o formulário sem enviar"); setTarget(null); };
  return (
    <Drawer open={!!target} onOpenChange={(o) => { if (!o) close(); }} shouldScaleBackground={false}>
      <DrawerContent className="mx-auto max-w-lg">{target && <Form target={target} onDone={() => setTarget(null)} />}</DrawerContent>
    </Drawer>
  );
}

const read = (): { name?: string; phone?: string } => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const input = "h-12 w-full rounded-xl border border-input bg-card px-4 text-[16px] focus:border-foreground/50 focus:outline-none";

function Form({ target, onDone }: { target: Target; onDone: () => void }) {
  const [saved] = useState(read);
  const [name, setName] = useState(saved.name ?? "");
  const [phone, setPhone] = useState(saved.phone ?? "");
  const [error, setError] = useState("");
  const moto = target.slug ? products.find((p) => p.slug === target.slug) ?? null : null;

  useEffect(() => {
    saveLead({
      ...(name.trim().length >= 3 ? { name: name.trim() } : {}),
      ...(isPhone(phone) ? { phone } : {}),
      ...(target.slug && (name || phone) ? { product_slug: target.slug } : {}),
    });
  }, [name, phone, target.slug]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Informe seu nome.");
    if (!isPhone(phone)) return setError("Confira o número: DDD + 9 dígitos, como (38) 99999-9999.");
    saveLead({ name: name.trim(), phone: phoneDigits(phone) });
    logEvent("whatsapp", "Enviou o formulário e foi para o WhatsApp");
    flush();
    track("Lead", moto ? { content_name: moto.name } : {});
    try { localStorage.setItem(KEY, JSON.stringify({ name: name.trim(), phone: maskPhone(phoneDigits(phone)) })); } catch { /* sem armazenamento */ }
    const link = new URL(target.url);
    // encodeURIComponent: espaço vira %20 (o "+" pode aparecer escrito na conversa).
    const url = `${link.origin}${link.pathname}?text=${encodeURIComponent(`${link.searchParams.get("text") ?? "Olá, Lima!"} Meu nome é ${name.trim()}.`)}`;
    // No celular abre na mesma aba (os navegadores de dentro do Instagram bloqueiam aba nova).
    const tab = window.matchMedia("(max-width: 767px)").matches ? null : window.open(url, "_blank");
    if (tab) tab.opener = null; else window.location.assign(url);
    onDone();
  }

  return (
    <div className="px-4 pb-6" data-clarity-mask="true">
      <DrawerHeader className="px-0 text-left">
        <DrawerTitle className="headline text-[24px]">Falar no WhatsApp</DrawerTitle>
        <DrawerDescription>{moto ? `Sobre ${motoArticle(moto.name)} ${moto.name}. ` : ""}Deixe seu nome e número e a conversa abre em seguida.</DrawerDescription>
      </DrawerHeader>
      <form onSubmit={submit} noValidate className="space-y-3">
        <label className="block"><span className="mb-1.5 block text-[13px] font-medium">Seu nome</span>
          <input autoComplete="name" value={name} onChange={(e) => { setName(e.target.value.slice(0, 80)); setError(""); }} className={input} /></label>
        <label className="block"><span className="mb-1.5 block text-[13px] font-medium">WhatsApp com DDD</span>
          <input inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" value={phone} onChange={(e) => { setPhone(maskPhone(e.target.value)); setError(""); }} className={input} /></label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button type="submit" className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#25D366] text-[16px] font-semibold text-white">
          <WhatsAppIcon />Abrir o WhatsApp
        </button>
        <p className="text-xs text-muted-foreground">Salvamos o que você digita aqui para a loja te atender. <a href="/privacidade" target="_blank" rel="noreferrer" className="text-link">Privacidade</a></p>
      </form>
    </div>
  );
}
