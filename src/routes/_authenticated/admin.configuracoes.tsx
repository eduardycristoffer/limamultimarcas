import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Copy, Loader2 } from "lucide-react";
import { AdminShell, adminInput } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminCreateTestPix, adminGetSettings, adminSaveSettings, adminWebhookEvents, getAsaasStatus, getMetaStatus, getSaleAlertConfig, saveAsaasCredentials, saveMetaToken, saveSaleAlertEmails, sendSaleAlertTest, testAsaasConnection } from "@/lib/admin.functions";
import { DEFAULT_RATES, installmentPlan, sanitizeRates } from "@/lib/order-rules";
import { breakEvenRate, netAnticipatedCents } from "@/lib/card-costs";
import { money } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — Painel Lima" }, { name: "description", content: "Configurações da loja." }, { property: "og:title", content: "Configurações" }, { property: "og:description", content: "Painel" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const get = useServerFn(adminGetSettings);
  const q = useQuery({ queryKey: ["admin", "settings"], queryFn: () => get() });
  return (
    <AdminShell area="configuracoes" title="Configurações">
      {q.isPending ? <div className="h-40 animate-pulse rounded-lg bg-card" /> : q.isError ? <p className="text-destructive">Não foi possível carregar.</p> : (
        <Tabs defaultValue="asaas">
          <TabsList className="mb-4 flex h-auto w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="asaas" className="h-11 flex-1">Asaas</TabsTrigger>
            <TabsTrigger value="pag" className="h-11 flex-1">Pagamentos</TabsTrigger>
            <TabsTrigger value="parc" className="h-11 flex-1">Sinal e parcelas</TabsTrigger>
            <TabsTrigger value="frete" className="h-11 flex-1">Frete e loja</TabsTrigger>
            <TabsTrigger value="meta" className="h-11 flex-1">Meta e gravação</TabsTrigger>
            <TabsTrigger value="avisos" className="h-11 flex-1">Avisos</TabsTrigger>
          </TabsList>
          <TabsContent value="asaas"><AsaasTab siteUrl={q.data.site_url} /></TabsContent>
          <TabsContent value="pag"><PaymentsTab s={q.data} /></TabsContent>
          <TabsContent value="parc"><InstallmentsTab s={q.data} /></TabsContent>
          <TabsContent value="frete"><ShippingTab s={q.data} /></TabsContent>
          <TabsContent value="meta"><MetaTab s={q.data} /></TabsContent>
          <TabsContent value="avisos"><AlertsTab /></TabsContent>
        </Tabs>
      )}
    </AdminShell>
  );
}

type S = Awaited<ReturnType<typeof adminGetSettings>>;
const Box = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="mb-4 rounded-lg bg-card p-4 shadow-card"><h2 className="mb-3 font-semibold">{title}</h2>{children}</section>;
const F = ({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) => (
  <div><label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>{children}{hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}</div>
);

function useSaveSettings() {
  const save = useServerFn(adminSaveSettings);
  const qc = useQueryClient();
  return async (data: Partial<Omit<S, "id" | "updated_at" | "vega_base_url" | "vega_domain" | "asaas_env">>) => {
    try {
      const r = await save({ data: data as never });
      if (r.ok) { toast.success("Configurações salvas."); qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["settings"] }); }
      else toast.error(r.error ?? "Erro ao salvar.");
    } catch { toast.error("Confira os campos e tente de novo."); }
  };
}

const RESULT_LABEL: Record<string, string> = {
  aplicado: "Aplicado", ignorado: "Ignorado", sem_correspondencia: "Sem correspondência", outra_cobranca: "Cobrança antiga (pedido trocou a forma de pagamento)", valor_divergente: "Valor menor que o pedido", teste: "Pix de teste",
};
const EVENT_LABEL: Record<string, string> = {
  PAYMENT_CREATED: "cobrança criada", PAYMENT_UPDATED: "cobrança alterada", PAYMENT_RECEIVED: "pagamento recebido", PAYMENT_CONFIRMED: "pagamento confirmado",
  PAYMENT_OVERDUE: "cobrança vencida", PAYMENT_DELETED: "cobrança apagada", PAYMENT_REFUNDED: "pagamento estornado",
};
const PAID_EVENTS = ["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"];
const eventOf = (p: unknown) => (p && typeof p === "object" && typeof (p as { event?: unknown }).event === "string" ? (p as { event: string }).event : null);

