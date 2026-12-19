import screeningData from "../data/decision-lab-screening.json";
import { measureSvgWidth, observeElementWidth, prefersReducedMotion, queryByIds } from "./lib/svg";
import {
  buildVerdictCopy,
  DEFAULT_PRESET_ID,
  formatCostScale,
  formatCurveReadout,
  formatHarmMultiple,
  formatLossHeading,
  formatLossValue,
  formatLossWithUnit,
  formatOverlap,
  formatSpecificityLabel,
  formatTest2Sublabel,
  formatTestCost,
  IDLE_CURVE_READOUT,
} from "./screening-lab/copy";
import { renderIconArrayChart } from "./screening-lab/icon-array-chart";
import { evaluateScreening, formatPrevalencePct, formatRegimeLabel } from "./screening-lab/math";
import {
  type RegimeCurveRenderState,
  renderRegimeCurveChart,
  updateRegimeCurveFocus,
} from "./screening-lab/regime-curve-chart";
import { bindRegimeChartScrub } from "./screening-lab/regime-curve-scrub";
import type { ScreeningEvaluation, ScreeningParams } from "./screening-lab/types";

type PresetRecord = (typeof screeningData.presets)[number];

const HTML_IDS = [
  "scr-verdict-headline",
  "scr-verdict-summary",
  "scr-out-ppv",
  "scr-out-fp-ratio",
  "scr-out-pstar",
  "scr-out-harm-label",
  "scr-out-optimal",
  "scr-out-net-benefit",
  "scr-test2-label",
  "scr-prevalence-val",
  "scr-se1-val",
  "scr-sp1-label",
  "scr-sp1-val",
  "scr-harm-val",
  "scr-rho-val",
  "scr-se2-val",
  "scr-sp2-val",
  "scr-c1-val",
  "scr-c2-val",
  "scr-loss-heading",
  "scr-loss-scale",
  "scr-loss-never",
  "scr-loss-single",
  "scr-loss-twostage",
  "scr-loss-always",
  "scr-card-never",
  "scr-card-single",
  "scr-card-twostage",
  "scr-card-always",
  "scr-icon-stage",
  "scr-count-tp",
  "scr-count-fp",
  "scr-count-fn",
  "scr-count-tn",
  "scr-curve-readout",
] as const;

const INPUT_IDS = [
  "scr-two-stage",
  "scr-prevalence",
  "scr-se1",
  "scr-sp1",
  "scr-harm",
  "scr-rho",
  "scr-se2",
  "scr-sp2",
  "scr-c1",
  "scr-c2",
] as const;

interface ScreeningElements {
  el: Record<(typeof HTML_IDS)[number], HTMLElement>;
  input: Record<(typeof INPUT_IDS)[number], HTMLInputElement>;
  iconSvg: SVGSVGElement;
  curveSvg: SVGSVGElement;
}

function queryScreeningElements(): ScreeningElements | null {
  const el = queryByIds(HTML_IDS, HTMLElement);
  const input = queryByIds(INPUT_IDS, HTMLInputElement);
  const iconSvg = document.getElementById("scr-icon-svg");
  const curveSvg = document.getElementById("scr-curve-svg");
  if (
    !el ||
    !input ||
    !(iconSvg instanceof SVGSVGElement) ||
    !(curveSvg instanceof SVGSVGElement)
  ) {
    return null;
  }
  return { el, input, iconSvg, curveSvg };
}

function presetToParams(preset: PresetRecord): ScreeningParams {
  const { prevalence, test1, test2, costs, default_rho } = preset.parameters;
  return {
    prevalence,
    sensitivity: test1.sensitivity,
    specificity: test1.specificity,
    fpCost: costs.fp_cost,
    harmRatio: costs.fn_cost / costs.fp_cost,
    testCost: test1.cost,
    confirmSensitivity: test2.sensitivity,
    confirmSpecificity: test2.specificity,
    confirmTestCost: test2.cost,
    correlation: default_rho,
    twoStageEnabled: false,
  };
}

function syncScreeningControls(els: ScreeningElements, state: ScreeningParams): void {
  els.input["scr-two-stage"].checked = state.twoStageEnabled;
  els.input["scr-prevalence"].value = Math.log10(state.prevalence).toFixed(3);
  els.input["scr-se1"].value = (state.sensitivity * 100).toFixed(1);
  els.input["scr-sp1"].value = (state.specificity * 100).toFixed(1);
  els.input["scr-harm"].value = Math.log10(Math.max(1, Math.min(100, state.harmRatio))).toFixed(3);
  els.input["scr-rho"].value = state.correlation.toFixed(2);
  els.input["scr-se2"].value = (state.confirmSensitivity * 100).toFixed(1);
  els.input["scr-sp2"].value = (state.confirmSpecificity * 100).toFixed(1);

  const maxC1 = Math.max(0.3, state.fpCost * 0.25, state.testCost * 1.5);
  const maxC2 = Math.max(0.5, state.fpCost * 0.5, state.confirmTestCost * 1.5);
  els.input["scr-c1"].max = maxC1.toFixed(2);
  els.input["scr-c1"].step = (maxC1 / 30).toFixed(3);
  els.input["scr-c1"].value = Math.min(maxC1, state.testCost).toFixed(3);

  els.input["scr-c2"].max = maxC2.toFixed(2);
  els.input["scr-c2"].step = (maxC2 / 40).toFixed(3);
  els.input["scr-c2"].value = Math.min(maxC2, state.confirmTestCost).toFixed(3);
}

