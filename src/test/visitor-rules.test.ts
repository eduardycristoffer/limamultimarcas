import { describe, expect, it } from "vitest";
import { batchSchema, cleanLabel, followUpLink, funnelOf, isBot, leadPatch, originLabel, phoneDigits, sourceOf, startOfDayBrasilia, summarizeVisitors, visitorKind, type SummaryRow } from "@/lib/visitor-rules";
import { can } from "@/lib/users";

const ID = "1b671a64-40d5-491e-99b0-da01ff1f3341";

describe("o que se grava do que foi digitado", () => {
  it("guarda o contato só quando dá para usar", () => {
    expect(leadPatch({ name: "Ma", phone: "(62) 9", email: "a@", cep: "75000" })).toEqual({ name: "Ma" });
    expect(leadPatch({ phone: "+55 (62) 99999-0000", email: "A@B.com", cep: "75000-000" })).toEqual({ phone: "62999990000", email: "a@b.com", cep: "75000000" });
  });
  it("tira o 55 só de número com código do país", () => {
    expect(phoneDigits("5562999990000")).toBe("62999990000");
    expect(phoneDigits("55999990000")).toBe("55999990000");
  });
  it("nunca aceita CPF, mesmo que mandem", () => {
    const r = batchSchema.parse({ v: ID, lead: { name: "Teste", cpf: "000.000.000-00" } });
    expect(r.lead).toEqual({ name: "Teste" });
  });
  it("recusa lote sem identificador válido", () => {
    expect(batchSchema.safeParse({ v: "x" }).success).toBe(false);
  });
});

describe("até onde chegou", () => {
  const page = (p: string) => ({ t: "page" as const, p });
  it("sobe conforme navega e nunca desce", () => {
    expect(funnelOf(0, [page("/moto/cappuccino")], {})).toBe(1);
    expect(funnelOf(1, [{ t: "click", p: "/moto/cappuccino", l: "Comprar agora" }], {})).toBe(2);
    expect(funnelOf(2, [page("/checkout")], {})).toBe(3);
    expect(funnelOf(3, [], { phone: "62999990000", checkout_step: 0 })).toBe(4);
    expect(funnelOf(4, [], { checkout_step: 2, payment_method: "pix" })).toBe(5);
    expect(funnelOf(5, [], { order_number: "LM-ABC123" })).toBe(6);
    expect(funnelOf(6, [page("/")], {})).toBe(6);
  });
  it("contato deixado no formulário do WhatsApp não vira etapa de compra", () => {
    expect(funnelOf(1, [], { phone: "62999990000" })).toBe(1);
  });
});

describe("origem e robôs", () => {
  it("separa anúncio de visita comum", () => {
    expect(sourceOf("https://l.facebook.com/l.php", { utm_source: "meta" })).toBe("Anúncio no Facebook");
    expect(sourceOf("https://www.instagram.com/", {})).toBe("Instagram");
    expect(sourceOf("", {})).toBe("Direto");
    expect(originLabel("Anúncio no Facebook", { utm_source: "meta", utm_content: "moto_eletrica" })).toBe("Anúncio “moto eletrica”");
    expect(originLabel("Google", {})).toBe("Google");
  });
  it("reconhece robô declarado sem confundir celular Cubot", () => {
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot("Mozilla/5.0 (X11) HeadlessChrome/120")).toBe(true);
    expect(isBot("Mozilla/5.0 (Linux; Android 11; CUBOT NOTE 20) Mobile Safari")).toBe(false);
    expect(isBot("Mozilla/5.0 (iPhone) Instagram 300.0")).toBe(false);
  });
  it("classifica pessoa, sem toque e robô", () => {
    expect(visitorKind({ automated: true, interacted: true })).toBe("robo");
    expect(visitorKind({ automated: false, interacted: true })).toBe("pessoa");
    expect(visitorKind({ automated: false, interacted: false })).toBe("sem_toque");
  });
});

describe("números do painel", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  const row = (over: Partial<SummaryRow>): SummaryRow => ({
    source: "Direto", utm: {}, funnel: 0, interacted: true, automated: false, is_staff: false, country: "BR",
    phone: null, email: null, last_seen_at: "2026-12-16T11:00:00Z", ...over,
  });
  it("tira a equipe e os robôs das contas", () => {
    const s = summarizeVisitors([
      row({ funnel: 4, phone: "62999990000", last_seen_at: "2026-12-16T11:59:30Z" }),
      row({ funnel: 1, interacted: false, country: "US" }),
      row({ automated: true }),
      row({ is_staff: true, funnel: 6 }),
    ], now);
    expect(s).toMatchObject({ visitors: 2, people: 1, noTouch: 1, robots: 1, abroad: 1, online: 1 });
    expect(s.funnel).toEqual([2, 2, 1, 1, 1, 0, 0]);
    expect(s.origins).toEqual([{ name: "Direto", visitors: 2, people: 1, checkout: 1, contacts: 1, orders: 0 }]);
  });
  it("começa o dia à meia-noite de Brasília", () => {
    expect(startOfDayBrasilia(Date.parse("2026-12-16T02:00:00Z"))).toBe("2026-12-15T03:00:00.000Z");
    expect(startOfDayBrasilia(now)).toBe("2026-12-16T03:00:00.000Z");
  });
});

describe("cuidados", () => {
  it("apaga e-mail e número longo do texto dos botões", () => {
    expect(cleanLabel("Enviar para a@b.com (62) 99999-0000")).toBe("Enviar para (e-mail) (número)");
    expect(cleanLabel("Comprar agora")).toBe("Comprar agora");
  });
  it("monta o link de chamar o cliente", () => {
    expect(followUpLink("62999990000", "Maria da Silva", "Cappuccino")).toContain("https://wa.me/5562999990000?text=Ol%C3%A1%2C%20Maria");
    expect(followUpLink(null, "Maria", null)).toBeNull();
  });
  it("vendedor vê os leads", () => {
    expect(can("vendedor", "leads")).toBe(true);
  });
});
