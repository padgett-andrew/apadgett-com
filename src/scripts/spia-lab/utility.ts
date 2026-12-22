import { HALF_YEAR } from "./pricing";
import { RISK_NEUTRAL_EPS } from "./tax";
import type {
  LiquidBucketProfile,
  PortfolioTaxContext,
  SpiaParams,
  SpiaPricing,
  SurvivalCurve,
} from "./types";

const LOG_GAMMA_EPS = 1e-6;
export const SHORTFALL_GAMMA_MULT = 1.25;
export const SURPLUS_GAMMA_MULT = 2.0;
const RISK_NEUTRAL_BEQUEST_SCALE = 0.1;
const BEQ_YEARS = 10;
export const SUBSISTENCE_MIN = 6_000;
export const SUBSISTENCE_SS_SHARE = 0.25;
const LTC_SPREAD = 3;
export const EULER_ZERO_EPS = 1e-12;

export interface PathResult {
  utility: number;
  consumption: number[];
  liquidWealth: number[];
  expectedBequest: number;
  depletionAge: number | null;
}

export interface EulerVectors {
  readonly discLiq: number;
  readonly liqDiscFactors: readonly number[];
  readonly sTilt: readonly number[];
  readonly tiltsUp: readonly number[];
  readonly tiltsDown: readonly number[];
  readonly dfSum: number;
}

export interface LifecycleContext {
  readonly params: SpiaParams;
  readonly totalWealth: number;
  readonly pricing: SpiaPricing;
  readonly curve: SurvivalCurve;
  readonly portfolioTax: PortfolioTaxContext;
  readonly ssFlows: readonly number[];
  readonly discFactors: readonly number[];
  readonly betaPows: readonly number[];
  readonly sEff: readonly number[];
  readonly invGUp: number;
  readonly invGDown: number;
  readonly baseEuler: EulerVectors;
  readonly unitSpia: readonly number[];
  readonly unitSpiaInflRegimes: readonly (readonly number[])[];
  readonly bequestRef: number;
  readonly shockIdx: number;
}

export interface PathScoreInput {
  readonly cons: readonly number[];
  readonly bDrawGross: readonly number[];
  readonly reserveWealthGross: number;
  readonly guarPvs: readonly number[];
  readonly liquidProfile: LiquidBucketProfile;
  readonly spiaFlowsNet?: readonly number[];
}

export function buildEulerVectors(
  sEff: readonly number[],
  realRate: number,
  liquidCeReturn: number,
  targetSpending: number,
  invGUp: number,
  invGDown: number
): EulerVectors {
  const n = sEff.length;
  const beta = 1 / (1 + realRate);
  const discLiq = 1 + liquidCeReturn;
  const sTilt: number[] = [];
  const liqDiscFactors: number[] = [];
  const tiltsUp: number[] = [];
  const tiltsDown: number[] = [];
  let dfSum = 0;
  for (let t = 0; t < n; t++) {
    const s = sEff[t] ?? 0;
    const st = s * (beta * discLiq) ** t;
    const df = discLiq ** -(t + HALF_YEAR);
    sTilt.push(st);
    liqDiscFactors.push(df);
    tiltsUp.push(st > EULER_ZERO_EPS ? targetSpending * st ** invGUp : 0);
    tiltsDown.push(st > EULER_ZERO_EPS ? targetSpending * st ** invGDown : 0);
    dfSum += df * s;
  }
  return { discLiq, liqDiscFactors, sTilt, tiltsUp, tiltsDown, dfSum };
}

function crraScalar(scaled: number, oneMinusG: number): number {
  if (Math.abs(oneMinusG) < LOG_GAMMA_EPS) return Math.log(scaled);
  return (scaled ** oneMinusG - 1) / oneMinusG;
}

function riskNeutralUtility(
  ctx: LifecycleContext,
  cArr: readonly number[],
  bGrossArr: readonly number[],
  guarPvs: readonly number[],
  beqNet: number
): { utility: number; expBequest: number } {
  const { bequestStrength: kappa, targetAnnualSpending: target } = ctx.params;
  const { midYearSurvival: sMid, deathProbs: deaths } = ctx.curve;
  const { betaPows: bPow, discFactors: df } = ctx;
  const invT = 1 / Math.max(target, 1);
  const estW = 1 + RISK_NEUTRAL_BEQUEST_SCALE * kappa;
  let uTot = 0;
  let expBeq = 0;
  for (let t = 0; t < cArr.length; t++) {
    const estate = (bGrossArr[t] ?? 0) * beqNet + (guarPvs[t] ?? 0);
    const d = deaths[t] ?? 0;
    expBeq += d * estate;
    uTot +=
      (df[t] ?? 0) * (sMid[t] ?? 0) * (cArr[t] ?? 0) * invT +
      (bPow[t] ?? 0) * d * estW * estate * invT;
  }
  return { utility: uTot, expBequest: expBeq };
}

