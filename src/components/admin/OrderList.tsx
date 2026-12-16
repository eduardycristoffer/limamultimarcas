import { Link } from "@tanstack/react-router";
import { MapPin, Store, Truck } from "lucide-react";
import { METHOD_LABEL, StatusBadge } from "./AdminShell";
import { WhatsAppIcon } from "@/components/lima/WhatsAppIcon";
import { ago } from "@/lib/dashboard";
import { money } from "@/lib/format";

export type OrderListRow = {
  order_number: string; customer_name: string; customer_phone?: string | null; product_name: string; quantity?: number | null;
  total_cents: number; deposit_cents?: number | null; balance_cents?: number | null; deposit_paid_at?: string | null;
  status: string; payment_method: string; delivery_method?: string | null; city?: string | null; uf?: string | null; created_at: string;
};

export const whatsappLink = (phone: string, name: string, orderNumber: string) =>
  `https://wa.me/55${phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Olá, ${name.trim().split(" ")[0]}! Aqui é da Lima Multimarcas, sobre o pedido ${orderNumber}.`)}`;

/** Lista de pedidos do painel. `whatsapp` mostra o botão para chamar o cliente direto da lista. */
export function OrderList({ rows, empty = "Nenhum pedido ainda.", whatsapp = false, now = new Date() }: { rows: OrderListRow[]; empty?: string; whatsapp?: boolean; now?: Date }) {
  if (!rows.length) return <p className="rounded-lg bg-card p-6 text-center text-muted-foreground shadow-card">{empty}</p>;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg bg-card shadow-card">
      {rows.map((o) => {
        const pickup = o.delivery_method === "pickup";
        const place = [o.city, o.uf].filter(Boolean).join("/");
        const owes = (o.status === "aguardando_entrega" || o.status === "aguardando_retirada") && (o.balance_cents ?? 0) > 0;
        const Way = pickup ? Store : Truck;
        return (
          <li key={o.order_number} className="flex items-stretch">
            <Link to="/admin/pedido/$numero" params={{ numero: o.order_number }} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 p-4 hover:bg-muted">
              <div className="min-w-0">
                <p className="truncate font-semibold">{o.customer_name}</p>
                <p className="truncate text-sm text-muted-foreground">{(o.quantity ?? 1) > 1 ? `${o.quantity}× ` : ""}{o.product_name}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                  {place && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden />{place}</span>}
                  {o.delivery_method && <span className="inline-flex items-center gap-1"><Way className="h-3.5 w-3.5" aria-hidden />{pickup ? "Retira na loja" : "Entrega"}</span>}
                  <span>{METHOD_LABEL[o.payment_method] ?? o.payment_method}</span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{o.order_number} · <time dateTime={o.created_at} title={new Date(o.created_at).toLocaleString("pt-BR")}>{ago(o.created_at, now)}</time></p>
              </div>
              <div className="text-right">
                <p className="font-bold">{money(o.total_cents)}</p>
                <StatusBadge status={o.status} />
                {owes && <p className="mt-1 text-xs font-semibold text-primary">Falta {money(o.balance_cents ?? 0)}</p>}
                {o.status === "aguardando_sinal" && <p className="mt-1 text-xs text-muted-foreground">Sinal de {money(o.deposit_cents ?? 0)}</p>}
              </div>
            </Link>
            {whatsapp && o.customer_phone && (
              <a href={whatsappLink(o.customer_phone, o.customer_name, o.order_number)} target="_blank" rel="noreferrer" aria-label={`Chamar ${o.customer_name} no WhatsApp`} title="Chamar no WhatsApp"
                className="flex w-14 shrink-0 items-center justify-center border-l border-border text-success-strong hover:bg-muted"><WhatsAppIcon /></a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
