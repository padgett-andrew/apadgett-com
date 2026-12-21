import { survivalCurve } from "./mortality";
import {
  buildInflRegimeSpiaPaths,
  HALF_YEAR,
  realPayoutPathPerDollar,
  remainingGuaranteePvs,
  tipsLadderPvFactor,
} from "./pricing";
import type {
  MortalityAnchors,
  OptimalResult,
  SpiaParams,
  SpiaPricing,
  SurvivalCurve,
} from "./types";

const CRRA_SCALE = 50_000;
const BEQ_YEARS = 10;
const BEQ_FLOOR_MIN = 15_000;
const BEQ_FLOOR_SHARE = 0.35;
const BEQ_TILT_SCALE = 4;
const SUBSISTENCE_MIN = 6_000;
const SUBSISTENCE_SS_SHARE = 0.25;
const LTC_PROB = 0.35;
const LTC_SPREAD = 3;
const INFL_WEIGHTS: readonly number[] = [0.25, 0.5, 0.25];
const ALPHA_COARSE_STEPS = 20;
const ALPHA_FINE_STEPS = 10;
const RESERVE_GRID_STEPS = 10;
const BISECT_ITERS = 18;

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
  discFactors: number[];
  betaPows: number[];
  tilts: number[];
  unitSpia: number[];
  unitSpiaInflRegimes: number[][];
  bequestRef: number;
  shockIdx: number;
}

function crraUtility(amount: number, gamma: number): number {
  const scaled = Math.max(amount, 1) / CRRA_SCALE;
  if (Math.abs(gamma - 1) < 1e-6) return Math.log(scaled);
  return scaled ** (1 - gamma) / (1 - gamma);
}

function buildLifecycleContext(
  params: SpiaParams,
  pricing: SpiaPricing,
  anchors: MortalityAnchors
): LifecycleContext {
  const curve = survivalCurve(
    params.purchaseAge,
    params.sex,
    "general_pop",
    params.healthMultiplier,
    anchors
  );
  const n = curve.midYearSurvival.length;
  const disc = 1 + params.realRate;
  const beta = 1 / disc;
  const invGamma = 1 / params.riskAversion;
  const wBeq = params.bequestStrength / (params.bequestStrength + BEQ_TILT_SCALE);
  const unitSpia = realPayoutPathPerDollar(
    n,
    pricing.marketPayoutRate,
    params.colaMode,
    params.inflationRate
  );
  const tipsYears = Math.max(1, params.planningAge - params.purchaseAge);
  const baseSpend =
    params.ssAnnualReal + params.wealth / tipsLadderPvFactor(tipsYears, params.realRate);
  const shockAge = Math.min(params.purchaseAge + 17, 92);

  return {
    params,
    pricing,
    curve,
    discFactors: Array.from({ length: n }, (_, t) => disc ** -(t + HALF_YEAR)),
    betaPows: Array.from({ length: n }, (_, t) => beta ** t),
    tilts: curve.midYearSurvival.map((s) => ((1 - wBeq) * Math.max(s, 0) + wBeq) ** invGamma),
    unitSpia,
    unitSpiaInflRegimes: buildInflRegimeSpiaPaths(params, pricing.marketPayoutRate, n),
    bequestRef: Math.max(BEQ_FLOOR_MIN, BEQ_FLOOR_SHARE * baseSpend),
    shockIdx: Math.max(0, Math.min(n - 1, shockAge - params.purchaseAge)),
  };
}

