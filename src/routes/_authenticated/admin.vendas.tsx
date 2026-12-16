import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AdminShell, adminInput } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { adminAddStoreSale, adminDeleteStoreSale, adminListProducts, adminListStoreSales } from "@/lib/admin.functions";
import { getProduct } from "@/data/products";
import { getStore, stores } from "@/config/store";

export const Route = createFileRoute("/_authenticated/admin/vendas")({
  head: () => ({ meta: [{ title: "Vendas na loja — Painel Lima" }, { name: "description", content: "Vendas feitas nas lojas." }, { property: "og:title", content: "Vendas na loja" }, { property: "og:description", content: "Painel" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: StoreSales,
});

const today = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const OUTRA = "__outra__";

function StoreSales() {
  const listFn = useServerFn(adminListStoreSales);
  const productsFn = useServerFn(adminListProducts);
  const addFn = useServerFn(adminAddStoreSale);
  const delFn = useServerFn(adminDeleteStoreSale);
  const qc = useQueryClient();
  const sales = useQuery({ queryKey: ["admin", "store-sales"], queryFn: () => listFn() });
  const products = useQuery({ queryKey: ["admin", "products"], queryFn: () => productsFn() });
  const [slug, setSlug] = useState("");
  const [qty, setQty] = useState("1");
  const [store, setStore] = useState(stores[0]!.slug);
  const [city, setCity] = useState("");
  const [uf, setUf] = useState("");
  const [day, setDay] = useState(today());
  const [busy, setBusy] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["catalog"] }); qc.invalidateQueries({ queryKey: ["vendas"] }); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!slug) return void toast.error("Escolha a moto.");
    const st = store === OUTRA ? null : getStore(store);
    const place = st ? { city: st.city, uf: st.uf } : { city: city.trim(), uf: uf.trim().toUpperCase() };
    if (place.city.length < 2 || place.uf.length !== 2) return void toast.error("Informe a cidade e a UF do cliente.");
    setBusy(true);
    try {
      const r = await addFn({ data: { slug, quantity: Math.max(1, parseInt(qty, 10) || 1), storeSlug: st?.slug ?? null, city: place.city, uf: place.uf, soldAt: day } });
      if (r.ok) { toast.success("Venda lançada. O estoque do site já baixou."); setQty("1"); refresh(); } else toast.error(r.error);
    } catch { toast.error("Confira os campos."); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!confirm("Apagar esta venda? O estoque volta.")) return;
    const r = await delFn({ data: { id } });
    if (r.ok) { toast.success("Venda apagada e estoque devolvido."); refresh(); } else toast.error(r.error);
  }

  return (
    <AdminShell area="vendas" title="Vendas na loja">
      <p className="mb-4 max-w-2xl text-sm text-muted-foreground">
        Lance aqui cada moto vendida na loja. Ela aparece no aviso “Cliente de tal cidade comprou” do site (sem o nome do cliente) e o estoque do site baixa na hora.
        As vendas pagas pelo site entram sozinhas. Lance só vendas que aconteceram de verdade.
      </p>
      <form onSubmit={submit} className="grid gap-3 rounded-lg bg-card p-4 shadow-card md:grid-cols-6">
        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium" htmlFor="v-moto">Moto</label>
          <select id="v-moto" value={slug} onChange={(e) => setSlug(e.target.value)} className={adminInput}>
            <option value="">Escolha…</option>
            {(products.data ?? []).map((p) => <option key={p.slug} value={p.slug}>{p.name} (estoque {p.stock})</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="v-qtd">Quantidade</label>
          <input id="v-qtd" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} className={adminInput} />
        </div>
        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium" htmlFor="v-loja">Onde o cliente mora</label>
          <select id="v-loja" value={store} onChange={(e) => setStore(e.target.value)} className={adminInput}>
            {stores.map((s) => <option key={s.slug} value={s.slug}>{s.city} - {s.uf} (cidade da {s.name})</option>)}
            <option value={OUTRA}>Outra cidade…</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="v-dia">Data da venda</label>
          <input id="v-dia" type="date" max={today()} value={day} onChange={(e) => setDay(e.target.value)} className={adminInput} />
        </div>
        {store === OUTRA && (
          <>
            <div className="md:col-span-4"><label className="mb-1 block text-sm font-medium" htmlFor="v-cidade">Cidade do cliente</label><input id="v-cidade" value={city} onChange={(e) => setCity(e.target.value)} className={adminInput} /></div>
            <div><label className="mb-1 block text-sm font-medium" htmlFor="v-uf">UF</label><input id="v-uf" maxLength={2} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} className={adminInput} /></div>
          </>
        )}
        <Button type="submit" variant="buy" className="h-11 md:col-span-6 md:w-60" disabled={busy}>{busy ? "Lançando..." : "Lançar venda"}</Button>
      </form>

      <h2 className="mb-2 mt-6 font-semibold">Últimas vendas lançadas</h2>
      {sales.isPending ? <div className="h-24 animate-pulse rounded-lg bg-card" /> : (sales.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma venda lançada ainda.</p> : (
        <ul className="divide-y divide-border rounded-lg bg-card shadow-card">
          {sales.data!.map((s) => (
            <li key={s.id} className="flex items-center gap-3 p-3 text-sm">
              <span className="min-w-0 flex-1"><strong>{getProduct(s.product_slug)?.name ?? s.product_slug}</strong>{s.quantity > 1 ? ` × ${s.quantity}` : ""} · cliente de {s.city} - {s.uf}<span className="block text-xs text-muted-foreground">{new Date(s.sold_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span></span>
              <button type="button" onClick={() => remove(s.id)} aria-label="Apagar venda" className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
