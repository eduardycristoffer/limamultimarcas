// Valores padrão da loja. Os valores reais são editados no painel (/admin → Configurações).
export const store = {
  name: "Lima Multimarcas",
  /** Somente dígitos com DDI, ex.: "5538999999999". Vazio = botões de WhatsApp ficam escondidos. */
  whatsappNumber: "",
};

/**
 * Lojas do grupo. O site usa a mais próxima do cliente (pelo IP ou pelo CEP) para o frete,
 * para a retirada e para o WhatsApp.
 * - `lat`/`lon`: da loja quando o endereço é conhecido; senão, do centro da cidade.
 * - `address: null`: endereço ainda não confirmado (a loja combina pelo WhatsApp).
 * - `whatsapp`: só dígitos com DDI. Vazio = usa o WhatsApp geral do painel.
 * Nada de dado sensível aqui: este repositório é público.
 */
export type GroupStore = {
  slug: string;
  name: string;
  city: string;
  uf: string;
  lat: number;
  lon: number;
  address: string | null;
  reference?: string;
  whatsapp: string;
};

export const stores: GroupStore[] = [
  { slug: "montes-claros", name: "Shineray Montes Claros", city: "Montes Claros", uf: "MG", lat: -16.7282, lon: -43.8578, address: "Av. João XXIII, 990", reference: "Em frente ao Hospital Aroldo Tourinho", whatsapp: "" },
  { slug: "divinopolis", name: "Shineray Divinópolis", city: "Divinópolis", uf: "MG", lat: -20.1386, lon: -44.884, address: null, whatsapp: "" },
  { slug: "posse", name: "Shineray Posse", city: "Posse", uf: "GO", lat: -14.0928, lon: -46.3667, address: null, whatsapp: "" },
  { slug: "anapolis", name: "LL Motos Anápolis", city: "Anápolis", uf: "GO", lat: -16.3267, lon: -48.9528, address: null, whatsapp: "" },
  { slug: "goianesia", name: "Shineray Goianésia", city: "Goianésia", uf: "GO", lat: -15.3090397, lon: -49.117773, address: "Rua Trinta e Oito, 330, São Cristóvão", whatsapp: "" },
  { slug: "uruacu", name: "Shineray Uruaçu", city: "Uruaçu", uf: "GO", lat: -14.5247, lon: -49.1408, address: null, whatsapp: "" },
  { slug: "porangatu", name: "Shineray Porangatu", city: "Porangatu", uf: "GO", lat: -13.4392, lon: -49.1487, address: null, whatsapp: "" },
  { slug: "aguas-lindas", name: "Shineray Águas Lindas", city: "Águas Lindas de Goiás", uf: "GO", lat: -15.7617, lon: -48.2816, address: null, whatsapp: "" },
  { slug: "minacu", name: "Shineray Minaçu", city: "Minaçu", uf: "GO", lat: -13.5336, lon: -48.2206, address: null, whatsapp: "" },
  { slug: "luis-eduardo-magalhaes", name: "Bull Motos Luís Eduardo Magalhães", city: "Luís Eduardo Magalhães", uf: "BA", lat: -12.096, lon: -45.7866, address: null, whatsapp: "" },
  { slug: "barreiras", name: "SM Veículos Barreiras", city: "Barreiras", uf: "BA", lat: -12.1528, lon: -44.99, address: null, whatsapp: "" },
];

/** Loja principal (padrão quando ainda não sabemos onde o cliente está). */
export const mainStore = stores[0]!;
export const getStore = (slug: string | null | undefined) => stores.find((s) => s.slug === slug) ?? null;

/**
 * Galpões (CDs) onde ficam as motos e de onde sai a entrega e se mede o frete. Cada um usa o slug da loja da mesma cidade
 * (as coordenadas são as dessa loja). Retirada só nesses pontos: são os que têm estoque.
 */
export const depotSlugs = ["montes-claros", "anapolis", "luis-eduardo-magalhaes"] as const;
export const depots: GroupStore[] = depotSlugs.map((slug) => stores.find((s) => s.slug === slug)!);
/** "Montes Claros, Anápolis e Luís Eduardo Magalhães" (ou só os galpões pedidos). */
export const depotsText = (slugs: readonly string[] = depotSlugs) => {
  const c = depots.filter((d) => slugs.includes(d.slug)).map((d) => d.city);
  return c.length < 2 ? c.join("") : `${c.slice(0, -1).join(", ")} e ${c.at(-1)}`;
};

/** "Av. João XXIII, 990 · Montes Claros - MG" ou só a cidade, quando o endereço não foi confirmado. */
export const storeAddressLine = (s: GroupStore) => (s.address ? `${s.address} · ${s.city} - ${s.uf}` : `${s.city} - ${s.uf}`);

export function storeMapsUrl(s: GroupStore) {
  const q = s.address ? `${s.address}, ${s.city} - ${s.uf}` : `${s.name}, ${s.city} - ${s.uf}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export const shippingConfig = {
  /** Raio de frete grátis a partir da loja mais próxima. */
  freeShippingRadiusKm: 100,
  roadFactor: 1.2,
  payOnDeliveryMaxKm: 100,
  /** Preço em centavos por km além do raio. null = "Frete a combinar com a loja". */
  extraKmPrice: null as number | null,
  deliveryEstimateText: "em 24 a 48 horas",
};

export const paymentConfig = {
  payments: { pix: true, card: true, payOnDelivery: true },
  payOnDeliveryMethods: ["Dinheiro", "Pix", "Cartão (maquininha)"],
  /** Sinal no Pix para reservar no "pague na entrega" (centavos). */
  depositCents: 30000,
  installmentsMax: 18,
};
