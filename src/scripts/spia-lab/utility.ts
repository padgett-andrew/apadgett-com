import type { SpiaParams, SpiaPricing, SurvivalCurve } from "./types";

export const RISK_NEUTRAL_EPS = 0.05;
const LOG_GAMMA_EPS = 1e-6;
export const SHORTFALL_GAMMA_MULT = 1.25;
export const SURPLUS_GAMMA_MULT = 2.0;
const RISK_NEUTRAL_BEQUEST_SCALE = 0.1;
const BEQ_YEARS = 10;
export const SUBSISTENCE_MIN = 6_000;
export const SUBSISTENCE_SS_SHARE = 0.25;
const LTC_SPREAD = 3;

export interface PathResult {
  utility: number;
  consumption: number[];
  liquidWealth: number[];
  expectedBequest: number;
  depletionAge: number | null;
}

export interface LifecycleContext {
  params: SpiaParams;
  pricing: SpiaPricing;
  curve: SurvivalCurve;
  ssFlows: number[];
  discFactors: number[];
  betaPows: number[];
  sEff: number[];
  tiltsUp: number[];
  tiltsDown: number[];
  invGUp: number;
  invGDown: number;
  dfSum: number;
  unitSpia: number[];
  unitSpiaInflRegimes: number[][];
  bequestRef: number;
  shockIdx: number;
}

function crraScalar(scaled: number, oneMinusG: number): number {
  if (Math.abs(oneMinusG) < LOG_GAMMA_EPS) return Math.log(scaled);
  return (scaled ** oneMinusG - 1) / oneMinusG;
}

function riskNeutralUtility(
  ctx: LifecycleContext,
  cArr: readonly number[],
  bArr: readonly number[],
  guarPvs: readonly number[]
): { utility: number; expBequest: number } {
  const { bequestStrength: kappa, targetAnnualSpending: target } = ctx.params;
  const { midYearSurvival: sMid, deathProbs: deaths } = ctx.curve;
  const { betaPows: bPow, discFactors: df } = ctx;
  const invT = 1 / Math.max(target, 1);
  const estW = 1 + RISK_NEUTRAL_BEQUEST_SCALE * kappa;
  let uTot = 0;
  let expBeq = 0;
  for (let t = 0; t < cArr.length; t++) {
    const estate = (bArr[t] ?? 0) + (guarPvs[t] ?? 0);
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
  bArr: readonly number[],
  guarPvs: readonly number[]
): { utility: number; expBequest: number } {
  const { riskAversion: gamma, bequestStrength: kappa, targetAnnualSpending: target } = ctx.params;
  if (gamma < RISK_NEUTRAL_EPS) return riskNeutralUtility(ctx, cArr, bArr, guarPvs);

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
    const estate = (bArr[t] ?? 0) + (guarPvs[t] ?? 0);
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
  cons: readonly number[],
  bDraw: readonly number[],
  baseB: readonly number[],
  reserveWealth: number,
  shockCost: number,
  spiaFlows?: readonly number[]
): { cShock: number[]; bShock: number[] } {
  const tS = ctx.shockIdx;
  const cShock = [...cons];
  const bShock = [...baseB];
  const remRes = Math.max(0, reserveWealth - shockCost);
  const resUsed = reserveWealth - remRes;
  const bTs = bDraw[tS] ?? 0;
  const drawScale = bTs > 1 ? Math.max(0, (bTs - (shockCost - resUsed)) / bTs) : 1;
  for (let t = tS; t < cons.length; t++) {
    const ssT = ctx.ssFlows[t] ?? 0;
    const guarT = ssT + (spiaFlows?.[t] ?? 0);
    const cMin = Math.max(SUBSISTENCE_MIN, SUBSISTENCE_SS_SHARE * ssT);
    const drawT = Math.max(0, (cons[t] ?? 0) - (guarT + ctx.params.realRate * reserveWealth));
    bShock[t] = remRes + (bDraw[t] ?? 0) * drawScale;
    cShock[t] = Math.max(cMin, guarT + ctx.params.realRate * remRes + drawScale * drawT);
  }
  return { cShock, bShock };
}

function applyUncoveredLtcShock(
  ctx: LifecycleContext,
  cons: readonly number[],
  baseB: readonly number[],
  shockCost: number,
  avail: number,
  spiaFlows?: readonly number[]
): { cShock: number[]; bShock: number[] } {
  const tS = ctx.shockIdx;
  const cShock = [...cons];
  const bShock = [...baseB];
  const annualHit = (shockCost - avail) / LTC_SPREAD;
  for (let t = tS; t < cons.length; t++) {
    const ssT = ctx.ssFlows[t] ?? 0;
    const cMin = Math.max(SUBSISTENCE_MIN, SUBSISTENCE_SS_SHARE * ssT);
    bShock[t] = 0;
    const extra = t < tS + LTC_SPREAD ? annualHit : 0;
    cShock[t] = Math.max(cMin, ssT + (spiaFlows?.[t] ?? 0) - extra);
  }
  return { cShock, bShock };
}

export function scoreLifecyclePath(
  ctx: LifecycleContext,
  cons: readonly number[],
  bDraw: readonly number[],
  reserveWealth: number,
  guarPvs: readonly number[],
  spiaFlows?: readonly number[]
): { utility: number; expBequest: number } {
  const baseB = bDraw.map((v) => reserveWealth + v);
  const base = branchExpectedUtility(ctx, cons, baseB, guarPvs);
  const { ltcShockProb: ltcProb, ltcShockCost: shockCost } = ctx.params;
  if (ltcProb <= 0 || shockCost <= 0) return base;

  const avail = baseB[ctx.shockIdx] ?? 0;
  const shocked =
    avail >= shockCost
      ? applyCoveredLtcShock(ctx, cons, bDraw, baseB, reserveWealth, shockCost, spiaFlows)
      : applyUncoveredLtcShock(ctx, cons, baseB, shockCost, avail, spiaFlows);
  const shock = branchExpectedUtility(ctx, shocked.cShock, shocked.bShock, guarPvs);
  return {
    utility: (1 - ltcProb) * base.utility + ltcProb * shock.utility,
    expBequest: (1 - ltcProb) * base.expBequest + ltcProb * shock.expBequest,
  };
}
