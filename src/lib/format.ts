const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brlInt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0, minimumFractionDigits: 0 });
/** Formata centavos. Valores inteiros saem sem centavos (R$ 7.990). */
export const money = (cents: number) => (cents % 100 === 0 ? brlInt : brl).format(cents / 100);
export const onlyDigits = (s: string) => s.replace(/\D/g, "");
/** ["Dinheiro","Pix","Cartão (maquininha)"] → "dinheiro, Pix ou cartão (maquininha)". */
export const orList = (items: string[]) =>
  new Intl.ListFormat("pt-BR", { type: "disjunction" }).format(items.map((m) => (/^pix$/i.test(m) ? "Pix" : m.charAt(0).toLowerCase() + m.slice(1))));
export const maskCpf = (v: string) => onlyDigits(v).slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
/**
 * Telefone brasileiro como DDD + número, sem o +55 do país nem o 0 de interurbano.
 * Nunca corta dígitos: número grande demais volta inteiro, para a validação acusar.
 */
export const phoneDigits = (v: string) => {
  const d = onlyDigits(v).replace(/^0+/, "");
  if (!d.startsWith("55")) return d;
  // Com "+" ou "00" na frente, o 55 é o país. Sem isso, ele também pode ser o DDD (Santa Maria/RS).
  if (/^\s*(\+|00)/.test(v)) return d.slice(2);
  return d.length === 13 || (d.length === 12 && d[2] !== "9") ? d.slice(2) : d;
};
/** DDD + celular (9 dígitos começando com 9) ou DDD + 8 dígitos que não começam com 0, 1 ou 9. */
export const isPhone = (v: string) => /^[1-9]{2}(9\d{8}|[2-8]\d{7})$/.test(phoneDigits(v));

const nationalPhone = (d: string) => {
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};
export const maskPhone = (v: string) => {
  // Começou com "+": o código do país continua na tela do jeito que a pessoa digitou.
  if (v.trimStart().startsWith("+")) {
    const d = onlyDigits(v), rest = d.slice(2);
    return d.startsWith("55") && rest && rest.length <= 11 ? `+55 ${nationalPhone(rest)}` : `+${d}`;
  }
  const n = phoneDigits(v);
  return n.length > 11 ? n : nationalPhone(n);
};
export const maskCep = (v: string) => onlyDigits(v).slice(0, 8).replace(/(\d{5})(\d)/, "$1-$2");
export function isValidCpf(value: string): boolean {
  const c = onlyDigits(value);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const t of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < t; i++) sum += Number(c[i]) * (t + 1 - i);
    const dv = ((sum * 10) % 11) % 10;
    if (dv !== Number(c[t])) return false;
  }
  return true;
}

/** "dinheiro, Pix ou cartão (maquininha)": formas de pagamento no meio da frase (Pix continua com maiúscula). */
/** Artigo do nome da moto nas mensagens: "a Cappuccino", "o Triciclo Chopper". */
export const motoArticle = (name: string) => (/^triciclo/i.test(name) ? "o" : "a");
export const payMethodsText = (list: string[]) => orList(list.map((m) => (/^pix$/i.test(m) ? "Pix" : m.charAt(0).toLowerCase() + m.slice(1))));
