import type { EvalResult, KickerProfile, LabState } from "./sports-lab/types";

interface StudioLabEngine {
  initDecisionEngine: () => Promise<void>;
  evaluateState: (state: LabState, kicker: KickerProfile) => EvalResult;
}

interface StudioLabElements {
  distInput: HTMLInputElement | null;
  windInput: HTMLInputElement | null;
  distOut: HTMLElement | null;
  windOut: HTMLElement | null;
  questionEl: HTMLElement | null;
  makeEl: HTMLElement | null;
  breakevenEl: HTMLElement | null;
  impactEl: HTMLElement | null;
  verdictEl: HTMLElement | null;
  statusEl: HTMLElement | null;
  rangeBarEl: SVGRectElement | null;
  meanDotEl: SVGCircleElement | null;
  breakevenLineEl: SVGLineElement | null;
  gapSvgEl: SVGSVGElement | null;
}

const DEFAULT_BASE_STATE: LabState = {
  kickDistance: 59,
  isOutdoor: true,
  tempF: 30,
  windMph: 9,
  windAngleDeg: 50,
  elevationFt: 640,
  hasPrecip: false,
  scoreDiff: 10,
  gsr: 1100,
  spread: -2.5,
  totalLine: 51.5,
  timeoutsBefore: 3,
  defteamTimeouts: 3,
  burnedTimeout: true,
  kickerId: "league_avg",
  ydstogo: 11,
};

const LEAGUE_AVG_KICKER: KickerProfile = {
  id: "league_avg",
  name: "League average",
  team: "NFL",
  attempts: 100,
  attempts_50plus: 25,
  theta_mean: 0,
  theta_sd: 0.08,
  fg_oe_50yd_pct: 0,
  note: "Baseline NFL kicker",
};

const BAR_PAD_L = 6;
const BAR_TRACK_W = 408;

function barX(pct: number): number {
  const clamped = Math.max(0, Math.min(100, pct));
  return BAR_PAD_L + (clamped / 100) * BAR_TRACK_W;
}

function queryLabElements(root: HTMLElement): StudioLabElements {
  return {
    distInput: root.querySelector<HTMLInputElement>("#studio-lab-distance"),
    windInput: root.querySelector<HTMLInputElement>("#studio-lab-wind"),
    distOut: root.querySelector<HTMLElement>("#studio-lab-distance-val"),
    windOut: root.querySelector<HTMLElement>("#studio-lab-wind-val"),
    questionEl: root.querySelector<HTMLElement>("#studio-lab-question"),
    makeEl: root.querySelector<HTMLElement>("#studio-lab-make"),
    breakevenEl: root.querySelector<HTMLElement>("#studio-lab-breakeven"),
    impactEl: root.querySelector<HTMLElement>("#studio-lab-impact"),
    verdictEl: root.querySelector<HTMLElement>("#studio-lab-verdict"),
    statusEl: root.querySelector<HTMLElement>("#studio-lab-status"),
    rangeBarEl: root.querySelector<SVGRectElement>("#studio-lab-range-bar"),
    meanDotEl: root.querySelector<SVGCircleElement>("#studio-lab-mean-dot"),
    breakevenLineEl: root.querySelector<SVGLineElement>("#studio-lab-be-line"),
    gapSvgEl: root.querySelector<SVGSVGElement>("#studio-lab-svg"),
  };
}

function updateGapSvg(
  els: StudioLabElements,
  pMakePct: number,
  pLoPct: number,
  pHiPct: number,
  bePct: number
): void {
  if (els.rangeBarEl) {
    const xLo = barX(pLoPct);
    const xHi = barX(pHiPct);
    els.rangeBarEl.setAttribute("x", xLo.toFixed(1));
    els.rangeBarEl.setAttribute("width", Math.max(4, xHi - xLo).toFixed(1));
  }
  if (els.meanDotEl) {
    els.meanDotEl.setAttribute("cx", barX(pMakePct).toFixed(1));
  }
  if (els.breakevenLineEl) {
    const xBe = barX(bePct).toFixed(1);
    els.breakevenLineEl.setAttribute("x1", xBe);
    els.breakevenLineEl.setAttribute("x2", xBe);
  }
  if (els.gapSvgEl) {
    els.gapSvgEl.setAttribute(
      "aria-label",
      `Estimated make odds ${pMakePct.toFixed(1)}% (range ${pLoPct.toFixed(0)}% to ${pHiPct.toFixed(0)}%) versus ${bePct.toFixed(1)}% needed to beat punting`
    );
  }
}

