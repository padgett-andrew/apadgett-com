/**
 * Thin `@apadgett/decision-engine/studies` WASM adapter and pure UI label
 * formatters for Study 02 (Screening Thresholds). Replaces duplicate TS copula math.
 */

import {
  bivariateNormalJointProb,
  buildScreeningPrevalenceCurve,
  evaluateScreening as evaluateScreeningWasm,
  initDecisionEngine,
  MAX_SCREENING_PREVALENCE,
  MIN_SCREENING_PREVALENCE,
} from "@apadgett/decision-engine/studies";
import type { CurvePoint, RegimeId, ScreeningEvaluation, ScreeningParams } from "./types";

export const MIN_PREVALENCE = MIN_SCREENING_PREVALENCE;
export const MAX_PREVALENCE = MAX_SCREENING_PREVALENCE;
export const LOG_MIN_PREVALENCE = Math.log10(MIN_PREVALENCE);
export const LOG_MAX_PREVALENCE = Math.log10(MAX_PREVALENCE);

export { initDecisionEngine };

export function gaussianCopulaJointProb(p1: number, p2: number, rho: number): number {
  return bivariateNormalJointProb(p1, p2, rho);
}

export function evaluateScreening(params: ScreeningParams): ScreeningEvaluation {
  return evaluateScreeningWasm(params);
}

export function buildPrevalenceCurve(
  params: ScreeningParams,
  nPoints = 85,
  minPrevalence = MIN_PREVALENCE,
  maxPrevalence = MAX_PREVALENCE
): readonly CurvePoint[] {
  return buildScreeningPrevalenceCurve({ params, nPoints, minPrevalence, maxPrevalence });
}

export function formatRegimeLabel(regime: RegimeId): string {
  switch (regime) {
    case "never_test":
      return "Skip screening";
    case "single_test":
      return "Single test";
    case "two_stage_confirm":
      return "Two-stage check";
    case "always_intervene":
      return "Act without testing";
  }
}

export function formatRegimeShortLabel(regime: RegimeId): string {
  switch (regime) {
    case "never_test":
      return "Skip";
    case "single_test":
      return "Single";
    case "two_stage_confirm":
      return "Two-stage";
    case "always_intervene":
      return "Act now";
  }
}

export function formatPrevalencePct(p: number): string {
  const pct = p * 100;
  if (pct < 1) return `${pct.toFixed(2)}%`;
  if (pct < 10) return `${pct.toFixed(1)}%`;
  return `${pct.toFixed(0)}%`;
}
