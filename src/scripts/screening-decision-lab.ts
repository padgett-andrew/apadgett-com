import screeningData from "../data/decision-lab-screening.json";
import {
  buildVerdictCopy,
  DEFAULT_PRESET_ID,
  formatCostScale,
  formatCurveReadout,
  formatFlaggedCount,
  formatHarmMultiple,
  formatLossHeading,
  formatLossValue,
  formatLossWithUnit,
  formatOverlap,
  formatPresetName,
  formatSpecificityLabel,
  formatTest2Sublabel,
  formatTestCost,
} from "./screening-lab/copy";
import { renderIconArrayChart } from "./screening-lab/icon-array-chart";
import { evaluateScreening, formatPrevalencePct, formatRegimeLabel } from "./screening-lab/math";
import {
  type RegimeCurveRenderState,
  renderRegimeCurveChart,
} from "./screening-lab/regime-curve-chart";
import { bindRegimeChartScrub } from "./screening-lab/regime-curve-scrub";
import type { ScreeningParams } from "./screening-lab/types";

type PresetRecord = (typeof screeningData.presets)[number];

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

function queryScreeningElements() {
  return {
    domain: document.getElementById("scr-preset-domain") as HTMLElement,
    unitDetail: document.getElementById("scr-preset-unit") as HTMLElement,
    headline: document.getElementById("scr-verdict-headline") as HTMLElement,
    summary: document.getElementById("scr-verdict-summary") as HTMLElement,
    outPpv: document.getElementById("scr-out-ppv") as HTMLElement,
    outFpRatio: document.getElementById("scr-out-fp-ratio") as HTMLElement,
    outPstar: document.getElementById("scr-out-pstar") as HTMLElement,
    outHarmLabel: document.getElementById("scr-out-harm-label") as HTMLElement,
    outOptimal: document.getElementById("scr-out-optimal") as HTMLElement,
    outNetBenefit: document.getElementById("scr-out-net-benefit") as HTMLElement,
    test2Label: document.getElementById("scr-test2-label") as HTMLElement,
    twoStage: document.getElementById("scr-two-stage") as HTMLInputElement,
    prevalence: document.getElementById("scr-prevalence") as HTMLInputElement,
    prevalenceVal: document.getElementById("scr-prevalence-val") as HTMLElement,
    se1: document.getElementById("scr-se1") as HTMLInputElement,
    se1Val: document.getElementById("scr-se1-val") as HTMLElement,
    sp1: document.getElementById("scr-sp1") as HTMLInputElement,
    sp1Label: document.getElementById("scr-sp1-label") as HTMLElement,
    sp1Val: document.getElementById("scr-sp1-val") as HTMLElement,
    harm: document.getElementById("scr-harm") as HTMLInputElement,
    harmVal: document.getElementById("scr-harm-val") as HTMLElement,
    rho: document.getElementById("scr-rho") as HTMLInputElement,
    rhoVal: document.getElementById("scr-rho-val") as HTMLElement,
    se2: document.getElementById("scr-se2") as HTMLInputElement,
    se2Val: document.getElementById("scr-se2-val") as HTMLElement,
    sp2: document.getElementById("scr-sp2") as HTMLInputElement,
    sp2Val: document.getElementById("scr-sp2-val") as HTMLElement,
    c1: document.getElementById("scr-c1") as HTMLInputElement,
    c1Val: document.getElementById("scr-c1-val") as HTMLElement,
    c2: document.getElementById("scr-c2") as HTMLInputElement,
    c2Val: document.getElementById("scr-c2-val") as HTMLElement,
    lossHeading: document.getElementById("scr-loss-heading") as HTMLElement,
    lossNever: document.getElementById("scr-loss-never") as HTMLElement,
    lossSingle: document.getElementById("scr-loss-single") as HTMLElement,
    lossTwoStage: document.getElementById("scr-loss-twostage") as HTMLElement,
    lossAlways: document.getElementById("scr-loss-always") as HTMLElement,
    cardNever: document.getElementById("scr-card-never") as HTMLElement,
    cardSingle: document.getElementById("scr-card-single") as HTMLElement,
    cardTwoStage: document.getElementById("scr-card-twostage") as HTMLElement,
    cardAlways: document.getElementById("scr-card-always") as HTMLElement,
    iconStage: document.getElementById("scr-icon-stage") as HTMLElement,
    iconFlagged: document.getElementById("scr-icon-flagged") as HTMLElement,
    countTp: document.getElementById("scr-count-tp") as HTMLElement,
    countFp: document.getElementById("scr-count-fp") as HTMLElement,
    countFn: document.getElementById("scr-count-fn") as HTMLElement,
    countTn: document.getElementById("scr-count-tn") as HTMLElement,
    iconSvg: document.getElementById("scr-icon-svg") as unknown as SVGSVGElement,
    curveSvg: document.getElementById("scr-curve-svg") as unknown as SVGSVGElement,
    curveReadout: document.getElementById("scr-curve-readout") as HTMLElement,
  };
}