function updateMetricReadouts(els: StudioLabElements, res: EvalResult, elapsedMs: number): void {
  const pMakePct = res.post.mean * 100;
  const pLoPct = res.post.p05 * 100;
  const pHiPct = res.post.p95 * 100;
  const bePct = res.breakevenActive * 100;
  const impactPct = res.ewpaMean;

  if (els.makeEl) els.makeEl.textContent = `${pMakePct.toFixed(1)}%`;
  if (els.breakevenEl) els.breakevenEl.textContent = `${bePct.toFixed(1)}%`;
  if (els.impactEl) {
    const sign = impactPct >= 0 ? "+" : "−";
    els.impactEl.textContent = `${sign}${Math.abs(impactPct).toFixed(1)}%`;
    els.impactEl.classList.toggle("text-sage", impactPct >= 0);
    els.impactEl.classList.toggle("text-amber", impactPct < 0);
  }
  if (els.verdictEl) {
    els.verdictEl.textContent =
      impactPct >= 0 ? "Kick clears breakeven vs. punting" : "Punt beats kicking here";
  }

  updateGapSvg(els, pMakePct, pLoPct, pHiPct, bePct);

  if (els.statusEl) {
    const msText = elapsedMs < 1 ? "<1 ms" : `${elapsedMs.toFixed(1)} ms`;
    els.statusEl.textContent = `Solved locally in WebAssembly (${msText})`;
  }
}

function resolveNextTabIndex(key: string, currentIdx: number, count: number): number {
  if (key === "ArrowRight") return (currentIdx + 1) % count;
  if (key === "ArrowLeft") return (currentIdx - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return -1;
}

function applyTabSelection(
  root: HTMLElement,
  tabs: readonly HTMLButtonElement[],
  panels: readonly HTMLElement[],
  tabId: string,
  focusTab: boolean
): void {
  for (const tab of tabs) {
    const isSelected = tab.dataset.studioTab === tabId;
    tab.setAttribute("aria-selected", isSelected ? "true" : "false");
    tab.tabIndex = isSelected ? 0 : -1;
    if (!isSelected) continue;
    if (tab.dataset.studioAccent) root.dataset.accent = tab.dataset.studioAccent;
    if (focusTab) tab.focus();
  }
  for (const panel of panels) {
    panel.hidden = panel.dataset.studioPanel !== tabId;
  }
}

function initStudioWindow(): void {
  const root = document.querySelector<HTMLElement>("[data-studio-window]");
  if (!root) return;

  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-studio-tab]"));
  const panels = Array.from(root.querySelectorAll<HTMLElement>("[data-studio-panel]"));
  if (tabs.length === 0 || panels.length === 0) return;

  const els = queryLabElements(root);
  let enginePromise: Promise<StudioLabEngine> | null = null;
  let loadedEngine: StudioLabEngine | null = null;
  let failed = false;

  const renderEvaluation = (): void => {
    const distance = Number(els.distInput?.value ?? DEFAULT_BASE_STATE.kickDistance);
    const wind = Number(els.windInput?.value ?? DEFAULT_BASE_STATE.windMph);
    if (els.distOut) els.distOut.textContent = `${distance} yd`;
    if (els.windOut) els.windOut.textContent = `${wind} mph`;
    if (els.questionEl) {
      els.questionEl.textContent = `${distance}-yard field goal in 30°F air and ${wind} mph wind`;
    }
    if (!loadedEngine) return;

    const t0 = performance.now();
    const res = loadedEngine.evaluateState(
      { ...DEFAULT_BASE_STATE, kickDistance: distance, windMph: wind },
      LEAGUE_AVG_KICKER
    );
    updateMetricReadouts(els, res, performance.now() - t0);
  };

  const ensureEngine = (): void => {
    if (loadedEngine || failed || enginePromise) return;
    if (els.statusEl) els.statusEl.textContent = "Loading local WebAssembly model…";
    enginePromise = import("./sports-lab/engine")
      .then(async (mod) => {
        await mod.initDecisionEngine();
        loadedEngine = {
          initDecisionEngine: mod.initDecisionEngine,
          evaluateState: mod.evaluateState,
        };
        renderEvaluation();
        return loadedEngine;
      })
      .catch(() => {
        failed = true;
        if (els.statusEl) {
          els.statusEl.textContent =
            "Live WebAssembly recalculation is unavailable in this browser; showing default scenario.";
        }
        throw new Error("WASM unavailable");
      });
    enginePromise.catch(() => undefined);
  };

  const selectTab = (tabId: string, focusTab = false): void => {
    applyTabSelection(root, tabs, panels, tabId, focusTab);
    if (tabId === "lab") ensureEngine();
  };

  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      if (tab.dataset.studioTab) selectTab(tab.dataset.studioTab);
    });
    tab.addEventListener("keydown", (ev) => {
      const nextIdx = resolveNextTabIndex(ev.key, tabs.indexOf(tab), tabs.length);
      if (nextIdx < 0) return;
      ev.preventDefault();
      const nextId = tabs[nextIdx]?.dataset.studioTab;
      if (nextId) selectTab(nextId, true);
    });
  }

  const onSliderInput = (): void => {
    renderEvaluation();
    ensureEngine();
  };

  els.distInput?.addEventListener("input", onSliderInput);
  els.windInput?.addEventListener("input", onSliderInput);
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initStudioWindow, { once: true });
  } else {
    initStudioWindow();
  }
}
