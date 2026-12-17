import { createFileRoute, Link, notFound, useNavigate, type ErrorComponentProps } from "@tanstack/react-router";
import { ColorPicker, pickColor } from "@/components/ml/ColorPicker";
import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, CreditCard, HandCoins, Loader2, QrCode, ShieldCheck, Star, Store, Truck } from "lucide-react";
import { TopBar } from "@/components/ml/TopBar";
import { HotBadge, OfficialStore, SiteFooter } from "@/components/ml/Chrome";
import { MediaGallery } from "@/components/ml/MediaGallery";
import { PaymentSheet } from "@/components/ml/PaymentSheet";
import { Price, moneyCents } from "@/components/ml/Price";
import { ProductTile } from "@/components/ml/ProductTile";
import { SalesToast } from "@/components/ml/SalesToast";
import { ReviewPhotos } from "@/components/ml/ReviewPhotos";
import { openLocationSheet } from "@/components/ml/LocationSheet";
import { WhatsAppIcon } from "@/components/lima/WhatsAppIcon";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import logo from "@/assets/logo-lima.png.asset.json";
import { getProduct, productDepots } from "@/data/products";
import { googleReviews, googleReviewsCheckedAt } from "@/data/google-reviews";
import { depotsText, store, storeAddressLine, storeMapsUrl } from "@/config/store";
import { cardPlan, catalogQuery, mergeCatalog, settingsQuery, useProducts, useSettings, type LiveProduct } from "@/lib/api";
import type { MarketplaceReviews, ProductColor } from "@/data/products";
import { depositFor, freightBeyondText } from "@/lib/order-rules";
import { placeLabel, useDeliveryLocation, useFreight, useLocating, useNearestStoreFor, useWhatsAppLink } from "@/lib/location";
import { setBuyIntent } from "@/lib/checkout-store";
import { track } from "@/lib/meta-pixel";
import { money, orList, payMethodsText } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/moto/$slug")({
  validateSearch: (s: Record<string, unknown>): { cor?: string | undefined } => ({ cor: typeof s["cor"] === "string" && s["cor"] ? s["cor"].slice(0, 40) : undefined }),
  loader: async ({ params, context }) => {
    const [cat, s] = await Promise.all([context.queryClient.ensureQueryData(catalogQuery), context.queryClient.ensureQueryData(settingsQuery)]);
    const p = mergeCatalog(cat).find((x) => x.slug === params.slug);
    if (!p) throw notFound();
    return { slug: p.slug, price: p.price, stock: p.stock, radius: s.free_shipping_radius_km, site: s.site_url };
  },
  head: ({ loaderData }) => {
    const base = loaderData ? getProduct(loaderData.slug) : undefined;
    if (!base || !loaderData) return { meta: [{ title: "Moto não encontrada — Lima Multimarcas" }, { name: "robots", content: "noindex" }] };
    const p = { ...base, price: loaderData.price, stock: loaderData.stock };
    const title = `${p.title} | Lima Multimarcas`;
    const desc = `${p.name} por ${money(p.price)} à vista. ${p.highlights.join(", ")}. Frete grátis até ${loaderData.radius} km de ${depotsText(productDepots(p.slug))} e pague na entrega.`;
    const abs = (path: string) => (loaderData.site ? `${loaderData.site}${path}` : path);
    return {
      meta: [
        { title }, { name: "description", content: desc },
        { property: "og:title", content: title }, { property: "og:description", content: desc },
        { property: "og:type", content: "product" }, { property: "og:url", content: abs(`/moto/${p.slug}`) },
        ...(loaderData.site ? [{ property: "og:image", content: abs(p.images.street) }, { name: "twitter:image", content: abs(p.images.street) }] : []),
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [{ rel: "canonical", href: abs(`/moto/${p.slug}`) }],
      scripts: [{
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org", "@type": "Product", name: p.title, color: p.color, description: desc,
          image: [abs(p.images.white), abs(p.images.street), abs(p.images.studio)], brand: { "@type": "Brand", name: store.name },
          offers: { "@type": "Offer", price: (p.price / 100).toFixed(2), priceCurrency: "BRL", itemCondition: "https://schema.org/NewCondition",
            availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: abs(`/moto/${p.slug}`) },
        }),
      }],
    };
  },
  component: ProductPage,
  notFoundComponent: () => (
    <div className="min-h-screen bg-background"><TopBar variant="page" />
      <div className="mx-auto max-w-md p-10 text-center"><h1 className="text-xl">Moto não encontrada</h1>
        <Link to="/" className="mt-4 inline-block text-link">Ver todos os modelos</Link></div></div>
  ),
  errorComponent: ({ reset }: ErrorComponentProps) => (
    <div className="p-10 text-center"><p>Não conseguimos carregar esta moto.</p><button className="mt-3 text-link" onClick={reset}>Tentar de novo</button></div>
  ),
});

