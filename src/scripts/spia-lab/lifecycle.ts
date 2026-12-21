import { survivalCurve } from "./mortality";
import {
  buildInflRegimeSpiaPaths,
  HALF_YEAR,
  realPayoutPathPerDollar,
  remainingGuaranteePvs,
  ssFlowSchedule,
} from "./pricing";
import type { MortalityAnchors, OptimalResult, SpiaParams, SpiaPricing } from "./types";
import {
  type LifecycleContext,
  type PathResult,
  SHORTFALL_GAMMA_MULT,
  SUBSISTENCE_MIN,
  SUBSISTENCE_SS_SHARE,
  SURPLUS_GAMMA_MULT,
  scoreLifecyclePath,
} from "./utility";

const MIN_EULER_GAMMA = 0.5;
const BEQ_FLOOR_MIN = 15_000;
const BEQ_FLOOR_SHARE = 0.35;
const LTC_SHOCK_MIN_AGE = 82;
const LTC_SHOCK_OFFSET = 17;
const LTC_SHOCK_MAX_AGE = 92;
const INFL_WEIGHTS: readonly number[] = [0.25, 0.5, 0.25];
const ALPHA_COARSE_STEPS = 20;
const ALPHA_FINE_STEPS = 10;
const RESERVE_GRID_STEPS = 5;
const BISECT_ITERS = 14;
const AEW_BISECT_ITERS = 14;
const AEW_MAX_FACTOR = 3.5;
const AEW_UPPER_CAP = 10;
const AEW_LOWER_FLOOR = 0.005;
const ZERO_WEALTH_EPS = 1e-6;
const UTILITY_TOL = 1e-11;
const EULER_ZERO_EPS = 1e-12;
const AGE_85 = 85;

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
  const effG = Math.max(params.riskAversion, MIN_EULER_GAMMA);
  const invUp = 1 / (effG * SURPLUS_GAMMA_MULT);
  const invDown = 1 / (effG * SHORTFALL_GAMMA_MULT);
  const sEff = curve.midYearSurvival.map((s) => Math.max(s, 0));
  const unitSpia = realPayoutPathPerDollar(
    n,
    pricing.marketPayoutRate,
    params.colaMode,
    params.inflationRate
  );
  const ssFlows = ssFlowSchedule(params.purchaseAge, params.ssStartAge, params.ssAnnualReal, n);
  const shockAge = Math.min(
    Math.max(LTC_SHOCK_MIN_AGE, params.purchaseAge + LTC_SHOCK_OFFSET),
    LTC_SHOCK_MAX_AGE
  );
  const target = params.targetAnnualSpending;
  const discFactors = Array.from({ length: n }, (_, t) => disc ** -(t + HALF_YEAR));
  let dfSum = 0;
  for (let t = 0; t < n; t++) {
    dfSum += (discFactors[t] ?? 0) * (sEff[t] ?? 0);
  }

  return {
    params,
    pricing,
    curve,
    ssFlows,
    discFactors,
    betaPows: Array.from({ length: n }, (_, t) => beta ** t),
    sEff,
    tiltsUp: sEff.map((s) => (s > EULER_ZERO_EPS ? target * s ** invUp : 0)),
    tiltsDown: sEff.map((s) => (s > EULER_ZERO_EPS ? target * s ** invDown : 0)),
    invGUp: invUp,
    invGDown: invDown,
    dfSum,
    unitSpia,
    unitSpiaInflRegimes: buildInflRegimeSpiaPaths(params, pricing.marketPayoutRate, n),
    bequestRef: Math.max(BEQ_FLOOR_MIN, BEQ_FLOOR_SHARE * target),
    shockIdx: Math.max(0, Math.min(n - 1, shockAge - params.purchaseAge)),
  };
}

