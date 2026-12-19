import { bindCopyLinkButton, createDebouncedAnnouncer } from "./lib/a11y";
import { measureSvgWidth, observeElementWidth, prefersReducedMotion } from "./lib/svg";
import { DEFAULT_PRESET_ID, formatPresetName } from "./screening-lab/copy";
import {
  type INPUT_IDS,
  queryScreeningElements,
  renderScreeningState,
  type ScreeningElements,
  syncScreeningControls,
  updateCurveReadoutText,
} from "./screening-lab/dom";
import { evaluateScreening, formatPrevalencePct, formatRegimeLabel } from "./screening-lab/math";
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

function initScreeningLab(): void {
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
  const announce = createDebouncedAnnouncer(els.liveStatus, 350);

  const presetBtns = root.querySelectorAll<HTMLButtonElement>("[data-screening-preset]");
  const setActivePresetChip = (id: string | null): void => {
    presetBtns.forEach((btn) => {
      const isActive = id !== null && btn.dataset.screeningPreset === id;
      btn.classList.toggle("lab-chip-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };

  const syncUrlAndReset = (): void => {
    const query = serializeScreeningUrlState(state, activePreset, defaultPreset.id);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query}${window.location.hash}`
    );
    const isDefault =
      activePreset.id === defaultPreset.id && isScreeningParamsEqualToPreset(state, defaultPreset);
    els.resetBtn?.classList.toggle("hidden", isDefault);
  };

  const render = (shouldAnnounce = false): void => {
    const out = renderScreeningState(els, state, activePreset, scrubPrev);
    latestEval = out.ev;
    curveGeom = out.geom;
    syncUrlAndReset();
    if (shouldAnnounce) {
      announce(
        `${formatPresetName(activePreset)} at ${formatPrevalencePct(state.prevalence)} prior risk: ${formatRegimeLabel(out.ev.optimalRegime)}. ${(out.ev.active.ppv * 100).toFixed(1)}% of flags are real.`
      );
    }
  };

  const applyPrevalence = (prev: number): void => {
    state.prevalence = prev;
    scrubPrev = null;
    setActivePresetChip(null);
    syncScreeningControls(els, state);
    render(true);
  };

  bindScreeningInputs(
    els,
    state,
    () => render(true),
    (apply) => {
      apply();
      setActivePresetChip(null);
      render(true);
    }
  );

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
    setActivePresetChip(hasCustomPrev ? null : target.id);
    syncScreeningControls(els, state);
    render(true);
    if (opts?.scrollToLab) {
      const sim = document.getElementById("screening-simulator") ?? root;
      sim.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }
  };

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.screeningPreset) loadPreset(btn.dataset.screeningPreset);
    });
  });

  els.resetBtn?.addEventListener("click", () => loadPreset(defaultPreset.id));
  bindCopyLinkButton(els.copyBtn, () => window.location.href);
  els.applyScrubBtn?.addEventListener("click", () => {
    if (scrubPrev !== null) applyPrevalence(scrubPrev);
  });

  document.querySelectorAll<HTMLButtonElement>("[data-screening-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const presetId = btn.dataset.screeningJump;
      if (!presetId) return;
      const prevalence = btn.dataset.screeningPrev ? Number(btn.dataset.screeningPrev) : undefined;
      const twoStage =
        btn.dataset.screeningTwostage !== undefined
          ? btn.dataset.screeningTwostage === "true"
          : undefined;
      loadPreset(presetId, { prevalence, twoStage, scrollToLab: true });
    });
  });

  bindRegimeChartScrub(els.curveSvg, {
    getGeometry: () => curveGeom,
    getCurrentPrevalence: () => scrubPrev ?? state.prevalence,
    getScrubPrevalence: () => scrubPrev,
    keepOpenInside: els.applyScrubBtn,
    onApply: applyPrevalence,
    onScrub: (prev) => {
      scrubPrev = prev;
      const ev = latestEval ?? evaluateScreening(state);
      const scrubbedEval =
        scrubPrev !== null ? evaluateScreening({ ...state, prevalence: scrubPrev }) : undefined;
      if (curveGeom) updateRegimeCurveFocus(curveGeom, state, ev, scrubPrev, scrubbedEval);
      else curveGeom = renderRegimeCurveChart(els.curveSvg, state, ev, scrubPrev);
      updateCurveReadoutText(els, scrubPrev, scrubbedEval);
    },
  });

  setActivePresetChip(hydrated.activePresetId);
  syncScreeningControls(els, state);
  render(false);
  observeElementWidth(
    els.curveSvg,
    () => measureSvgWidth(els.curveSvg, 240, 680, 340),
    () => render(false),
    2
  );
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initScreeningLab);
} else {
  initScreeningLab();
}