function AsaasTab({ siteUrl: initialSite }: { siteUrl: string }) {
  const status = useServerFn(getAsaasStatus); const saveCreds = useServerFn(saveAsaasCredentials); const events = useServerFn(adminWebhookEvents); const test = useServerFn(testAsaasConnection);
  const qc = useQueryClient(); const saveSettings = useSaveSettings();
  const v = useQuery({ queryKey: ["admin", "asaas"], queryFn: () => status() });
  const ev = useQuery({ queryKey: ["admin", "webhook-events"], queryFn: () => events() });
  const [env, setEnv] = useState<"sandbox" | "production" | null>(null);
  const [key, setKey] = useState("");
  const [replacing, setReplacing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [site, setSite] = useState(initialSite);
  if (v.isPending) return <div className="h-40 animate-pulse rounded-lg bg-card" />;
  if (v.isError) return <p className="text-destructive">Não foi possível carregar.</p>;
  const d = v.data;
  const connected = d.hasKey && !!d.siteUrl;
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Copiado!"));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await saveCreds({ data: { env: env ?? d.env, ...(key.trim() ? { apiKey: key.trim() } : {}) } });
      if (r.ok) { toast.success("Dados do Asaas salvos."); setKey(""); setReplacing(false); qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["settings"] }); } else toast.error("Erro ao salvar.");
    } catch { toast.error("Confira a chave da API (ela começa com $aact_)."); }
  }
  async function runTest() {
    setTesting(true);
    try { const r = await test(); if (r.ok) toast.success("Conexão com o Asaas funcionando."); else toast.error(r.error); }
    catch { toast.error("Não foi possível testar agora."); } finally { setTesting(false); }
  }

  return (
    <>
      {!d.siteUrl && <div className="mb-4 flex gap-2 rounded-lg border-2 border-primary bg-accent p-4 text-sm text-accent-foreground"><AlertTriangle className="h-5 w-5 shrink-0" /><p><strong>Defina o endereço público do site.</strong> Sem ele, o Pix e o cartão ficam desligados (o Asaas precisa dele para devolver o cliente ao site).</p></div>}
      <Box title="Endereço público do site">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="site" className="sr-only">Endereço do site</label>
          <input id="site" type="url" placeholder="https://l1mamultimarcas.com.br" value={site} onChange={(e) => setSite(e.target.value)} className={adminInput} />
          <Button variant="ink" className="h-11" onClick={async () => { await saveSettings({ site_url: site.trim() }); v.refetch(); }}>Salvar</Button>
        </div>
      </Box>
      <Box title="Asaas">
        <p className="mb-3">{connected ? <span className="inline-flex items-center gap-1 rounded-full bg-success px-3 py-1 text-sm font-semibold text-success-foreground"><CheckCircle2 className="h-4 w-4" />Conectado ({d.env === "sandbox" ? "testes" : "produção"})</span>
          : <span className="inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-sm font-semibold text-accent-foreground"><AlertTriangle className="h-4 w-4" />Faltam dados</span>}</p>
        <form onSubmit={submit} className="space-y-3">
          <F id="aenv" label="Ambiente" hint="Use Testes (sandbox) para experimentar sem dinheiro de verdade. A chave de um ambiente não funciona no outro.">
            <select id="aenv" value={env ?? d.env} onChange={(e) => setEnv(e.target.value as "sandbox" | "production")} className={adminInput}>
              <option value="production">Produção (vendas de verdade)</option>
              <option value="sandbox">Testes (sandbox)</option>
            </select>
          </F>
          <F id="akey" label="Chave da API" hint="No Asaas: Integrações → Chave de API. Ela fica guardada no servidor e não aparece de novo.">
            {d.hasKey && !replacing ? (
              <div className="flex items-center gap-2"><span className="flex h-11 flex-1 items-center rounded-md border border-input bg-muted px-3 font-mono">•••• {d.last4}</span><Button type="button" variant="outline" className="h-11" onClick={() => setReplacing(true)}>Substituir</Button></div>
            ) : <input id="akey" type="password" autoComplete="off" placeholder="$aact_..." value={key} onChange={(e) => setKey(e.target.value)} className={adminInput} />}
          </F>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="buy" className="h-11">Salvar dados do Asaas</Button>
            <Button type="button" variant="outline" className="h-11" onClick={runTest} disabled={testing || !d.hasKey}>{testing ? "Testando..." : "Testar conexão"}</Button>
          </div>
        </form>
      </Box>
      <Box title="Webhook (avisos de pagamento)">
        {d.webhookUrl ? (
          <div className="space-y-3">
            <F id="wurl" label="URL do webhook"><div className="flex gap-2"><input id="wurl" readOnly value={d.webhookUrl} className={`${adminInput} font-mono text-xs`} /><Button type="button" variant="outline" className="h-11" onClick={() => copy(d.webhookUrl)}><Copy />Copiar</Button></div></F>
            <F id="wtok" label="Token de autenticação" hint="Não compartilhe: é a senha que prova que o aviso veio do Asaas."><div className="flex gap-2"><input id="wtok" readOnly value={d.webhookToken} className={`${adminInput} font-mono text-xs`} /><Button type="button" variant="outline" className="h-11" onClick={() => copy(d.webhookToken)}><Copy />Copiar</Button></div></F>
          </div>
        ) : <p className="text-sm text-muted-foreground">Aparece aqui depois que você salvar o endereço público do site.</p>}
      </Box>
      <TestPixBox hasKey={d.hasKey} />
      <Box title="Passo a passo">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>No Asaas: Integrações → Chave de API → gerar chave. Cole aqui e escolha o ambiente.</li>
          <li>Toque em <strong>Testar conexão</strong>.</li>
          <li>No Asaas: Integrações → Webhooks → novo webhook. Cole a URL e o token acima, versão da API v3, e marque os eventos de <strong>Cobranças</strong> (PAYMENT_*).</li>
          <li>Na aba <strong>Sinal e parcelas</strong>, confira a tabela de acréscimo do cartão: é ela que define o valor cobrado no Asaas.</li>
        </ol>
      </Box>
      <Box title="Últimos avisos recebidos">
        {ev.isPending ? <div className="h-16 animate-pulse rounded bg-muted" /> : !ev.data?.length ? <p className="text-sm text-muted-foreground">Nenhum aviso recebido ainda.</p> : (
          <ul className="divide-y divide-border text-sm">{ev.data.map((e) => (
            <li key={e.id} className="py-2"><span className={e.result === "sem_correspondencia" || e.result === "valor_divergente" ? "font-semibold text-primary" : "font-semibold"}>{RESULT_LABEL[e.result ?? ""] ?? e.result}</span>
              {eventOf(e.payload) && ` · ${EVENT_LABEL[eventOf(e.payload)!] ?? eventOf(e.payload)}`}
              {" · "}{new Date(e.created_at).toLocaleString("pt-BR")}{e.order_number && ` · ${e.order_number}`}
              {(e.result === "sem_correspondencia" || e.result === "valor_divergente") && <details className="mt-1"><summary className="cursor-pointer text-link">Ver dados</summary><pre className="mt-1 max-h-48 overflow-auto rounded bg-muted p-2 text-xs">{JSON.stringify(e.payload, null, 2)}</pre></details>}
            </li>))}</ul>
        )}
      </Box>
    </>
  );
}

