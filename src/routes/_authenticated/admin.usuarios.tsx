import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, KeyRound, Pencil, ShieldCheck, Trash2, UserPlus, UserRound } from "lucide-react";
import { AdminShell, adminInput, useMe } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { adminCreateUser, adminListUsers, adminRemoveUser, adminSetUserPassword, adminUpdateUser } from "@/lib/admin.functions";
import { ago } from "@/lib/dashboard";
import { generatePassword, guardChange, passwordProblem, ROLE_HINT, ROLE_LABEL, ROLES, type PanelRole, type PanelUser } from "@/lib/users";

export const Route = createFileRoute("/_authenticated/admin/usuarios")({
  head: () => ({ meta: [{ title: "Usuários — Painel Lima" }, { name: "description", content: "Quem acessa o painel." }, { property: "og:title", content: "Usuários" }, { property: "og:description", content: "Painel" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: UsersPage,
});

const randomInt = (n: number) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]! % n; };
const newPassword = () => generatePassword(randomInt);
const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); toast.success(`${what} copiada.`); } catch { toast.error("Não foi possível copiar. Selecione e copie manualmente."); } };

function UsersPage() {
  const fn = useServerFn(adminListUsers);
  const me = useMe();
  const q = useQuery({ queryKey: ["admin", "users"], queryFn: () => fn(), enabled: me.data?.role === "admin" });
  return (
    <AdminShell area="usuarios" title="Usuários">
      <p className="mb-4 max-w-2xl text-sm text-muted-foreground">Quem entra no painel e o que cada um pode fazer. Cada pessoa tem o próprio e-mail e senha: assim fica registrado no pedido quem marcou como pago, entregue ou cancelado.</p>
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        {ROLES.map((r) => (
          <div key={r} className="rounded-lg bg-card p-4 shadow-card">
            <p className="flex items-center gap-2 font-semibold">{r === "admin" ? <ShieldCheck className="h-4 w-4 text-primary" aria-hidden /> : <UserRound className="h-4 w-4 text-muted-foreground" aria-hidden />}{ROLE_LABEL[r]}</p>
            <p className="mt-1 text-sm text-muted-foreground">{ROLE_HINT[r]}</p>
          </div>
        ))}
      </div>
      {q.isPending ? <div className="h-40 animate-pulse rounded-lg bg-card" /> : q.isError ? <p className="text-destructive">Não foi possível carregar.</p> : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section>
            <h2 className="mb-2 text-lg font-semibold">Pessoas com acesso ({q.data.users.length})</h2>
            <ul className="space-y-3">{q.data.users.map((u) => <UserCard key={u.id} u={u} me={q.data.me} users={q.data.users} />)}</ul>
          </section>
          <NewUserForm />
        </div>
      )}
    </AdminShell>
  );
}

const RoleSelect = ({ id, value, onChange, disabled = false }: { id: string; value: PanelRole; onChange: (r: PanelRole) => void; disabled?: boolean }) => (
  <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as PanelRole)} className={adminInput}>
    {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
  </select>
);

function PasswordField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">Senha provisória</label>
      <div className="flex gap-2">
        <input id={id} type="text" autoComplete="off" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} className={`${adminInput} font-mono`} />
        <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => onChange(newPassword())}>Gerar</Button>
        <Button type="button" variant="outline" className="h-11 shrink-0 px-3" aria-label="Copiar senha" disabled={!value} onClick={() => copy(value, "Senha")}><Copy className="h-4 w-4" /></Button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Passe para a pessoa e peça para trocar em “Minha conta” no primeiro acesso. A senha não aparece de novo depois de salvar.</p>
    </div>
  );
}

function NewUserForm() {
  const create = useServerFn(adminCreateUser);
  const qc = useQueryClient();
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [role, setRole] = useState<PanelRole>("vendedor");
  const [password, setPassword] = useState(newPassword); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const bad = passwordProblem(password); if (bad) return void toast.error(bad);
    setBusy(true);
    try {
      const r = await create({ data: { name, email, role, password } });
      if (r.ok) { toast.success(`${name.trim().split(" ")[0]} já pode entrar no painel.`); setName(""); setEmail(""); setRole("vendedor"); setPassword(newPassword()); qc.invalidateQueries({ queryKey: ["admin", "users"] }); }
      else toast.error(r.error);
    } catch { toast.error("Confira o nome e o e-mail."); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="h-fit rounded-lg bg-card p-4 shadow-card">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><UserPlus className="h-5 w-5" aria-hidden />Adicionar pessoa</h2>
      <div className="space-y-3">
        <div><label htmlFor="nu-name" className="mb-1 block text-sm font-medium">Nome</label><input id="nu-name" required minLength={2} maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} className={adminInput} /></div>
        <div><label htmlFor="nu-email" className="mb-1 block text-sm font-medium">E-mail (é o login)</label><input id="nu-email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className={adminInput} /></div>
        <div><label htmlFor="nu-role" className="mb-1 block text-sm font-medium">Nível de acesso</label><RoleSelect id="nu-role" value={role} onChange={setRole} /><p className="mt-1 text-xs text-muted-foreground">{ROLE_HINT[role]}</p></div>
        <PasswordField id="nu-pw" value={password} onChange={setPassword} />
        <Button type="submit" variant="buy" className="h-11 w-full" disabled={busy}>{busy ? "Criando..." : "Criar acesso"}</Button>
      </div>
    </form>
  );
}

