import { formatPrevalencePct, formatRegimeLabel } from "./math";
import type { ScreeningEvaluation, ScreeningParams } from "./types";

export const DEFAULT_PRESET_ID = "whole_body_mri";

export interface PresetCopyMeta {
  id: string;
  short_name: string;
  cost_unit: string;
  cost_unit_detail: string;
  test2_label: string;
}

const PLAIN_PRESET_NAMES: Record<string, string> = {
  whole_body_mri: "Whole-Body MRI",
  psa_screening: "PSA (55–69)",
  mammography_40s: "Mammography (40–49)",
  mammography_60s: "Mammography (60–69)",
  rare_disease: "Rare Disease",
  payment_fraud: "Payment Fraud",
  ai_escalation: "AI Escalation",
};

const PLAIN_TEST2_LABELS: Record<string, string> = {
  whole_body_mri: "a follow-up contrast scan",
  psa_screening: "a follow-up prostate MRI",
  mammography_40s: "diagnostic views & ultrasound",
  mammography_60s: "diagnostic views & ultrasound",
  rare_disease: "an independent follow-up test",
  payment_fraud: "step-up verification or analyst review",
  ai_escalation: "an independent model check",
};

const SPECIFICITY_LABELS: Record<string, string> = {
  whole_body_mri: "Clears healthy people",
  psa_screening: "Clears healthy people",
  mammography_40s: "Clears healthy people",
  mammography_60s: "Clears healthy people",
  rare_disease: "Clears healthy people",
  payment_fraud: "Clears legit charges",
  ai_escalation: "Clears safe outputs",
};

const STATIC_COST_SCALES: Record<string, string> = {
  whole_body_mri: "1 unit = unnecessary biopsy",
  psa_screening: "1 unit = unnecessary biopsy",
  mammography_40s: "1 unit = unnecessary biopsy",
  mammography_60s: "1 unit = unnecessary biopsy",
};

export function formatPresetName(preset: PresetCopyMeta): string {
  return PLAIN_PRESET_NAMES[preset.id] ?? preset.short_name;
}

function formatTest2Label(preset: PresetCopyMeta): string {
  return PLAIN_TEST2_LABELS[preset.id] ?? preset.test2_label;
}

export function formatTest2Sublabel(
  preset: PresetCopyMeta,
  singlePpv: number,
  twoStagePpv: number
): string {
  const raw = formatTest2Label(preset).replace(/^an? /, "");
  const lead = raw.charAt(0).toUpperCase() + raw.slice(1);
  return `${lead} (${(singlePpv * 100).toFixed(1)}% → ${(twoStagePpv * 100).toFixed(1)}% real)`;
}

export function formatSpecificityLabel(preset: PresetCopyMeta): string {
  return SPECIFICITY_LABELS[preset.id] ?? "Clears non-cases";
}

export function formatCostScale(preset: PresetCopyMeta, params: ScreeningParams): string {
  if (preset.id === "payment_fraud") {
    const fpUsd = Math.round(params.fpCost).toLocaleString("en-US");
    const fnUsd = Math.round(params.fpCost * params.harmRatio).toLocaleString("en-US");
    return `$${fpUsd} false decline vs. $${fnUsd} fraud`;
  }
  if (preset.id === "ai_escalation") {
    const fpUsd = Math.round(params.fpCost).toLocaleString("en-US");
    const fnUsd = Math.round(params.fpCost * params.harmRatio).toLocaleString("en-US");
    return `$${fpUsd} human review vs. $${fnUsd} missed error`;
  }
  if (preset.id === "rare_disease") {
    const fp = Math.round(params.fpCost).toLocaleString("en-US");
    const fn = Math.round(params.fpCost * params.harmRatio).toLocaleString("en-US");
    return `Scale: ${fp} per false alarm, ${fn} per miss`;
  }
  return STATIC_COST_SCALES[preset.id] ?? preset.cost_unit_detail;
}

export function formatLossHeading(costUnit: string): string {
  return costUnit === "harm units"
    ? "Expected harm per 1,000 (lower is better)"
    : "Expected cost per 1,000 (lower is better)";
}

export function formatOverlap(rho: number): string {
  const pct = Math.round(rho * 100);
  if (pct <= 0) return "0% (independent)";
  if (pct < 20) return `${pct}% (low)`;
  if (pct < 35) return `${pct}% (moderate)`;
  return `${pct}% (high)`;
}

export function formatTestCost(cost: number, costUnit: string): string {
  return costUnit === "USD" ? `$${cost.toFixed(2)}` : `${cost.toFixed(2)} units`;
}