type TestPixResult = Extract<Awaited<ReturnType<typeof adminCreateTestPix>>, { ok: true }>;

/** Pix de R$ 10 cobrado do próprio dono: confere a cobrança no Asaas e se o aviso (webhook) chega ao site. */
function TestPixBox({ hasKey }: { hasKey: boolean }) {
  const create = useServerFn(adminCreateTestPix); const events = useServerFn(adminWebhookEvents);
  const [pix, setPix] = useState<TestPixResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState("");
  const [askDoc, setAskDoc] = useState(false);
  const mine = (data: Awaited<ReturnType<typeof events>> | undefined) => (data ?? []).filter((e) => pix && e.order_number === pix.ref).map((e) => eventOf(e.payload) ?? "");
  const ev = useQuery({
    queryKey: ["admin", "webhook-events"], queryFn: () => events(), enabled: !!pix,
    refetchInterval: (q) => (pix && !mine(q.state.data).some((x) => PAID_EVENTS.includes(x)) ? 4000 : false),
  });
  const got = mine(ev.data);
  const created = got.length > 0, paid = got.some((x) => PAID_EVENTS.includes(x));
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Copiado!"));

  async function gen() {
    setBusy(true);
    try {
      const r = await create({ data: doc.trim() ? { cpfCnpj: doc.trim() } : {} });
      if (r.ok) setPix(r);
      else { toast.error(r.error); if (!/QR Code/.test(r.error)) setAskDoc(true); }
    } catch { toast.error("Não foi possível gerar agora."); } finally { setBusy(false); }
  }

  return (
    <Box title="Testar pagamento e aviso (Pix de R$ 10)">
      {!pix ? (
        <>
          <p className="mb-3 text-sm text-muted-foreground">Gera um Pix de <strong>R$ 10,00</strong> pelo mesmo caminho do checkout, cobrado de você mesmo. Pague pelo app do banco e veja aqui se o aviso do Asaas chegou ao site. O dinheiro cai na sua conta Asaas (menos a tarifa do Pix) e nenhum pedido, estoque ou aviso de compra é alterado.</p>
          {askDoc && <F id="tdoc" label="CPF ou CNPJ de quem vai pagar" hint="O Asaas não informou o da sua conta. Digite o seu e tente de novo."><input id="tdoc" inputMode="numeric" autoComplete="off" value={doc} onChange={(e) => setDoc(e.target.value)} className={adminInput} /></F>}
          <Button type="button" variant="buy" className="mt-3 h-11" disabled={!hasKey || busy} onClick={gen}>{busy ? "Gerando..." : "Gerar Pix de teste de R$ 10"}</Button>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
          {pix.qrImage && <img src={pix.qrImage} alt="QR Code do Pix de teste" width={200} height={200} className="h-[200px] w-[200px] rounded-lg border border-border bg-white p-2" />}
          <div className="min-w-0 space-y-3 text-sm">
            <p>Pix de <strong>{money(pix.valueCents)}</strong> · referência <span className="font-mono">{pix.ref}</span></p>
            <F id="tcc" label="Pix copia e cola"><div className="flex gap-2"><input id="tcc" readOnly value={pix.pixCopyPaste} className={`${adminInput} font-mono text-xs`} /><Button type="button" variant="outline" className="h-11" onClick={() => copy(pix.pixCopyPaste)}><Copy />Copiar</Button></div></F>
            <ul className="space-y-1.5">
              <TestStep ok>Cobrança criada no Asaas</TestStep>
              <TestStep ok={created}>Primeiro aviso do Asaas chegou ao site</TestStep>
              <TestStep ok={paid}>Aviso de pagamento recebido</TestStep>
            </ul>
            {paid ? <p className="font-semibold text-success-strong">Tudo certo: o Asaas avisou o site que o Pix foi pago.</p>
              : <p className="text-muted-foreground">Esperando o pagamento. Esta tela atualiza sozinha.</p>}
            <div className="flex flex-wrap gap-2">
              {pix.invoiceUrl && <Button asChild variant="outline" className="h-11"><a href={pix.invoiceUrl} target="_blank" rel="noreferrer">Abrir a cobrança no Asaas</a></Button>}
              <Button type="button" variant="outline" className="h-11" onClick={() => setPix(null)}>Gerar outro</Button>
            </div>
          </div>
        </div>
      )}
    </Box>
  );
}

