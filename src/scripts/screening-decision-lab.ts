import { bindCopyLinkButton, createDebouncedAnnouncer } from "./lib/a11y";
import { measureSvgWidth, observeElementWidth, prefersReducedMotion } from "./lib/svg";
import { createHistoryUrlSync } from "./lib/url-sync";
import { showWasmLoadError } from "./lib/wasm-status";
import { DEFAULT_PRESET_ID, formatPresetName } from "./screening-lab/copy";
import {
  type INPUT_IDS,
  queryScreeningElements,
  renderScreeningState,
  type ScreeningElements,
  syncScreeningControls,
  updateCurveReadoutText,
} from "./screening-lab/dom";
import {
  evaluateScreening,
  formatPrevalencePct,
  formatRegimeLabel,
  initDecisionEngine,
} from "./screening-lab/format";
import {
  type RegimeCurveRenderState,
  renderRegimeCurveChart,
  updateRegimeCurveFocus,
} from "./screening-lab/regime-curve-chart";
import { bindRegimeChartScrub } from "./screening-lab/regime-curve-scrub";
import {
  SCREENING_RUNTIME_PRESETS,
  type ScreeningRuntimePreset,
} from "./screening-lab/runtime-data";
import type { ScreeningEvaluation, ScreeningParams } from "./screening-lab/types";
import {
  isScreeningParamsEqualToPreset,
  parseScreeningUrlState,
  screeningPresetToParams,
  serializeScreeningUrlState,
} from "./screening-lab/url-state";

function bindScreeningInputs(
  els: ScreeningElements,
  state: ScreeningParams,
  onToggleTwoStage: () => void,
  onCustomChange: (apply: () => void) => void
): void {
  els.input["scr-two-stage"].addEventListener("change", () => {
    state.twoStageEnabled = els.input["scr-two-stage"].checked;
    onToggleTwoStage();
  });

  const sliderBindings: ReadonlyArray<readonly [(typeof INPUT_IDS)[number], (v: number) => void]> =
    [
      ["scr-prevalence", (v) => (state.prevalence = 10 ** v)],
      ["scr-se1", (v) => (state.sensitivity = v / 100)],
      ["scr-sp1", (v) => (state.specificity = v / 100)],
      ["scr-harm", (v) => (state.harmRatio = 10 ** v)],
      ["scr-rho", (v) => (state.correlation = v)],
      ["scr-se2", (v) => (state.confirmSensitivity = v / 100)],
      ["scr-sp2", (v) => (state.confirmSpecificity = v / 100)],
      ["scr-c1", (v) => (state.testCost = v)],
      ["scr-c2", (v) => (state.confirmTestCost = v)],
    ];
  for (const [id, assign] of sliderBindings) {
    els.input[id].addEventListener("input", () =>
      onCustomChange(() => assign(Number(els.input[id].value)))
    );
  }
}

function bindScreeningJumpButtons(
  onJump: (
    presetId: string,
    opts: { prevalence?: number; twoStage?: boolean; scrollToLab: boolean }
  ) => void
): void {
  document.querySelectorAll<HTMLButtonElement>("[data-screening-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const presetId = btn.dataset.screeningJump;
      if (!presetId) return;
      const prevalence = btn.dataset.screeningPrev ? Number(btn.dataset.screeningPrev) : undefined;
      const twoStage =
        btn.dataset.screeningTwostage !== undefined
          ? btn.dataset.screeningTwostage === "true"
          : undefined;
      onJump(presetId, { prevalence, twoStage, scrollToLab: true });
    });
  });
}

function formatScreeningAnnouncement(
  preset: ScreeningRuntimePreset,
  prevalence: number,
  ev: ScreeningEvaluation
): string {
  return `${formatPresetName(preset)} at ${formatPrevalencePct(prevalence)} prior risk: ${formatRegimeLabel(ev.optimalRegime)}. ${(ev.active.ppv * 100).toFixed(1)}% of flags are real.`;
}

