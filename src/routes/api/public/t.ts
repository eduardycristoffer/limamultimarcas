import { createFileRoute } from "@tanstack/react-router";

// Recebe o rastreio do navegador. É rota (e não função de servidor) para aceitar `sendBeacon` quando a pessoa sai.
const empty = (status = 204) => new Response(null, { status });

export const Route = createFileRoute("/api/public/t")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { batchSchema, isBot } = await import("@/lib/visitor-rules");
        const raw = await request.text();
        if (raw.length > 30_000) return empty(413);
        let body: unknown;
        try { body = JSON.parse(raw); } catch { return empty(400); }
        const parsed = batchSchema.safeParse(body);
        if (!parsed.success) return empty(400);
        const ip = (request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown").split(",")[0]!.trim();
        const cc = request.headers.get("cf-ipcountry")?.toUpperCase() ?? "";
        // Robô declarado não é descartado: entra marcado, para o painel mostrar quantos foram.
        const from = { ip, country: /^[A-Z]{2}$/.test(cc) && cc !== "XX" ? cc : null, bot: isBot(request.headers.get("user-agent") ?? "") };
        try {
          const { ingest } = await import("@/lib/visitor.server");
          return empty((await ingest(parsed.data, from)) === "limited" ? 429 : 204);
        } catch {
          console.error("visitor ingest failed");
          return empty(500);
        }
      },
    },
  },
});
