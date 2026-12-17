import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, CreditCard, HandCoins, MapPin, QrCode, Store, Truck } from "lucide-react";
import { TopBar } from "@/components/ml/TopBar";
import { BottomNav, HotBadge, SiteFooter } from "@/components/ml/Chrome";
import { ProductTile } from "@/components/ml/ProductTile";
import { SalesToast } from "@/components/ml/SalesToast";
import { openLocationSheet } from "@/components/ml/LocationSheet";
import { moneyCents } from "@/components/ml/Price";
import { storeAddressLine, storeMapsUrl, stores, depots, depotsText } from "@/config/store";
import { useDeliveryLocation, useNearestStore } from "@/lib/location";
import { payMethodsText } from "@/lib/format";
import { cardPlan, catalogQuery, settingsQuery, useProducts, useSettings, type LiveProduct } from "@/lib/api";
import { depositFor } from "@/lib/order-rules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { q?: string | undefined } => ({ q: typeof s["q"] === "string" && s["q"] ? s["q"].slice(0, 80) : undefined }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(catalogQuery), context.queryClient.ensureQueryData(settingsQuery)]),
  errorComponent: () => <div className="p-10 text-center">Não conseguimos carregar a loja agora. Atualize a página.</div>,
  notFoundComponent: () => <div className="p-10 text-center">Página não encontrada.</div>,
  head: () => ({
    meta: [
      { title: "Lima Multimarcas — Scooters elétricas em MG, GO e BA" },
      { name: "description", content: "Scooters elétricas com pague na entrega e retirada em lojas de MG, GO e BA. Frete grátis até 100 km de Montes Claros, Anápolis e Luís Eduardo Magalhães." },
      { property: "og:title", content: "Lima Multimarcas — Scooters elétricas com pague na entrega" },
      { property: "og:description", content: "Frete grátis até 100 km de Montes Claros, Anápolis e Luís Eduardo Magalhães e pague na entrega. Oferta de inauguração." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const codIsOn = (s: ReturnType<typeof useSettings>) => s.cod_enabled && (s.deposit_cents === 0 || s.deposit_available);

/** Título de seção no estilo Apple: frase curta e grande, com uma linha de apoio. */
function SectionHead({ title, sub, right }: { title: string; sub?: string | undefined; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 md:mb-7">
      <div>
        <h2 className="headline text-[28px] md:text-[40px]">{title}</h2>
        {sub && <p className="mt-1.5 text-[15px] text-muted-foreground md:text-[17px]">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

function Home() {
  const { q } = Route.useSearch();
  const products = useProducts();
  const list = q ? products.filter((p) => norm(`${p.title} ${p.color} ${p.highlights.join(" ")}`).includes(norm(q))) : products;

  return (
    <div className="min-h-screen bg-background">
      <TopBar key={q} initialQuery={q ?? ""} />
      <Hero products={products} />
      <Highlights products={products} />

      <main className="mx-auto max-w-6xl px-4 md:px-5">
        <PayOnDeliveryPromo products={products} />

        <section id="ofertas" className="mt-12 scroll-mt-28 md:mt-16">
          <SectionHead title={q ? `Resultados para “${q}”` : "Escolha a sua."} sub={q ? undefined : "Motos elétricas com oferta de inauguração."}
            right={q ? <Link to="/" search={{ q: undefined }} className="shrink-0 text-[15px] text-link hover:underline">Ver todas</Link> : undefined} />
          {list.length === 0 ? (
            <div className="surface py-12 text-center"><p>Nenhuma moto encontrada.</p><Link to="/" search={{ q: undefined }} className="mt-2 inline-block text-link">Ver todos os modelos</Link></div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">{list.map((p) => <ProductTile key={p.slug} p={p} />)}</div>
          )}
        </section>

        <HowToBuyHome products={products} />
        <StoresSection />
      </main>
      <SiteFooter />
      <SalesToast />
      <BottomNav active="inicio" />
    </div>
  );
}

/** Destaques em tela cheia, com a foto da moto na rua. */
function Hero({ products }: { products: LiveProduct[] }) {
  const s = useSettings();
  const codOn = codIsOn(s);
  const order = ["cappuccino", "foston-gt6x", "foston-x15-max", "scooter-500w"];
  const rank = (slug: string) => { const i = order.indexOf(slug); return i < 0 ? order.length : i; };
  // Só os modelos com foto de rua (16:9) entram no destaque; os outros aparecem na vitrine.
  const list = products.filter((p) => order.includes(p.slug)).sort((a, b) => rank(a.slug) - rank(b.slug));
  const [active, setActive] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (list.length < 2) return;
    const t = setInterval(() => {
      const el = track.current; if (!el || document.hidden) return;
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % list.length;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    }, 6000);
    return () => clearInterval(t);
  }, [list.length]);
  const go = (i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });
  return (
    <div className="mx-auto max-w-6xl px-3 pt-3 md:px-5 md:pt-5">
      <div ref={track} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-[28px]" aria-label="Destaques"
        onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {list.map((p, i) => {
          const max = cardPlan(p, s).at(-1);
          return (
            <Link key={p.slug} to="/moto/$slug" params={{ slug: p.slug }} className="group relative block aspect-[4/3] w-full shrink-0 snap-center overflow-hidden bg-ink sm:aspect-[16/9] md:aspect-[21/8]">
              <img src={p.images.street} alt={`${p.name} na rua`} width={1280} height={723} loading={i ? "lazy" : "eager"} fetchPriority={i ? undefined : "high"}
                className="absolute inset-0 h-full w-full object-cover object-[78%_center] transition-transform duration-[1.2s] group-hover:scale-[1.02]" />
              <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(0,0,0,0.78)_0%,rgba(0,0,0,0.25)_55%,transparent_80%)] md:bg-[linear-gradient(90deg,rgba(0,0,0,0.72)_0%,rgba(0,0,0,0.35)_42%,transparent_68%)]" />
              <div className="relative flex h-full flex-col justify-end p-5 text-white md:justify-center md:p-12">
                <HotBadge className="text-[oklch(0.82_0.14_60)]">{p.badge}</HotBadge>
                <p className="headline mt-1.5 text-[32px] md:text-[60px]">{p.name}</p>
                <p className="mt-2 text-[16px] text-white/90 md:text-[21px]">{moneyCents(p.price)} à vista{max && max.n > 1 ? <> ou <strong className="font-semibold text-white">{max.n}x de {moneyCents(max.perCents)}</strong> no cartão</> : null}</p>
                <div className="mt-4 flex items-center gap-4 md:mt-6">
                  <span className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition-colors group-hover:bg-primary-hover md:h-11 md:px-6">Comprar</span>
                  <span className="inline-flex items-center text-[15px] font-medium text-white/95">{codOn ? "Pague na entrega" : `Frete grátis até ${s.free_shipping_radius_km} km do galpão mais perto`}<ChevronRight className="h-4 w-4" aria-hidden /></span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
      {list.length > 1 && (
        <div className="mt-3 flex justify-center gap-2">
          {list.map((p, i) => <button key={p.slug} type="button" onClick={() => go(i)} aria-label={`Ver ${p.name}`} className={cn("h-2 rounded-full transition-all duration-300", active === i ? "w-6 bg-foreground/70" : "w-2 bg-foreground/20")} />)}
        </div>
      )}
    </div>
  );
}

/** Faixa de vantagens logo abaixo do destaque. */
function Highlights({ products }: { products: LiveProduct[] }) {
  const s = useSettings();
  const loc = useDeliveryLocation();
  const maxN = Math.max(0, ...products.map((p) => cardPlan(p, s).at(-1)?.n ?? 0));
  const deposit = depositFor(Math.min(...products.map((p) => p.price)), s.deposit_cents);
  const codOn = s.cod_enabled && (deposit === 0 || s.deposit_available);
  type Item = { icon: typeof Truck; label: string; sub: string; href?: string; onClick?: () => void };
  const items: Item[] = [
    { icon: Truck, label: loc && (loc.mode === "free" || loc.mode === "paid") ? `Chega ${s.delivery_estimate_text}` : `Frete grátis até ${s.free_shipping_radius_km} km de MOC`, sub: loc ? `Para ${loc.city}` : "Informe seu CEP", onClick: openLocationSheet },
    ...(codOn ? [{ icon: HandCoins, label: "Pague na entrega", sub: deposit > 0 ? `Reserve com ${moneyCents(deposit)}` : "Pague quando chegar", href: "#pague-na-entrega" }] : []),
    ...(maxN > 1 ? [{ icon: CreditCard, label: `Cartão em até ${maxN}x`, sub: "Página segura do Asaas", href: "#ofertas" }] : s.pix_available ? [{ icon: QrCode, label: "Pix", sub: "Aprovação na hora", href: "#ofertas" }] : []),
    { icon: Store, label: "Retire na loja", sub: `${depots.length} lojas com estoque, em MG, GO e BA`, href: "#lojas" },
  ];
  return (
    <nav aria-label="Vantagens" className="mx-auto max-w-6xl pt-4 md:px-5 md:pt-6">
      <ul className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0">
        {items.map((it) => {
          const inner = (
            <>
              <it.icon className="h-6 w-6 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
              <span className="min-w-0 text-left"><span className="block text-[14px] font-semibold leading-tight tracking-tight">{it.label}</span><span className="block truncate text-[12px] text-muted-foreground">{it.sub}</span></span>
            </>
          );
          const cls = "surface flex h-full w-[200px] items-center gap-3 px-4 py-4 transition-shadow hover:shadow-[var(--shadow-card-hover)] md:w-full";
          return (
            <li key={it.label} className="snap-start">
              {it.onClick ? <button type="button" onClick={it.onClick} className={cls}>{inner}</button> : <a href={it.href} className={cls}>{inner}</a>}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Painel grande do "pague na entrega". */
function PayOnDeliveryPromo({ products }: { products: LiveProduct[] }) {
  const s = useSettings();
  const deposit = s.deposit_cents;
  if (!codIsOn(s) || products.length === 0) return null;
  return (
    <section id="pague-na-entrega" className="mt-6 scroll-mt-28 overflow-hidden rounded-[28px] bg-primary-soft px-6 py-8 md:mt-8 md:flex md:items-center md:gap-10 md:px-12 md:py-12">
      <div className="min-w-0 flex-1">
        <p className="headline text-[34px] text-primary md:text-[52px]">Pague na entrega.</p>
        <p className="mt-3 max-w-xl text-[16px] leading-snug md:text-[19px]">
          {deposit > 0
            ? <>Reserve sua moto com só <strong className="font-semibold">{moneyCents(deposit)} no Pix</strong> e pague o resto quando ela chegar, em {payMethodsText(s.cod_methods)}.</>
            : <>Você só paga quando a moto chegar, em {payMethodsText(s.cod_methods)}.</>}
        </p>
        <p className="mt-2 text-[13px] text-muted-foreground">Para entregas até {s.pay_on_delivery_max_km} km de um dos nossos galpões ({depotsText()}). Retirando na loja não tem sinal: você paga quando retirar.</p>
      </div>
      <a href="#ofertas" className="mt-6 inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-primary px-7 text-[16px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover md:mt-0">Escolher minha moto</a>
    </section>
  );
}

function HowToBuyHome({ products }: { products: LiveProduct[] }) {
  const s = useSettings();
  const codOn = codIsOn(s);
  const hasColors = products.some((p) => (p.colors?.length ?? 0) > 1);
  const steps = [
    { t: "Escolha sua moto", d: hasColors ? "Veja as fotos, as cores, a ficha técnica e o preço à vista." : "Veja as fotos, a ficha técnica e o preço à vista." },
    { t: codOn ? "Pague como preferir" : "Escolha como pagar", d: codOn ? `Pix, cartão em até ${s.installments_max}x ou na entrega, quando a moto chegar.` : "Pix ou cartão, no ambiente seguro do Asaas." },
    { t: "Receba ou retire", d: `Chega ${s.delivery_estimate_text}, com frete grátis até ${s.free_shipping_radius_km} km do galpão mais perto de você (${depotsText()}). Ou retire na loja com estoque.` },
  ];
  return (
    <section id="como-comprar" className="mt-14 scroll-mt-28 md:mt-20">
      <SectionHead title="Comprar é simples." sub="Três passos e a moto é sua." />
      <ol className="grid gap-3 md:grid-cols-3 md:gap-4">
        {steps.map((st, i) => (
          <li key={st.t} className="surface p-6">
            <span className="headline text-[40px] text-primary/90">{i + 1}</span>
            <strong className="mt-3 block text-[17px] font-semibold tracking-tight">{st.t}</strong>
            <span className="mt-1 block text-[15px] text-muted-foreground">{st.d}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function StoresSection() {
  const near = useNearestStore();
  const byUf = ["MG", "GO", "BA"].map((uf) => ({ uf, list: stores.filter((x) => x.uf === uf) })).filter((g) => g.list.length);
  return (
    <section id="lojas" className="mt-14 scroll-mt-28 md:mt-20">
      <SectionHead title="Uma loja perto de você." sub={`${stores.length} lojas em Minas Gerais, Goiás e Bahia.`} />
      <div className="grid gap-3 md:grid-cols-[1.2fr_1fr] md:gap-4">
        <div className="surface flex items-start gap-4 p-6">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-soft"><MapPin className="h-6 w-6 text-primary" strokeWidth={1.75} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-muted-foreground">Mais perto de você</p>
            <p className="text-[19px] font-semibold tracking-tight">{near.name}</p>
            <p className="mt-0.5 text-[14px] text-muted-foreground">{storeAddressLine(near)}{near.reference ? ` · ${near.reference}` : ""}</p>
            <a href={storeMapsUrl(near)} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center text-[15px] text-link hover:underline">Como chegar<ChevronRight className="h-4 w-4" /></a>
          </div>
        </div>
        <div className="surface p-6 text-[14px]">
          {byUf.map((g) => (
            <p key={g.uf} className="py-1"><span className="font-semibold">{g.uf}</span> <span className="text-muted-foreground">· {g.list.map((x) => x.city).join(", ")}</span></p>
          ))}
        </div>
      </div>
    </section>
  );
}