function createPresetChipSetter(root: HTMLElement, onSelect: (id: string) => void) {
  const presetBtns = root.querySelectorAll<HTMLButtonElement>("[data-screening-preset]");
  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.screeningPreset) onSelect(btn.dataset.screeningPreset);
    });
  });
  return (id: string | null): void => {
    presetBtns.forEach((btn) => {
      const isActive = id !== null && btn.dataset.screeningPreset === id;
      btn.classList.toggle("lab-chip-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };
}

async function initScreeningLab(): Promise<void> {
  const root = document.getElementById("screening-lab");
  const presets = SCREENING_RUNTIME_PRESETS;
  const defaultPreset = presets.find((p) => p.id === DEFAULT_PRESET_ID) ?? presets[0];
  const els = queryScreeningElements();
  if (!root || !defaultPreset || !els) return;

  const hydrated = parseScreeningUrlState(window.location.search, presets, defaultPreset);
  let activePreset: ScreeningRuntimePreset = hydrated.preset;
  const state: ScreeningParams = hydrated.params;
  let scrubPrev: number | null = null;
  let curveGeom: RegimeCurveRenderState | null = null;
  let latestEval: ScreeningEvaluation | null = null;
  let engineReady = false;
  let clearScrubPin = (): void => {};
  const announce = createDebouncedAnnouncer(els.liveStatus, 350);
  const urlSync = createHistoryUrlSync({ delayMs: 150 });

  const buildCurrentUrl = (): string => {
    const query = serializeScreeningUrlState(state, activePreset, defaultPreset.id);
    return `${window.location.pathname}${query}${window.location.hash}`;
  };

  const syncUrlAndReset = (immediate = false): void => {
    const nextUrl = buildCurrentUrl();
    if (immediate) urlSync.flush(nextUrl);
    else urlSync.schedule(nextUrl);
    const isDefault =
      activePreset.id === defaultPreset.id && isScreeningParamsEqualToPreset(state, defaultPreset);
    els.resetBtn?.classList.toggle("hidden", isDefault);
  };

  const render = (
    shouldAnnounce = false,
    syncMode: "debounced" | "immediate" | "none" = "debounced"
  ): void => {
    if (!engineReady) return;
    const out = renderScreeningState(els, state, activePreset, scrubPrev);
    latestEval = out.ev;
    curveGeom = out.geom;
    if (syncMode !== "none") syncUrlAndReset(syncMode === "immediate");
    if (shouldAnnounce)
      announce(formatScreeningAnnouncement(activePreset, state.prevalence, out.ev));
  };

  const loadPreset = (
    presetId: string,
    opts?: { prevalence?: number; twoStage?: boolean; scrollToLab?: boolean }
  ): void => {
    const target = presets.find((p) => p.id === presetId);
    if (!target) return;
    activePreset = target;
    Object.assign(state, screeningPresetToParams(target));
    const hasCustomPrev =
      typeof opts?.prevalence === "number" &&
      Number.isFinite(opts.prevalence) &&
      opts.prevalence > 0 &&
      opts.prevalence < 1;
    if (hasCustomPrev && opts?.prevalence !== undefined) state.prevalence = opts.prevalence;
    if (typeof opts?.twoStage === "boolean") state.twoStageEnabled = opts.twoStage;
    scrubPrev = null;
    clearScrubPin();
    setActivePresetChip(hasCustomPrev ? null : target.id);
    syncScreeningControls(els, state);
    render(true, "immediate");
    if (opts?.scrollToLab) {
      const sim = document.getElementById("screening-simulator") ?? root;
      sim.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }
  };

  const setActivePresetChip = createPresetChipSetter(root, (id) => loadPreset(id));

  const applyPrevalence = (prev: number): void => {
    state.prevalence = prev;
    scrubPrev = null;
    clearScrubPin();
    setActivePresetChip(null);
    syncScreeningControls(els, state);
    render(true, "immediate");
  };

  bindScreeningInputs(
    els,
    state,
    () => {
      scrubPrev = null;
      clearScrubPin();
      render(true, "immediate");
    },
    (apply) => {
      apply();
      scrubPrev = null;
      clearScrubPin();
      setActivePresetChip(null);
      render(true, "debounced");
    }
  );

  els.resetBtn?.addEventListener("click", () => loadPreset(defaultPreset.id));
  bindCopyLinkButton(
    els.copyBtn,
    () => {
      const nextUrl = buildCurrentUrl();
      urlSync.flush(nextUrl);
      return `${window.location.origin}${nextUrl}`;
    },
    { liveRegion: els.liveStatus }
  );
  els.applyScrubBtn?.addEventListener("click", () => {
    if (scrubPrev !== null) applyPrevalence(scrubPrev);
  });
  bindScreeningJumpButtons(loadPreset);

  const regimeScrub = bindRegimeChartScrub(els.curveSvg, {
    getGeometry: () => curveGeom,
    getCurrentPrevalence: () => scrubPrev ?? state.prevalence,
    getScrubPrevalence: () => scrubPrev,
    keepOpenInside: els.applyScrubBtn,
    onApply: applyPrevalence,
    onScrub: (prev) => {
      if (!engineReady) return;
      scrubPrev = prev;
      const ev = latestEval ?? evaluateScreening(state);
      const scrubbedEval =
        scrubPrev !== null ? evaluateScreening({ ...state, prevalence: scrubPrev }) : undefined;
      if (curveGeom) updateRegimeCurveFocus(curveGeom, state, ev, scrubPrev, scrubbedEval);
      else curveGeom = renderRegimeCurveChart(els.curveSvg, state, ev, scrubPrev);
      updateCurveReadoutText(els, scrubPrev, scrubbedEval);
    },
  });
  clearScrubPin = regimeScrub.clearPin;

  window.addEventListener("pagehide", () => urlSync.flush());

  setActivePresetChip(hydrated.activePresetId);
  syncScreeningControls(els, state);
  observeElementWidth(
    els.curveSvg,
    () => measureSvgWidth(els.curveSvg, 240, 680, 340),
    () => render(false, "none"),
    2
  );

  try {
    await initDecisionEngine();
    engineReady = true;
    render(false, "debounced");
  } catch (err: unknown) {
    console.error("Failed to initialize screening simulator:", err);
    showWasmLoadError(
      document.getElementById("screening-simulator") ?? root,
      "screening simulator"
    );
  }
}

function bootScreeningLab(): void {
  void initScreeningLab();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootScreeningLab, { once: true });
} else {
  bootScreeningLab();
}
