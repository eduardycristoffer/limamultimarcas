import { createFileRoute } from "@tanstack/react-router";
import { TopBar } from "@/components/ml/TopBar";
import { SiteFooter } from "@/components/ml/Chrome";
import { setConsent } from "@/lib/meta-pixel";
import { mainStore, store, storeAddressLine } from "@/config/store";
import { catalogQuery, settingsQuery, useSettings } from "@/lib/api";

export const Route = createFileRoute("/privacidade")({
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(catalogQuery), context.queryClient.ensureQueryData(settingsQuery)]),
  head: () => ({
    meta: [
      { title: "Privacidade — Lima Multimarcas" },
      { name: "description", content: "Como a Lima Multimarcas usa seus dados e cookies." },
      { property: "og:title", content: "Privacidade — Lima Multimarcas" },
      { property: "og:description", content: "Como usamos seus dados e cookies." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  const s = useSettings();
  return (
    <div className="min-h-screen bg-background">
      <TopBar variant="page" />
      <main className="mx-auto max-w-2xl p-3 md:py-6">
        <article className="space-y-4 rounded-md bg-card p-5 text-[15px] leading-relaxed shadow-[0_1px_2px_rgba(0,0,0,0.12)]">
          <h1 className="text-[22px] font-normal">Privacidade</h1>
          <section><h2 className="font-semibold">Dados do pedido</h2><p>Nome, CPF, e-mail, celular e endereço são usados só para registrar o pedido, gerar o pagamento e combinar a entrega com você.</p></section>
          <section><h2 className="font-semibold">Pagamentos</h2><p>O Pix e o cartão são processados pelo Asaas. Não guardamos dados de cartão.</p></section>
          <section><h2 className="font-semibold">Localização</h2><p>Para sugerir a loja mais perto e a cidade de entrega, usamos a localização aproximada do seu acesso: a que o provedor de hospedagem informa ou, quando ele não informa, uma consulta do seu IP a serviços de localização (GeoJS, ipwho.is ou ipapi.co). Não guardamos seu IP para isso. O CEP que você informa para ver o frete fica salvo neste aparelho; no checkout, ele é guardado como explicado abaixo.</p></section>
          <section><h2 className="font-semibold">Navegação e formulários</h2>
            <p>Registramos por quais páginas da loja você passa, onde toca, quanto rola a tela, quanto tempo fica e de qual anúncio ou site veio, para melhorar a loja e separar visitas de robôs.</p>
            <p className="mt-2">Quando você digita nome, celular, e-mail ou endereço no checkout ou no formulário do WhatsApp, salvamos enquanto você digita, mesmo que não envie, para te ajudar a concluir. O CPF não é guardado antes do pedido.</p>
            <p className="mt-2">Se você recusar os cookies, o seu caminho não é registrado; o contato que você digitar continua salvo. Para ver ou apagar esses dados, chame a loja no WhatsApp.</p></section>
          <section><h2 className="font-semibold">Cookies de anúncios</h2><p>Se você aceitar, usamos o Pixel da Meta (Facebook/Instagram) para medir nossos anúncios. Sem o seu aceite, ele não é carregado.</p>
            {s.clarity_id && <p className="mt-2">Com o seu aceite, o Microsoft Clarity também grava o uso da tela e gera mapas de calor, sem mostrar o que você digita.</p>}
            <button type="button" onClick={() => setConsent("denied")} className="mt-2 text-link">Recusar cookies</button></section>
          <section><h2 className="font-semibold">Contato</h2><p>{store.name} · {mainStore.name}, {storeAddressLine(mainStore)}.</p></section>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
