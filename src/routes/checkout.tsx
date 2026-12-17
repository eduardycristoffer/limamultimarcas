import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Check, ChevronDown, CreditCard, HandCoins, Loader2, Lock, MapPin, QrCode, ShieldCheck, Store, Truck } from "lucide-react";
import { toast } from "sonner";
import { ExitOffer } from "@/components/ml/ExitOffer";
import { pickColor } from "@/components/ml/ColorPicker";
import { moneyCents } from "@/components/ml/Price";
import { getBuyIntent, getTracking } from "@/lib/checkout-store";
import { isPhone, isValidCpf, maskCep, maskCpf, maskPhone, onlyDigits } from "@/lib/format";
import { storesByDistance, type ShippingQuote } from "@/lib/shipping";
import { cardPlan, catalogQuery, createOrder, quoteShipping, settingsQuery, useProducts, useSettings, type LiveProduct } from "@/lib/api";
import { depositForDelivery, paymentAvailability, type PaymentMethod } from "@/lib/order-rules";
import { locationFromQuote, setDeliveryLocation, useDeliveryLocation, useNearestStore } from "@/lib/location";
import { fbIds, getConsent, track } from "@/lib/meta-pixel";
import { depotsText, getStore, mainStore, stores, storeAddressLine } from "@/config/store";
import { productDepots } from "@/data/products";
import { cn } from "@/lib/utils";
import { flush, logEvent, saveLead } from "@/lib/visitor";

type DeliveryMethod = "full" | "pickup";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Finalizar compra — Lima Multimarcas" },
      { name: "description", content: "Finalize a compra da sua scooter elétrica na Lima Multimarcas." },
      { property: "og:title", content: "Finalizar compra — Lima Multimarcas" },
      { property: "og:description", content: "Compra segura na Lima Multimarcas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(catalogQuery), context.queryClient.ensureQueryData(settingsQuery)]),
  errorComponent: () => <div className="p-10 text-center">Não conseguimos carregar o checkout. Atualize a página.</div>,
  notFoundComponent: () => <div className="p-10 text-center">Página não encontrada.</div>,
  component: Checkout,
});

const schema = z.object({
  name: z.string().trim().min(5, "Informe seu nome completo").max(100, "Nome muito longo").refine((v) => v.includes(" "), "Informe nome e sobrenome"),
  cpf: z.string().refine(isValidCpf, "CPF inválido"),
  email: z.string().trim().email("E-mail inválido").max(255),
  phone: z.string().refine(isPhone, "Confira o celular: DDD + 9 dígitos"),
  cep: z.string().regex(/^\d{5}-\d{3}$/, "Informe o CEP"),
  street: z.string().trim().min(1, "Informe a rua").max(150),
  number: z.string().trim().min(1, "Informe o número").max(20),
  complement: z.string().max(80).optional(),
  district: z.string().trim().min(1, "Informe o bairro").max(100),
  city: z.string().max(100).optional(),
  uf: z.string().max(2).optional(),
  website: z.string().max(200).optional(),
});
type Form = z.infer<typeof schema>;

function Checkout() {
  const products = useProducts();
  const [intent, setIntent] = useState<{ p: LiveProduct; qty: number; color: string | null; cod: boolean } | null | undefined>(undefined);
  useEffect(() => {
    const b = getBuyIntent(); const p = b && products.find((x) => x.slug === b.slug);
    setIntent(p && p.stock > 0 ? { p, qty: Math.min(Math.max(1, b!.quantity), p.stock), color: pickColor(p, b!.color)?.name ?? null, cod: b!.pay === "cod" } : null);
  }, [products]);
  if (intent === undefined) return <Shell><div className="surface mx-4 mt-6 h-72 animate-pulse" /></Shell>;
  if (intent === null) return (
    <Shell><div className="surface mx-4 mt-6 p-10 text-center">
      <p className="headline text-[24px]">Você ainda não escolheu uma moto.</p>
      <Link to="/" className="mt-5 inline-flex h-12 items-center rounded-full bg-primary px-7 font-semibold text-primary-foreground">Ver as motos</Link>
    </div></Shell>
  );
  return <CheckoutFlow p={intent.p} qty={intent.qty} color={intent.color} preferCod={intent.cod} />;
}

