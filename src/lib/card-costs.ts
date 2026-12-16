// Quanto custa receber no cartão pelo Asaas com antecipação. Regras puras, testadas em src/test.
// Taxas da conta da loja no Asaas (Minha conta → Taxas), conferidas em 12/2026. Se o Asaas mudar a taxa, mude aqui.
export const CARD_FEES = {
  /** Taxa fixa por cobrança, em centavos. */
  fixedCents: 49,
  /** Taxa do cartão (%) pelo número de parcelas. */
  feePct: (n: number) => (n <= 1 ? 2.99 : n <= 6 ? 3.49 : n <= 12 ? 3.99 : 4.29),
  /** Antecipação (% ao mês), cobrada proporcional aos dias adiantados: avulsa à vista e avulsa parcelada. */
  anticipationMonthlyPct: (n: number) => (n <= 1 ? 1.15 : 1.6),
  /** Sem antecipar, a 1ª parcela cai em 32 dias e as outras a cada 30. */
  firstDays: 32,
  stepDays: 30,
} as const;

/** Custo da antecipação como fração do valor a receber: média dos dias adiantados × taxa ao mês. */
export function anticipationCost(n: number): number {
  const parcelas = Math.max(1, Math.round(n));
  const avgDays = CARD_FEES.firstDays + (CARD_FEES.stepDays * (parcelas - 1)) / 2;
  return (CARD_FEES.anticipationMonthlyPct(parcelas) / 100) * (avgDays / 30);
}

/** O que entra na conta da loja (centavos) cobrando `totalCents` em `n` parcelas e antecipando tudo. */
export function netAnticipatedCents(totalCents: number, n: number): number {
  const afterFee = totalCents * (1 - CARD_FEES.feePct(n) / 100) - CARD_FEES.fixedCents;
  return Math.floor(afterFee * (1 - anticipationCost(n)));
}

/** Menor acréscimo (%, 2 casas) para a loja receber pelo menos o preço à vista depois da taxa e da antecipação. */
export function breakEvenRate(priceCents: number, n: number): number {
  const total = (priceCents / (1 - anticipationCost(n)) + CARD_FEES.fixedCents) / (1 - CARD_FEES.feePct(n) / 100);
  let rate = Math.ceil((total / priceCents - 1) * 10000) / 100;
  while (netAnticipatedCents(Math.round(priceCents * (1 + rate / 100)), n) < priceCents) rate = Math.round((rate + 0.01) * 100) / 100;
  return rate;
}

/** Tabela de acréscimos que cobre taxa + antecipação. O preço de referência é o da moto mais barata (pior caso da taxa fixa). */
export function breakEvenRates(max = 18, priceCents = 399000): Record<string, number> {
  return Object.fromEntries(Array.from({ length: max }, (_, i) => [String(i + 1), breakEvenRate(priceCents, i + 1)]));
}
