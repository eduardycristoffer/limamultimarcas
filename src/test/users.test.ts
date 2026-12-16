import { describe, expect, it } from "vitest";
import { can, generatePassword, guardChange, parseEmailList, passwordProblem, pickRole, type PanelUser } from "@/lib/users";

const u = (id: string, role: PanelUser["role"]): PanelUser => ({ id, email: `${id}@loja.com`, name: id, role, createdAt: null, lastSignInAt: null });

describe("níveis de acesso do painel", () => {
  it("administrador abre tudo; vendedor só resumo, pedidos, vendas e a própria conta", () => {
    for (const a of ["resumo", "pedidos", "vendas", "produtos", "configuracoes", "usuarios", "conta"] as const) expect(can("admin", a)).toBe(true);
    expect((["resumo", "pedidos", "vendas", "conta"] as const).every((a) => can("vendedor", a))).toBe(true);
    expect((["produtos", "configuracoes", "usuarios"] as const).some((a) => can("vendedor", a))).toBe(false);
  });
  it("admin vence quando a pessoa tem os dois níveis; sem nível não entra", () => {
    expect(pickRole(["vendedor", "admin"])).toBe("admin");
    expect(pickRole(["vendedor"])).toBe("vendedor");
    expect(pickRole([])).toBeNull();
    expect(pickRole(["outro"])).toBeNull();
  });
});

describe("mudar ou remover usuário", () => {
  const users = [u("dono", "admin"), u("ana", "vendedor"), u("socio", "admin")];
  it("ninguém remove a si mesmo nem tira o próprio nível de administrador", () => {
    expect(guardChange(users, "dono", "dono", null)).toMatch(/seu próprio acesso/);
    expect(guardChange(users, "dono", "dono", "vendedor")).toMatch(/seu próprio acesso de administrador/);
    expect(guardChange(users, "dono", "dono", "admin")).toBeNull();
  });
  it("sempre sobra um administrador", () => {
    const one = [u("dono", "admin"), u("ana", "vendedor")];
    expect(guardChange(one, "ana", "dono", null)).toMatch(/pelo menos um administrador/);
    expect(guardChange(one, "ana", "dono", "vendedor")).toMatch(/pelo menos um administrador/);
    expect(guardChange(users, "dono", "socio", null)).toBeNull();
    expect(guardChange(users, "dono", "socio", "vendedor")).toBeNull();
  });
  it("vendedor pode ser promovido ou removido; usuário que não existe dá erro", () => {
    expect(guardChange(users, "dono", "ana", "admin")).toBeNull();
    expect(guardChange(users, "dono", "ana", null)).toBeNull();
    expect(guardChange(users, "dono", "ninguem", null)).toBe("Usuário não encontrado.");
  });
});

describe("senha e e-mails", () => {
  it("senha precisa de 8 a 72 caracteres", () => {
    expect(passwordProblem("1234567")).toMatch(/pelo menos 8/);
    expect(passwordProblem("12345678")).toBeNull();
    expect(passwordProblem("x".repeat(73))).toMatch(/no máximo 72/);
  });
  it("gera senha de 12 caracteres sem letras que confundem", () => {
    let i = 0;
    const pw = generatePassword((n) => (i += 7) % n);
    expect(pw).toHaveLength(12);
    expect(pw).toMatch(/^[a-km-zA-HJ-NP-Z2-9]+$/);
    expect(passwordProblem(pw)).toBeNull();
  });
  it("lê lista de e-mails separada por vírgula, espaço ou ponto e vírgula", () => {
    expect(parseEmailList(" Dono@Loja.com, socio@loja.com;dono@loja.com \n")).toEqual({ emails: ["dono@loja.com", "socio@loja.com"], invalid: [] });
    expect(parseEmailList("dono@loja, x")).toEqual({ emails: [], invalid: ["dono@loja", "x"] });
    expect(parseEmailList("")).toEqual({ emails: [], invalid: [] });
  });
});
