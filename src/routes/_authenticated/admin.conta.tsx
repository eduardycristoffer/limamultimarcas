import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AdminShell, adminInput, useMe } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { passwordProblem, ROLE_HINT, ROLE_LABEL } from "@/lib/users";

export const Route = createFileRoute("/_authenticated/admin/conta")({
  head: () => ({ meta: [{ title: "Minha conta — Painel Lima" }, { name: "description", content: "Seu acesso ao painel." }, { property: "og:title", content: "Minha conta" }, { property: "og:description", content: "Painel" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Account,
});

function Account() {
  const me = useMe();
  const [pw, setPw] = useState(""); const [again, setAgain] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const bad = passwordProblem(pw); if (bad) return void toast.error(bad);
    if (pw !== again) return void toast.error("As duas senhas não são iguais.");
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) toast.error(/same|different/i.test(error.message) ? "A senha nova precisa ser diferente da atual." : /weak|pwned|leak/i.test(error.message) ? "Essa senha é fraca ou já vazou na internet. Escolha outra." : "Não foi possível trocar a senha. Saia, entre de novo e tente outra vez.");
      else { toast.success("Senha trocada."); setPw(""); setAgain(""); }
    } catch { toast.error("Não foi possível trocar a senha agora."); } finally { setBusy(false); }
  }
  return (
    <AdminShell area="conta" title="Minha conta">
      {me.data && (
        <div className="grid max-w-3xl gap-4 md:grid-cols-2">
          <section className="h-fit rounded-lg bg-card p-4 shadow-card">
            <h2 className="mb-2 font-semibold">Seu acesso</h2>
            <dl className="space-y-2 text-sm">
              <div><dt className="text-muted-foreground">Nome</dt><dd className="font-medium">{me.data.name || "Sem nome cadastrado"}</dd></div>
              <div><dt className="text-muted-foreground">E-mail (login)</dt><dd className="break-all font-medium">{me.data.email}</dd></div>
              <div><dt className="text-muted-foreground">Nível</dt><dd className="font-medium">{ROLE_LABEL[me.data.role]}</dd><dd className="text-muted-foreground">{ROLE_HINT[me.data.role]}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">Nome e nível são alterados por um administrador, em Usuários.</p>
          </section>
          <form onSubmit={submit} className="h-fit rounded-lg bg-card p-4 shadow-card">
            <h2 className="mb-3 font-semibold">Trocar senha</h2>
            <div className="space-y-3">
              <div><label htmlFor="pw1" className="mb-1 block text-sm font-medium">Senha nova</label><input id="pw1" type="password" autoComplete="new-password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} className={adminInput} /></div>
              <div><label htmlFor="pw2" className="mb-1 block text-sm font-medium">Repita a senha nova</label><input id="pw2" type="password" autoComplete="new-password" required minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} className={adminInput} /></div>
              <p className="text-xs text-muted-foreground">Pelo menos 8 caracteres. Você continua logado neste aparelho.</p>
              <Button type="submit" variant="buy" className="h-11" disabled={busy}>{busy ? "Trocando..." : "Trocar senha"}</Button>
            </div>
          </form>
        </div>
      )}
    </AdminShell>
  );
}
