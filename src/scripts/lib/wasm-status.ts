/**
 * Accessible, strict-CSP inline error banner rendered if a browser fails to
 * load or instantiate `@apadgett/decision-engine` WebAssembly.
 */
export function showWasmLoadError(container: HTMLElement | null, simulatorLabel: string): void {
  if (!container) return;
  const existing = container.querySelector<HTMLElement>("[data-wasm-error]");
  if (existing) return;

  const banner = document.createElement("div");
  banner.dataset.wasmError = "true";
  banner.setAttribute("role", "alert");
  banner.className = "tonal-panel border border-amber/40 px-4 py-3 text-sm text-text-secondary";

  const title = document.createElement("p");
  title.className = "font-medium text-amber";
  title.textContent = `Interactive ${simulatorLabel} controls are unavailable in this browser.`;

  const detail = document.createElement("p");
  detail.className = "mt-1 text-xs leading-relaxed text-muted";
  detail.textContent =
    "The local WebAssembly math engine could not load (for example, due to an offline network hiccup or browser restriction). Baseline figures remain visible below—reload to retry.";

  banner.append(title, detail);
  container.prepend(banner);
}