type ScreeningElements = ReturnType<typeof queryScreeningElements>;

function syncScreeningControls(els: ScreeningElements, state: ScreeningParams): void {
  els.twoStage.checked = state.twoStageEnabled;
  els.prevalence.value = Math.log10(state.prevalence).toFixed(3);
  els.se1.value = (state.sensitivity * 100).toFixed(1);
  els.sp1.value = (state.specificity * 100).toFixed(1);
  els.harm.value = Math.log10(Math.max(1, Math.min(100, state.harmRatio))).toFixed(3);
  els.rho.value = state.correlation.toFixed(2);
  els.se2.value = (state.confirmSensitivity * 100).toFixed(1);
  els.sp2.value = (state.confirmSpecificity * 100).toFixed(1);

  const maxC1 = Math.max(0.3, state.fpCost * 0.25, state.testCost * 1.5);
  const maxC2 = Math.max(0.5, state.fpCost * 0.5, state.confirmTestCost * 1.5);
  els.c1.max = maxC1.toFixed(2);
  els.c1.step = (maxC1 / 30).toFixed(3);
  els.c1.value = Math.min(maxC1, state.testCost).toFixed(3);

  els.c2.max = maxC2.toFixed(2);
  els.c2.step = (maxC2 / 40).toFixed(3);
  els.c2.value = Math.min(maxC2, state.confirmTestCost).toFixed(3);
}

function updateCurveReadoutText(
  els: ScreeningElements,
  state: ScreeningParams,
  ev: ReturnType<typeof evaluateScreening>,
  scrubPrev: number | null
): void {
  if (scrubPrev !== null) {
    const scrubbed = evaluateScreening({ ...state, prevalence: scrubPrev });
    els.curveReadout.textContent = formatCurveReadout(scrubbed, scrubPrev, true);
    return;
  }
  els.curveReadout.textContent = formatCurveReadout(ev, state.prevalence, false);
}