function UserCard({ u, me, users }: { u: PanelUser; me: string; users: PanelUser[] }) {
  const update = useServerFn(adminUpdateUser); const setPw = useServerFn(adminSetUserPassword); const remove = useServerFn(adminRemoveUser);
  const qc = useQueryClient();
  const [mode, setMode] = useState<"view" | "edit" | "password">("view");
  const [name, setName] = useState(u.name); const [role, setRole] = useState<PanelRole>(u.role); const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const isMe = u.id === me;
  const removeBlock = guardChange(users, me, u.id, null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "users"] }); if (isMe) qc.invalidateQueries({ queryKey: ["who-am-i"] }); };
  async function run<T extends { ok: boolean; error?: string }>(job: () => Promise<T>, done: string) {
    setBusy(true);
    try { const r = await job(); if (r.ok) { toast.success(done); setMode("view"); setPassword(""); refresh(); } else toast.error(r.error ?? "Não foi possível."); }
    catch { toast.error("Confira os campos."); } finally { setBusy(false); }
  }
  return (
    <li className="rounded-lg bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold"><span className="truncate">{u.name || "Sem nome"}</span>{isMe && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">você</span>}</p>
          <p className="truncate text-sm text-muted-foreground">{u.email}</p>
          <p className="mt-1 text-xs text-muted-foreground">{u.lastSignInAt ? `Último acesso ${ago(u.lastSignInAt, new Date())}` : "Ainda não entrou"}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${u.role === "admin" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>{ROLE_LABEL[u.role]}</span>
      </div>

      {mode === "view" && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="h-10" onClick={() => { setName(u.name); setRole(u.role); setMode("edit"); }}><Pencil className="h-4 w-4" />Editar</Button>
          {!isMe && <Button type="button" variant="outline" className="h-10" onClick={() => { setPassword(newPassword()); setMode("password"); }}><KeyRound className="h-4 w-4" />Nova senha</Button>}
          {!removeBlock && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button type="button" variant="outline" className="h-10 text-destructive"><Trash2 className="h-4 w-4" />Remover</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Remover o acesso de {u.name || u.email}?</AlertDialogTitle><AlertDialogDescription>A pessoa perde o acesso ao painel na hora e o login é apagado. Os pedidos e as vendas que ela lançou continuam no sistema.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction onClick={() => run(() => remove({ data: { userId: u.id } }), "Acesso removido.")}>Remover acesso</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          {isMe && <p className="w-full text-xs text-muted-foreground">Para trocar a sua senha, use “Minha conta” no topo do painel.</p>}
        </div>
      )}

      {mode === "edit" && (
        <form className="mt-3 space-y-3 border-t border-border pt-3" onSubmit={(e) => { e.preventDefault(); const block = guardChange(users, me, u.id, role); if (block) return void toast.error(block); run(() => update({ data: { userId: u.id, name, role } }), "Salvo."); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label htmlFor={`n-${u.id}`} className="mb-1 block text-sm font-medium">Nome</label><input id={`n-${u.id}`} required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={adminInput} /></div>
            <div><label htmlFor={`r-${u.id}`} className="mb-1 block text-sm font-medium">Nível de acesso</label><RoleSelect id={`r-${u.id}`} value={role} onChange={setRole} disabled={isMe} />{isMe && <p className="mt-1 text-xs text-muted-foreground">Você não muda o seu próprio nível.</p>}</div>
          </div>
          <div className="flex gap-2"><Button type="submit" variant="buy" className="h-10" disabled={busy}>Salvar</Button><Button type="button" variant="outline" className="h-10" onClick={() => setMode("view")}>Cancelar</Button></div>
        </form>
      )}

      {mode === "password" && (
        <form className="mt-3 space-y-3 border-t border-border pt-3" onSubmit={(e) => { e.preventDefault(); const bad = passwordProblem(password); if (bad) return void toast.error(bad); run(() => setPw({ data: { userId: u.id, password } }), "Senha trocada. Passe a nova senha para a pessoa."); }}>
          <PasswordField id={`p-${u.id}`} value={password} onChange={setPassword} />
          <div className="flex gap-2"><Button type="submit" variant="buy" className="h-10" disabled={busy}>Trocar senha</Button><Button type="button" variant="outline" className="h-10" onClick={() => { setMode("view"); setPassword(""); }}>Cancelar</Button></div>
        </form>
      )}
    </li>
  );
}
