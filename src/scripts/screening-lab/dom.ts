import { queryByIds } from "../lib/svg";
import {
  buildVerdictCopy,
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
} from "./copy";
import { renderIconArrayChart } from "./icon-array-chart";
import { evaluateScreening, formatPrevalencePct, formatRegimeLabel } from "./math";
import { type RegimeCurveRenderState, renderRegimeCurveChart } from "./regime-curve-chart";
import type { ScreeningRuntimePreset } from "./runtime-data";
import type { ScreeningEvaluation, ScreeningParams } from "./types";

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

export const INPUT_IDS = [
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

export interface ScreeningElements {
  el: Record<(typeof HTML_IDS)[number], HTMLElement>;
  input: Record<(typeof INPUT_IDS)[number], HTMLInputElement>;
  iconSvg: SVGSVGElement;
  curveSvg: SVGSVGElement;
  liveStatus: HTMLElement | null;
  resetBtn: HTMLButtonElement | null;
  copyBtn: HTMLButtonElement | null;
  applyScrubBtn: HTMLButtonElement | null;
}

export function queryScreeningElements(): ScreeningElements | null {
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
  const liveStatus = document.getElementById("scr-live-status");
  const resetBtn = document.getElementById("scr-reset-btn");
  const copyBtn = document.getElementById("scr-copy-link");
  const applyScrubBtn = document.getElementById("scr-apply-scrub");
  return {
    el,
    input,
    iconSvg,
    curveSvg,
    liveStatus: liveStatus instanceof HTMLElement ? liveStatus : null,
    resetBtn: resetBtn instanceof HTMLButtonElement ? resetBtn : null,
    copyBtn: copyBtn instanceof HTMLButtonElement ? copyBtn : null,
    applyScrubBtn: applyScrubBtn instanceof HTMLButtonElement ? applyScrubBtn : null,
  };
}

export function syncScreeningControls(els: ScreeningElements, state: ScreeningParams): void {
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

export function updateCurveReadoutText(
  els: ScreeningElements,
  scrubPrev: number | null,
  scrubbedEval?: ScreeningEvaluation
): void {
  const active = scrubPrev !== null && Boolean(scrubbedEval);
  els.el["scr-curve-readout"].textContent =
    active && scrubbedEval && scrubPrev !== null
      ? formatCurveReadout(scrubbedEval, scrubPrev)
      : IDLE_CURVE_READOUT;
  if (els.applyScrubBtn) {
    els.applyScrubBtn.classList.toggle("hidden", !active);
    if (scrubPrev !== null) {
      els.applyScrubBtn.textContent = `Use ${formatPrevalencePct(scrubPrev)}`;
    }
  }
}

export function renderScreeningState(
  els: ScreeningElements,
  state: ScreeningParams,
  activePreset: ScreeningRuntimePreset,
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
