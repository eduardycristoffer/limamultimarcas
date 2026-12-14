import { beforeEach, describe, expect, it, vi } from "vitest";

const PIXEL = "1111111111111111";
const sent = () => ((window.fbq?.queue ?? []) as unknown[][]).filter((c) => c[0] === "track").map((c) => c[1]);

describe("Pixel da Meta", () => {
  let px: typeof import("@/lib/meta-pixel");
  beforeEach(async () => {
    vi.resetModules();
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    delete window.fbq;
    delete window._fbq;
    document.head.innerHTML = "";
    px = await import("@/lib/meta-pixel");
  });

  it("quem chega direto na moto: o ViewContent espera o Pixel carregar", () => {
    px.setConsent("granted");
    px.track("ViewContent", { content_ids: ["cappuccino"] });
    px.loadPixel(PIXEL);
    expect(sent()).toEqual(["PageView", "ViewContent"]);
  });

  it("evento visto antes do aceite só vai depois que o cliente aceita", () => {
    px.track("ViewContent", { content_ids: ["cappuccino"] });
    px.loadPixel(PIXEL);
    expect(window.fbq).toBeUndefined();
    px.setConsent("granted");
    px.loadPixel(PIXEL);
    expect(sent()).toEqual(["PageView", "ViewContent"]);
  });

  it("quem recusa não manda nada, nem o que aconteceu antes", () => {
    px.track("ViewContent");
    px.setConsent("denied");
    px.track("InitiateCheckout");
    px.loadPixel(PIXEL);
    expect(window.fbq).toBeUndefined();
    px.setConsent("granted");
    px.loadPixel(PIXEL);
    expect(sent()).toEqual(["PageView"]);
  });

  it("não repete o PageView de entrada e mantém o código único da compra", () => {
    px.setConsent("granted");
    px.track("PageView");
    px.track("Purchase", { value: 10 }, "purchase-LM-1");
    px.loadPixel(PIXEL);
    expect(sent()).toEqual(["PageView", "Purchase"]);
    expect((window.fbq!.queue as unknown[][]).at(-1)![3]).toEqual({ eventID: "purchase-LM-1" });
  });
});