function TestStep({ ok = false, children }: { ok?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      {ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success-strong" aria-hidden /> : <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />}
      <span className={ok ? "" : "text-muted-foreground"}>{children}</span>
      <span className="sr-only">{ok ? "(feito)" : "(aguardando)"}</span>
    </li>
  );
}

function PaymentsTab({ s }: { s: S }) {
  const save = useSaveSettings();
  const [pix, setPix] = useState(s.pix_enabled); const [card, setCard] = useState(s.card_enabled); const [cod, setCod] = useState(s.cod_enabled);
  const [methods, setMethods] = useState(s.cod_methods.join(", "));
  return (
    <Box title="Formas de pagamento">
      <div className="space-y-4">
        <Toggle label="Pix" hint="QR Code gerado pelo Asaas na página do pedido; precisa do Asaas conectado." checked={pix} onChange={setPix} />
        <Toggle label="Cartão de crédito" hint="O cliente escolhe as parcelas no site e paga na página segura do Asaas; precisa do Asaas conectado." checked={card} onChange={setCard} />
        <Toggle label="Pagar na entrega / na loja" hint="Fica só no nosso sistema. Na entrega, vale até o limite de km da aba Frete." checked={cod} onChange={setCod} />
        <F id="cm" label="Formas aceitas na entrega" hint="Separe por vírgula."><input id="cm" value={methods} onChange={(e) => setMethods(e.target.value)} className={adminInput} /></F>
        <Button variant="buy" className="h-11" onClick={() => save({ pix_enabled: pix, card_enabled: card, cod_enabled: cod, cod_methods: methods.split(",").map((m) => m.trim()).filter(Boolean) })}>Salvar</Button>
      </div>
    </Box>
  );
}
const Toggle = ({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex items-start justify-between gap-4"><span><span className="block font-medium">{label}</span><span className="block text-sm text-muted-foreground">{hint}</span></span><Switch checked={checked} onCheckedChange={onChange} /></label>
);

function InstallmentsTab({ s }: { s: S }) {
  const save = useSaveSettings();
  const [deposit, setDeposit] = useState(String(s.deposit_cents / 100).replace(".", ","));
  const [max, setMax] = useState(s.installments_max);
  const [rates, setRates] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(sanitizeRates(s.installment_rates)).map(([k, v]) => [k, String(v).replace(".", ",")])));
  const [preview, setPreview] = useState(799000);
  const num = (v: string) => Number(v.replace(/\./g, "").replace(",", "."));
  const parsed = Object.fromEntries(Object.entries(rates).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, num(v)]));
  const plan = installmentPlan(preview, parsed, max);
  const ns = Array.from({ length: Math.max(18, max) }, (_, i) => String(i + 1));
  return (
    <>
      <Box title="Sinal do pague na entrega">
        <F id="dep" label="Valor do sinal (R$)" hint="Só no pagar na entrega: cobrado no Pix pelo Asaas para reservar a moto. Retirada na loja não tem sinal. 0 = sem sinal.">
          <input id="dep" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} className={adminInput} />
        </F>
        <Button variant="buy" className="mt-3 h-11" onClick={() => {
          const v = num(deposit); if (!Number.isFinite(v) || v < 0) return void toast.error("Valor inválido.");
          save({ deposit_cents: Math.round(v * 100) });
        }}>Salvar sinal</Button>
      </Box>
      <Box title="Parcelamento no cartão">
        <p className="mb-3 text-sm text-muted-foreground">Acréscimo total sobre o preço à vista, por número de parcelas. O site calcula o total com esta tabela e cobra esse valor no Asaas. A coluna <strong>Você recebe</strong> já desconta a taxa do cartão (2,99% a 4,29% + R$ 0,49) e a antecipação (1,15% ao mês à vista, 1,6% ao mês parcelado). Em vermelho, a loja recebe menos que o preço à vista.</p>
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <F id="mx" label="Máximo de parcelas"><select id="mx" value={max} onChange={(e) => setMax(Number(e.target.value))} className={adminInput}>{Array.from({ length: 24 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}x</option>)}</select></F>
          <F id="pv" label="Prévia com o preço"><select id="pv" value={preview} onChange={(e) => setPreview(Number(e.target.value))} className={adminInput}>{[399000, 529000, 799000, 999000, 1529000].map((c) => <option key={c} value={c}>{money(c)}</option>)}</select></F>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1 font-normal">Parcelas</th><th className="py-1 font-normal">Acréscimo (%)</th><th className="py-1 font-normal">Parcela</th><th className="py-1 font-normal">Total</th><th className="py-1 font-normal">Você recebe</th></tr></thead>
            <tbody>
              {ns.filter((n) => Number(n) <= max).map((n) => {
                const it = plan.find((x) => x.n === Number(n));
                const net = it ? netAnticipatedCents(it.totalCents, it.n) : null;
                const loss = net != null && net < preview;
                return (
                  <tr key={n} className="border-t border-border">
                    <td className="py-1.5">{n}x</td>
                    <td className="py-1.5"><label className="sr-only" htmlFor={`r${n}`}>Acréscimo em {n}x</label>
                      <input id={`r${n}`} inputMode="decimal" value={rates[n] ?? ""} placeholder="—" onChange={(e) => setRates({ ...rates, [n]: e.target.value })} className="h-9 w-20 rounded-md border border-input bg-card px-2" /></td>
                    <td className="py-1.5">{it ? money(it.perCents) : "—"}</td>
                    <td className="py-1.5 text-muted-foreground">{it ? money(it.totalCents) : "—"}</td>
                    <td className={`py-1.5 ${loss ? "font-semibold text-destructive" : "text-success-strong"}`}>{net != null ? money(net) : "—"}{loss && <span className="block text-xs font-normal">mínimo {String(breakEvenRate(preview, Number(n))).replace(".", ",")}%</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="buy" className="h-11" onClick={() => {
            if (Object.values(parsed).some((v) => !Number.isFinite(v) || v < 0 || v > 100)) return void toast.error("Use percentuais entre 0 e 100.");
            save({ installments_max: max, installment_rates: parsed as never });
          }}>Salvar parcelamento</Button>
          <Button variant="outline" className="h-11" onClick={() => setRates(Object.fromEntries(Object.entries(DEFAULT_RATES).map(([k, v]) => [k, String(v).replace(".", ",")])))}>Usar tabela que cobre taxa + antecipação</Button>
        </div>
      </Box>
    </>
  );
}

function MetaTab({ s }: { s: S }) {
  const save = useSaveSettings();
  const status = useServerFn(getMetaStatus); const saveToken = useServerFn(saveMetaToken);
  const qc = useQueryClient();
  const m = useQuery({ queryKey: ["admin", "meta"], queryFn: () => status() });
  const [pixel, setPixel] = useState(s.meta_pixel_id);
  const [test, setTest] = useState(s.meta_test_event_code);
  const [clarity, setClarity] = useState(s.clarity_id);
  const [token, setToken] = useState("");
  const [replacing, setReplacing] = useState(false);
  return (
    <>
      <Box title="Pixel da Meta (Facebook/Instagram)">
        <div className="space-y-3">
          <F id="px" label="ID do Pixel / conjunto de dados" hint="Só números. Gerenciador de Eventos → Fontes de dados → seu Pixel."><input id="px" inputMode="numeric" value={pixel} onChange={(e) => setPixel(e.target.value.replace(/\D/g, ""))} className={adminInput} /></F>
          <F id="tc" label="Código de evento de teste (opcional)" hint="Use só enquanto testa em Eventos de teste. Depois apague."><input id="tc" value={test} onChange={(e) => setTest(e.target.value)} className={adminInput} /></F>
          <Button variant="buy" className="h-11" onClick={() => save({ meta_pixel_id: pixel.trim(), meta_test_event_code: test.trim() })}>Salvar</Button>
        </div>
      </Box>
      <Box title="API de Conversões (token)">
        {m.isPending ? <div className="h-11 animate-pulse rounded bg-muted" /> : m.data?.hasToken && !replacing ? (
          <div className="flex items-center gap-2"><span className="flex h-11 flex-1 items-center rounded-md border border-input bg-muted px-3 font-mono">•••• {m.data.last4}</span><Button type="button" variant="outline" className="h-11" onClick={() => setReplacing(true)}>Substituir</Button></div>
        ) : (
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={async (e) => {
            e.preventDefault();
            try { const r = await saveToken({ data: { token: token.trim() } }); if (r.ok) { toast.success("Token salvo."); setToken(""); setReplacing(false); qc.invalidateQueries({ queryKey: ["admin", "meta"] }); } }
            catch { toast.error("Token inválido."); }
          }}>
            <label htmlFor="tk" className="sr-only">Token da API de Conversões</label>
            <input id="tk" type="password" autoComplete="off" placeholder="Cole o token gerado no Gerenciador de Eventos" value={token} onChange={(e) => setToken(e.target.value)} className={adminInput} />
            <Button type="submit" variant="buy" className="h-11">Salvar token</Button>
          </form>
        )}
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>O site envia <strong>PageView</strong>, <strong>ViewContent</strong>, <strong>InitiateCheckout</strong> e <strong>AddPaymentInfo</strong> pelo Pixel.</li>
          <li>A <strong>compra (Purchase)</strong> vai pelo Pixel e pela API de Conversões, com o mesmo ID para não contar em dobro. Ela é enviada quando o Pix é aprovado ou quando o sinal do pague na entrega é pago.</li>
          <li>Tudo só acontece se o cliente aceitar o aviso de cookies.</li>
        </ul>
      </Box>
      <Box title="Gravação de tela e mapa de calor (Microsoft Clarity)">
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">É gratuito. Crie um projeto em <a href="https://clarity.microsoft.com" target="_blank" rel="noreferrer" className="text-link underline">clarity.microsoft.com</a> com o endereço da loja, copie o “Project ID” e cole aqui. Grava só quem aceita os cookies, sem o que a pessoa digita.</p>
          <F id="cl" label="ID do projeto no Clarity" hint="Em Settings → Overview, no projeto. Vazio = desligado."><input id="cl" value={clarity} onChange={(e) => setClarity(e.target.value.replace(/[^a-z0-9]/gi, ""))} className={adminInput} /></F>
          <Button variant="buy" className="h-11" onClick={() => save({ clarity_id: clarity.trim() })}>Salvar</Button>
        </div>
      </Box>
    </>
  );
}

function AlertsTab() {
  const get = useServerFn(getSaleAlertConfig); const saveFn = useServerFn(saveSaleAlertEmails); const testFn = useServerFn(sendSaleAlertTest);
  const qc = useQueryClient();
  const cfg = useQuery({ queryKey: ["admin", "sale-alert"], queryFn: () => get() });
  const [emails, setEmails] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "save" | "test">("");
  const value = emails ?? cfg.data?.emails ?? "";
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy("save");
    try {
      const r = await saveFn({ data: { emails: value } });
      if (r.ok) { toast.success(r.emails ? "E-mails salvos." : "Aviso por e-mail desligado."); setEmails(null); qc.invalidateQueries({ queryKey: ["admin", "sale-alert"] }); } else toast.error(r.error);
    } catch { toast.error("Confira os e-mails."); } finally { setBusy(""); }
  }
  async function test() {
    setBusy("test");
    try {
      const r = await testFn();
      if (r.ok) toast.success(r.sent === 1 ? "E-mail de teste enviado. Confira a caixa de entrada e o spam." : `E-mail de teste enviado para ${r.sent} endereços.`);
      else toast.error(r.error);
    }
    catch { toast.error("Não foi possível enviar o teste."); } finally { setBusy(""); }
  }
  return (
    <>
      <Box title="Aviso de venda por e-mail">
        {cfg.isPending ? <div className="h-24 animate-pulse rounded bg-muted" /> : cfg.isError ? <p className="text-sm text-destructive">Não foi possível carregar.</p> : (
          <>
            {cfg.data.ready
              ? <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-success px-3 py-1 text-sm font-semibold text-success-foreground"><CheckCircle2 className="h-4 w-4" aria-hidden />Envio de e-mail ligado</p>
              : <p className="mb-3 flex items-start gap-2 rounded-md bg-accent p-3 text-sm text-accent-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span><strong>Falta um passo para os e-mails saírem:</strong> configurar o domínio de envio no Lovable (no projeto, botão “Configurar domínio de e-mail” no chat, ou More → Emails). O endereço abaixo já fica salvo; quando o domínio estiver ativo, os avisos começam a chegar.</span></p>}
            <form onSubmit={save} className="space-y-3">
              <F id="al-em" label="Quem recebe o aviso" hint="Um ou mais e-mails, separados por vírgula (até 5). Vazio = não envia.">
                <input id="al-em" type="text" inputMode="email" autoComplete="off" value={value} onChange={(e) => setEmails(e.target.value)} placeholder="dono@exemplo.com" className={adminInput} />
              </F>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="buy" className="h-11" disabled={busy !== ""}>{busy === "save" ? "Salvando..." : "Salvar"}</Button>
                <Button type="button" variant="outline" className="h-11" disabled={busy !== "" || !cfg.data.ready || !cfg.data.emails || emails != null} onClick={test}>{busy === "test" ? <><Loader2 className="h-4 w-4 animate-spin" />Enviando...</> : "Enviar e-mail de teste"}</Button>
              </div>
            </form>
            <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Sai um e-mail quando o <strong>sinal do pague na entrega</strong> é pago e quando uma <strong>venda no Pix ou no cartão</strong> é confirmada pelo Asaas. Também sai quando alguém marca o sinal ou o pagamento como recebido aqui no painel.</li>
              <li>O e-mail traz o pedido, a moto, o cliente, a cidade, a forma de pagamento, quanto falta receber e o botão para abrir o pedido.</li>
              <li>Receber o restante na entrega não gera e-mail novo: a venda já foi avisada.</li>
            </ul>
          </>
        )}
      </Box>
      <Box title="Alerta com som no painel">
        <p className="text-sm text-muted-foreground">Com o painel aberto, toca um som e aparece um aviso na tela quando entra um pagamento. Para ligar, toque em <strong>Ativar alertas</strong> (o sino no topo do painel) uma vez em cada aparelho.</p>
      </Box>
    </>
  );
}

function ShippingTab({ s }: { s: S }) {
  const save = useSaveSettings();
  const [radius, setRadius] = useState(String(s.free_shipping_radius_km));
  const [factor, setFactor] = useState(String(s.road_factor).replace(".", ","));
  const [extra, setExtra] = useState(s.extra_km_price_cents == null ? "" : String(s.extra_km_price_cents / 100).replace(".", ","));
  const [eta, setEta] = useState(s.delivery_estimate_text);
  const [codKm, setCodKm] = useState(String(s.pay_on_delivery_max_km));
  const [wa, setWa] = useState(s.whatsapp_number);
  const num = (v: string) => Number(v.replace(",", "."));
  return (
    <Box title="Frete e loja">
      <div className="grid gap-3 sm:grid-cols-2">
        <F id="r" label="Raio de frete grátis (km de cada galpão)"><input id="r" inputMode="decimal" value={radius} onChange={(e) => setRadius(e.target.value)} className={adminInput} /></F>
        <F id="rf" label="Fator de estrada" hint="Linha reta × este número ≈ distância por estrada."><input id="rf" inputMode="decimal" value={factor} onChange={(e) => setFactor(e.target.value)} className={adminInput} /></F>
        <F id="ex" label="Preço por km rodado (R$)" hint="Fora do raio grátis, cobra todos os km, ida e volta, saindo do galpão mais perto que tem a moto (Montes Claros, Anápolis ou Luís Eduardo Magalhães). Vazio = a combinar."><input id="ex" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} className={adminInput} /></F>
        <F id="eta" label="Prazo de entrega (texto)"><input id="eta" value={eta} onChange={(e) => setEta(e.target.value)} className={adminInput} /></F>
        <F id="ck" label="Limite de km do pagar na entrega"><input id="ck" inputMode="decimal" value={codKm} onChange={(e) => setCodKm(e.target.value)} className={adminInput} /></F>
        <F id="wa" label="WhatsApp da loja" hint="Com 55 + DDD, ex.: 5538999999999. Vazio esconde os botões."><input id="wa" inputMode="tel" value={wa} onChange={(e) => setWa(e.target.value)} className={adminInput} /></F>
      </div>
      <Button variant="buy" className="mt-4 h-11" onClick={() => {
        const vals = { free_shipping_radius_km: num(radius), road_factor: num(factor), pay_on_delivery_max_km: num(codKm) };
        if (Object.values(vals).some((x) => !Number.isFinite(x))) return void toast.error("Confira os números.");
        save({ ...vals, extra_km_price_cents: extra.trim() ? Math.round(num(extra) * 100) : null, delivery_estimate_text: eta, whatsapp_number: wa });
      }}>Salvar</Button>
    </Box>
  );
}