/** Cabeçalho enxuto do checkout: voltar, logo e o selo de compra segura. */
function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-30 bg-primary text-primary-foreground">
        <div className="mx-auto grid h-14 max-w-6xl grid-cols-[1fr_auto_1fr] items-center px-2 md:h-[60px] md:px-5">
          <button type="button" aria-label="Voltar" onClick={() => router.history.back()} className="flex h-10 w-10 items-center justify-center justify-self-start rounded-full hover:bg-white/15"><ArrowLeft className="h-[22px] w-[22px]" /></button>
          <Link to="/" aria-label="Lima Multimarcas — início"><img src="/brand/lima-logo-branca.png" alt="Lima Multimarcas" width={130} height={40} className="h-8 w-auto md:h-9" /></Link>
          <span className="flex items-center gap-1.5 justify-self-end pr-2 text-[12px] font-medium md:text-[13px]"><Lock className="h-4 w-4" aria-hidden />Compra segura</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl">{children}</main>
    </div>
  );
}

const input = "h-12 w-full rounded-xl border border-input bg-card px-4 text-[16px] transition-shadow placeholder:text-muted-foreground/70 focus:border-foreground/40 focus:outline-none focus:ring-4 focus:ring-black/5";
const STEPS = ["Identificação", "Entrega", "Pagamento"] as const;
/** Nomes que aparecem na jornada do visitante, no painel. Só o nome do campo, nunca o que foi digitado. */
const FIELD_NAMES: Record<string, string> = { email: "o e-mail", name: "o nome", cpf: "o CPF", phone: "o celular", cep: "o CEP", street: "a rua", number: "o número", complement: "o complemento", district: "o bairro" };
const PAY_NAMES: Record<PaymentMethod, string> = { pix: "Pix", cartao: "cartão", pagar_na_entrega: "pagar na entrega", pagar_na_loja: "pagar na loja" };