const Section = ({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) => (
  <section className={`surface mx-3 mt-3 px-5 py-6 md:mx-0 md:mt-4 md:rounded-[28px] md:px-8 md:py-8 ${className}`}><h2 className="headline mb-4 text-[24px] md:text-[30px]">{title}</h2>{children}</section>
);

function ProductPage() {
  const { slug } = Route.useLoaderData();
  const products = useProducts();
  const s = useSettings();
  const p: LiveProduct = products.find((x) => x.slug === slug) ?? getProduct(slug)!;
  const { cor } = Route.useSearch();
  const navigate = useNavigate();
  const color = pickColor(p, cor);
  const setColor = (c: ProductColor) => navigate({ to: "/moto/$slug", params: { slug: p.slug }, search: { cor: c.name }, replace: true, resetScroll: false });
  const near = useNearestStoreFor(p.slug);
  const [qty, setQty] = useState(1);
  const others = products.filter((o) => o.slug !== p.slug);
  useEffect(() => { track("ViewContent", { content_ids: [p.slug], content_type: "product", content_name: p.name, value: p.price / 100, currency: "BRL" }); }, [p.slug, p.name, p.price]);

  return (
    <div className="min-h-screen bg-background">
      <TopBar variant="page" shareTitle={p.title} />
      <nav aria-label="Você está em" className="mx-auto hidden max-w-6xl px-5 pt-5 text-[13px] text-muted-foreground md:block">
        <Link to="/" className="hover:text-foreground hover:underline">Início</Link> › <Link to="/" hash="ofertas" className="hover:text-foreground hover:underline">{p.category}</Link> › <span className="text-foreground">{p.name}</span>
      </nav>
      <main className="mx-auto max-w-6xl md:px-5">
        {/* Tablet: foto em cima e compra embaixo. Duas colunas só a partir de 1024 px. */}
        <div className="bg-card md:mt-3 md:rounded-[28px] md:p-8 md:shadow-[var(--shadow-card)] lg:grid lg:grid-cols-[1fr_400px] lg:gap-12">
          <div className="min-w-0 md:mx-auto md:max-w-xl lg:max-w-none"><MediaGallery p={p} color={color} /></div>
          <BuyColumn p={p} color={color} onColor={setColor} qty={qty} setQty={setQty} />
        </div>

        {others.length > 0 && (
          <section className="mt-8 md:mt-10">
            <h2 className="headline mb-4 px-4 text-[24px] md:px-0 md:text-[30px]">Outras motos da Lima</h2>
            <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-4 pb-3 md:gap-4 md:px-0">{others.map((o) => <ProductTile key={o.slug} p={o} rail />)}</div>
          </section>
        )}

        <Section title="Detalhes do produto">
          <ul className="grid gap-3 sm:grid-cols-2">{p.highlights.map((h) => <li key={h} className="flex gap-2.5 text-[15px]"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />{h}</li>)}</ul>
          
          <Accordion type="single" collapsible className="mt-1">
            <AccordionItem value="c" className="border-0">
              <AccordionTrigger className="py-3 text-[15px] font-medium text-link hover:no-underline">Ver ficha técnica</AccordionTrigger>
              <AccordionContent>
                <table className="w-full overflow-hidden rounded-2xl text-sm">
                  <tbody>
                    {[{ label: "Modelo", value: p.name }, ...p.specs, { label: "Cor", value: p.color }, { label: "Condição", value: p.condition }].map((r, i) => (
                      <tr key={r.label} className={i % 2 ? "bg-card" : "bg-surface"}><th scope="row" className="w-1/2 px-4 py-3 text-left font-medium">{r.label}</th><td className="px-4 py-3 text-muted-foreground">{r.value}</td></tr>
                    ))}
                  </tbody>
                </table>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </Section>

        {p.reviews && (
          <>
                <Reviews r={p.reviews} name={p.name} />
          </>
        )}

        {p.storeReviews && <StoreReviews name={p.name} />}

        <HowToBuy p={p} />

        <Section title="Perguntas frequentes">
          <Faqs p={p} />
        </Section>

        <section className="surface mx-3 mt-3 px-5 py-6 md:mx-0 md:mt-4 md:rounded-[28px] md:px-8">
          <div className="flex items-center gap-3">
            <img src={logo.url} alt="" width={56} height={56} loading="lazy" className="h-14 w-14 rounded-full bg-surface object-contain p-1" />
            <div><p className="text-[18px] font-semibold tracking-tight">{store.name}</p><OfficialStore className="text-muted-foreground" /></div>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Loja mais perto de você: <strong className="font-semibold text-foreground">{near.name}</strong> · {storeAddressLine(near)}{near.reference ? ` · ${near.reference}` : ""}</p>
          <a href={storeMapsUrl(near)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center text-sm text-link hover:underline">Como chegar na loja<ChevronRight className="h-4 w-4" /></a>
        </section>
      </main>
      <SiteFooter />
      <SalesToast />
      <BuyBar p={p} color={color} qty={qty} />
    </div>
  );
}

/** Celular: barra fixa de compra no rodapé da página da moto (os atalhos do app ficam só na página inicial). */
function BuyBar({ p, color, qty }: { p: LiveProduct; color: ProductColor | null; qty: number }) {
  const s = useSettings();
  const navigate = useNavigate();
  const max = cardPlan(p, s).at(-1);
  const deposit = depositFor(p.price, s.deposit_cents);
  const codOn = s.cod_enabled && (deposit === 0 || s.deposit_available);
  const buy = (pay?: "cod") => { setBuyIntent({ slug: p.slug, quantity: qty, color: color?.name, pay }); navigate({ to: "/checkout" }); };
  return (
    <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-black/5 bg-card/90 backdrop-blur-xl backdrop-saturate-150 md:hidden">
      <div className="flex items-center gap-3 px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[19px] font-semibold leading-tight tracking-tight">{moneyCents(p.price)} <span className="text-[12px] font-normal text-muted-foreground">à vista</span></p>
          {p.stock > 0 && codOn ? (
            <button type="button" onClick={() => buy("cod")} className="flex items-center text-[13px] font-semibold text-primary">ou pague na entrega<ChevronRight className="h-3.5 w-3.5" aria-hidden /></button>
          ) : max && max.n > 1 ? <p className="truncate text-[12px] text-muted-foreground">ou {max.n}x de {moneyCents(max.perCents)}</p> : null}
        </div>
        {p.stock > 0
          ? <button type="button" onClick={() => buy()} className="h-12 shrink-0 rounded-full bg-primary px-8 text-[16px] font-semibold text-primary-foreground transition-colors active:bg-primary-hover">Comprar</button>
          : <span className="shrink-0 rounded-full bg-surface px-5 py-3 text-[14px] font-semibold text-muted-foreground">Sem estoque</span>}
      </div>
    </div>
  );
}

/** Frete na hora, logo abaixo do preço: sai do IP (aproximado) e vira exato quando o cliente informa o CEP. */
function FreightLine({ slug, price }: { slug: string; price: number }) {
  const loc = useDeliveryLocation();
  const freight = useFreight(slug);
  const locating = useLocating();
  const row = "mt-3 flex items-start gap-2 text-[14px] leading-snug";
  const icon = <Truck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-foreground/70" strokeWidth={1.75} aria-hidden />;
  const link = (label: string) => <button type="button" onClick={openLocationSheet} className="text-link hover:underline">{label}</button>;
  if (!loc) {
    return <p className={row} aria-live="polite">{locating ? <><Loader2 className="mt-0.5 h-[18px] w-[18px] shrink-0 animate-spin text-muted-foreground" aria-hidden /><span className="text-muted-foreground">Calculando o frete para a sua cidade…</span></> : <>{icon}<span>{link("Informe o CEP")} para ver o frete.</span></>}</p>;
  }
  const approx = loc.source === "ip";
  if (freight?.mode === "free") {
    return <p className={row}>{icon}<span><strong className="font-semibold text-success-strong">Frete grátis</strong> para {loc.city}.{approx && <> {link("Confirmar pelo CEP")}</>}</span></p>;
  }
  if (freight?.mode === "paid" && freight.freightCents != null) {
    return (
      <p className={row}>{icon}<span>
        Frete <strong className="font-semibold">{moneyCents(freight.freightCents)}</strong> para {loc.city}{approx ? " (aproximado)" : ""}. Total com frete <strong className="font-semibold">{moneyCents(price + freight.freightCents)}</strong>. {link(approx ? "Confirmar pelo CEP" : "Alterar")}
      </span></p>
    );
  }
  return <p className={row}>{icon}<span>Frete para {loc.city} combinado com a loja. {link("Ver formas de entrega")}</span></p>;
}

function BuyColumn({ p, color, onColor, qty, setQty }: { p: LiveProduct; color: ProductColor | null; onColor: (c: ProductColor) => void; qty: number; setQty: (n: number) => void }) {
  const s = useSettings();
  const loc = useDeliveryLocation();
  const near = useNearestStoreFor(p.slug);
  const navigate = useNavigate();
  const plan = cardPlan(p, s);
  const max = plan[plan.length - 1];
  const deposit = depositFor(p.price, s.deposit_cents);
  const codOn = s.cod_enabled && (deposit === 0 || s.deposit_available);
  const colorName = color?.name ?? p.color;
  const wa = useWhatsAppLink(`Olá, Lima! Tenho interesse na ${p.name} ${colorName.toLowerCase()} (${money(p.price)}).`);
  const buy = (pay?: "cod") => { setBuyIntent({ slug: p.slug, quantity: qty, color: color?.name, pay }); navigate({ to: "/checkout" }); };
  const freight = useFreight(p.slug);
  const reach = !!loc && (freight?.mode === "free" || freight?.mode === "paid");
  const change = (label: string) => <button type="button" onClick={openLocationSheet} className="text-[14px] text-link hover:underline">{label}</button>;

  return (
    <div className="px-5 pb-6 pt-5 md:px-0 md:pt-8 lg:pt-2">
      <HotBadge>{p.badge}</HotBadge>
      <h1 className="headline mt-1 text-[30px] md:text-[40px]">{p.name}</h1>
      <p className="mt-1.5 text-[15px] leading-snug text-muted-foreground">{p.title}</p>
      {p.reviews && (
        <a href="#opinioes" className="mt-2 flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
          <span className="font-medium text-foreground">{p.reviews.rating.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</span>
          <Stars value={p.reviews.rating} />
          <span>({p.reviews.total} avaliações do modelo)</span>
        </a>
      )}
      <div className="mt-6">
        <p className="flex flex-wrap items-baseline gap-x-2"><Price cents={p.price} size="xl" /><span className="text-[15px] text-muted-foreground">à vista</span></p>
        {max && max.n > 1 && (
          <div className="mt-3 w-fit rounded-2xl bg-success/10 px-4 py-2.5">
            <p className="text-[20px] font-semibold leading-tight tracking-tight text-success-strong">ou {max.n}x de {moneyCents(max.perCents)} <span className="text-[14px] font-medium">no cartão</span></p>
          </div>
        )}
        <PaymentSheet p={p}>
          <button type="button" className="mt-2 inline-flex items-center text-[15px] text-link hover:underline">Ver meios de pagamento<ChevronRight className="h-4 w-4" aria-hidden /></button>
        </PaymentSheet>
        <FreightLine slug={p.slug} price={p.price} />
      </div>

      {codOn && (
        <div className="mt-5 rounded-2xl bg-primary-soft p-4">
          <p className="flex items-center gap-2 text-[17px] font-semibold tracking-tight text-primary"><HandCoins className="h-5 w-5 shrink-0" aria-hidden />Pague na entrega</p>
          <p className="mt-1 text-[14px] leading-snug">
            {deposit > 0
              ? <>Reserve com <strong className="font-semibold">{moneyCents(deposit)} no Pix</strong> e pague os outros <strong className="font-semibold">{moneyCents(p.price - deposit)}</strong> quando a moto chegar, em {payMethodsText(s.cod_methods)}.</>
              : <>Você só paga quando a moto chegar, em {payMethodsText(s.cod_methods)}.</>}
          </p>
        </div>
      )}

      {p.colors && p.colors.length > 1 ? <><ColorPicker p={p} value={color} onChange={onColor} className="mt-6" />{p.colorNote && <p className="mt-2 text-[13px] text-muted-foreground">{p.colorNote}</p>}</>
        : <p className="mt-6 text-[15px] font-semibold">Cor <span className="font-normal text-muted-foreground">— {p.color}</span></p>}

      <div className="mt-6 divide-y divide-black/5 rounded-2xl border border-black/10">
        <div className="flex gap-3 p-4">
          <Truck className="mt-0.5 h-5 w-5 shrink-0 text-foreground/70" strokeWidth={1.75} aria-hidden />
          <div className="min-w-0 text-[15px]">
            {!loc ? (<><p className="font-semibold">Entrega {s.delivery_estimate_text}</p><p className="text-[14px] text-muted-foreground">Frete grátis até {s.free_shipping_radius_km} km de {depotsText(productDepots(p.slug))}.</p>{change("Calcular pelo CEP")}</>)
              : reach ? (<>
                <p className="font-semibold">Chega {s.delivery_estimate_text} em {loc.city}</p>
                <p className="text-[14px] text-muted-foreground">
                  {loc.source === "cep" && loc.street ? `${loc.street}, ` : ""}{placeLabel(loc)}{loc.source === "ip" ? " (aproximado)" : ""}
                </p>
                {change(loc.source === "ip" ? "Confirmar pelo CEP" : "Alterar endereço")}
              </>)
              : (<><p className="font-semibold">Entrega a combinar com a loja</p><p className="text-[14px] text-muted-foreground">{placeLabel(loc)}{loc.source === "ip" ? " (aproximado)" : ""}</p>{change("Ver formas de entrega")}</>)}
          </div>
        </div>
        <div className="flex gap-3 p-4">
          <Store className="mt-0.5 h-5 w-5 shrink-0 text-foreground/70" strokeWidth={1.75} aria-hidden />
          <div className="text-[15px]"><p className="font-semibold">Retire grátis na loja</p><p className="text-[14px] text-muted-foreground">{near.name} · {near.city} - {near.uf}</p></div>
        </div>
      </div>

      {p.stock > 0 && p.stock <= 3 ? (
        <p className="mt-6 flex items-center gap-2 text-[15px] font-semibold text-primary"><span className="relative flex h-2.5 w-2.5" aria-hidden><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" /></span>Só {p.stock === 1 ? "resta 1 unidade" : `restam ${p.stock} unidades`}</p>
      ) : <p className="mt-6 text-[15px] font-semibold">{p.stock > 0 ? "Em estoque" : "Sem estoque no momento"}</p>}
      {p.stock > 0 && (
        <label className="relative mt-3 flex h-12 items-center rounded-full bg-surface px-5 text-[15px]">
          <span>Quantidade: <strong className="font-semibold">{qty}</strong></span>
          <ChevronDown className="ml-auto h-5 w-5 text-muted-foreground" aria-hidden />
          <select aria-label="Quantidade" value={qty} onChange={(e) => setQty(Number(e.target.value))} className="absolute inset-0 cursor-pointer opacity-0">
            {Array.from({ length: Math.min(p.stock, 3) }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1} {i ? "unidades" : "unidade"}</option>)}
          </select>
        </label>
      )}

      <div className="mt-4 space-y-2.5">
        <button type="button" onClick={() => buy()} disabled={p.stock < 1} className="h-12 w-full rounded-full bg-primary text-[16px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-50">Comprar agora</button>
        {codOn && p.stock > 0 && (
          <button type="button" onClick={() => buy("cod")} className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-primary bg-card text-[16px] font-semibold text-primary transition-colors hover:bg-primary-soft">
            <HandCoins className="h-5 w-5" aria-hidden />Comprar e pagar na entrega
          </button>
        )}
        {wa && <a href={wa} target="_blank" rel="noreferrer" className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-surface text-[15px] font-semibold text-foreground transition-colors hover:bg-black/[0.06]"><WhatsAppIcon />Tirar dúvidas no WhatsApp</a>}
      </div>

      <ul className="mt-6 space-y-3 border-t border-black/5 pt-5 text-[14px] text-muted-foreground">
        <li className="flex gap-3"><Store className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden /><span><OfficialStore /> · loja mais perto: {near.name}</span></li>
        {(s.pix_available || s.card_enabled) && <li className="flex gap-3"><ShieldCheck className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden /><span><span className="font-medium text-foreground">Compra segura.</span> Pix e cartão processados pelo Asaas, em nome da loja.</span></li>}
        {codOn && <li className="flex gap-3"><HandCoins className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden /><span><span className="font-medium text-foreground">Pague na entrega.</span> {deposit > 0 ? `Só ${moneyCents(deposit)} de sinal agora, o resto quando receber.` : "Você só paga quando receber."}</span></li>}
        <li className="flex gap-3"><Truck className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden /><span><span className="font-medium text-foreground">Entrega {s.delivery_estimate_text}.</span> Frete grátis até {s.free_shipping_radius_km} km de {depotsText(productDepots(p.slug))}.</span></li>
      </ul>
    </div>
  );
}

function HowToBuy({ p }: { p: LiveProduct }) {
  const s = useSettings();
  const deposit = depositFor(p.price, s.deposit_cents);
  const codOn = s.cod_enabled && (deposit === 0 || s.deposit_available);
  const plan = cardPlan(p, s);
  const Step = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <li className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12px] font-semibold text-primary">{n}</span><span className="text-[15px]">{children}</span></li>
  );
  return (
    <Section title="Como funciona a compra">
      <div className="grid gap-3 md:grid-cols-2">
        {codOn && (
          <div className="rounded-2xl bg-surface p-5 md:row-span-2">
            <h3 className="mb-2 flex items-center gap-2 font-semibold"><HandCoins className="h-5 w-5 text-primary" />Pague na entrega</h3>
            <ol className="space-y-2">
              <Step n={1}>Toque em <strong>Comprar e pagar na entrega</strong> e informe seu CEP.</Step>
              {deposit > 0 ? <Step n={2}>Pague o sinal de <strong>{moneyCents(deposit)} no Pix</strong>. Sua moto fica reservada na hora.</Step> : <Step n={2}>Confirme o pedido. Sua moto fica reservada.</Step>}
              <Step n={3}>A loja mais perto de você entra em contato para combinar o dia da entrega.</Step>
              <Step n={4}>Receba a moto e pague o restante{deposit > 0 ? <> (<strong>{moneyCents(p.price - deposit)}</strong>)</> : null} em {orList(s.cod_methods)}.</Step>
            </ol>
            <p className="mt-2 text-[13px] text-muted-foreground">Válido para entregas até {s.pay_on_delivery_max_km} km de um dos nossos galpões ({depotsText(productDepots(p.slug))}). Retirando na loja não tem sinal: você paga quando retirar.</p>
          </div>
        )}
        {s.pix_available && (
          <div className="rounded-2xl bg-surface p-5">
            <h3 className="mb-2 flex items-center gap-2 font-semibold"><QrCode className="h-5 w-5 text-primary" />Pix à vista</h3>
            <p className="text-[15px]">Pague {moneyCents(p.price)} pelo QR Code ou copia-e-cola. A aprovação é na hora e a página do pedido atualiza sozinha.</p>
          </div>
        )}
        {plan.length > 0 && (
          <div className="rounded-2xl bg-surface p-5">
            <h3 className="mb-2 flex items-center gap-2 font-semibold"><CreditCard className="h-5 w-5 text-primary" />Cartão em até {plan[plan.length - 1]!.n}x</h3>
            <p className="text-[15px]">Você escolhe as parcelas aqui e paga com o cartão na página segura do Asaas.</p>
          </div>
        )}
      </div>
    </Section>
  );
}

function Stars({ value, size = "h-3.5 w-3.5" }: { value: number; size?: string }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`${value.toLocaleString("pt-BR")} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <span key={i} className={`relative ${size}`} aria-hidden>
            <Star className={`absolute inset-0 ${size} text-hot/30`} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}><Star className={`${size} fill-hot text-hot`} /></span>
          </span>
        );
      })}
    </span>
  );
}

/** Avaliações das lojas no Google. Falam do atendimento, não do modelo, e a página diz isso. */
function StoreReviews({ name }: { name: string }) {
  return (
    <section id="google" className="surface mx-3 mt-3 scroll-mt-28 px-5 py-6 md:mx-0 md:mt-4 md:rounded-[28px] md:px-8 md:py-8">
      <h2 className="headline text-[24px] md:text-[30px]">Nossas lojas no Google</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">
        O que clientes escreveram sobre o atendimento das lojas. Não são avaliações da {name}. Conferido em {googleReviewsCheckedAt}.
      </p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {googleReviews.map((s) => (
          <article key={s.store} className="flex flex-col rounded-2xl bg-surface p-4">
            <h3 className="text-[15px] font-semibold">{s.store}</h3>
            <p className="mt-1 flex items-center gap-2 text-[13px] text-muted-foreground">
              <span className="text-[22px] font-semibold text-foreground">{s.rating.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</span>
              <Stars value={s.rating} size="h-4 w-4" />
              <span>{s.total} avaliações</span>
            </p>
            <ul className="mt-3 space-y-3">
              {s.comments.map((c) => (
                <li key={c.author} className="border-t border-line pt-3">
                  <Stars value={c.stars} />
                  <p className="mt-1 text-[14px] leading-snug">{c.text}</p>
                  <p className="mt-1 text-[12px] text-muted-foreground">{c.author}, no Google</p>
                </li>
              ))}
            </ul>
            <a href={s.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center text-[14px] text-link hover:underline">
              Ver todas no Google<ChevronRight className="h-4 w-4" aria-hidden />
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}

/**
 * "Opiniões do produto": compradores do mesmo modelo em outras lojas, deixando claro que não são clientes da Lima.
 * Mostra a nota, quantas avaliações há em cada estrela e TODAS as opiniões com comentário ou foto,
 * cada uma com as suas próprias fotos. Embaixo, a conta que explica o total.
 */
function Reviews({ r, name }: { r: MarketplaceReviews; name: string }) {
  type Filter = "todas" | "fotos" | 1 | 2 | 3 | 4 | 5;
  const [filter, setFilter] = useState<Filter>("todas");
  const [all, setAll] = useState(false);
  const PAGE = 5;
  const withPhotos = r.comments.filter((c) => (c.photos?.length ?? 0) > 0).length;
  const list = r.comments.filter((c) => (filter === "todas" ? true : filter === "fotos" ? (c.photos?.length ?? 0) > 0 : c.stars === filter));
  const shown = all ? list : list.slice(0, PAGE);
  const onlyStars = Math.max(0, r.total - r.comments.length - r.aboutSeller);
  const pick = (f: Filter) => { setFilter(f); setAll(false); };
  const chip = (f: Filter, label: string, n: number) => (
    <button key={String(f)} type="button" onClick={() => pick(f)} aria-pressed={filter === f}
      className={cn("h-9 shrink-0 rounded-full border px-3.5 text-[13px] transition-colors", filter === f ? "border-foreground bg-foreground text-background" : "border-black/10 bg-card hover:border-black/25")}>
      {label} <span className={filter === f ? "opacity-80" : "text-muted-foreground"}>({n})</span>
    </button>
  );
  return (
    <section id="opinioes" className="surface mx-3 mt-3 scroll-mt-28 px-5 py-6 md:mx-0 md:mt-4 md:rounded-[28px] md:px-8 md:py-8">
      <h2 className="headline text-[24px] md:text-[30px]">Opiniões do produto</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">
        Opiniões e fotos de quem comprou a {name} em outras lojas. Não são avaliações de clientes da Lima. Conferido em {r.checkedAt}.
      </p>

      <div className="mt-5 grid gap-8 md:grid-cols-[240px_1fr]">
        <div>
          <p className="headline text-[56px] leading-none">{r.rating.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</p>
          <div className="mt-2"><Stars value={r.rating} size="h-5 w-5" /></div>
          <p className="mt-1 text-[13px] text-muted-foreground">{r.total} avaliações</p>
          <ul className="mt-4 space-y-1.5" aria-label="Avaliações por estrela">
            {r.histogram.map((n, i) => {
              const star = (5 - i) as 1 | 2 | 3 | 4 | 5;
              const has = r.comments.some((c) => c.stars === star);
              return (
                <li key={star}>
                  <button type="button" disabled={!has} onClick={() => pick(star)} aria-label={`${n} avaliações com ${star} estrelas`}
                    className={cn("flex w-full items-center gap-2 text-[13px] disabled:cursor-default", filter === star && "font-semibold")}>
                    <span className="w-3 text-right">{star}</span><Star className="h-3.5 w-3.5 fill-hot text-hot" aria-hidden />
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07]"><span className="block h-full rounded-full bg-foreground/70" style={{ width: `${r.total ? (n / r.total) * 100 : 0}%` }} /></span>
                    <span className="w-6 text-right text-muted-foreground">{n}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="min-w-0">
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {chip("todas", "Todas", r.comments.length)}
            {withPhotos > 0 && chip("fotos", "Com fotos", withPhotos)}
            {([5, 4, 3, 2, 1] as const).map((st) => { const n = r.comments.filter((c) => c.stars === st).length; return n > 0 ? chip(st, `${st} ★`, n) : null; })}
          </div>

          <ul className="mt-2 divide-y divide-black/5">
            {shown.map((c, i) => (
              <li key={`${filter}-${i}`} className="py-4">
                <div className="flex items-center justify-between gap-3"><Stars value={c.stars} /><span className="text-[12px] text-muted-foreground">{c.when}</span></div>
                {c.text ? <p className="mt-2 text-[15px] leading-relaxed">{c.text}</p> : <p className="mt-2 text-[14px] text-muted-foreground">Deu {c.stars} {c.stars === 1 ? "estrela" : "estrelas"} e enviou {c.photos?.length === 1 ? "esta foto" : "estas fotos"}.</p>}
                {c.photos && c.photos.length > 0 && <ReviewPhotos photos={c.photos} className="mt-3" thumb="h-20 w-20" />}
                <p className="mt-2 text-[12px] text-muted-foreground">Comprador do modelo</p>
              </li>
            ))}
          </ul>
          {!all && list.length > PAGE && (
            <button type="button" onClick={() => setAll(true)} className="mt-1 h-11 w-full rounded-full border border-black/10 text-[15px] font-medium hover:bg-surface">
              Ver todas as {list.length} opiniões
            </button>
          )}
          <p className="mt-4 rounded-2xl bg-surface p-4 text-[12px] leading-relaxed text-muted-foreground">
            {r.total} avaliações no total: {r.comments.length} com comentário ou foto aparecem aqui
            {onlyStars > 0 && <>; {onlyStars} deram só a nota</>}
            {r.aboutSeller > 0 && <>; {r.aboutSeller} falavam só do atendimento e da entrega da loja que vendeu e ficaram de fora</>}.
          </p>
        </div>
      </div>
    </section>
  );
}

function Faqs({ p }: { p: LiveProduct }) {
  const s = useSettings();
  const near = useNearestStoreFor(p.slug);
  const deposit = depositFor(p.price, s.deposit_cents);
  const items = [
    { q: "Entregam na minha cidade?", a: `Entregamos ${s.delivery_estimate_text}, com frete grátis até ${s.free_shipping_radius_km} km de ${depotsText(productDepots(p.slug))}. Mais longe, ${freightBeyondText(s.extra_km_price_cents)}. Informe seu CEP para ver o valor.` },
    { q: "Como funciona o pague na entrega?", a: deposit > 0 ? `Você paga ${moneyCents(deposit)} de sinal no Pix para reservar e o restante quando a moto chegar. O sinal é descontado do total. Retirando na loja não tem sinal.` : "Você paga quando a moto chegar." },
    { q: "Posso retirar na loja?", a: `Sim, sem custo, onde há estoque (${depotsText(productDepots(p.slug))}). A mais perto de você é a ${near.name}, em ${storeAddressLine(near)}.` },
    { q: "O preço anunciado é à vista?", a: `Sim. ${moneyCents(p.price)} é o valor à vista. No cartão, você parcela em até ${s.installments_max}x.` },
  ];
  return (
    <Accordion type="single" collapsible>
      {items.map((f) => (
        <AccordionItem key={f.q} value={f.q} className="border-black/5"><AccordionTrigger className="text-left text-[16px] font-medium hover:no-underline">{f.q}</AccordionTrigger><AccordionContent className="text-[15px] text-muted-foreground">{f.a}</AccordionContent></AccordionItem>
      ))}
    </Accordion>
  );
}
