import { useEffect, useRef, useState } from "react";
import { useBlocker } from "@tanstack/react-router";
import { HandCoins, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { moneyCents } from "./Price";
import { payMethodsText } from "@/lib/format";

const KEY = "lima:oferta-saida";
const alreadyShown = () => { try { return !!sessionStorage.getItem(KEY); } catch { return false; } };

/**
 * Quando o cliente tenta sair sem pagar (voltar no navegador, sair por outro link do site ou,
 * no computador, levar o mouse para fechar a aba), oferece pagar na entrega. Aparece uma vez por visita.
 */
export function ExitOffer({ enabled, allowPath, deposit, balance, methods, payLabel, pickup = false, onAccept }: {
  enabled: boolean;
  /** Caminhos para onde a saída é parte normal da compra (ex.: a página do pedido). */
  allowPath?: (pathname: string) => boolean;
  deposit: number; balance: number; methods: string[];
  /** "o Pix" / "o cartão": texto do botão de continuar. */
  payLabel: string;
  /** Retirada na loja: textos falam em "retirar" no lugar de "chegar". */
  pickup?: boolean;
  onAccept: () => Promise<void> | void;
}) {
  const shown = useRef(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { shown.current = alreadyShown(); }, []);
  const mark = () => { shown.current = true; try { sessionStorage.setItem(KEY, "1"); } catch { /* sem armazenamento */ } };

  const blocker = useBlocker({
    shouldBlockFn: ({ next }) => enabled && !shown.current && !(allowPath?.(next.pathname) ?? false),
    withResolver: true,
  });
  useEffect(() => { if (blocker.status === "blocked") { mark(); setOpen(true); } }, [blocker.status]);

  // Computador: o mouse saiu pela parte de cima da janela (rumo às abas ou ao "fechar").
  useEffect(() => {
    if (!enabled) return;
    const h = (e: MouseEvent) => { if (!shown.current && e.clientY <= 0 && !e.relatedTarget) { mark(); setOpen(true); } };
    document.addEventListener("mouseout", h);
    return () => document.removeEventListener("mouseout", h);
  }, [enabled]);

  const leave = () => { setOpen(false); if (blocker.status === "blocked") blocker.proceed(); };
  const accept = async () => {
    setBusy(true);
    try {
      if (blocker.status === "blocked") blocker.reset();
      await onAccept();
      setOpen(false);
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) leave(); }}>
      <DialogContent className="max-w-md rounded-3xl p-7">
        <DialogHeader>
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft"><HandCoins className="h-7 w-7 text-primary" aria-hidden /></span>
          <DialogTitle className="headline text-center text-[26px]">Prefere pagar quando receber?</DialogTitle>
          <DialogDescription className="text-center text-[15px] text-foreground/80">
            {deposit > 0
              ? <>Reserve sua moto com <strong>{moneyCents(deposit)} no Pix</strong> e pague os outros <strong>{moneyCents(balance)}</strong> {pickup ? "na retirada" : "quando ela chegar"}, em {payMethodsText(methods)}.</>
              : <>Você não paga nada agora: paga {pickup ? "quando retirar a moto" : "quando a moto chegar"}, em {payMethodsText(methods)}.</>}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 space-y-2">
          <button type="button" onClick={accept} disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-[16px] font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}Quero pagar {pickup ? "na retirada" : "na entrega"}
          </button>
          <button type="button" onClick={leave} disabled={busy} className="h-11 w-full rounded-full text-[15px] text-link hover:underline">
            {blocker.status === "blocked" ? "Sair mesmo assim" : `Continuar com ${payLabel}`}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