function CheckoutFlow({ p, qty, color, preferCod: preferCodInitial }: { p: LiveProduct; qty: number; color: string | null; preferCod: boolean }) {
  const s = useSettings();
  const navigate = useNavigate();
  const loc = useDeliveryLocation();
  const near = useNearestStore();
  const [preferCod, setPreferCod] = useState(preferCodInitial);
  const [pickupStore, setPickupStore] = useState<string | null>(null);
  const [allStores, setAllStores] = useState(false);
  const [step, setStep] = useState(0);
  const [delivery, setDelivery] = useState<DeliveryMethod>("full");
  const [quote, setQuote] = useState<ShippingQuote | null>(null);
  const [cepState, setCepState] = useState<"idle" | "loading" | "error">("idle");
  const [cepError, setCepError] = useState("");
  const [payment, setPayment] = useState<PaymentMethod | null>(null);
  const [codMethod, setCodMethod] = useState(s.cod_methods[0] ?? "");
  const [simN, setSimN] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const { register, handleSubmit, trigger, setValue, getValues, watch, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema), mode: "onBlur" });
  const v = watch();
  const stepRefs = useRef<(HTMLElement | null)[]>([]);
  const firstRender = useRef(true);

  useEffect(() => { track("InitiateCheckout", { content_ids: [p.slug], content_type: "product", value: (p.price * qty) / 100, currency: "BRL", num_items: qty }); }, [p.slug, p.price, qty]);
  // CEP já escolhido na loja: preenche e calcula.
  useEffect(() => { if (loc?.source === "cep" && loc.cep && !v.cep) void onCep(loc.cep); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  // Ao trocar de passo, leva o passo aberto para o topo da tela.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    stepRefs.current[step]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step]);

  // Guarda o contato enquanto a pessoa digita, mesmo que ela desista. O CPF fica de fora.
  useEffect(() => {
    if (!v.name && !v.email && !v.phone) return;
    saveLead({
      name: v.name, email: v.email, phone: v.phone, cep: v.cep, street: v.street, number: v.number, complement: v.complement,
      district: v.district, city: v.city, uf: v.uf, product_slug: p.slug, color: color ?? undefined,
      delivery_method: delivery, payment_method: payment ?? undefined, checkout_step: step,
    });
  }, [v.name, v.email, v.phone, v.cep, v.street, v.number, v.complement, v.district, v.city, v.uf, p.slug, color, delivery, payment, step]);
  useEffect(() => { if (step > 0) logEvent("step", STEPS[step]); }, [step]);
  useEffect(() => { if (payment) logEvent("choice", `Pagamento: ${PAY_NAMES[payment]}`); }, [payment]);
  useEffect(() => { if (cepState === "error" && cepError) logEvent("error", `CEP: ${cepError}`); }, [cepState, cepError]);
  const fail = (message: string) => { logEvent("error", message); toast.error(message); };
  /** Registra qual campo travou quando o "Continuar" não passa. */
  const logInvalid = (fields: (keyof Form)[]) => {
    const issues = schema.safeParse(getValues()).error?.issues ?? [];
    logEvent("error", issues.filter((i) => fields.includes(i.path[0] as keyof Form)).map((i) => i.message).join(", ") || "Campo inválido");
  };

  const subtotal = p.price * qty;
  const fullOk = !!quote && quote.mode !== "unknown";
  const freight = delivery === "pickup" ? 0 : fullOk ? quote!.freightCents : null;
  const total = subtotal + (freight ?? 0);
  const deposit = depositForDelivery(delivery, total, s.deposit_cents);
  const plan = useMemo(() => cardPlan({ ...p, price: total }, s), [p, total, s]);
  const avail = paymentAvailability({
    pixEnabled: s.pix_available, gatewayReady: s.deposit_available, cardEnabled: s.card_enabled, codEnabled: s.cod_enabled,
    delivery, distanceKm: quote?.distanceKm ?? null, payOnDeliveryMaxKm: s.pay_on_delivery_max_km, depositCents: s.deposit_cents,
  });
  const isCod = payment === "pagar_na_entrega" || payment === "pagar_na_loja";
  const codMethodForDelivery: PaymentMethod = delivery === "pickup" ? "pagar_na_loja" : "pagar_na_entrega";
  const cardPick = payment === "cartao" ? plan.find((i) => i.n === simN) ?? null : null;
  // O que o cliente vai pagar no total: no cartão parcelado, o total da parcela escolhida.
  const finalTotal = cardPick ? cardPick.totalCents : total;
  // Lojas para retirada: da mais perto do CEP para a mais longe.
  // Só os galpões que têm este modelo (é onde há estoque).
  const stockStores = useMemo(() => stores.filter((st) => productDepots(p.slug).includes(st.slug)), [p.slug]);
  const pickupList = useMemo(() => (quote?.coords ? storesByDistance(quote.coords, stockStores).map((x) => x.store) : stockStores), [quote, stockStores]);
  const chosenStore = stockStores.find((st) => st.slug === pickupStore) ?? stockStores.find((st) => st.slug === quote?.storeSlug) ?? stockStores.find((st) => st.slug === near.slug) ?? stockStores[0] ?? mainStore;
  // Quem veio por "Comprar e pagar na entrega" já chega com a opção marcada.
  useEffect(() => { if (step === 2 && preferCod && !payment && avail[codMethodForDelivery].ok) setPayment(codMethodForDelivery); }, [step, preferCod, payment, avail, codMethodForDelivery]);

  async function onCep(raw: string) {
    const m = maskCep(raw); setValue("cep", m);
    if (onlyDigits(m).length !== 8) { setQuote(null); return; }
    setCepState("loading"); setQuote(null); setCepError("");
    try {
      const r = await quoteShipping(m, p.slug);
      if (!r.ok) { setCepError(r.error); setCepState("error"); return; }
      const a = r.quote.address;
      setValue("street", a.street, { shouldValidate: !!a.street }); setValue("district", a.district); setValue("city", a.city); setValue("uf", a.uf);
      setQuote(r.quote); setCepState("idle");
      setDeliveryLocation(locationFromQuote(r.quote));
      if (r.quote.mode === "unknown") { setDelivery("pickup"); setCepError("Não conseguimos calcular a distância agora. Você pode retirar na loja."); setCepState("error"); }
    } catch { setCepError("Não conseguimos consultar o CEP agora."); setCepState("error"); }
  }

  async function next() {
    if (step === 0) {
      if (await trigger(["email", "name", "cpf", "phone"])) setStep(1); else logInvalid(["email", "name", "cpf", "phone"]);
      return;
    }
    if (step === 1) {
      if (!(await trigger(["cep", "street", "number", "district"]))) return void logInvalid(["cep", "street", "number", "district"]);
      if (delivery === "full" && !fullOk) return void fail("Informe um CEP válido ou escolha retirar na loja.");
      if (payment && !avail[payment].ok) setPayment(null);
      setStep(2); return;
    }
    if (!payment) return void fail("Escolha como pagar.");
    if (payment === "cartao" && !simN) return void fail("Escolha em quantas vezes quer pagar no cartão.");
    track("AddPaymentInfo", { content_ids: [p.slug], value: total / 100, currency: "BRL" });
    void submit();
  }

  const submit = handleSubmit(async (f) => {
    if (!payment) return;
    setSubmitting(true);
    try {
      const r = await createOrder({
        productSlug: p.slug, quantity: qty, color: color ?? undefined,
        customer: { name: f.name.trim(), cpf: f.cpf, email: f.email.trim(), phone: f.phone },
        delivery: {
          method: delivery, cep: f.cep, street: f.street, number: f.number, complement: f.complement || undefined, district: f.district, city: f.city ?? "", uf: f.uf ?? "",
          storeSlug: delivery === "pickup" ? chosenStore.slug : undefined,
        },
        payment: { method: payment, codMethod: isCod ? codMethod : undefined, installments: payment === "cartao" ? simN ?? 1 : undefined },
        tracking: getTracking(),
        meta: { consent: getConsent() === "granted", ...fbIds() },
        website: f.website || undefined,
      });
      if (!r.ok) { fail(r.error); setSubmitting(false); return; }
      saveLead({ order_number: r.orderNumber });
      logEvent("order", `Pedido ${r.orderNumber}`);
      flush(true);
      sessionStorage.removeItem("lima:buy");
      if (r.next === "redirect" && r.redirectUrl) { window.location.assign(r.redirectUrl); return; }
      navigate({ to: "/pedido/$id", params: { id: r.orderNumber }, search: { t: r.token } });
    } catch { fail("Não foi possível finalizar. Confira os dados e tente de novo."); setSubmitting(false); }
  }, () => { fail("Confira seus dados."); setStep(0); });

  const Err = ({ k }: { k: keyof Form }) => errors[k] ? <p className="mt-1.5 text-[13px] text-destructive">{errors[k]?.message as string}</p> : null;
  const finishLabel = submitting ? "Enviando..." : !payment ? "Finalizar compra"
    : isCod ? (deposit > 0 ? `Pagar sinal de ${moneyCents(deposit)} no Pix` : "Finalizar pedido")
    : payment === "cartao" ? "Ir para o pagamento seguro" : `Pagar ${moneyCents(total)} no Pix`;

  // Quer sair sem pagar? Oferece pagar na entrega (uma vez por visita).
  const acceptCod = () => {
    setPreferCod(true);
    if (step < 2) { toast.success("Combinado! No pagamento, a opção Pague na entrega já vem marcada."); return; }
    if (avail[codMethodForDelivery].ok) { setPayment(codMethodForDelivery); return; }
    if (avail.pagar_na_loja.ok || s.cod_enabled) { setDelivery("pickup"); setStep(1); toast("Para pagar na entrega, escolha a loja para retirar ou um endereço mais perto."); }
  };

  const state = (i: number) => (i < step ? "done" : i === step ? "active" : "todo") as StepState;
  const deliveryText = delivery === "pickup"
    ? <>Retirar na <strong className="font-medium text-foreground">{chosenStore.name}</strong> · {storeAddressLine(chosenStore)}</>
    : <>{v.street}, {v.number}{v.complement ? ` — ${v.complement}` : ""} · {v.city} - {v.uf}{quote?.mode === "free" && <span className="block font-medium text-success-strong">Chega grátis {s.delivery_estimate_text}</span>}</>;
  const summary = <Summary p={p} qty={qty} color={color} subtotal={subtotal} freight={freight} delivery={delivery} total={finalTotal} deposit={isCod ? deposit : 0} quote={quote} cardN={cardPick?.n ?? null} />;

  return (
    <Shell>
      {/* Celular: resumo recolhível no topo, como na Yampi. */}
      <div className="border-b border-black/5 bg-card lg:hidden">
        <button type="button" onClick={() => setSummaryOpen((o) => !o)} aria-expanded={summaryOpen} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
          <img src={p.images.white} alt="" width={40} height={40} className="h-10 w-10 rounded-lg bg-surface object-contain" />
          <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">Resumo do pedido</span><span className="block truncate text-[12px] text-muted-foreground">{p.name}{color ? ` · ${color}` : ""}</span></span>
          <span className="text-[16px] font-semibold tracking-tight">{moneyCents(finalTotal)}</span>
          <ChevronDown className={cn("h-5 w-5 text-muted-foreground transition-transform", summaryOpen && "rotate-180")} aria-hidden />
        </button>
        {summaryOpen && <div className="px-4 pb-4">{summary}</div>}
      </div>

      <Stepper step={step} />

      <form onSubmit={(e) => { e.preventDefault(); void next(); }} noValidate className="px-3 md:px-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6"
        onBlur={(e) => { const el = e.target as unknown as HTMLInputElement; const field = FIELD_NAMES[el.id]; if (field && el.value) logEvent("field", `Preencheu ${field}`); }}>
        <div className="space-y-3 md:space-y-4">
          <StepCard n={1} title={STEPS[0]} state={state(0)} onEdit={() => setStep(0)} refEl={(el) => { stepRefs.current[0] = el; }}
            summary={<>{v.name}<br />{v.email} · {v.phone}</>} hint="Seus dados para o pedido.">
            <div className="grid gap-4 sm:grid-cols-2">
              <F label="E-mail" id="email" className="sm:col-span-2"><input id="email" type="email" autoComplete="email" placeholder="voce@email.com" className={input} {...register("email")} /><Err k="email" /></F>
              <F label="Nome completo" id="name" className="sm:col-span-2"><input id="name" autoComplete="name" className={input} {...register("name")} /><Err k="name" /></F>
              <F label="CPF" id="cpf"><input id="cpf" inputMode="numeric" placeholder="000.000.000-00" className={input} {...register("cpf", { onChange: (e) => setValue("cpf", maskCpf(e.target.value)) })} /><Err k="cpf" /></F>
              <F label="Celular com DDD" id="phone"><input id="phone" inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" className={input} {...register("phone", { onChange: (e) => setValue("phone", maskPhone(e.target.value)) })} /><Err k="phone" /></F>
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-[12px] text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
              <span>Salvamos seu contato e endereço enquanto você digita, para o pedido, a entrega e, se você não terminar, te chamar para ajudar. O CPF só vai junto com o pedido. <Link to="/privacidade" className="text-link">Privacidade</Link></span></p>
            <Continue label="Continuar" />
          </StepCard>

          <StepCard n={2} title={STEPS[1]} state={state(1)} onEdit={() => setStep(1)} refEl={(el) => { stepRefs.current[1] = el; }}
            summary={deliveryText} hint="Preencha seus dados para continuar.">
            <F label="CEP" id="cep">
              <div className="flex items-center gap-3">
                <input id="cep" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" className={cn(input, "max-w-[180px]")} {...register("cep", { onChange: (e) => onCep(e.target.value) })} />
                <a href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noreferrer" className="text-[14px] text-link hover:underline">Não sei meu CEP</a>
              </div>
              <Err k="cep" />
            </F>
            <div className="mt-2 min-h-5 text-[13px]" aria-live="polite">
              {cepState === "loading" && <span className="flex items-center gap-1.5 text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Buscando endereço e frete...</span>}
              {cepState === "error" && <span className="text-destructive">{cepError}</span>}
            </div>
            {quote && (
              <>
                <div className="mt-1 grid grid-cols-6 gap-3">
                  <F label="Rua" id="street" className="col-span-6"><input id="street" autoComplete="address-line1" className={input} {...register("street")} /><Err k="street" /></F>
                  <F label="Número" id="number" className="col-span-2"><input id="number" inputMode="numeric" className={input} {...register("number")} /><Err k="number" /></F>
                  <F label="Complemento (opcional)" id="complement" className="col-span-4"><input id="complement" className={input} {...register("complement")} /></F>
                  <F label="Bairro" id="district" className="col-span-6"><input id="district" className={input} {...register("district")} /><Err k="district" /></F>
                  <p className="col-span-6 flex items-center gap-1.5 text-[14px] text-muted-foreground"><MapPin className="h-4 w-4 shrink-0" />{quote.address.city} - {quote.address.uf}{quote.distanceKm != null && (quote.distanceKm <= 3 ? " · na cidade da nossa loja" : ` · a ~${quote.distanceKm} km de ${getStore(quote.storeSlug)?.city ?? "nossa loja"}`)}</p>
                  <p className="col-span-6 text-[13px] text-muted-foreground">Este endereço vai na sua nota fiscal.</p>
                </div>

                <p className="mb-2 mt-6 text-[15px] font-semibold">Como você quer receber?</p>
                <div role="radiogroup" aria-label="Forma de entrega" className="space-y-2.5">
                  <Option checked={delivery === "full"} disabled={!fullOk} onSelect={() => setDelivery("full")} icon={<Truck className="h-5 w-5" strokeWidth={1.75} />}
                    title="Receber no meu endereço"
                    desc={fullOk ? (quote.mode === "unknown" ? "" : quote.mode === "arrange" ? `Fora do raio de ${s.free_shipping_radius_km} km de ${depotsText(productDepots(p.slug))}: frete combinado com a loja`
                      : quote.mode === "paid" ? `Chega ${s.delivery_estimate_text} em ${quote.address.city}. Frete de ${moneyCents(s.extra_km_price_cents ?? 0)} por km rodado, ida e volta (~${quote.distanceKm} km de ${getStore(quote.storeSlug)?.city ?? "nossa loja"})`
                      : `Chega ${s.delivery_estimate_text} em ${quote.address.city}`) : "Indisponível para este CEP"}
                    right={fullOk ? (quote.mode === "free" ? <span className="font-semibold text-success-strong">Grátis</span> : quote.freightCents != null ? moneyCents(quote.freightCents) : <span className="text-[13px]">A combinar</span>) : null} />
                  <Option checked={delivery === "pickup"} onSelect={() => setDelivery("pickup")} icon={<Store className="h-5 w-5" strokeWidth={1.75} />} title="Retirar na loja"
                    desc={`${chosenStore.name} · ${chosenStore.city} - ${chosenStore.uf}`} right={<span className="font-semibold text-success-strong">Grátis</span>} />
                </div>

                {delivery === "pickup" && (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-black/10">
                    <p className="px-4 pt-4 text-[14px] font-semibold">Em qual loja você quer retirar?</p>
                    <div role="radiogroup" aria-label="Loja para retirada" className="mt-1 divide-y divide-black/5">
                      {(allStores ? pickupList : pickupList.slice(0, 4).concat(pickupList.slice(4).filter((x) => x.slug === chosenStore.slug))).map((st, i) => (
                        <button key={st.slug} type="button" role="radio" aria-checked={chosenStore.slug === st.slug} onClick={() => setPickupStore(st.slug)}
                          className={cn("flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors", chosenStore.slug === st.slug ? "bg-primary-soft/60" : "hover:bg-surface")}>
                          <Radio on={chosenStore.slug === st.slug} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] font-medium">{st.name}</span>
                            <span className="block text-[13px] text-muted-foreground">{st.address ? `${st.address} · ${st.city} - ${st.uf}` : `${st.city} - ${st.uf} · a loja envia o endereço pelo WhatsApp`}</span>
                            {i === 0 && quote.coords && <span className="mt-0.5 block text-[12px] font-semibold text-success-strong">Mais perto de você</span>}
                          </span>
                        </button>
                      ))}
                    </div>
                    {!allStores && pickupList.length > 4 && (
                      <button type="button" onClick={() => setAllStores(true)} className="h-12 w-full border-t border-black/5 text-[15px] text-link hover:bg-surface">Ver todas as {pickupList.length} lojas</button>
                    )}
                  </div>
                )}
              </>
            )}
            <Continue label="Continuar para o pagamento" />
          </StepCard>

          <StepCard n={3} title={STEPS[2]} state={state(2)} onEdit={() => setStep(2)} refEl={(el) => { stepRefs.current[2] = el; }}
            summary={null} hint="Preencha a entrega para continuar.">
            <div role="radiogroup" aria-label="Forma de pagamento" className="space-y-2.5">
              {s.cod_enabled && (
                <div className="rounded-2xl bg-primary-soft p-1.5">
                  <p className="flex items-center gap-1.5 px-3 pb-1.5 pt-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-primary"><HandCoins className="h-4 w-4" aria-hidden />Pague só quando receber</p>
                  {delivery === "full" ? (
                    <Option checked={payment === "pagar_na_entrega"} disabled={!avail.pagar_na_entrega.ok} onSelect={() => setPayment("pagar_na_entrega")} icon={<HandCoins className="h-5 w-5" strokeWidth={1.75} />}
                      title="Pague na entrega" desc={avail.pagar_na_entrega.ok ? (deposit > 0 ? `${moneyCents(deposit)} de sinal no Pix agora + ${moneyCents(total - deposit)} quando a moto chegar` : "Você paga quando a moto chegar") : avail.pagar_na_entrega.reason ?? ""} />
                  ) : (
                    <Option checked={payment === "pagar_na_loja"} disabled={!avail.pagar_na_loja.ok} onSelect={() => setPayment("pagar_na_loja")} icon={<Store className="h-5 w-5" strokeWidth={1.75} />}
                      title="Pague na retirada" desc={avail.pagar_na_loja.ok ? "Sem sinal: você paga tudo quando retirar na loja" : avail.pagar_na_loja.reason ?? ""} />
                  )}
                  {isCod && s.cod_methods.length > 0 && (
                    <div className="px-3 pb-3 pt-3">
                      <p className="mb-2 text-[14px]">Como você vai pagar {payment === "pagar_na_loja" ? "na loja" : "na entrega"}?</p>
                      <div className="flex flex-wrap gap-2">{s.cod_methods.map((m) => (
                        <button type="button" key={m} onClick={() => setCodMethod(m)} aria-pressed={codMethod === m}
                          className={cn("h-10 rounded-full border px-4 text-[14px] transition-colors", codMethod === m ? "border-primary bg-card font-semibold text-primary" : "border-black/10 bg-card hover:border-black/25")}>{m}</button>
                      ))}</div>
                    </div>
                  )}
                </div>
              )}
              <Option checked={payment === "pix"} disabled={!avail.pix.ok} onSelect={() => setPayment("pix")} icon={<QrCode className="h-5 w-5" strokeWidth={1.75} />}
                title="Pix" desc={avail.pix.ok ? "Aprovação na hora. O QR Code aparece na próxima tela." : avail.pix.reason ?? ""} right={avail.pix.ok ? moneyCents(total) : null} />
              {avail.cartao.ok && plan.length > 0 && (
                <div className={cn("rounded-2xl", payment === "cartao" && "ring-1 ring-primary/40")}>
                  <Option checked={payment === "cartao"} onSelect={() => setPayment("cartao")} icon={<CreditCard className="h-5 w-5" strokeWidth={1.75} />}
                    title="Cartão de crédito" desc={`Em até ${plan.at(-1)!.n}x de ${moneyCents(plan.at(-1)!.perCents)}`} />
                  {payment === "cartao" && (
                    <div className="px-4 pb-4">
                      <label htmlFor="sim" className="mb-1.5 block text-[14px]">Em quantas vezes?</label>
                      <select id="sim" value={simN ?? ""} onChange={(e) => setSimN(e.target.value ? Number(e.target.value) : null)} className={input}>
                        <option value="">Escolha as parcelas</option>
                        {plan.map((i) => <option key={i.n} value={i.n}>{i.n === 1 ? `1x de ${moneyCents(i.perCents)} (à vista)` : `${i.n}x de ${moneyCents(i.perCents)}`}</option>)}
                      </select>
                      <p className="mt-2 text-[12px] text-muted-foreground">Você digita os dados do cartão na página segura do Asaas.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
            {isCod && deposit > 0 && <p className="mt-4 text-[13px] text-muted-foreground">Ao finalizar, você paga o sinal de {moneyCents(deposit)} no Pix para reservar a moto. O restante ({moneyCents(total - deposit)}) é pago na entrega.</p>}
            {payment === "pagar_na_loja" && <p className="mt-4 text-[13px] text-muted-foreground">Ao finalizar, seu pedido fica registrado e a moto separada para você. Você paga {moneyCents(total)} na loja.</p>}
            <button type="submit" disabled={submitting} className="mt-6 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary text-[16px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" aria-hidden />}{finishLabel}
            </button>
            <p className="mt-3 text-center text-[12px] text-muted-foreground">Ambiente seguro. Pagamentos processados pelo Asaas.</p>
          </StepCard>
          <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Não preencha<input tabIndex={-1} autoComplete="off" {...register("website")} /></label></div>
        </div>

        <aside className="hidden lg:block">
          <div className="surface sticky top-[84px] p-6">
            <h2 className="headline mb-4 text-[20px]">Resumo do pedido</h2>
            {summary}
          </div>
        </aside>
      </form>
      <ExitOffer enabled={s.cod_enabled && !isCod && !submitting} allowPath={(path) => path.startsWith("/pedido")}
        deposit={deposit} balance={total - deposit} methods={s.cod_methods} payLabel={payment === "cartao" ? "o cartão" : "o Pix"} pickup={delivery === "pickup"} onAccept={acceptCod} />
    </Shell>
  );
}

type StepState = "done" | "active" | "todo";

/** Barra de passos: 1 Identificação · 2 Entrega · 3 Pagamento. */
function Stepper({ step }: { step: number }) {
  return (
    <ol className="mx-auto flex max-w-md items-center justify-between gap-2 px-6 py-5" aria-label="Passos da compra">
      {STEPS.map((t, i) => (
        <li key={t} className="flex flex-1 items-center gap-2 last:flex-none" aria-current={i === step ? "step" : undefined}>
          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold transition-colors",
            i < step ? "bg-success text-success-foreground" : i === step ? "bg-primary text-primary-foreground" : "bg-black/[0.07] text-muted-foreground")}>
            {i < step ? <Check className="h-4 w-4" strokeWidth={2.5} /> : i + 1}
          </span>
          <span className={cn("text-[12px] sm:text-[13px]", i === step ? "font-semibold" : "text-muted-foreground")}>{t}</span>
          {i < STEPS.length - 1 && <span className={cn("mx-1 h-px flex-1", i < step ? "bg-success" : "bg-black/10")} aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

/** Cartão de um passo: aberto (com o formulário), concluído (resumo + Editar) ou ainda bloqueado. */
function StepCard({ n, title, state, summary, hint, onEdit, refEl, children }: {
  n: number; title: string; state: StepState; summary: React.ReactNode; hint: string; onEdit: () => void; refEl: (el: HTMLElement | null) => void; children: React.ReactNode;
}) {
  return (
    <section ref={refEl} className={cn("surface scroll-mt-[76px] p-5 md:p-7", state === "todo" && "bg-card/60 shadow-none")} aria-labelledby={`passo-${n}`}>
      <div className="flex items-center gap-3">
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold",
          state === "done" ? "bg-success text-success-foreground" : state === "active" ? "bg-primary text-primary-foreground" : "bg-black/[0.07] text-muted-foreground")}>
          {state === "done" ? <Check className="h-4 w-4" strokeWidth={2.5} /> : n}
        </span>
        <h2 id={`passo-${n}`} className={cn("text-[18px] font-semibold tracking-tight md:text-[20px]", state === "todo" && "text-muted-foreground")}>{title}</h2>
        {state === "done" && <button type="button" onClick={onEdit} className="ml-auto text-[14px] font-medium text-link hover:underline">Editar</button>}
      </div>
      {state === "done" && summary && <div data-clarity-mask="true" className="mt-2 pl-11 text-[14px] leading-relaxed text-muted-foreground">{summary}</div>}
      {state === "todo" && <p className="mt-1 pl-11 text-[13px] text-muted-foreground">{hint}</p>}
      {state === "active" && <div className="mt-5">{children}</div>}
    </section>
  );
}

const Continue = ({ label }: { label: string }) => (
  <button type="submit" className="mt-6 flex h-[52px] w-full items-center justify-center rounded-full bg-primary text-[16px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover">{label}</button>
);

const F = ({ label, id, className = "", children }: { label: string; id: string; className?: string; children: React.ReactNode }) => (
  <div className={className}><label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-foreground/80">{label}</label>{children}</div>
);

const Radio = ({ on }: { on: boolean }) => (
  <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors", on ? "border-primary" : "border-black/25")} aria-hidden>
    {on && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
  </span>
);

function Option({ checked, disabled, onSelect, icon, title, desc, right }: { checked: boolean; disabled?: boolean; onSelect: () => void; icon?: React.ReactNode; title: string; desc: string; right?: React.ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={checked} disabled={disabled} onClick={onSelect}
      className={cn("flex w-full items-start gap-3 rounded-2xl border bg-card px-4 py-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "border-primary" : "border-black/10 hover:border-black/25")}>
      <Radio on={checked} />
      {icon && <span className={cn("mt-px shrink-0", checked ? "text-primary" : "text-foreground/70")}>{icon}</span>}
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{title}</span>{desc && <span className="block text-[13px] text-muted-foreground">{desc}</span>}</span>
      {right && <span className="shrink-0 text-[15px]">{right}</span>}
    </button>
  );
}

function Summary({ p, qty, color, subtotal, freight, delivery, total, deposit, quote, cardN }: {
  p: LiveProduct; qty: number; color: string | null; subtotal: number; freight: number | null; delivery: DeliveryMethod; total: number; deposit: number; quote: ShippingQuote | null; cardN: number | null;
}) {
  const row = "flex justify-between gap-3";
  return (
    <div>
      <div className="flex gap-3 border-b border-black/5 pb-4">
        <img src={p.images.white} alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-xl bg-surface object-contain" />
        <div className="min-w-0 text-[14px]">
          <p className="font-medium leading-snug">{p.name}</p>
          <p className="text-muted-foreground">{color ? `${color} · ` : ""}Qtd. {qty}</p>
          <p className="mt-0.5 font-medium">{moneyCents(subtotal)}</p>
        </div>
      </div>
      <dl className="space-y-2.5 pt-4 text-[14px]">
        <div className={row}><dt className="text-muted-foreground">Subtotal</dt><dd>{moneyCents(subtotal)}</dd></div>
        <div className={row}><dt className="text-muted-foreground">Entrega</dt><dd>{delivery === "pickup" || freight === 0 ? <span className="font-medium text-success-strong">Grátis</span> : freight == null ? (quote ? "A combinar" : <span className="text-muted-foreground">Informe o CEP</span>) : moneyCents(freight)}</dd></div>
        <div className={cn(row, "border-t border-black/5 pt-3 text-[17px] font-semibold tracking-tight")}><dt>Total</dt><dd>{moneyCents(total)}</dd></div>
        {cardN && cardN > 1 && <p className="text-right text-[13px] text-muted-foreground">em {cardN}x de {moneyCents(Math.round(total / cardN))} no cartão</p>}
        {deposit > 0 && (
          <div className="mt-1 space-y-1.5 rounded-xl bg-primary-soft p-3 text-[13px]">
            <div className={row}><dt>Sinal agora (Pix)</dt><dd className="font-semibold">{moneyCents(deposit)}</dd></div>
            <div className={row}><dt className="text-muted-foreground">Na entrega/retirada</dt><dd>{moneyCents(total - deposit)}</dd></div>
          </div>
        )}
      </dl>
    </div>
  );
}
