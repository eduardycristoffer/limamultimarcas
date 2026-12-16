import { WhatsAppIcon } from "@/components/lima/WhatsAppIcon";
import { products } from "@/data/products";
import { ago } from "@/lib/dashboard";
import { maskPhone } from "@/lib/format";
import { followUpLink } from "@/lib/visitor-rules";

type Row = {
  id: string; name: string | null; phone: string | null; email: string | null; product_slug: string | null; color: string | null;
  delivery_method: string | null; payment_method: string | null; last_seen_at: string;
};
const PAY: Record<string, string> = { pix: "Pix", cartao: "cartão", pagar_na_entrega: "pagar na entrega", pagar_na_loja: "pagar na loja" };

/** Quem deixou contato e não fechou o pedido, com o que escolheu e o botão de chamar. */
export function Unfinished({ rows, now }: { rows: Row[]; now: Date }) {
  return (
    <ul className="divide-y divide-border rounded-lg bg-card px-4 shadow-card">
      {rows.map((v) => {
        const moto = products.find((p) => p.slug === v.product_slug)?.name ?? null;
        const wa = followUpLink(v.phone, v.name, moto);
        const title = v.name || (v.phone ? maskPhone(v.phone) : v.email) || "Sem nome";
        const chose = [
          moto && `${moto}${v.color ? ` ${v.color.toLowerCase()}` : ""}`,
          v.payment_method ? `${v.delivery_method === "pickup" ? "retirar e " : ""}${PAY[v.payment_method] ?? v.payment_method}` : null,
        ].filter(Boolean).join(" · ");
        return (
          <li key={v.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{title}</p>
              <p className="text-sm text-muted-foreground">{chose || "Deixou o contato"} · {ago(v.last_seen_at, now)}</p>
              <p className="text-sm tabular-nums">{v.phone ? maskPhone(v.phone) : v.email}{v.phone && !wa && <span className="text-destructive"> · número incompleto</span>}</p>
            </div>
            {wa && (
              <a href={wa} target="_blank" rel="noreferrer" aria-label={`Chamar ${title} no WhatsApp`} title="Chamar no WhatsApp"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border text-success-strong hover:bg-muted"><WhatsAppIcon /></a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