function solveYaariDrawdown(
  ctx: LifecycleContext,
  drawdownWealth: number,
  yFloor: readonly number[]
): { cons: number[]; bal: number[]; depletionOffset: number | null } {
  const n = yFloor.length;
  if (drawdownWealth <= 1e-6) {
    return { cons: [...yFloor], bal: new Array<number>(n).fill(0), depletionOffset: null };
  }

  const disc = 1 + ctx.params.realRate;
  const discHalf = disc ** -HALF_YEAR;
  const { discFactors: df, tilts } = ctx;
  const maxFloor = Math.max(0, ...yFloor);
  let lo = 0;
  let hi = maxFloor + drawdownWealth * (ctx.params.realRate + 0.25) + 10_000;
  const pvNeeded = (c0: number): number => {
    let sum = 0;
    for (let t = 0; t < n; t++) {
      const w = c0 * (tilts[t] ?? 0) - (yFloor[t] ?? 0);
      if (w > 0) sum += w * (df[t] ?? 0);
    }
    return sum;
  };
  while (pvNeeded(hi) < drawdownWealth) hi *= 2;
  for (let i = 0; i < BISECT_ITERS; i++) {
    const mid = 0.5 * (lo + hi);
    if (pvNeeded(mid) < drawdownWealth) lo = mid;
    else hi = mid;
  }

  const c0 = 0.5 * (lo + hi);
  const cons = yFloor.map((f, t) => Math.max(f, c0 * (tilts[t] ?? 0)));
  const bal = new Array<number>(n).fill(0);
  let bNext = 0;
  for (let t = n - 1; t >= 0; t--) {
    bNext = Math.max(0, ((cons[t] ?? 0) - (yFloor[t] ?? 0)) * discHalf + bNext / disc);
    bal[t] = bNext;
  }
  const depIdx = bal.findIndex((b) => b <= 1);
  return { cons, bal, depletionOffset: depIdx >= 0 ? depIdx : null };
}

function branchExpectedUtility(
  ctx: LifecycleContext,
  cArr: readonly number[],
  bArr: readonly number[],
  guarPvs: readonly number[]
): { utility: number; expBequest: number } {
  const { riskAversion: gamma, bequestStrength: kappa } = ctx.params;
  const { midYearSurvival: sMid, deathProbs: deaths } = ctx.curve;
  let uTot = 0;
  let expBeq = 0;
  for (let t = 0; t < cArr.length; t++) {
    const bp = ctx.betaPows[t] ?? 0;
    const d = deaths[t] ?? 0;
    uTot += bp * (sMid[t] ?? 0) * crraUtility(cArr[t] ?? 1, gamma);
    const estate = (bArr[t] ?? 0) + (guarPvs[t] ?? 0);
    expBeq += d * estate;
    if (kappa > 0) {
      uTot += bp * d * kappa * crraUtility(estate / BEQ_YEARS + ctx.bequestRef, gamma);
    }
  }
  return { utility: uTot, expBequest: expBeq };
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
  if (ctx.params.liquidityShockShare <= 0) return base;

  const tS = ctx.shockIdx;
  const shockCost = ctx.params.liquidityShockShare * ctx.params.wealth;
  const cMin = Math.max(SUBSISTENCE_MIN, SUBSISTENCE_SS_SHARE * ctx.params.ssAnnualReal);
  const cShock = [...cons];
  const bShock = [...baseB];
  const avail = baseB[tS] ?? 0;

  if (avail >= shockCost) {
    const remRes = Math.max(0, reserveWealth - shockCost);
    const resUsed = reserveWealth - remRes;
    const bTs = bDraw[tS] ?? 0;
    const drawScale = bTs > 1 ? Math.max(0, (bTs - (shockCost - resUsed)) / bTs) : 1;
    for (let t = tS; t < cons.length; t++) {
      const guarT = ctx.params.ssAnnualReal + (spiaFlows?.[t] ?? 0);
      const drawT = Math.max(0, (cons[t] ?? 0) - (guarT + ctx.params.realRate * reserveWealth));
      bShock[t] = remRes + (bDraw[t] ?? 0) * drawScale;
      cShock[t] = Math.max(cMin, guarT + ctx.params.realRate * remRes + drawScale * drawT);
    }
  } else {
    const annualHit = (shockCost - avail) / LTC_SPREAD;
    for (let t = tS; t < cons.length; t++) {
      const guarT = ctx.params.ssAnnualReal + (spiaFlows?.[t] ?? 0);
      bShock[t] = 0;
      const extra = t < tS + LTC_SPREAD ? annualHit : 0;
      cShock[t] = Math.max(cMin, guarT - extra);
    }
  }

  const shock = branchExpectedUtility(ctx, cShock, bShock, guarPvs);
  return {
    utility: (1 - LTC_PROB) * base.utility + LTC_PROB * shock.utility,
    expBequest: (1 - LTC_PROB) * base.expBequest + LTC_PROB * shock.expBequest,
  };
}

