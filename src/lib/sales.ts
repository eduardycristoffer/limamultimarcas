// Vendas reais para o aviso "Cliente de tal cidade comprou". Só entra venda confirmada:
// pedido do site com pagamento (ou sinal) recebido e venda feita na loja lançada no painel.
// Pedido que ainda está acontecendo (aguardando pagamento) não conta. Nada de nome do cliente.

export type PublicSale = {
  id: string;
  slug: string;
  city: string;
  uf: string;
  /** Quando a venda foi confirmada (ISO). */
  at: string;
  /** "site": pedido pago no site. "loja": venda lançada no painel. */
  source: "site" | "loja";
};

export type SaleOrderRow = {
  id: string; product_slug: string; status: string; stock_reserved: boolean | null;
  city: string | null; uf: string | null; delivery_method: string | null; store_slug: string | null;
  paid_at: string | null; deposit_paid_at: string | null; delivered_at: string | null; created_at: string;
};
export type StoreSaleRow = { id: string; product_slug: string; city: string; uf: string; sold_at: string };

/** Status em que o pedido já é uma venda (o estoque já foi baixado). */
export const CONFIRMED_STATUSES = ["pago", "aguardando_entrega", "aguardando_retirada", "entregue"] as const;

/** Junta pedidos pagos e vendas da loja, da mais nova para a mais antiga. */
export function buildPublicSales(
  orders: SaleOrderRow[], storeSales: StoreSaleRow[],
  storeCity: (slug: string | null) => { city: string; uf: string } | null, limit = 20,
): PublicSale[] {
  const fromOrders = orders.flatMap((o): PublicSale[] => {
    if (!(CONFIRMED_STATUSES as readonly string[]).includes(o.status) || !o.stock_reserved) return [];
    const at = o.paid_at ?? o.deposit_paid_at ?? (o.status === "entregue" ? o.delivered_at : null);
    if (!at) return []; // reservado sem pagamento: ainda não é venda
    const place = o.delivery_method === "pickup" ? storeCity(o.store_slug) : o.city && o.uf ? { city: o.city, uf: o.uf } : null;
    return place ? [{ id: `p-${o.id}`, slug: o.product_slug, city: place.city, uf: place.uf.toUpperCase(), at, source: "site" }] : [];
  });
  const fromStore = storeSales.map((s): PublicSale => ({ id: `l-${s.id}`, slug: s.product_slug, city: s.city, uf: s.uf.toUpperCase(), at: s.sold_at, source: "loja" }));
  return [...fromOrders, ...fromStore].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** "há 5 minutos", "há 2 horas", "ontem", "há 3 dias". */
export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (min < 2) return "agora há pouco";
  if (min < 60) return `há ${min} minutos`;
  const h = Math.round(min / 60);
  if (h < 24) return h === 1 ? "há 1 hora" : `há ${h} horas`;
  const d = Math.round(h / 24);
  if (d === 1) return "ontem";
  if (d < 30) return `há ${d} dias`;
  return "há mais de um mês";
}
