import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Check, ChevronDown, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AdminShell, useMe } from "@/components/admin/AdminShell";
import { WhatsAppIcon } from "@/components/lima/WhatsAppIcon";
import { Button } from "@/components/ui/button";
import { products } from "@/data/products";
import { adminDeleteVisitor, adminLeads, adminMarkContacted, adminVisitorEvents } from "@/lib/admin.functions";
import { isPhone, maskPhone } from "@/lib/format";
import { followUpLink, FUNNEL, KIND_LABEL, originLabel, visitorKind, type EventType } from "@/lib/visitor-rules";

export const Route = createFileRoute("/_authenticated/admin/leads")({
  head: () => ({ meta: [{ title: "Leads — Painel Lima" }, { name: "description", content: "Visitantes e contatos da loja." }, { property: "og:title", content: "Leads" }, { property: "og:description", content: "Painel" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Leads,
});

type Data = Awaited<ReturnType<typeof adminLeads>>;
type Visitor = Data["recent"][number];
const PERIODS = [{ days: 1, label: "Hoje" }, { days: 7, label: "7 dias" }, { days: 30, label: "30 dias" }] as const;
const moto = (slug: string | null) => products.find((p) => p.slug === slug)?.name ?? null;
const clock = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const duration = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`);
const EVENT_TEXT: Record<EventType, string> = { page: "Abriu", click: "Tocou em", scroll: "Rolou até", step: "Chegou no passo", field: "", choice: "Escolheu", error: "Travou:", order: "Fez o", whatsapp: "", human: "", leave: "Saiu da tela" };
const pageName = (path: string | null) => {
  if (!path || path === "/") return "a página inicial";
  if (path.startsWith("/moto/")) return `a ${moto(path.split("/")[2] ?? null) ?? "moto"}`;
  return ({ "/checkout": "o checkout", "/pedido": "a página do pedido", "/privacidade": "a privacidade" } as Record<string, string>)[path] ?? path;
};

function Leads() {
  const [days, setDays] = useState<1 | 7 | 30>(1);
  const fn = useServerFn(adminLeads);
  const q = useQuery({ queryKey: ["admin", "leads", days], queryFn: () => fn({ data: { days } }), refetchInterval: 15_000, placeholderData: (prev) => prev });
  return (
    <AdminShell area="leads" title="Leads">
      <div className="mb-4 flex gap-2" role="tablist" aria-label="Período">
        {PERIODS.map((p) => (
          <button key={p.days} type="button" role="tab" aria-selected={days === p.days} onClick={() => setDays(p.days)}
            className={`h-10 rounded-full border px-4 text-sm font-medium ${days === p.days ? "border-ink bg-ink text-ink-foreground" : "border-border bg-card hover:bg-muted"}`}>{p.label}</button>
        ))}
      </div>
      {q.isPending ? <div className="h-60 animate-pulse rounded-lg bg-card" /> : q.isError ? <p className="text-destructive">Não foi possível carregar.</p> : <Content d={q.data} />}
    </AdminShell>
  );
}

function Box({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg bg-card p-4 shadow-card md:p-5">
      <h2 className="font-bold">{title}</h2>
      {hint && <p className="mb-3 text-sm text-muted-foreground">{hint}</p>}
      <div className={hint ? "" : "mt-3"}>{children}</div>
    </section>
  );
}

function Content({ d }: { d: Data }) {
  const s = d.summary;
  const cards = [
    { label: "No site agora", value: s.online },
    { label: "Visitantes", value: s.visitors },
    { label: "Mexeram na tela", value: s.people },
    { label: "Robôs", value: s.robots },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((c) => <div key={c.label} className="rounded-lg bg-card p-4 shadow-card"><p className="text-sm text-muted-foreground">{c.label}</p><p className="text-2xl font-bold tabular-nums">{c.value}</p></div>)}
      </div>
      {(s.noTouch > 0 || s.abroad > 0) && (
        <p className="text-sm text-muted-foreground">{s.noTouch > 0 && `${s.noTouch} abriram e saíram sem tocar na tela (pode ser toque sem querer no anúncio ou robô). `}{s.abroad > 0 && `${s.abroad} vieram de fora do Brasil. `}A equipe logada não entra nas contas.</p>
      )}

      <Box title="Para chamar" hint="Deixaram celular ou e-mail e ainda não fizeram o pedido.">
        {d.toCall.length === 0 ? <p className="text-sm text-muted-foreground">Ninguém por enquanto.</p>
          : <ul className="divide-y divide-border">{d.toCall.map((v) => <Person key={v.id} v={v} now={d.now} />)}</ul>}
      </Box>

      <Box title="Até onde chegaram">
        <ul className="space-y-2">
          {FUNNEL.map((label, i) => {
            const n = s.funnel[i] ?? 0, pct = s.visitors ? Math.round((n / s.visitors) * 100) : 0;
            return (
              <li key={label} className="text-sm">
                <div className="flex justify-between gap-3"><span>{label}</span><span className="tabular-nums"><strong>{n}</strong> <span className="text-muted-foreground">· {pct}%</span></span></div>
                <div className="mt-1 h-2 rounded-full bg-muted" aria-hidden><div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
              </li>
            );
          })}
        </ul>
      </Box>

      <Box title="De qual anúncio ou site vieram">
        {s.origins.length === 0 ? <p className="text-sm text-muted-foreground">Sem visitas no período.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted-foreground"><th className="py-1 pr-3 font-medium">Origem</th><th className="px-2 text-right font-medium">Visitas</th><th className="px-2 text-right font-medium">Pessoas</th><th className="px-2 text-right font-medium">Checkout</th><th className="px-2 text-right font-medium">Contatos</th><th className="pl-2 text-right font-medium">Pedidos</th></tr></thead>
              <tbody className="divide-y divide-border">
                {s.origins.map((o) => <tr key={o.name}><td className="py-2 pr-3">{o.name}</td><td className="px-2 text-right tabular-nums">{o.visitors}</td><td className="px-2 text-right tabular-nums">{o.people}</td><td className="px-2 text-right tabular-nums">{o.checkout}</td><td className="px-2 text-right tabular-nums">{o.contacts}</td><td className="pl-2 text-right tabular-nums">{o.orders}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
        {d.truncated && <p className="mt-2 text-xs text-muted-foreground">Contando as 20.000 visitas mais recentes.</p>}
      </Box>

      {d.problems.length > 0 && (
        <Box title="Onde travaram" hint="Erros que apareceram para os visitantes.">
          <ul className="divide-y divide-border text-sm">{d.problems.map((p) => <li key={p.label} className="flex justify-between gap-3 py-2"><span>{p.label}</span><span className="shrink-0 text-muted-foreground">{p.people} {p.people === 1 ? "pessoa" : "pessoas"}</span></li>)}</ul>
        </Box>
      )}

      <Box title="Últimos visitantes" hint="Toque em um para ver o que fez. Quem recusou os cookies aparece só se deixou contato.">
        {d.recent.length === 0 ? <p className="text-sm text-muted-foreground">Sem visitas no período.</p>
          : <ul className="divide-y divide-border">{d.recent.map((v) => <Person key={v.id} v={v} now={d.now} />)}</ul>}
      </Box>
    </div>
  );
}

const Tag = ({ children, strong }: { children: React.ReactNode; strong?: boolean }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${strong ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}>{children}</span>
);

function Person({ v, now }: { v: Visitor; now: number }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const me = useMe();
  const mark = useServerFn(adminMarkContacted); const remove = useServerFn(adminDeleteVisitor);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "leads"] });
  const kind = visitorKind(v);
  const product = moto(v.product_slug);
  const wa = followUpLink(v.phone, v.name, product);
  const place = v.city ? `${v.city}${v.uf ? ` - ${v.uf}` : ""}` : v.country && v.country !== "BR" ? `Fora do Brasil (${v.country})` : null;
  const address = v.street ? [v.street, v.number, v.complement, v.district, v.cep].filter(Boolean).join(", ") : v.cep;
  const title = v.name || (v.phone ? maskPhone(v.phone) : v.email) || `Visitante ${v.id.slice(0, 4)}`;
  async function contacted() {
    const r = await mark({ data: { id: v.id, contacted: !v.contacted_at } });
    if (r.ok) refresh(); else toast.error("Não foi possível salvar.");
  }
  async function destroy() {
    if (!window.confirm(`Apagar ${title} e tudo o que foi registrado? Não dá para desfazer.`)) return;
    const r = await remove({ data: { id: v.id } });
    if (r.ok) { toast.success("Apagado."); refresh(); } else toast.error("Não foi possível apagar.");
  }
  return (
    <li className="py-3">
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="min-w-0 flex-1 text-left">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold">{title}</span>
            {now - Date.parse(v.last_seen_at) < 2 * 60_000 && <Tag strong>No site agora</Tag>}
            {v.is_staff && <Tag>Equipe (teste)</Tag>}
            {kind !== "pessoa" && <Tag>{KIND_LABEL[kind]}</Tag>}
            {v.order_number && <Tag strong>Pedido {v.order_number}</Tag>}
            {v.phone && !isPhone(v.phone) && <Tag>Número incompleto</Tag>}
            {v.contacted_at && <Tag>Já chamado</Tag>}
          </span>
          <span className="block text-sm text-muted-foreground">
            {[when(v.last_seen_at), originLabel(v.source, v.utm), v.device, place, product && `${product}${v.color ? ` ${v.color.toLowerCase()}` : ""}`].filter(Boolean).join(" · ")}
          </span>
          <span className="flex items-center gap-1 text-sm">{FUNNEL[v.funnel] ?? FUNNEL[0]} · {duration(v.seconds)}<ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden /></span>
        </button>
        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" aria-label={`Chamar ${title} no WhatsApp`} title="Chamar no WhatsApp"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border text-success-strong hover:bg-muted"><WhatsAppIcon /></a>
        )}
      </div>
      {open && (
        <div className="mt-2 rounded-md bg-muted/50 p-3 text-sm">
          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {v.phone && <div><dt className="inline text-muted-foreground">Celular: </dt><dd className="inline">{maskPhone(v.phone)}</dd></div>}
            {v.email && <div><dt className="inline text-muted-foreground">E-mail: </dt><dd className="inline break-all">{v.email}</dd></div>}
            {address && <div className="sm:col-span-2"><dt className="inline text-muted-foreground">Endereço: </dt><dd className="inline">{address}</dd></div>}
            {v.contacted_by && <div className="sm:col-span-2"><dt className="inline text-muted-foreground">Chamado por </dt><dd className="inline">{v.contacted_by} em {when(v.contacted_at!)}</dd></div>}
          </dl>
          <Journey id={v.id} />
          <div className="mt-3 flex flex-wrap gap-2">
            {(v.phone || v.email) && <Button variant="outline" className="h-10" onClick={contacted}><Check className="h-4 w-4" />{v.contacted_at ? "Desfazer “já chamei”" : "Já chamei"}</Button>}
            {v.order_number && <Button asChild variant="outline" className="h-10"><Link to="/admin/pedido/$numero" params={{ numero: v.order_number }}>Ver o pedido</Link></Button>}
            {me.data?.role === "admin" && <Button variant="ghost" className="h-10 text-destructive" onClick={destroy}><Trash2 className="h-4 w-4" />Apagar</Button>}
          </div>
        </div>
      )}
    </li>
  );
}

function Journey({ id }: { id: string }) {
  const fn = useServerFn(adminVisitorEvents);
  const q = useQuery({ queryKey: ["admin", "leads", "journey", id], queryFn: () => fn({ data: { id } }), refetchInterval: 15_000 });
  if (q.isPending) return <div className="mt-3 h-16 animate-pulse rounded bg-muted" />;
  if (q.isError) return <p className="mt-3 text-destructive">Não foi possível carregar.</p>;
  if (!q.data.length) return <p className="mt-3 text-muted-foreground">Sem caminho registrado.</p>;
  return (
    <ol className="mt-3 max-h-72 space-y-1 overflow-y-auto border-l-2 border-border pl-3">
      {q.data.map((e) => (
        <li key={e.id} className={e.type === "error" ? "text-destructive" : ""}>
          <span className="mr-2 tabular-nums text-muted-foreground">{clock(e.created_at)}</span>
          {[EVENT_TEXT[e.type as EventType] ?? e.type, e.type === "page" ? pageName(e.path) : e.label].filter(Boolean).join(" ")}
        </li>
      ))}
    </ol>
  );
}