function evaluateAllocation(
  ctx: LifecycleContext,
  alpha: number,
  reserveShare: number,
  wealthOverride?: number
): PathResult {
  const w = wealthOverride ?? ctx.params.wealth;
  const spiaFlows = ctx.unitSpia.map((v) => alpha * w * v);
  const reserveW = reserveShare * w;
  const drawdownW = Math.max(0, (1 - alpha - reserveShare) * w);
  const resInc = ctx.params.realRate * reserveW;
  const yFloor = spiaFlows.map((flow) => ctx.params.ssAnnualReal + flow + resInc);

  const { cons, bal: bDraw, depletionOffset } = solveYaariDrawdown(ctx, drawdownW, yFloor);
  const guarPvs = remainingGuaranteePvs(
    ctx.params.periodCertainYears,
    ctx.params.realRate,
    spiaFlows
  );

  let utility = 0;
  let expBequest = 0;
  if (alpha > 0 && ctx.unitSpiaInflRegimes.length > 0) {
    const cMin = Math.max(SUBSISTENCE_MIN, SUBSISTENCE_SS_SHARE * ctx.params.ssAnnualReal);
    ctx.unitSpiaInflRegimes.forEach((regimeUnit, idx) => {
      const weight = INFL_WEIGHTS[idx] ?? 0;
      const regSpia = regimeUnit.map((v) => alpha * w * v);
      const regCons = cons.map((ct, t) =>
        Math.max(cMin, ct + ((regSpia[t] ?? 0) - (spiaFlows[t] ?? 0)))
      );
      const scored = scoreLifecyclePath(ctx, regCons, bDraw, reserveW, guarPvs, regSpia);
      utility += weight * scored.utility;
      expBequest += weight * scored.expBequest;
    });
  } else {
    const scored = scoreLifecyclePath(ctx, cons, bDraw, reserveW, guarPvs, spiaFlows);
    utility = scored.utility;
    expBequest = scored.expBequest;
  }

  return {
    utility,
    consumption: cons,
    liquidWealth: bDraw.map((v) => reserveW + v),
    expectedBequest: expBequest,
    depletionAge: depletionOffset === null ? null : ctx.params.purchaseAge + depletionOffset,
  };
}

function bestReserveForAlpha(
  ctx: LifecycleContext,
  alpha: number,
  wealthOverride?: number
): { reserveShare: number; path: PathResult } {
  const w = wealthOverride ?? ctx.params.wealth;
  const maxRes = Math.max(0, 1 - alpha);
  let bestR = 0;
  let bestRes = evaluateAllocation(ctx, alpha, 0, w);
  if (maxRes <= 1e-6 || (ctx.params.bequestStrength <= 0 && ctx.params.liquidityShockShare <= 0)) {
    return { reserveShare: bestR, path: bestRes };
  }

  const candidates = Array.from(
    { length: RESERVE_GRID_STEPS },
    (_, i) => maxRes * ((i + 1) / RESERVE_GRID_STEPS)
  );
  const targetRes = (ctx.params.liquidityShockShare * ctx.params.wealth) / w;
  if (targetRes > 0 && targetRes < maxRes) candidates.push(targetRes);

  for (const rShare of candidates) {
    const res = evaluateAllocation(ctx, alpha, rShare, w);
    if (res.utility > bestRes.utility) {
      bestR = rShare;
      bestRes = res;
    }
  }
  return { reserveShare: bestR, path: bestRes };
}

