// Microsoft Clarity: gravação de tela e mapa de calor. Só carrega depois do "Aceitar", e nunca no painel.
let loaded = false;
export function loadClarity(id: string) {
  if (loaded || typeof window === "undefined" || !/^[a-z0-9]{6,20}$/i.test(id) || window.location.pathname.startsWith("/admin")) return;
  loaded = true;
  const w = window as unknown as { clarity?: ((...a: unknown[]) => void) & { q?: unknown[] } };
  w.clarity ??= Object.assign((...a: unknown[]) => { (w.clarity!.q ??= []).push(a); }, {});
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.clarity.ms/tag/${id}`;
  document.head.appendChild(s);
  w.clarity("consent");
}
