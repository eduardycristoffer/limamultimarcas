import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/asaas-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("asaas-access-token");
        let payload: unknown = null;
        try { payload = JSON.parse((await request.text()).slice(0, 200_000)); } catch { return new Response("bad request", { status: 400 }); }
        const deps = await import("@/lib/store.server");
        const { handleAsaasWebhook } = await import("@/lib/webhook.server");
        try {
          const r = await handleAsaasWebhook(token, payload, deps);
          return Response.json({ ok: r.status === 200, result: r.result }, { status: r.status });
        } catch {
          console.error("asaas webhook processing failed");
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