function renderScreeningState(
  els: ScreeningElements,
  state: ScreeningParams,
  activePreset: PresetRecord,
  customTouched: boolean,
  scrubPrev: number | null
): RegimeCurveRenderState {
  const ev = evaluateScreening(state);
  const active = ev.active;
  const unit = activePreset.cost_unit;
  const presetName = formatPresetName(activePreset);

  els.prevalenceVal.textContent = formatPrevalencePct(state.prevalence);
  els.se1Val.textContent = `${(state.sensitivity * 100).toFixed(1)}%`;
  els.sp1Label.textContent = formatSpecificityLabel(activePreset);
  els.sp1Val.textContent = `${(state.specificity * 100).toFixed(1)}%`;
  els.harmVal.textContent = formatHarmMultiple(state.harmRatio);
  els.rhoVal.textContent = formatOverlap(state.correlation);
  els.se2Val.textContent = `${(state.confirmSensitivity * 100).toFixed(1)}%`;
  els.sp2Val.textContent = `${(state.confirmSpecificity * 100).toFixed(1)}%`;
  els.c1Val.textContent = formatTestCost(state.testCost, unit);
  els.c2Val.textContent = formatTestCost(state.confirmTestCost, unit);

  els.domain.textContent = customTouched ? `${presetName} · Custom` : presetName;
  els.unitDetail.textContent = formatCostScale(activePreset, state);
  els.test2Label.textContent = formatTest2Sublabel(activePreset, ev.single.ppv, ev.twoStage.ppv);

  const verdict = buildVerdictCopy(state, ev, activePreset);
  els.headline.textContent = verdict.headline;
  els.summary.textContent = verdict.summary;

  els.outPpv.textContent = `${(active.ppv * 100).toFixed(1)}%`;
  els.outPpv.classList.toggle("text-sage", active.ppv >= ev.thresholdPStar);
  els.outPpv.classList.toggle("text-amber", active.ppv < ev.thresholdPStar);
  els.outFpRatio.textContent =
    active.fpPerTp !== null
      ? `${active.fpPerTp.toFixed(1)} false alarms per real case`
      : "No real cases expected";

  els.outPstar.textContent = `${(ev.thresholdPStar * 100).toFixed(1)}%`;
  els.outHarmLabel.textContent = `Miss costs ${formatHarmMultiple(state.harmRatio)} a false alarm`;
  els.outOptimal.textContent = formatRegimeLabel(ev.optimalRegime);
  els.outNetBenefit.textContent =
    ev.optimalRegime === "never_test"
      ? "Testing adds net harm"
      : `Saves ${formatLossWithUnit(ev.optimalSavingsVsNeverPer1000, unit)} per 1,000 vs. skipping`;

  els.lossHeading.textContent = formatLossHeading(unit);
  els.lossNever.textContent = formatLossValue(ev.lossesPer1000.never_test, unit);
  els.lossSingle.textContent = formatLossValue(ev.lossesPer1000.single_test, unit);
  els.lossTwoStage.textContent = formatLossValue(ev.lossesPer1000.two_stage_confirm, unit);
  els.lossAlways.textContent = formatLossValue(ev.lossesPer1000.always_intervene, unit);

  els.cardNever.classList.toggle("lab-option-winner", ev.optimalRegime === "never_test");
  els.cardSingle.classList.toggle("lab-option-winner", ev.optimalRegime === "single_test");
  els.cardTwoStage.classList.toggle("lab-option-winner", ev.optimalRegime === "two_stage_confirm");
  els.cardAlways.classList.toggle("lab-option-winner", ev.optimalRegime === "always_intervene");

  const stageLabel = state.twoStageEnabled ? "Two-stage check" : "Single test";
  els.iconStage.textContent = `· ${stageLabel}`;
  els.iconFlagged.textContent = formatFlaggedCount(active.tpPer1000 + active.fpPer1000);

  const counts = renderIconArrayChart(els.iconSvg, active, stageLabel);
  els.countTp.textContent = String(counts.tp);
  els.countFp.textContent = String(counts.fp);
  els.countFn.textContent = String(counts.fn);
  els.countTn.textContent = String(counts.tn);

  const geom = renderRegimeCurveChart(els.curveSvg, state, ev, scrubPrev);
  updateCurveReadoutText(els, state, ev, scrubPrev);
  return geom;
}

