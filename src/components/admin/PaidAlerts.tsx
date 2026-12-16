import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, BellRing } from "lucide-react";
import { toast } from "sonner";
import { adminPaidAlerts } from "@/lib/admin.functions";
import type { PaidAlert } from "@/lib/paid-alerts";

const SINCE = "lima:alertas:desde";
const SEEN = "lima:alertas:vistos";
const EVERY_MS = 20_000;
/** Volta 1 minuto a cada consulta para não perder pagamento na virada; os repetidos são ignorados. */
const OVERLAP_MS = 60_000;

const read = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* sem armazenamento */ } };

// O navegador só deixa tocar som depois de um clique ou tecla na página.
let audio: AudioContext | null = null;
function unlockAudio() {
  try { audio ??= new AudioContext(); void audio.resume(); } catch { /* sem áudio */ }
}
function chime() {
  const ctx = audio;
  if (!ctx || ctx.state !== "running") return;
  const t0 = ctx.currentTime;
  [[880, 0], [1318.5, 0.16], [1760, 0.32]].forEach(([freq, delay]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq!;
    gain.gain.setValueAtTime(0.0001, t0 + delay!);
    gain.gain.exponentialRampToValueAtTime(0.3, t0 + delay! + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay! + 0.6);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0 + delay!);
    osc.stop(t0 + delay! + 0.65);
  });
}

/**
 * Alerta de pagamento no painel: com o painel aberto, confere a cada 20 s se entrou sinal ou venda paga.
 * Quando entra: som, aviso na tela com o pedido, contador no título da aba e notificação do navegador
 * (se o admin permitir). Só funciona com o painel aberto.
 */
export function PaidAlerts() {
  const fetchAlerts = useServerFn(adminPaidAlerts);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("unsupported");
  const unread = useRef(0);
  const baseTitle = useRef<string | null>(null);

  const open = (orderNumber: string) => navigate({ to: "/admin/pedido/$numero", params: { numero: orderNumber } });

  function resetTitle() {
    if (baseTitle.current != null) { document.title = baseTitle.current; baseTitle.current = null; }
    unread.current = 0;
  }

  function announce(list: PaidAlert[]) {
    void qc.invalidateQueries();
    chime();
    for (const a of list) {
      toast.success(a.title, {
        description: <span className="whitespace-pre-line">{a.body}</span>,
        duration: 120_000,
        action: { label: "Abrir", onClick: () => open(a.orderNumber) },
      });
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          const n = new Notification(a.title, { body: a.body, tag: a.key, icon: "/brand/lima-logo.png" });
          n.onclick = () => { window.focus(); open(a.orderNumber); n.close(); };
        } catch { /* Chrome no Android só notifica por service worker: fica o som e o aviso na tela */ }
      }
    }
    if (document.hidden) {
      baseTitle.current ??= document.title;
      unread.current += list.length;
      document.title = `(${unread.current}) Pagamento recebido · Painel Lima`;
    }
  }

  useEffect(() => {
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);

    let stop = false;
    async function tick() {
      const since = read(SINCE);
      try {
        const r = await fetchAlerts({ data: { since } });
        if (stop) return;
        let seen: string[] = [];
        try { seen = JSON.parse(read(SEEN) ?? "[]"); } catch { seen = []; }
        const known = new Set(seen);
        const fresh = r.alerts.filter((a) => !known.has(a.key));
        write(SEEN, JSON.stringify([...seen, ...fresh.map((a) => a.key)].slice(-200)));
        write(SINCE, new Date(Date.parse(r.now) - OVERLAP_MS).toISOString());
        if (since && fresh.length) announce(fresh);
      } catch { /* sem conexão: tenta de novo no próximo ciclo */ }
    }
    void tick();
    const timer = setInterval(tick, EVERY_MS);
    const onVisible = () => { if (!document.hidden) { resetTitle(); void tick(); } };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function enable() {
    unlockAudio();
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try { setPerm(await Notification.requestPermission()); } catch { /* navegador sem notificação */ }
    }
    setTimeout(chime, 60);
    toast.success("Alertas de pagamento ligados", {
      description: "Com o painel aberto, quando um sinal ou uma venda for paga, toca este som e aparece um aviso aqui.",
    });
  }

  return (
    <button type="button" onClick={enable} title="Testar o alerta de pagamento"
      className="ml-auto flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-sm text-ink-muted hover:text-ink-foreground lg:px-3">
      {perm === "granted" ? <BellRing className="h-4 w-4" aria-hidden /> : <Bell className="h-4 w-4" aria-hidden />}
      <span className="hidden sm:inline md:hidden lg:inline">{perm === "granted" ? "Alertas ligados" : "Ativar alertas"}</span>
      <span className="sr-only sm:hidden">Alertas de pagamento</span>
    </button>
  );
}
