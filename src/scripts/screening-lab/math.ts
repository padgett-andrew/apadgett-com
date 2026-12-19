import { GAUSS_HERMITE_11_NODES, GAUSS_HERMITE_11_WEIGHTS } from "../lib/quadrature";
import type {
  ConfusionMetrics,
  CurvePoint,
  RegimeId,
  RegimeLosses,
  ScreeningEvaluation,
  ScreeningParams,
  TwoStageMetrics,
} from "./types";

export const MIN_PREVALENCE = 0.0005;
export const MAX_PREVALENCE = 0.5;
export const LOG_MIN_PREVALENCE = Math.log10(MIN_PREVALENCE);
export const LOG_MAX_PREVALENCE = Math.log10(MAX_PREVALENCE);

const SQRT2 = Math.SQRT2;

function clampProb(p: number, eps = 1e-6): number {
  return Math.max(eps, Math.min(1 - eps, p));
}

// Abramowitz & Stegun 7.1.26 erf approximation (max error < 1.5e-7)
function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return sign * (1 - poly * Math.exp(-ax * ax));
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erfApprox(z / SQRT2));
}

// Acklam's rational approximation for standard normal quantile (max error < 1.15e-9)
function normalInvCdf(pInput: number): number {
  const p = clampProb(pInput, 1e-12);
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716,
    2.506628277459239,
  ] as const;
  const b = [
    -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
    -13.28068155288572,
  ] as const;
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ] as const;
  const d = [
    0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416,
  ] as const;

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

/**
 * Joint probability P(A and B) under a bivariate Gaussian copula with correlation rho >= 0.
 * Uses exact conditioning Z_i = sqrt(rho)*U + sqrt(1-rho)*eps_i integrated via 11-pt Gauss-Hermite.
 */
export function gaussianCopulaJointProb(p1: number, p2: number, rhoInput: number): number {
  const a = clampProb(p1, 1e-9);
  const b = clampProb(p2, 1e-9);
  const rho = Math.max(0, Math.min(0.99, rhoInput));
  if (rho <= 1e-9) return a * b;

  const za = normalInvCdf(a);
  const zb = normalInvCdf(b);
  const sRho = Math.sqrt(rho);
  const sComp = Math.sqrt(1 - rho);

  let joint = 0;
  for (let i = 0; i < GAUSS_HERMITE_11_NODES.length; i++) {
    const u = GAUSS_HERMITE_11_NODES[i];
    const w = GAUSS_HERMITE_11_WEIGHTS[i];
    if (u === undefined || w === undefined) continue;
    joint += w * normalCdf((za - sRho * u) / sComp) * normalCdf((zb - sRho * u) / sComp);
  }
  const lo = Math.max(0, a + b - 1);
  const hi = Math.min(a, b);
  return Math.max(lo, Math.min(hi, joint));
}

function computeConfusion(
  prevalence: number,
  sensitivity: number,
  specificity: number
): ConfusionMetrics {
  const p = clampProb(prevalence, 1e-7);
  const se = clampProb(sensitivity, 1e-7);
  const sp = clampProb(specificity, 1e-7);

  const tp = p * se;
  const fn = p * (1 - se);
  const fp = (1 - p) * (1 - sp);
  const tn = (1 - p) * sp;
  const pos = tp + fp;
  const neg = tn + fn;

  const ppv = pos > 0 ? tp / pos : 0;
  const npv = neg > 0 ? tn / neg : 1;

  return {
    tpPer1000: tp * 1000,
    fpPer1000: fp * 1000,
    fnPer1000: fn * 1000,
    tnPer1000: tn * 1000,
    positiveRate: pos,
    ppv,
    npv,
    fdr: 1 - ppv,
    forRate: 1 - npv,
    fpPerTp: tp > 1e-12 ? fp / tp : null,
  };
}

