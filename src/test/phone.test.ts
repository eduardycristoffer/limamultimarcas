import { describe, expect, it } from "vitest";
import { isPhone, maskPhone, phoneDigits } from "@/lib/format";
import { followUpLink, leadPatch } from "@/lib/visitor-rules";

/** Digita tecla por tecla, como no celular: a máscara roda a cada caractere. */
const type = (text: string) => [...text].reduce((v, ch) => maskPhone(v + ch), "");

describe("telefone com código do país", () => {
  it.each([
    ["38998604212", "38998604212"], ["(38) 99860-4212", "38998604212"],
    ["+55 38 99860-4212", "38998604212"], ["+5538998604212", "38998604212"],
    ["5538998604212", "38998604212"], ["55 38 99860-4212", "38998604212"],
    ["0055 38 99860-4212", "38998604212"], ["038 99860-4212", "38998604212"],
    ["+55 31 3771-2345", "3137712345"], ["55 31 3771-2345", "3137712345"],
  ])("%s colado ou preenchido sozinho", (input, want) => {
    expect(phoneDigits(maskPhone(input))).toBe(want);
    expect(isPhone(input)).toBe(true);
  });

  it.each([
    "38998604212", "+55 38 99860-4212", "+5538998604212", "5538998604212", "55 38 99860-4212", "038998604212",
  ])("%s digitado tecla por tecla não perde número", (input) => {
    expect(phoneDigits(type(input))).toBe("38998604212");
  });

  it("não confunde o DDD 55 (Santa Maria) com o código do país", () => {
    for (const input of ["55999998888", "(55) 99999-8888", "+55 55 99999-8888", "5555999998888"]) {
      expect(phoneDigits(type(input))).toBe("55999998888");
      expect(isPhone(type(input))).toBe(true);
    }
  });

  it("não corta: número incompleto ou grande demais é recusado", () => {
    // Os dois casos que aconteceram no site: o +55 entrou e os dois últimos dígitos sumiram.
    for (const bad of ["55319937577", "55629862286", "3899860421", "38 9986", "389986042123", "+1 305 555 1234", "+55", ""]) expect(isPhone(bad)).toBe(false);
    expect(phoneDigits("389986042123")).toBe("389986042123");
    expect(maskPhone("389986042123")).toBe("389986042123");
  });

  it("o campo com + pode ser apagado até o fim", () => {
    let v = type("+55 38 99860-4212");
    expect(v).toBe("+55 (38) 99860-4212");
    for (let i = 0; i < 40 && v; i++) v = maskPhone(v.slice(0, -1));
    expect(v).toBe("");
  });

  it("servidor grava só DDD + número e painel não chama número quebrado", () => {
    expect(leadPatch({ phone: "+55 38 99860-4212" }).phone).toBe("38998604212");
    expect(leadPatch({ phone: "55319937577" }).phone).toBeUndefined();
    expect(followUpLink("55319937577", "Ana", null)).toBeNull();
    expect(followUpLink("38998604212", "Ana", null)).toContain("wa.me/5538998604212?");
  });
});
