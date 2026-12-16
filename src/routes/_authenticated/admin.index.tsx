import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ArrowRight, PackageCheck } from "lucide-react";
import type { ReactNode } from "react";
import { AdminShell, useMe } from "@/components/admin/AdminShell";
import { OrderList } from "@/components/admin/OrderList";
import { Unfinished } from "@/components/admin/Unfinished";
import { adminDashboard } from "@/lib/admin.functions";
import { money } from "@/lib/format";
import { can } from "@/lib/users";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({ meta: [{ title: "Resumo — Painel Lima" }, { name: "description", content: "Resumo da loja." }, { property: "og:title", content: "Painel Lima" }, { property: "og:description", content: "Painel" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Dashboard,
});

function Dashboard() {
  const fn = useServerFn(adminDashboard);
  const me = useMe();
  const q = useQuery({ queryKey: ["admin", "dashboard"], queryFn: () => fn(), refetchInterval: 30_000 });
  const isAdmin = me.data ? can(me.data.role, "produtos") : false;
  return (
    <AdminShell area="resumo" title="Resumo">
      {q.isPending ? <div className="h-40 animate-pulse rounded-lg bg-card" /> : q.isError ? <p className="text-destructive">Não foi possível carregar.</p> : (() => {
        const d = q.data; const s = d.summary; const now = new Date(d.now);
        const nothing = !d.toDeliver.length && !d.awaitingPay.length;
        return (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi label="Vendas hoje" value={String(s.today.count)} sub={s.today.count ? money(s.today.cents) : "Nenhuma ainda"} />
              <Kpi label="Vendas em 30 dias" value={String(s.month.count)} sub={money(s.month.cents)} />
              <Kpi label="A receber na entrega" value={money(s.toReceive.cents)} sub={s.toReceive.count === 1 ? "1 pedido" : `${s.toReceive.count} pedidos`} small />
              <Kpi label="Aguardando pagamento" value={String(s.awaitingPay)} sub={s.toDeliver === 1 ? "1 a entregar ou retirar" : `${s.toDeliver} a entregar ou retirar`} />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Venda = pedido com o sinal ou o pagamento confirmado (cancelados e estornados não contam). O valor é o total do pedido.</p>

            {isAdmin && d.unmatched > 0 && (
              <p className="mt-4 flex items-start gap-2 rounded-md bg-accent p-3 text-sm text-accent-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{d.unmatched} aviso(s) de pagamento do Asaas nos últimos 7 dias sem pedido do site (cobranças feitas direto no Asaas também entram aqui). <Link to="/admin/configuracoes" className="font-semibold underline">Ver em Configurações → Asaas</Link></span></p>
            )}

            {d.unfinished.length > 0 && (
              <Section title={`Não terminaram o pedido (${d.unfinished.length})`} hint="Deixaram contato nos últimos 7 dias e ninguém marcou como chamado. Os mais perto de comprar vêm primeiro.">
                <Unfinished rows={d.unfinished} now={now} />
                <Link to="/admin/leads" className="mt-3 inline-flex h-11 items-center gap-1 text-sm font-semibold text-link">Marcar “já chamei” e ver o passo a passo em Leads<ArrowRight className="h-4 w-4" aria-hidden /></Link>
              </Section>
            )}

            <Section title="Para fazer agora" hint={nothing ? undefined : "Do mais antigo para o mais novo."}>
              {nothing && <p className="flex items-center gap-2 rounded-lg bg-card p-5 text-muted-foreground shadow-card"><PackageCheck className="h-5 w-5 text-success-strong" aria-hidden />Tudo em dia: nenhuma entrega pendente e ninguém esperando para pagar.</p>}
              {d.toDeliver.length > 0 && <>
                <h3 className="mb-2 text-sm font-semibold">Entregar ou separar para retirada ({d.toDeliver.length})</h3>
                <OrderList rows={d.toDeliver} whatsapp now={now} />
              </>}
              {d.awaitingPay.length > 0 && <>
                <h3 className={`mb-2 text-sm font-semibold ${d.toDeliver.length ? "mt-5" : ""}`}>Cliente ainda não pagou ({d.awaitingPay.length})</h3>
                <OrderList rows={d.awaitingPay} whatsapp now={now} />
              </>}
            </Section>

            {d.lowStock.length > 0 && (
              <Section title="Estoque acabando" hint="Motos ativas no site com 1 unidade ou nenhuma.">
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {d.lowStock.map((p) => (
                    <li key={p.slug} className="flex items-center justify-between gap-3 rounded-lg bg-card px-4 py-3 shadow-card">
                      <span className="min-w-0 truncate text-sm font-medium">{p.name}</span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${p.stock <= 0 ? "bg-destructive text-destructive-foreground" : "bg-accent text-accent-foreground"}`}>{p.stock <= 0 ? "Sem estoque" : "Resta 1"}</span>
                    </li>
                  ))}
                </ul>
                {isAdmin && <Link to="/admin/produtos" className="mt-3 inline-flex h-11 items-center gap-1 text-sm font-semibold text-link">Ajustar estoque em Produtos<ArrowRight className="h-4 w-4" aria-hidden /></Link>}
              </Section>
            )}

            <Section title="Últimos pedidos">
              <OrderList rows={d.latest} now={now} />
              <Link to="/admin/pedidos" className="mt-3 inline-flex h-11 items-center gap-1 text-sm font-semibold text-link">Ver todos os pedidos<ArrowRight className="h-4 w-4" aria-hidden /></Link>
            </Section>
          </>
        );
      })()}
    </AdminShell>
  );
}

const Kpi = ({ label, value, sub, small = false }: { label: string; value: string; sub: string; small?: boolean }) => (
  <div className="rounded-lg bg-card p-4 shadow-card">
    <p className="text-sm text-muted-foreground">{label}</p>
    <p className={`font-bold leading-tight ${small ? "mt-1 text-xl sm:text-2xl" : "text-3xl"}`}>{value}</p>
    <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
  </div>
);
const Section = ({ title, hint, children }: { title: string; hint?: string | undefined; children: ReactNode }) => (
  <section className="mt-7">
    <h2 className="text-lg font-semibold">{title}</h2>
    {hint ? <p className="mb-3 text-sm text-muted-foreground">{hint}</p> : <div className="mb-3" />}
    {children}
  </section>
);
