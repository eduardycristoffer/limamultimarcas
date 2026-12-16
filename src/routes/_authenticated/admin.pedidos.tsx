import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { AdminShell, adminInput, METHOD_LABEL, useMe } from "@/components/admin/AdminShell";
import { adminListOrders } from "@/lib/admin.functions";
import { OrderList } from "@/components/admin/OrderList";
import { GROUP_LABEL, groupOf, type OrderGroup } from "@/lib/dashboard";

export const Route = createFileRoute("/_authenticated/admin/pedidos")({
  head: () => ({ meta: [{ title: "Pedidos — Painel Lima" }, { name: "description", content: "Pedidos da loja." }, { property: "og:title", content: "Pedidos" }, { property: "og:description", content: "Painel" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Orders,
});

const GROUPS: OrderGroup[] = ["todos", "a_pagar", "a_entregar", "concluidos", "perdidos"];
const METHODS = ["pix", "cartao", "pagar_na_entrega", "pagar_na_loja"];

function Orders() {
  const fn = useServerFn(adminListOrders);
  const me = useMe();
  const [group, setGroup] = useState<OrderGroup>("todos"); const [method, setMethod] = useState(""); const [q, setQ] = useState("");
  const query = useQuery({ queryKey: ["admin", "orders", method, q], queryFn: () => fn({ data: { method: method || undefined, q: q.trim() || undefined } }), enabled: me.isSuccess, placeholderData: (prev) => prev });
  const rows = useMemo(() => query.data ?? [], [query.data]);
  const counts = useMemo(() => {
    const c: Record<OrderGroup, number> = { todos: rows.length, a_pagar: 0, a_entregar: 0, concluidos: 0, perdidos: 0 };
    for (const o of rows) c[groupOf(o.status, o.delivered_at)]++;
    return c;
  }, [rows]);
  const shown = group === "todos" ? rows : rows.filter((o) => groupOf(o.status, o.delivered_at) === group);
  return (
    <AdminShell area="pedidos" title="Pedidos">
      <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <label className="sr-only" htmlFor="f-q">Buscar</label>
        <input id="f-q" type="search" placeholder="Buscar nome, nº do pedido, e-mail ou telefone" value={q} onChange={(e) => setQ(e.target.value)} className={adminInput} />
        <select aria-label="Forma de pagamento" value={method} onChange={(e) => setMethod(e.target.value)} className={adminInput}>
          <option value="">Todos os pagamentos</option>{METHODS.map((k) => <option key={k} value={k}>{METHOD_LABEL[k]}</option>)}
        </select>
      </div>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Situação do pedido">
        {GROUPS.map((g) => (
          <button key={g} type="button" role="tab" aria-selected={group === g} onClick={() => setGroup(g)}
            className={`flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium ${group === g ? "border-ink bg-ink text-ink-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}>
            {GROUP_LABEL[g]}<span className={`rounded-full px-1.5 text-xs ${group === g ? "bg-ink-foreground/20" : "bg-muted text-muted-foreground"}`}>{counts[g]}</span>
          </button>
        ))}
      </div>
      {query.isPending ? <div className="h-40 animate-pulse rounded-lg bg-card" /> : query.isError ? <p className="text-destructive">Não foi possível carregar.</p>
        : <OrderList rows={shown} whatsapp empty={rows.length ? "Nenhum pedido nesta situação." : q || method ? "Nenhum pedido encontrado com esse filtro." : "Nenhum pedido ainda."} />}
      {rows.length >= 300 && <p className="mt-3 text-xs text-muted-foreground">Mostrando os 300 pedidos mais recentes. Use a busca para achar os mais antigos.</p>}
    </AdminShell>
  );
}