export function solveAew(
  ctx: LifecycleContext,
  targetUtility: number,
  baselineUtility: number
): number {
  if (Math.abs(targetUtility - baselineUtility) <= 1e-11) return 1;
  const noAnnuityU = (scale: number): number =>
    bestReserveForAlpha(ctx, 0, scale * ctx.params.wealth).path.utility;

  let lo: number;
  let hi: number;
  if (targetUtility > baselineUtility) {
    lo = 1;
    hi = 3.5;
    while (noAnnuityU(hi) < targetUtility && hi < 10) hi *= 1.5;
  } else {
    lo = 0.05;
    hi = 1;
    while (noAnnuityU(lo) > targetUtility && lo > 0.005) lo *= 0.5;
  }

  for (let i = 0; i < BISECT_ITERS; i++) {
    const mid = 0.5 * (lo + hi);
    if (noAnnuityU(mid) < targetUtility) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

export function optimizeAnnuitization(
  params: SpiaParams,
  pricing: SpiaPricing,
  anchors: MortalityAnchors,
  computeFullAew = true,
  computeAew = true
): {
  optimal: OptimalResult;
  optPath: PathResult;
  fullPath: PathResult;
  basePath: PathResult;
  ctx: LifecycleContext;
} {
  const ctx = buildLifecycleContext(params, pricing, anchors);
  const { path: basePath } = bestReserveForAlpha(ctx, 0);
  let bestAlpha = 0;
  let bestReserve = 0;
  let bestPath = basePath;
  const tested = new Set<number>([0]);

  const tryAlpha = (alpha: number): void => {
    const key = Math.round(alpha * 10_000);
    if (tested.has(key)) return;
    tested.add(key);
    const cand = bestReserveForAlpha(ctx, alpha);
    if (cand.path.utility > bestPath.utility) {
      bestAlpha = alpha;
      bestReserve = cand.reserveShare;
      bestPath = cand.path;
    }
  };

  for (let i = 1; i <= ALPHA_COARSE_STEPS; i++) tryAlpha(i / ALPHA_COARSE_STEPS);
  const liqBoundary = Math.max(0, 1 - params.liquidityShockShare);
  if (liqBoundary > 0 && liqBoundary < 1) tryAlpha(liqBoundary);

  const loA = Math.max(0, bestAlpha - 0.05);
  const hiA = Math.min(1, bestAlpha + 0.05);
  for (let step = 0; step <= ALPHA_FINE_STEPS; step++) {
    tryAlpha(loA + (hiA - loA) * (step / ALPHA_FINE_STEPS));
  }

  const fullPath = computeFullAew ? evaluateAllocation(ctx, 1, 0) : bestPath;
  const aewOpt = computeAew ? Math.max(1, solveAew(ctx, bestPath.utility, basePath.utility)) : 1;
  const aewFull =
    computeAew && computeFullAew ? solveAew(ctx, fullPath.utility, basePath.utility) : aewOpt;
  const idx85 = Math.max(0, Math.min(bestPath.consumption.length - 1, 85 - params.purchaseAge));
  const guar85 = params.ssAnnualReal + bestAlpha * params.wealth * (ctx.unitSpia[idx85] ?? 0);

  return {
    optimal: {
      optimalAnnuityShare: bestAlpha,
      optimalReserveShare: bestReserve,
      optimalDrawdownShare: Math.max(0, 1 - bestAlpha - bestReserve),
      aewOptimal: aewOpt,
      aewFullSpia: aewFull,
      welfareGainDollars: (aewOpt - 1) * params.wealth,
      guaranteedFloorShareAt85: Math.min(1, guar85 / Math.max(bestPath.consumption[idx85] ?? 1, 1)),
    },
    optPath: bestPath,
    fullPath,
    basePath,
    ctx,
  };
}
