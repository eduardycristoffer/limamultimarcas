// Usuários do painel: níveis de acesso e regras de segurança. Regras puras, testadas em src/test.
export type PanelRole = "admin" | "vendedor";
export const ROLES: PanelRole[] = ["admin", "vendedor"];
export const ROLE_LABEL: Record<PanelRole, string> = { admin: "Administrador", vendedor: "Vendedor" };
export const ROLE_HINT: Record<PanelRole, string> = {
  admin: "Acesso total: pedidos, produtos, preços, configurações e usuários.",
  vendedor: "Vê o resumo e os leads, cuida dos pedidos e lança vendas da loja. Não muda preço, estoque, configurações nem usuários.",
};

export type Area = "resumo" | "leads" | "pedidos" | "vendas" | "produtos" | "configuracoes" | "usuarios" | "conta";
const VENDEDOR_AREAS: Area[] = ["resumo", "leads", "pedidos", "vendas", "conta"];
/** O que cada nível pode abrir no painel. O servidor confere de novo em cada função. */
export const can = (role: PanelRole, area: Area) => role === "admin" || VENDEDOR_AREAS.includes(area);

/** Nível efetivo a partir das linhas de `user_roles` (admin vence). null = sem acesso ao painel. */
export function pickRole(roles: readonly string[]): PanelRole | null {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("vendedor")) return "vendedor";
  return null;
}

export type PanelUser = { id: string; email: string; name: string; role: PanelRole; createdAt: string | null; lastSignInAt: string | null };

/**
 * Pode mudar o nível (`next`) ou remover (`next = null`) o usuário `targetId`?
 * Devolve a mensagem de erro, ou null se pode. Ninguém se tranca para fora e sempre sobra um administrador.
 */
export function guardChange(users: readonly PanelUser[], actorId: string, targetId: string, next: PanelRole | null): string | null {
  const target = users.find((u) => u.id === targetId);
  if (!target) return "Usuário não encontrado.";
  if (targetId === actorId && next === null) return "Você não pode remover o seu próprio acesso.";
  if (targetId === actorId && next !== "admin") return "Você não pode tirar o seu próprio acesso de administrador.";
  const admins = users.filter((u) => u.role === "admin").length;
  if (target.role === "admin" && next !== "admin" && admins <= 1) return "Precisa existir pelo menos um administrador.";
  return null;
}

export const PASSWORD_MIN = 8;
export function passwordProblem(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`;
  if (pw.length > 72) return "A senha pode ter no máximo 72 caracteres.";
  return null;
}

// Sem 0/O, 1/l/I: a senha é ditada ou copiada pelo WhatsApp.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Senha provisória de 12 caracteres. `rand(n)` devolve um inteiro de 0 a n-1 (use crypto no navegador). */
export function generatePassword(rand: (n: number) => number): string {
  return Array.from({ length: 12 }, () => ALPHABET[rand(ALPHABET.length)]).join("");
}

/** "a@x.com, b@y.com; c@z.com" → lista sem repetição, em minúsculas. Inválidos vão para `invalid`. */
export function parseEmailList(raw: string): { emails: string[]; invalid: string[] } {
  const emails: string[] = [], invalid: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const e = part.trim().toLowerCase();
    if (!e) continue;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 255) invalid.push(part.trim());
    else if (!emails.includes(e)) emails.push(e);
  }
  return { emails, invalid };
}
