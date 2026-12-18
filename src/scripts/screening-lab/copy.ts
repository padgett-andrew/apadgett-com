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

const PLAIN_COST_SCALES: Record<string, string> = {
  whole_body_mri: "1 harm unit = unnecessary biopsy",
  psa_screening: "1 harm unit = unnecessary biopsy",
  mammography_40s: "1 harm unit = unnecessary biopsy",
  mammography_60s: "1 harm unit = unnecessary biopsy",
  rare_disease: "Cost units (10× miss vs. false-alarm cost)",
  payment_fraud: "USD ($18 false decline vs. $250 fraud)",
  ai_escalation: "USD ($12 human review vs. $150 missed error)",
};

export function formatCostScale(preset: PresetCopyMeta): string {
  return PLAIN_COST_SCALES[preset.id] ?? preset.cost_unit_detail;
}

export function formatLossValue(lossPer1000: number, costUnit: string): string {
  if (costUnit === "USD") {
    return `$${lossPer1000.toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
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

export function formatCaseCount(n: number): string {
  return n < 9.95 ? n.toFixed(1) : String(Math.round(n));
}

function isSingularCount(formatted: string): boolean {
  return formatted === "1" || formatted === "1.0";
}

function countPhrase(formatted: string, singular: string, plural: string): string {
  return `${formatted} ${isSingularCount(formatted) ? singular : plural}`;
}

export function formatFlaggedCount(n: number): string {
  return `${formatCaseCount(n)} flagged per 1,000`;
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
      summary: `Out of 1,000 tested, a single test produces ${fpPhrase} for ${tpCatchPhrase}, while adding ${preset.test2_label} saves ${savings} compared with skipping.`,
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
    summary: `Prior risk exceeds the ${(ev.thresholdPStar * 100).toFixed(1)}% action cutoff, so acting without testing saves ${savings} per 1,000 compared with skipping.`,
  };
}

export function formatCurveReadout(
  ev: ScreeningEvaluation,
  prevalence: number,
  isScrubbing: boolean
): string {
  const prefix = isScrubbing
    ? `Inspecting ${formatPrevalencePct(prevalence)} risk`
    : `At ${formatPrevalencePct(prevalence)} risk`;
  return `${prefix} · Single ${(ev.single.ppv * 100).toFixed(1)}% real · Two-stage ${(ev.twoStage.ppv * 100).toFixed(1)}% real · ${formatRegimeLabel(ev.optimalRegime)}`;
}