function branchExpectedUtility(
  ctx: LifecycleContext,
  cArr: readonly number[],
  bGrossArr: readonly number[],
  guarPvs: readonly number[],
  beqNet: number
): { utility: number; expBequest: number } {
  const { riskAversion: gamma, bequestStrength: kappa, targetAnnualSpending: target } = ctx.params;
  if (gamma < RISK_NEUTRAL_EPS) return riskNeutralUtility(ctx, cArr, bGrossArr, guarPvs, beqNet);

  const { midYearSurvival: sMid, deathProbs: deaths } = ctx.curve;
  const { betaPows: bPow, bequestRef } = ctx;
  const invT = 1 / Math.max(target, 1);
  const omDn = 1 - gamma * SHORTFALL_GAMMA_MULT;
  const omUp = 1 - gamma * SURPLUS_GAMMA_MULT;
  const omB = 1 - gamma;
  let uTot = 0;
  let expBeq = 0;
  for (let t = 0; t < cArr.length; t++) {
    const bp = bPow[t] ?? 0;
    const ratio = Math.max(cArr[t] ?? 1, 1) * invT;
    uTot += bp * (sMid[t] ?? 0) * crraScalar(ratio, ratio < 1 ? omDn : omUp);
    const estate = (bGrossArr[t] ?? 0) * beqNet + (guarPvs[t] ?? 0);
    const d = deaths[t] ?? 0;
    expBeq += d * estate;
    if (kappa > 0) {
      const bVal = Math.max(estate / BEQ_YEARS + bequestRef, 1);
      uTot += bp * d * kappa * crraScalar(bVal * invT, omB);
    }
  }
  return { utility: uTot, expBequest: expBeq };
}

function applyCoveredLtcShock(
  ctx: LifecycleContext,
  inp: PathScoreInput,
  baseB: readonly number[],
  grossShock: number
): { cShock: number[]; bShock: number[] } {
  const tS = ctx.shockIdx;
  const { withdrawalNetFactor: wNet, reserveRealReturn: rRes } = inp.liquidProfile;
  const resIncNet = rRes * inp.reserveWealthGross * wNet;
  const cShock = [...inp.cons];
  const bShock = [...baseB];
  const remRes = Math.max(0, inp.reserveWealthGross - grossShock);
  const resUsed = inp.reserveWealthGross - remRes;
  const bTs = inp.bDrawGross[tS] ?? 0;
  const drawScale = bTs > 1 ? Math.max(0, (bTs - (grossShock - resUsed)) / bTs) : 1;
  for (let t = tS; t < inp.cons.length; t++) {
    const ssT = ctx.ssFlows[t] ?? 0;
    const guarT = ssT + (inp.spiaFlowsNet?.[t] ?? 0);
    const cMin = Math.max(SUBSISTENCE_MIN, SUBSISTENCE_SS_SHARE * ssT);
    const drawT = Math.max(0, (inp.cons[t] ?? 0) - (guarT + resIncNet));
    bShock[t] = remRes + (inp.bDrawGross[t] ?? 0) * drawScale;
    cShock[t] = Math.max(cMin, guarT + rRes * remRes * wNet + drawScale * drawT);
  }
  return { cShock, bShock };
}

function applyUncoveredLtcShock(
  ctx: LifecycleContext,
  inp: PathScoreInput,
  baseB: readonly number[],
  shockCost: number,
  availGross: number
): { cShock: number[]; bShock: number[] } {
  const tS = ctx.shockIdx;
  const wNet = inp.liquidProfile.withdrawalNetFactor;
  const cShock = [...inp.cons];
  const bShock = [...baseB];
  const annualHit = (shockCost - availGross * wNet) / LTC_SPREAD;
  for (let t = tS; t < inp.cons.length; t++) {
    const ssT = ctx.ssFlows[t] ?? 0;
    const cMin = Math.max(SUBSISTENCE_MIN, SUBSISTENCE_SS_SHARE * ssT);
    bShock[t] = 0;
    const extra = t < tS + LTC_SPREAD ? annualHit : 0;
    cShock[t] = Math.max(cMin, ssT + (inp.spiaFlowsNet?.[t] ?? 0) - extra);
  }
  return { cShock, bShock };
}

export function scoreLifecyclePath(
  ctx: LifecycleContext,
  inp: PathScoreInput
): { utility: number; expBequest: number } {
  const baseB = inp.bDrawGross.map((v) => inp.reserveWealthGross + v);
  const beqNet = inp.liquidProfile.bequestNetFactor;
  const base = branchExpectedUtility(ctx, inp.cons, baseB, inp.guarPvs, beqNet);
  const { ltcShockProb: ltcProb, ltcShockCost: shockCost } = ctx.params;
  if (ltcProb <= 0 || shockCost <= 0) return base;

  const grossShock = shockCost / inp.liquidProfile.withdrawalNetFactor;
  const availGross = baseB[ctx.shockIdx] ?? 0;
  const shocked =
    availGross >= grossShock
      ? applyCoveredLtcShock(ctx, inp, baseB, grossShock)
      : applyUncoveredLtcShock(ctx, inp, baseB, shockCost, availGross);
  const shock = branchExpectedUtility(ctx, shocked.cShock, shocked.bShock, inp.guarPvs, beqNet);
  return {
    utility: (1 - ltcProb) * base.utility + ltcProb * shock.utility,
    expBequest: (1 - ltcProb) * base.expBequest + ltcProb * shock.expBequest,
  };
}
