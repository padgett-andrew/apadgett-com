import { survivalCurve } from "./mortality";
import {
  buildInflRegimeSpiaPaths,
  HALF_YEAR,
  realPayoutPathPerDollar,
  remainingGuaranteePvs,
  ssFlowSchedule,
} from "./pricing";
import { evaluateSpiaTaxProfile } from "./tax";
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
const MAX_BISECT_HI = 1e12;
const AGE_85 = 85;

function buildLifecycleContext(
  params: SpiaParams,
  pricing: SpiaPricing,
  anchors: MortalityAnchors,
  allowLiquidEquities = true
): LifecycleContext {
  const curve = survivalCurve(
    params.purchaseAge,
    params.sex,
    "general_pop",
    params.healthMultiplier,
    anchors
  );
  const n = curve.midYearSurvival.length;
  const unitSpia = realPayoutPathPerDollar(
    n,
    pricing.marketPayoutRate,
    params.colaMode,
    params.inflationRate
  );
  const tax = evaluateSpiaTaxProfile(
    {
      accountType: params.accountType,
      marginalTaxRate: params.marginalTaxRate,
      embeddedGainShare: params.embeddedGainShare,
    },
    {
      realRate: params.realRate,
      riskAversion: params.riskAversion,
      marketPayoutRate: pricing.marketPayoutRate,
      lifeExpectancyAnnuitant: pricing.lifeExpectancyAnnuitant,
      periodCertainYears: params.periodCertainYears,
      curveBuyer: curve,
      unitSpia,
    },
    allowLiquidEquities
  );
  const unitSpiaNet = unitSpia.map((u, t) => u * (tax.spiaPayoutNetFactors[t] ?? 1));
  const inflGross = buildInflRegimeSpiaPaths(params, pricing.marketPayoutRate, n);
  const inflNet = inflGross.map((reg) => reg.map((v, t) => v * (tax.spiaPayoutNetFactors[t] ?? 1)));

  const discReal = 1 + params.realRate;
  const discLiq = 1 + tax.liquidCeRealReturn;
  const beta = 1 / discReal;
  const effG = Math.max(params.riskAversion, MIN_EULER_GAMMA);
  const invUp = 1 / (effG * SURPLUS_GAMMA_MULT);
  const invDown = 1 / (effG * SHORTFALL_GAMMA_MULT);
  const sEff = curve.midYearSurvival.map((s) => Math.max(s, 0));
  const sTilt = sEff.map((s, t) => s * (beta * discLiq) ** t);
  const discFactors = Array.from({ length: n }, (_, t) => discReal ** -(t + HALF_YEAR));
  const liqDiscFactors = Array.from({ length: n }, (_, t) => discLiq ** -(t + HALF_YEAR));
  const ssFlows = ssFlowSchedule(params.purchaseAge, params.ssStartAge, params.ssAnnualReal, n);
  const shockAge = Math.min(
    Math.max(LTC_SHOCK_MIN_AGE, params.purchaseAge + LTC_SHOCK_OFFSET),
    LTC_SHOCK_MAX_AGE
  );
  const target = params.targetAnnualSpending;
  let dfSum = 0;
  for (let t = 0; t < n; t++) {
    dfSum += (liqDiscFactors[t] ?? 0) * (sEff[t] ?? 0);
  }

  return {
    params,
    pricing,
    curve,
    tax,
    ssFlows,
    discFactors,
    liqDiscFactors,
    betaPows: Array.from({ length: n }, (_, t) => beta ** t),
    sEff,
    sTilt,
    tiltsUp: sTilt.map((s) => (s > EULER_ZERO_EPS ? target * s ** invUp : 0)),
    tiltsDown: sTilt.map((s) => (s > EULER_ZERO_EPS ? target * s ** invDown : 0)),
    invGUp: invUp,
    invGDown: invDown,
    dfSum,
    unitSpia,
    unitSpiaNet,
    unitSpiaInflRegimesNet: inflNet,
    bequestRef: Math.max(BEQ_FLOOR_MIN, BEQ_FLOOR_SHARE * target),
    shockIdx: Math.max(0, Math.min(n - 1, shockAge - params.purchaseAge)),
  };
}

