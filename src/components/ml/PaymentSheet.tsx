import { CreditCard, HandCoins, QrCode } from "lucide-react";
import { depotsText } from "@/config/store";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { cardPlan, useSettings, type LiveProduct } from "@/lib/api";
import { depositFor } from "@/lib/order-rules";
import { orList } from "@/lib/format";
import { moneyCents } from "./Price";

/** "Meios de pagamento": à vista, pague na entrega e as parcelas do cartão (só o valor de cada parcela). */
export function PaymentSheet({ p, children }: { p: LiveProduct; children: React.ReactNode }) {
  const s = useSettings();
  const plan = cardPlan(p, s);
  const deposit = depositFor(p.price, s.deposit_cents);
  const codOn = s.cod_enabled && (deposit === 0 || s.deposit_available);
  const box = "rounded-2xl bg-surface p-4";
  return (
    <Drawer shouldScaleBackground={false}>
      <DrawerTrigger asChild>{children}</DrawerTrigger>
      <DrawerContent className="mx-auto max-h-[88vh] max-w-lg">
        <div className="space-y-3 overflow-y-auto px-5 pb-8">
          <DrawerHeader className="px-0 text-left">
            <DrawerTitle className="headline text-[24px]">Meios de pagamento</DrawerTitle>
            <DrawerDescription>{p.name}</DrawerDescription>
          </DrawerHeader>

          <section className={box}>
            <h3 className="flex items-center gap-2 text-[15px] font-semibold"><QrCode className="h-5 w-5 text-primary" />À vista</h3>
            <p className="mt-1 text-[22px] font-semibold tracking-tight">{moneyCents(p.price)}</p>
            {s.pix_available && <p className="text-sm text-muted-foreground">No Pix, com aprovação na hora.</p>}
          </section>

          {codOn && (
            <section className={box}>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold"><HandCoins className="h-5 w-5 text-primary" />Pague na entrega</h3>
              {deposit > 0 ? (
                <p className="mt-1 text-sm">Reserve com <strong>{moneyCents(deposit)} no Pix</strong> e pague o restante, <strong>{moneyCents(p.price - deposit)}</strong>, quando a moto chegar, em {orList(s.cod_methods)}. O sinal é descontado do total.</p>
              ) : <p className="mt-1 text-sm">Você paga quando a moto chegar, em {orList(s.cod_methods)}.</p>}
              <p className="mt-1 text-xs text-muted-foreground">Para entregas até {s.pay_on_delivery_max_km} km de um dos nossos galpões ({depotsText()}). Retirando na loja não tem sinal: você paga quando retirar.</p>
            </section>
          )}

          {plan.length > 0 && (
            <section className={box}>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold"><CreditCard className="h-5 w-5 text-primary" />Cartão de crédito</h3>
              <p className="mt-1 text-sm text-muted-foreground">Em até {plan.at(-1)!.n}x. Você paga na página segura do Asaas.</p>
              <ul className="mt-2 grid grid-cols-2 gap-x-4 text-sm">
                {plan.map((i) => (
                  <li key={i.n} className="flex justify-between border-t border-black/5 py-2">
                    <span>{i.n}x</span><span className="font-medium">{moneyCents(i.perCents)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
