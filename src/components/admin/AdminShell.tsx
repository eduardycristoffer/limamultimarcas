import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BadgeDollarSign, CircleUserRound, LayoutDashboard, LogOut, Package, Settings, ShoppingBag, UserSearch, Users } from "lucide-react";
import type { ReactNode } from "react";
import logo from "@/assets/logo-lima.png.asset.json";
import { supabase } from "@/integrations/supabase/client";
import { whoAmI } from "@/lib/admin.functions";
import { can, ROLE_LABEL, type Area } from "@/lib/users";
import { PaidAlerts } from "./PaidAlerts";

const NAV = [
  { to: "/admin", label: "Resumo", short: "Resumo", icon: LayoutDashboard, area: "resumo" },
  { to: "/admin/leads", label: "Leads", short: "Leads", icon: UserSearch, area: "leads" },
  { to: "/admin/pedidos", label: "Pedidos", short: "Pedidos", icon: ShoppingBag, area: "pedidos" },
  { to: "/admin/vendas", label: "Vendas na loja", short: "Vendas", icon: BadgeDollarSign, area: "vendas" },
  { to: "/admin/produtos", label: "Produtos", short: "Produtos", icon: Package, area: "produtos" },
  { to: "/admin/usuarios", label: "Usuários", short: "Usuários", icon: Users, area: "usuarios" },
  { to: "/admin/configuracoes", label: "Configurações", short: "Ajustes", icon: Settings, area: "configuracoes" },
] as const satisfies readonly { to: string; label: string; short: string; icon: unknown; area: Area }[];
const COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5", 6: "grid-cols-6", 7: "grid-cols-7" };

/** Quem está logado no painel (nome, e-mail e nível). Compartilhado entre as telas. */
export function useMe() {
  const fn = useServerFn(whoAmI);
  return useQuery({ queryKey: ["who-am-i"], queryFn: () => fn(), retry: false, staleTime: 300_000 });
}

export function AdminShell({ title, area, children }: { title: string; area: Area; children: ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const me = useMe();
  const nav = me.data ? NAV.filter((n) => can(me.data.role, n.area)) : [];
  const allowed = me.data ? can(me.data.role, area) : false;
  async function signOut() {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/admin/login", replace: true });
  }
  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0" data-clarity-mask="true">
      <header className="bg-ink text-ink-foreground">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 md:gap-3">
          <img src={logo.url} alt="Logo Lima Multimarcas" width={36} height={36} className="h-9 w-9 object-contain" />
          <span className="whitespace-nowrap font-bold md:hidden xl:inline">Painel Lima</span>
          <nav className="ml-2 hidden gap-0.5 md:flex xl:ml-4" aria-label="Painel">
            {nav.map((n) => (
              <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/admin" }} className="whitespace-nowrap rounded-md px-2.5 py-2 text-sm text-ink-muted hover:text-ink-foreground lg:px-3" activeProps={{ className: "bg-ink-foreground/10 text-ink-foreground" }}><span className="lg:hidden">{n.short}</span><span className="hidden lg:inline">{n.label}</span></Link>
            ))}
          </nav>
          {me.isSuccess ? <PaidAlerts /> : <span className="ml-auto" />}
          {me.data && (
            <Link to="/admin/conta" title="Minha conta" className="flex h-11 shrink-0 items-center gap-2 rounded-md px-2 text-sm text-ink-muted hover:text-ink-foreground" activeProps={{ className: "text-ink-foreground" }}>
              <CircleUserRound className="h-5 w-5 shrink-0" />
              <span className="hidden max-w-[11rem] flex-col leading-tight xl:flex"><span className="truncate text-ink-foreground">{me.data.name || me.data.email}</span><span className="text-[11px]">{ROLE_LABEL[me.data.role]}</span></span>
              <span className="sr-only xl:hidden">Minha conta</span>
            </Link>
          )}
          <button onClick={signOut} title="Sair" className="flex h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm text-ink-muted hover:text-ink-foreground"><LogOut className="h-4 w-4" /><span className="hidden xl:inline">Sair</span><span className="sr-only xl:hidden">Sair</span></button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5">
        <h1 className="mb-4 text-2xl font-bold">{title}</h1>
        {me.isPending ? <div className="h-40 animate-pulse rounded-lg bg-card" />
          : me.isError ? <div className="rounded-lg bg-card p-6 shadow-card"><p className="font-semibold">Acesso negado.</p><p className="text-sm text-muted-foreground">Esta conta não tem acesso ao painel. Peça a um administrador da loja para liberar.</p></div>
          : !allowed ? <div className="rounded-lg bg-card p-6 shadow-card"><p className="font-semibold">Só para administradores.</p><p className="text-sm text-muted-foreground">O seu acesso é de {ROLE_LABEL[me.data.role].toLowerCase()}: resumo, leads, pedidos e vendas na loja.</p></div>
          : children}
      </main>
      {nav.length > 0 && (
        <nav className={`fixed inset-x-0 bottom-0 z-40 grid border-t border-border bg-card md:hidden ${COLS[nav.length] ?? "grid-cols-6"}`} aria-label="Painel">
          {nav.map((n) => (
            <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/admin" }} className="flex h-16 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-center text-[11px] leading-tight text-muted-foreground" activeProps={{ className: "text-primary font-semibold" }}>
              <n.icon className="h-5 w-5" /><span className="max-w-full truncate">{n.short}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

export const STATUS_LABEL: Record<string, string> = {
  aguardando_sinal: "Aguardando sinal", aguardando_pagamento: "Aguardando pagamento", pago: "Pago", recusado: "Recusado", expirado: "Expirado", estornado: "Estornado",
  aguardando_entrega: "A entregar", aguardando_retirada: "A retirar", entregue: "Entregue", cancelado: "Cancelado",
};
export const METHOD_LABEL: Record<string, string> = { pix: "Pix", cartao: "Cartão (Asaas)", cartao_vega: "Cartão (Vega)", pagar_na_entrega: "Pagar na entrega", pagar_na_loja: "Pagar na loja" };
export function StatusBadge({ status }: { status: string }) {
  const tone = status === "pago" || status === "entregue" ? "bg-success text-success-foreground"
    : ["cancelado", "recusado", "expirado", "estornado"].includes(status) ? "bg-muted text-muted-foreground" : "bg-accent text-accent-foreground";
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>{STATUS_LABEL[status] ?? status}</span>;
}
export const adminInput = "h-11 w-full rounded-md border border-input bg-card px-3";