function solveYaariDrawdown(
  ctx: LifecycleContext,
  drawdownWealthGross: number,
  yFloor: readonly number[]
): { cons: number[]; bal: number[]; depletionOffset: number | null } {
  const n = yFloor.length;
  const wNet = ctx.tax.withdrawalNetFactor;
  const drawdownNet = drawdownWealthGross * wNet;
  if (drawdownNet <= ZERO_WEALTH_EPS) {
    return { cons: [...yFloor], bal: new Array<number>(n).fill(0), depletionOffset: null };
  }

  const discLiq = 1 + ctx.tax.liquidCeRealReturn;
  const discHalf = discLiq ** -HALF_YEAR;
  const { liqDiscFactors: dfLiq, sTilt, tiltsUp, tiltsDown, invGUp, invGDown } = ctx;

  const pvNeeded = (mult: number): number => {
    if (mult <= EULER_ZERO_EPS) return 0;
    const sU = mult ** invGUp;
    const sD = mult ** invGDown;
    let total = 0;
    for (let t = 0; t < n; t++) {
      const cT = mult * (sTilt[t] ?? 0) >= 1 ? sU * (tiltsUp[t] ?? 0) : sD * (tiltsDown[t] ?? 0);
      const floorT = yFloor[t] ?? 0;
      if (cT > floorT) total += (cT - floorT) * (dfLiq[t] ?? 0);
    }
    return total;
  };

  const estRatio = Math.max(
    1,
    drawdownNet / Math.max(ctx.dfSum * ctx.params.targetAnnualSpending, 1) + 1
  );
  let lo = 0;
  let hi = Math.max(2, estRatio ** (1 / invGUp));
  while (pvNeeded(hi) < drawdownNet && hi < MAX_BISECT_HI) hi *= 2;
  for (let i = 0; i < BISECT_ITERS; i++) {
    const mid = 0.5 * (lo + hi);
    if (pvNeeded(mid) < drawdownNet) lo = mid;
    else hi = mid;
  }

  const m0 = 0.5 * (lo + hi);
  const sU = m0 > EULER_ZERO_EPS ? m0 ** invGUp : 0;
  const sD = m0 > EULER_ZERO_EPS ? m0 ** invGDown : 0;
  const cons = yFloor.map((f, t) =>
    Math.max(f, m0 * (sTilt[t] ?? 0) >= 1 ? sU * (tiltsUp[t] ?? 0) : sD * (tiltsDown[t] ?? 0))
  );

  const balGross = new Array<number>(n).fill(0);
  let bNextNet = 0;
  for (let t = n - 1; t >= 0; t--) {
    bNextNet = Math.max(0, ((cons[t] ?? 0) - (yFloor[t] ?? 0)) * discHalf + bNextNet / discLiq);
    balGross[t] = bNextNet / wNet;
  }
  const depIdx = balGross.findIndex((b) => b <= 1);
  return { cons, bal: balGross, depletionOffset: depIdx >= 0 ? depIdx : null };
}

function evaluateAllocation(
  ctx: LifecycleContext,
  alpha: number,
  reserveShare: number,
  wealthOverride?: number
): PathResult {
  const w = wealthOverride ?? ctx.params.wealth;
  const spiaFlowsNet = ctx.unitSpiaNet.map((v) => alpha * w * v);
  const reserveW = reserveShare * w;
  const drawdownW = Math.max(0, (1 - alpha - reserveShare) * w);
  const resIncNet = ctx.tax.reserveRealReturn * reserveW * ctx.tax.withdrawalNetFactor;
  const yFloor = spiaFlowsNet.map((flow, t) => (ctx.ssFlows[t] ?? 0) + flow + resIncNet);

  const { cons, bal: bDraw, depletionOffset } = solveYaariDrawdown(ctx, drawdownW, yFloor);
  const guarPvs = remainingGuaranteePvs(
    ctx.params.periodCertainYears,
    ctx.params.realRate,
    spiaFlowsNet
  );

  let utility = 0;
  let expBequest = 0;
  if (alpha > 0 && ctx.unitSpiaInflRegimesNet.length > 0) {
    ctx.unitSpiaInflRegimesNet.forEach((regimeUnit, idx) => {
      const weight = INFL_WEIGHTS[idx] ?? 0;
      const regSpia = regimeUnit.map((v) => alpha * w * v);
      const regCons = cons.map((ct, t) =>
        Math.max(
          SUBSISTENCE_MIN,
          SUBSISTENCE_SS_SHARE * (ctx.ssFlows[t] ?? 0),
          ct + ((regSpia[t] ?? 0) - (spiaFlowsNet[t] ?? 0))
        )
      );
      const scored = scoreLifecyclePath(ctx, regCons, bDraw, reserveW, guarPvs, regSpia);
      utility += weight * scored.utility;
      expBequest += weight * scored.expBequest;
    });
  } else {
    const scored = scoreLifecyclePath(ctx, cons, bDraw, reserveW, guarPvs, spiaFlowsNet);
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
  const targetRes = hasLtc ? ctx.params.ltcShockCost / ctx.tax.withdrawalNetFactor / w : 0;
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
  const ctx = buildLifecycleContext(params, pricing, anchors, true);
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
    const liqBoundary = Math.max(
      0,
      1 - params.ltcShockCost / ctx.tax.withdrawalNetFactor / params.wealth
    );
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
  const guar85 =
    (ctx.ssFlows[idx85] ?? 0) + bestAlpha * params.wealth * (ctx.unitSpiaNet[idx85] ?? 0);
  const initSpiaNet = bestAlpha * params.wealth * (ctx.unitSpiaNet[0] ?? 0);

  return {
    optimal: {
      optimalAnnuityShare: bestAlpha,
      optimalReserveShare: bestReserve,
      optimalDrawdownShare: Math.max(0, 1 - bestAlpha - bestReserve),
      baseReserveShare: baseCand.reserveShare,
      liquidEquityWeight: ctx.tax.liquidEquityWeight,
      liquidCeRealReturn: ctx.tax.liquidCeRealReturn,
      upfrontTaxCostDollars: ctx.tax.upfrontTaxRate * bestAlpha * params.wealth,
      initialAfterTaxSpiaIncome: initSpiaNet,
      initialAfterTaxGuaranteedIncome: (ctx.ssFlows[0] ?? 0) + initSpiaNet,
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