function bindScreeningInputs(
  els: ScreeningElements,
  state: ScreeningParams,
  onToggleTwoStage: () => void,
  onCustomChange: (apply: () => void) => void
): void {
  els.twoStage.addEventListener("change", () => {
    state.twoStageEnabled = els.twoStage.checked;
    onToggleTwoStage();
  });
  els.prevalence.addEventListener("input", () =>
    onCustomChange(() => {
      state.prevalence = 10 ** Number(els.prevalence.value);
    })
  );
  els.se1.addEventListener("input", () =>
    onCustomChange(() => {
      state.sensitivity = Number(els.se1.value) / 100;
    })
  );
  els.sp1.addEventListener("input", () =>
    onCustomChange(() => {
      state.specificity = Number(els.sp1.value) / 100;
    })
  );
  els.harm.addEventListener("input", () =>
    onCustomChange(() => {
      state.harmRatio = 10 ** Number(els.harm.value);
    })
  );
  els.rho.addEventListener("input", () =>
    onCustomChange(() => {
      state.correlation = Number(els.rho.value);
    })
  );
  els.se2.addEventListener("input", () =>
    onCustomChange(() => {
      state.confirmSensitivity = Number(els.se2.value) / 100;
    })
  );
  els.sp2.addEventListener("input", () =>
    onCustomChange(() => {
      state.confirmSpecificity = Number(els.sp2.value) / 100;
    })
  );
  els.c1.addEventListener("input", () =>
    onCustomChange(() => {
      state.testCost = Number(els.c1.value);
    })
  );
  els.c2.addEventListener("input", () =>
    onCustomChange(() => {
      state.confirmTestCost = Number(els.c2.value);
    })
  );
}

function initScreeningLab(): void {
  const root = document.getElementById("screening-lab");
  if (!root) return;

  const presets = screeningData.presets;
  const initialPreset = presets.find((p) => p.id === DEFAULT_PRESET_ID) ?? presets[0];
  if (!initialPreset) return;

  let activePreset: PresetRecord = initialPreset;
  const state: ScreeningParams = presetToParams(activePreset);
  let customTouched = false;
  let scrubPrev: number | null = null;
  let curveGeom: RegimeCurveRenderState | null = null;

  const els = queryScreeningElements();
  const presetBtns = root.querySelectorAll<HTMLButtonElement>("[data-screening-preset]");
  const setActivePresetChip = (id: string | null): void => {
    presetBtns.forEach((btn) => {
      const isActive = id !== null && btn.dataset.screeningPreset === id;
      btn.classList.toggle("lab-chip-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };

  const render = (): void => {
    curveGeom = renderScreeningState(els, state, activePreset, customTouched, scrubPrev);
  };

  bindScreeningInputs(els, state, render, (apply) => {
    apply();
    customTouched = true;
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
    if (hasCustomPrev && opts?.prevalence !== undefined) {
      state.prevalence = opts.prevalence;
    }
    if (typeof opts?.twoStage === "boolean") {
      state.twoStageEnabled = opts.twoStage;
    }
    customTouched = hasCustomPrev;
    scrubPrev = null;
    setActivePresetChip(hasCustomPrev ? null : target.id);
    syncScreeningControls(els, state);
    render();
    if (opts?.scrollToLab) {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const sim = document.getElementById("screening-simulator") ?? root;
      sim.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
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
      const prevRaw = btn.dataset.screeningPrev;
      const prevalence = prevRaw ? Number(prevRaw) : undefined;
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
    (prev) => {
      scrubPrev = prev;
      const ev = evaluateScreening(state);
      curveGeom = renderRegimeCurveChart(els.curveSvg, state, ev, scrubPrev);
      updateCurveReadoutText(els, state, ev, scrubPrev);
    }
  );

  if (typeof ResizeObserver !== "undefined") {
    let lastW = 0;
    const ro = new ResizeObserver(() => {
      const nextW = Math.round(els.curveSvg.getBoundingClientRect().width);
      if (nextW > 120 && Math.abs(nextW - lastW) >= 2) {
        lastW = nextW;
        render();
      }
    });
    ro.observe(els.curveSvg);
  }

  syncScreeningControls(els, state);
  render();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initScreeningLab);
} else {
  initScreeningLab();
}
