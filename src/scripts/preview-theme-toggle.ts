type PreviewMode = "dark" | "light";

function resolveStageMode(stage: HTMLElement): PreviewMode {
  const attr = stage.getAttribute("data-preview-theme");
  if (attr === "dark" || attr === "light") return attr;
  return document.documentElement.classList.contains("light") ? "light" : "dark";
}

function syncStageButtons(stage: HTMLElement): void {
  const active = resolveStageMode(stage);
  const buttons = stage.querySelectorAll<HTMLButtonElement>("[data-preview-set]");
  for (const button of buttons) {
    const mode = button.dataset.previewSet;
    const isActive = mode === active;
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
    button.classList.toggle("preview-theme-btn-active", isActive);
  }
}

export function initPreviewThemeToggles(): void {
  const stages = Array.from(document.querySelectorAll<HTMLElement>("[data-preview-stage]"));
  if (stages.length === 0) return;

  for (const stage of stages) {
    if (stage.dataset.previewBound === "true") continue;
    stage.dataset.previewBound = "true";

    syncStageButtons(stage);

    const buttons = stage.querySelectorAll<HTMLButtonElement>("[data-preview-set]");
    for (const button of buttons) {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const next = button.dataset.previewSet;
        if (next !== "dark" && next !== "light") return;
        stage.setAttribute("data-preview-theme", next);
        syncStageButtons(stage);
      });
    }
  }

  if (document.documentElement.dataset.previewObserverBound === "true") return;
  document.documentElement.dataset.previewObserverBound = "true";

  if (typeof MutationObserver !== "undefined") {
    const observer = new MutationObserver(() => {
      const allStages = document.querySelectorAll<HTMLElement>("[data-preview-stage]");
      for (const stage of allStages) {
        stage.setAttribute("data-preview-theme", "auto");
        syncStageButtons(stage);
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }
}

initPreviewThemeToggles();