function computeTwoStage(params: ScreeningParams): TwoStageMetrics {
  const p = clampProb(params.prevalence, 1e-7);
  const se1 = clampProb(params.sensitivity, 1e-7);
  const sp1 = clampProb(params.specificity, 1e-7);
  const se2 = clampProb(params.confirmSensitivity, 1e-7);
  const sp2 = clampProb(params.confirmSpecificity, 1e-7);
  const rho = Math.max(0, Math.min(0.5, params.correlation));

  const stage1Pos = p * se1 + (1 - p) * (1 - sp1);
  const effectiveSe = gaussianCopulaJointProb(se1, se2, rho);
  const jointFpr = gaussianCopulaJointProb(1 - sp1, 1 - sp2, rho);
  const effectiveSp = 1 - jointFpr;

  const conf = computeConfusion(p, effectiveSe, effectiveSp);
  return {
    ...conf,
    stage1PositivesPer1000: stage1Pos * 1000,
    effectiveSe,
    effectiveSp,
  };
}

export function evaluateScreening(params: ScreeningParams): ScreeningEvaluation {
  const p = clampProb(params.prevalence, 1e-7);
  const fpCost = Math.max(1e-6, params.fpCost);
  const r = Math.max(0.05, params.harmRatio);
  const fnCost = fpCost * r;
  const c1 = Math.max(0, params.testCost);
  const c2 = Math.max(0, params.confirmTestCost);

  const single = computeConfusion(p, params.sensitivity, params.specificity);
  const twoStage = computeTwoStage(params);

  const neverLoss = p * fnCost * 1000;
  const alwaysLoss = (1 - p) * fpCost * 1000;
  const singleLoss = c1 * 1000 + single.fnPer1000 * fnCost + single.fpPer1000 * fpCost;
  const twoStageLoss =
    c1 * 1000 +
    twoStage.stage1PositivesPer1000 * c2 +
    twoStage.fnPer1000 * fnCost +
    twoStage.fpPer1000 * fpCost;

  const lossesPer1000: RegimeLosses = {
    never_test: neverLoss,
    single_test: singleLoss,
    two_stage_confirm: twoStageLoss,
    always_intervene: alwaysLoss,
  };

  const lossesPerCase: RegimeLosses = {
    never_test: neverLoss / 1000,
    single_test: singleLoss / 1000,
    two_stage_confirm: twoStageLoss / 1000,
    always_intervene: alwaysLoss / 1000,
  };

  let optimalRegime: RegimeId = "never_test";
  let minLoss = neverLoss;
  const others: ReadonlyArray<readonly [RegimeId, number]> = [
    ["two_stage_confirm", twoStageLoss],
    ["single_test", singleLoss],
    ["always_intervene", alwaysLoss],
  ];
  for (const [regime, loss] of others) {
    if (loss < minLoss) {
      minLoss = loss;
      optimalRegime = regime;
    }
  }

  return {
    single,
    twoStage,
    active: params.twoStageEnabled ? twoStage : single,
    lossesPerCase,
    lossesPer1000,
    optimalRegime,
    thresholdPStar: 1 / (1 + r),
    singleTestNetBenefitPer1000: neverLoss - singleLoss,
    twoStageNetBenefitPer1000: neverLoss - twoStageLoss,
    optimalSavingsVsNeverPer1000: neverLoss - minLoss,
  };
}

export function buildPrevalenceCurve(
  params: ScreeningParams,
  nPoints = 85,
  minPrev = MIN_PREVALENCE,
  maxPrev = MAX_PREVALENCE
): CurvePoint[] {
  const logMin = Math.log10(minPrev);
  const logMax = Math.log10(maxPrev);
  const out: CurvePoint[] = [];

  for (let i = 0; i < nPoints; i++) {
    const t = nPoints === 1 ? 0 : i / (nPoints - 1);
    const prevalence = 10 ** (logMin + t * (logMax - logMin));
    const ev = evaluateScreening({ ...params, prevalence });
    out.push({
      prevalence,
      ppvSingle: ev.single.ppv,
      ppvTwoStage: ev.twoStage.ppv,
      optimalRegime: ev.optimalRegime,
      singleNetBenefitPer1000: ev.singleTestNetBenefitPer1000,
    });
  }
  return out;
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