function solveYaariDrawdown(
  ctx: LifecycleContext,
  drawdownWealth: number,
  yFloor: readonly number[]
): { cons: number[]; bal: number[]; depletionOffset: number | null } {
  const n = yFloor.length;
  if (drawdownWealth <= ZERO_WEALTH_EPS) {
    return { cons: [...yFloor], bal: new Array<number>(n).fill(0), depletionOffset: null };
  }

  const disc = 1 + ctx.params.realRate;
  const discHalf = disc ** -HALF_YEAR;
  const { discFactors: df, sEff, tiltsUp, tiltsDown, invGUp, invGDown } = ctx;

  const pvNeeded = (mult: number): number => {
    if (mult <= EULER_ZERO_EPS) return 0;
    const sU = mult ** invGUp;
    const sD = mult ** invGDown;
    let total = 0;
    for (let t = 0; t < n; t++) {
      const cT = mult * (sEff[t] ?? 0) >= 1 ? sU * (tiltsUp[t] ?? 0) : sD * (tiltsDown[t] ?? 0);
      const floorT = yFloor[t] ?? 0;
      if (cT > floorT) total += (cT - floorT) * (df[t] ?? 0);
    }
    return total;
  };

  const estRatio = Math.max(
    1,
    drawdownWealth / Math.max(ctx.dfSum * ctx.params.targetAnnualSpending, 1) + 1
  );
  let lo = 0;
  let hi = Math.max(2, estRatio ** (1 / invGUp));
  while (pvNeeded(hi) < drawdownWealth) hi *= 2;
  for (let i = 0; i < BISECT_ITERS; i++) {
    const mid = 0.5 * (lo + hi);
    if (pvNeeded(mid) < drawdownWealth) lo = mid;
    else hi = mid;
  }

  const m0 = 0.5 * (lo + hi);
  const sU = m0 > EULER_ZERO_EPS ? m0 ** invGUp : 0;
  const sD = m0 > EULER_ZERO_EPS ? m0 ** invGDown : 0;
  const cons = yFloor.map((f, t) =>
    Math.max(f, m0 * (sEff[t] ?? 0) >= 1 ? sU * (tiltsUp[t] ?? 0) : sD * (tiltsDown[t] ?? 0))
  );

  const bal = new Array<number>(n).fill(0);
  let bNext = 0;
  for (let t = n - 1; t >= 0; t--) {
    bNext = Math.max(0, ((cons[t] ?? 0) - (yFloor[t] ?? 0)) * discHalf + bNext / disc);
    bal[t] = bNext;
  }
  const depIdx = bal.findIndex((b) => b <= 1);
  return { cons, bal, depletionOffset: depIdx >= 0 ? depIdx : null };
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
  const yFloor = spiaFlows.map((flow, t) => (ctx.ssFlows[t] ?? 0) + flow + resInc);

  const { cons, bal: bDraw, depletionOffset } = solveYaariDrawdown(ctx, drawdownW, yFloor);
  const guarPvs = remainingGuaranteePvs(
    ctx.params.periodCertainYears,
    ctx.params.realRate,
    spiaFlows
  );

  let utility = 0;
  let expBequest = 0;
  if (alpha > 0 && ctx.unitSpiaInflRegimes.length > 0) {
    ctx.unitSpiaInflRegimes.forEach((regimeUnit, idx) => {
      const weight = INFL_WEIGHTS[idx] ?? 0;
      const regSpia = regimeUnit.map((v) => alpha * w * v);
      const regCons = cons.map((ct, t) =>
        Math.max(
          SUBSISTENCE_MIN,
          SUBSISTENCE_SS_SHARE * (ctx.ssFlows[t] ?? 0),
          ct + ((regSpia[t] ?? 0) - (spiaFlows[t] ?? 0))
        )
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
  const hasLtc = ctx.params.ltcShockProb > 0 && ctx.params.ltcShockCost > 0;
  if (maxRes <= ZERO_WEALTH_EPS || (ctx.params.bequestStrength <= 0 && !hasLtc)) {
    return { reserveShare: bestR, path: bestRes };
  }

  const candidates = Array.from(
    { length: RESERVE_GRID_STEPS },
    (_, i) => maxRes * ((i + 1) / RESERVE_GRID_STEPS)
  );
  const targetRes = hasLtc ? ctx.params.ltcShockCost / w : 0;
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
  if (Math.abs(targetUtility - baselineUtility) <= UTILITY_TOL) return 1;
  const noAnnuityU = (scale: number): number =>
    bestReserveForAlpha(ctx, 0, scale * ctx.params.wealth).path.utility;

  let lo: number;
  let hi: number;
  if (targetUtility > baselineUtility) {
    lo = 1;
    hi = AEW_MAX_FACTOR;
    while (noAnnuityU(hi) < targetUtility && hi < AEW_UPPER_CAP) hi *= 1.5;
  } else {
    lo = 0.05;
    hi = 1;
    while (noAnnuityU(lo) > targetUtility && lo > AEW_LOWER_FLOOR) lo *= 0.5;
  }

  for (let i = 0; i < AEW_BISECT_ITERS; i++) {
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
  const baseCand = bestReserveForAlpha(ctx, 0);
  const basePath = baseCand.path;
  let bestAlpha = 0;
  let bestReserve = baseCand.reserveShare;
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
  if (params.ltcShockProb > 0 && params.ltcShockCost > 0) {
    const liqBoundary = Math.max(0, 1 - params.ltcShockCost / params.wealth);
    if (liqBoundary > 0 && liqBoundary < 1) tryAlpha(liqBoundary);
  }

  const loA = Math.max(0, bestAlpha - 0.05);
  const hiA = Math.min(1, bestAlpha + 0.05);
  for (let step = 0; step <= ALPHA_FINE_STEPS; step++) {
    tryAlpha(loA + (hiA - loA) * (step / ALPHA_FINE_STEPS));
  }

  const fullPath = computeFullAew ? evaluateAllocation(ctx, 1, 0) : bestPath;
  const aewOpt = computeAew ? Math.max(1, solveAew(ctx, bestPath.utility, basePath.utility)) : 1;
  const aewFull =
    computeAew && computeFullAew ? solveAew(ctx, fullPath.utility, basePath.utility) : aewOpt;
  const idx85 = Math.max(0, Math.min(bestPath.consumption.length - 1, AGE_85 - params.purchaseAge));
  const guar85 = (ctx.ssFlows[idx85] ?? 0) + bestAlpha * params.wealth * (ctx.unitSpia[idx85] ?? 0);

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