function syncSliderAriaValueText(
  els: ScreeningElements,
  state: ScreeningParams,
  unit: string
): void {
  const entries: ReadonlyArray<readonly [(typeof INPUT_IDS)[number], string]> = [
    ["scr-prevalence", formatPrevalencePct(state.prevalence)],
    ["scr-se1", `${(state.sensitivity * 100).toFixed(1)}%`],
    ["scr-sp1", `${(state.specificity * 100).toFixed(1)}%`],
    ["scr-harm", formatHarmMultiple(state.harmRatio)],
    ["scr-rho", formatOverlap(state.correlation)],
    ["scr-se2", `${(state.confirmSensitivity * 100).toFixed(1)}%`],
    ["scr-sp2", `${(state.confirmSpecificity * 100).toFixed(1)}%`],
    ["scr-c1", formatTestCost(state.testCost, unit)],
    ["scr-c2", formatTestCost(state.confirmTestCost, unit)],
  ];
  for (const [id, text] of entries) els.input[id].setAttribute("aria-valuetext", text);
}

function updateCurveReadoutText(
  els: ScreeningElements,
  scrubPrev: number | null,
  scrubbedEval?: ScreeningEvaluation
): void {
  els.el["scr-curve-readout"].textContent =
    scrubPrev !== null && scrubbedEval
      ? formatCurveReadout(scrubbedEval, scrubPrev)
      : IDLE_CURVE_READOUT;
}