export function formatLossValue(lossPer1000: number, costUnit: string): string {
  if (costUnit === "USD") {
    return `$${lossPer1000.toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }
  if (Math.abs(lossPer1000) >= 9.95) {
    return Math.round(lossPer1000).toLocaleString("en-US");
  }
  return lossPer1000.toFixed(1);
}

export function formatLossWithUnit(lossPer1000: number, costUnit: string): string {
  const formatted = formatLossValue(lossPer1000, costUnit);
  return costUnit === "USD" ? formatted : `${formatted} ${costUnit}`;
}

export function formatHarmMultiple(ratio: number): string {
  return ratio >= 10 ? `${ratio.toFixed(0)}×` : `${ratio.toFixed(1)}×`;
}

function formatCaseCount(n: number): string {
  return n < 9.95 ? n.toFixed(1) : String(Math.round(n));
}

function isSingularCount(formatted: string): boolean {
  return formatted === "1" || formatted === "1.0";
}

function countPhrase(formatted: string, singular: string, plural: string): string {
  return `${formatted} ${isSingularCount(formatted) ? singular : plural}`;
}

export function buildVerdictCopy(
  params: ScreeningParams,
  ev: ScreeningEvaluation,
  preset: PresetCopyMeta
): { headline: string; summary: string } {
  const prevText = formatPrevalencePct(params.prevalence);
  const active = ev.active;
  const realPct = (active.ppv * 100).toFixed(1);
  const falseAlarmPct = (active.fdr * 100).toFixed(1);
  const tpText = formatCaseCount(active.tpPer1000);
  const fpText = formatCaseCount(active.fpPer1000);
  const fpPhrase = countPhrase(fpText, "false alarm", "false alarms");
  const tpCatchPhrase = countPhrase(tpText, "real catch", "real catches");
  const tpCasePhrase = countPhrase(tpText, "real case", "real cases");
  const unit = preset.cost_unit;
  const modeText = params.twoStageEnabled ? "a two-stage check" : "a single test";

  if (ev.optimalRegime === "never_test") {
    const extraLoss = params.twoStageEnabled
      ? -ev.twoStageNetBenefitPer1000
      : -ev.singleTestNetBenefitPer1000;
    const headline =
      active.fdr >= 0.5
        ? `At ${prevText} prior risk, ${falseAlarmPct}% of flags are false alarms, so skipping screening wins.`
        : `At ${prevText} prior risk, testing costs more than it saves, so skipping screening wins.`;
    const summary = `Out of 1,000 tested, ${modeText} produces ${fpPhrase} for ${tpCatchPhrase}, adding ${formatLossWithUnit(Math.max(0, extraLoss), unit)} over skipping.`;
    return { headline, summary };
  }

  const savings = formatLossWithUnit(ev.optimalSavingsVsNeverPer1000, unit);

  if (ev.optimalRegime === "two_stage_confirm") {
    if (params.twoStageEnabled) {
      return {
        headline: `Two-stage confirmation wins here, making ${realPct}% of flags real.`,
        summary: `Out of 1,000 tested, two-stage confirmation leaves ${fpPhrase} for ${tpCatchPhrase}, saving ${savings} compared with skipping.`,
      };
    }
    return {
      headline: `A second check wins here, cutting false alarms from ${(ev.single.fdr * 100).toFixed(1)}% to ${(ev.twoStage.fdr * 100).toFixed(1)}%.`,
      summary: `Out of 1,000 tested, a single test produces ${fpPhrase} for ${tpCatchPhrase}, while adding ${formatTest2Label(preset)} saves ${savings} compared with skipping.`,
    };
  }

  if (ev.optimalRegime === "single_test") {
    return {
      headline: `A single test wins at ${prevText} prior risk, with ${realPct}% of flags real.`,
      summary: `Out of 1,000 tested, ${modeText} finds ${tpCasePhrase} alongside ${fpPhrase}, saving ${savings} compared with skipping.`,
    };
  }

  return {
    headline: `At ${prevText} prior risk, acting directly beats waiting on a test.`,
    summary: `Prior risk exceeds the ${(ev.thresholdPStar * 100).toFixed(1)}% threshold needed to act, so acting without testing saves ${savings} per 1,000 compared with skipping.`,
  };
}

export const IDLE_CURVE_READOUT = "Drag or hover chart to inspect other risk levels";

export function formatCurveReadout(ev: ScreeningEvaluation, prevalence: number): string {
  return `Inspecting ${formatPrevalencePct(prevalence)} risk · Single ${(ev.single.ppv * 100).toFixed(1)}% real · Two-stage ${(ev.twoStage.ppv * 100).toFixed(1)}% real · ${formatRegimeLabel(ev.optimalRegime)}`;
}
