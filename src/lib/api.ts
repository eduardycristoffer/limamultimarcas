// Única porta de dados/pagamento do front. Tudo passa pelas funções do servidor.
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { products as staticProducts, type Product } from "@/data/products";
import { paymentConfig, shippingConfig, store } from "@/config/store";
import {
  createOrder as createOrderFn, getCatalog, getOrderPublic as getOrderPublicFn, getPublicSettings, getVisitorLocation as getVisitorLocationFn,
  quoteShipping as quoteShippingFn, switchToPayOnDelivery as switchToPayOnDeliveryFn, locateByCoords as locateByCoordsFn,
  type CatalogItem, type CreateOrderInput, type PublicSettings,
} from "./store.functions";
import { DEFAULT_RATES, installmentPlan, type Installment } from "./order-rules";

export const IS_DEMO = false;
export type { CreateOrderInput, PublicSettings };
export type { PublicOrder, CreateOrderResult, VisitorLocation } from "./store.functions";

export const catalogQuery = queryOptions({ queryKey: ["catalog"], queryFn: () => getCatalog(), staleTime: 30_000 });
export const settingsQuery = queryOptions({ queryKey: ["settings"], queryFn: () => getPublicSettings().catch(() => defaultSettings), staleTime: 60_000 });

export const defaultSettings: PublicSettings = {
  whatsapp_number: store.whatsappNumber, free_shipping_radius_km: shippingConfig.freeShippingRadiusKm, road_factor: shippingConfig.roadFactor,
  pay_on_delivery_max_km: shippingConfig.payOnDeliveryMaxKm, extra_km_price_cents: shippingConfig.extraKmPrice, delivery_estimate_text: shippingConfig.deliveryEstimateText,
  pix_available: false, card_enabled: paymentConfig.payments.card, cod_enabled: paymentConfig.payments.payOnDelivery, cod_methods: paymentConfig.payOnDeliveryMethods,
  deposit_cents: paymentConfig.depositCents, deposit_available: false,
  installments_max: paymentConfig.installmentsMax, installment_rates: DEFAULT_RATES, meta_pixel_id: "", clarity_id: "", site_url: "",
};

export type LiveProduct = Product;
/** Une o conteúdo estático (fotos, textos) ao que o banco diz (preço, estoque, ativo). Inativos somem. */
export function mergeCatalog(items: CatalogItem[]): LiveProduct[] {
  return staticProducts.flatMap((p) => {
    const db = items.find((i) => i.slug === p.slug);
    return db ? [{ ...p, price: db.price_cents, stock: db.stock }] : [];
  });
}

/** Memoizado: sem isso a lista é nova a cada render e os efeitos que dependem dela (checkout) entram em laço. */
export function useProducts() { const data = useSuspenseQuery(catalogQuery).data; return useMemo(() => mergeCatalog(data), [data]); }
export function useSettings() { return useSuspenseQuery(settingsQuery).data; }

/** Parcelamento no cartão (só com o cartão ligado e o Asaas conectado). */
export function cardPlan(p: LiveProduct, s: PublicSettings): Installment[] {
  if (!s.card_enabled) return [];
  return installmentPlan(p.price, s.installment_rates, s.installments_max);
}

export async function listProducts() { return mergeCatalog(await getCatalog()); }
export async function getProductBySlug(slug: string) { return (await listProducts()).find((p) => p.slug === slug) ?? null; }
export const quoteShipping = (cep: string, productSlug?: string) => quoteShippingFn({ data: productSlug ? { cep, productSlug } : { cep } });
export const createOrder = (input: CreateOrderInput) => createOrderFn({ data: input });
export const getOrderPublic = (orderNumber: string, token: string) => getOrderPublicFn({ data: { orderNumber, token } });
export const getVisitorLocation = () => getVisitorLocationFn();
export const locateByCoords = (p: { city: string; uf: string; lat: number; lon: number }) => locateByCoordsFn({ data: p });
export const switchToPayOnDelivery = (orderNumber: string, token: string, codMethod?: string) => switchToPayOnDeliveryFn({ data: { orderNumber, token, codMethod } });

export function waLink(number: string, text: string): string | null {
  const n = number.replace(/\D/g, "");
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}