function renderScreeningState(
  els: ScreeningElements,
  state: ScreeningParams,
  activePreset: PresetRecord,
  scrubPrev: number | null
): { ev: ScreeningEvaluation; geom: RegimeCurveRenderState } {
  const ev = evaluateScreening(state);
  const active = ev.active;
  const unit = activePreset.cost_unit;

  els.el["scr-prevalence-val"].textContent = formatPrevalencePct(state.prevalence);
  els.el["scr-se1-val"].textContent = `${(state.sensitivity * 100).toFixed(1)}%`;
  els.el["scr-sp1-label"].textContent = formatSpecificityLabel(activePreset);
  els.el["scr-sp1-val"].textContent = `${(state.specificity * 100).toFixed(1)}%`;
  els.el["scr-harm-val"].textContent = formatHarmMultiple(state.harmRatio);
  els.el["scr-rho-val"].textContent = formatOverlap(state.correlation);
  els.el["scr-se2-val"].textContent = `${(state.confirmSensitivity * 100).toFixed(1)}%`;
  els.el["scr-sp2-val"].textContent = `${(state.confirmSpecificity * 100).toFixed(1)}%`;
  els.el["scr-c1-val"].textContent = formatTestCost(state.testCost, unit);
  els.el["scr-c2-val"].textContent = formatTestCost(state.confirmTestCost, unit);
  syncSliderAriaValueText(els, state, unit);

  els.el["scr-test2-label"].textContent = formatTest2Sublabel(
    activePreset,
    ev.single.ppv,
    ev.twoStage.ppv
  );

  const verdict = buildVerdictCopy(state, ev, activePreset);
  els.el["scr-verdict-headline"].textContent = verdict.headline;
  els.el["scr-verdict-summary"].textContent = verdict.summary;

  els.el["scr-out-ppv"].textContent = `${(active.ppv * 100).toFixed(1)}%`;
  els.el["scr-out-ppv"].classList.toggle("text-sage", active.ppv >= ev.thresholdPStar);
  els.el["scr-out-ppv"].classList.toggle("text-amber", active.ppv < ev.thresholdPStar);
  els.el["scr-out-fp-ratio"].textContent =
    active.fpPerTp !== null
      ? `${active.fpPerTp.toFixed(1)} false alarms per real case`
      : "No real cases expected";

  els.el["scr-out-pstar"].textContent = `${(ev.thresholdPStar * 100).toFixed(1)}%`;
  els.el["scr-out-harm-label"].textContent =
    `Miss costs ${formatHarmMultiple(state.harmRatio)} a false alarm`;
  els.el["scr-out-optimal"].textContent = formatRegimeLabel(ev.optimalRegime);
  els.el["scr-out-net-benefit"].textContent =
    ev.optimalRegime === "never_test"
      ? "Testing adds net harm"
      : `Saves ${formatLossWithUnit(ev.optimalSavingsVsNeverPer1000, unit)} per 1,000 vs. skipping`;

  els.el["scr-loss-heading"].textContent = formatLossHeading(unit);
  els.el["scr-loss-scale"].textContent = formatCostScale(activePreset, state);
  els.el["scr-loss-never"].textContent = formatLossValue(ev.lossesPer1000.never_test, unit);
  els.el["scr-loss-single"].textContent = formatLossValue(ev.lossesPer1000.single_test, unit);
  els.el["scr-loss-twostage"].textContent = formatLossValue(
    ev.lossesPer1000.two_stage_confirm,
    unit
  );
  els.el["scr-loss-always"].textContent = formatLossValue(ev.lossesPer1000.always_intervene, unit);

  els.el["scr-card-never"].classList.toggle("lab-option-winner", ev.optimalRegime === "never_test");
  els.el["scr-card-single"].classList.toggle(
    "lab-option-winner",
    ev.optimalRegime === "single_test"
  );
  els.el["scr-card-twostage"].classList.toggle(
    "lab-option-winner",
    ev.optimalRegime === "two_stage_confirm"
  );
  els.el["scr-card-always"].classList.toggle(
    "lab-option-winner",
    ev.optimalRegime === "always_intervene"
  );

  const stageLabel = state.twoStageEnabled ? "Two-stage check" : "Single test";
  els.el["scr-icon-stage"].textContent = `· ${stageLabel}`;

  const counts = renderIconArrayChart(els.iconSvg, active, stageLabel);
  els.el["scr-count-tp"].textContent = String(counts.tp);
  els.el["scr-count-fp"].textContent = String(counts.fp);
  els.el["scr-count-fn"].textContent = String(counts.fn);
  els.el["scr-count-tn"].textContent = String(counts.tn);

  const geom = renderRegimeCurveChart(els.curveSvg, state, ev, scrubPrev);
  const scrubbedEval =
    scrubPrev !== null ? evaluateScreening({ ...state, prevalence: scrubPrev }) : undefined;
  updateCurveReadoutText(els, scrubPrev, scrubbedEval);
  return { ev, geom };
}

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
  const presets = screeningData.presets;
  const initialPreset = presets.find((p) => p.id === DEFAULT_PRESET_ID) ?? presets[0];
  const els = queryScreeningElements();
  if (!root || !initialPreset || !els) return;

  let activePreset: PresetRecord = initialPreset;
  const state: ScreeningParams = presetToParams(activePreset);
  let scrubPrev: number | null = null;
  let curveGeom: RegimeCurveRenderState | null = null;
  let latestEval: ScreeningEvaluation | null = null;

  const presetBtns = root.querySelectorAll<HTMLButtonElement>("[data-screening-preset]");
  const setActivePresetChip = (id: string | null): void => {
    presetBtns.forEach((btn) => {
      const isActive = id !== null && btn.dataset.screeningPreset === id;
      btn.classList.toggle("lab-chip-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };

  const render = (): void => {
    const out = renderScreeningState(els, state, activePreset, scrubPrev);
    latestEval = out.ev;
    curveGeom = out.geom;
  };

  bindScreeningInputs(els, state, render, (apply) => {
    apply();
    setActivePresetChip(null);
    render();
  });

  const loadPreset = (
    presetId: string,
    opts?: { prevalence?: number; twoStage?: boolean; scrollToLab?: boolean }
  ): void => {
    const target = presets.find((p) => p.id === presetId);
    if (!target) return;
    activePreset = target;
    Object.assign(state, presetToParams(target));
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
    render();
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

  bindRegimeChartScrub(
    els.curveSvg,
    () => curveGeom,
    () => scrubPrev ?? state.prevalence,
    (prev) => {
      scrubPrev = prev;
      const ev = latestEval ?? evaluateScreening(state);
      const scrubbedEval =
        scrubPrev !== null ? evaluateScreening({ ...state, prevalence: scrubPrev }) : undefined;
      if (curveGeom) updateRegimeCurveFocus(curveGeom, state, ev, scrubPrev, scrubbedEval);
      else curveGeom = renderRegimeCurveChart(els.curveSvg, state, ev, scrubPrev);
      updateCurveReadoutText(els, scrubPrev, scrubbedEval);
    }
  );

  syncScreeningControls(els, state);
  render();
  observeElementWidth(
    els.curveSvg,
    () => measureSvgWidth(els.curveSvg, 240, 680, 340),
    () => render(),
    2
  );
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initScreeningLab);
} else {
  initScreeningLab();
}
