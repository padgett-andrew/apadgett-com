import {
  buildLifecycleContext,
  eulerForLiquid,
  solveYaariDrawdown,
  spiaNetFlowsForSplit,
} from "./drawdown";
import { remainingGuaranteePvs } from "./pricing";
import { buildFundingSplit, liquidProfileForBalances, totalWealth } from "./tax";
import type {
  AnnuityFundingSplit,
  LiquidBucketProfile,
  MortalityAnchors,
  OptimalResult,
  SpiaParams,
  SpiaPricing,
} from "./types";
import {
  type EulerVectors,
  type LifecycleContext,
  type PathResult,
  SUBSISTENCE_MIN,
  SUBSISTENCE_SS_SHARE,
  scoreLifecyclePath,
} from "./utility";

const INFL_WEIGHTS: readonly number[] = [0.25, 0.5, 0.25];
const ALPHA_COARSE_STEPS = 20;
const ALPHA_FINE_STEPS = 10;
const RESERVE_GRID_STEPS = 5;
const AEW_BISECT_ITERS = 16;
const AEW_MAX_FACTOR = 3.5;
const AEW_UPPER_CAP = 10;
const AEW_LOWER_FLOOR = 0.005;
const ZERO_WEALTH_EPS = 1e-6;
const UTILITY_TOL = 1e-11;
const RETURN_EQ_EPS = 1e-12;
const AGE_85 = 85;
const MIN_RECOMMENDED_AEW = 1.004;
const MIN_RECOMMENDED_SHARE = 0.045;

function evaluateAllocation(
  ctx: LifecycleContext,
  alpha: number,
  reserveShare: number,
  wealthOverride?: number
): PathResult {
  const w = wealthOverride ?? ctx.totalWealth;
  const n = ctx.unitSpia.length;
  let split: AnnuityFundingSplit;
  let spiaFlowsNet: number[];
  let liq: LiquidBucketProfile;
  let euler: EulerVectors;

  if (alpha <= ZERO_WEALTH_EPS) {
    split = buildFundingSplit(ctx.portfolioTax, 0);
    spiaFlowsNet = new Array<number>(n).fill(0);
    liq = ctx.portfolioTax.baseLiquid;
    euler = ctx.baseEuler;
  } else {
    const rawSplit = buildFundingSplit(ctx.portfolioTax, alpha * ctx.totalWealth);
    const scale = w / Math.max(ctx.totalWealth, ZERO_WEALTH_EPS);
    split =
      Math.abs(scale - 1) > RETURN_EQ_EPS
        ? {
            traditional: rawSplit.traditional * scale,
            taxable: rawSplit.taxable * scale,
            roth: rawSplit.roth * scale,
            liquidTraditional: rawSplit.liquidTraditional * scale,
            liquidTaxable: rawSplit.liquidTaxable * scale,
            liquidRoth: rawSplit.liquidRoth * scale,
            upfrontTaxDollars: rawSplit.upfrontTaxDollars * scale,
            effectiveAfterTaxMwr: rawSplit.effectiveAfterTaxMwr,
          }
        : rawSplit;
    spiaFlowsNet = spiaNetFlowsForSplit(ctx, split, ctx.unitSpia);
    liq = liquidProfileForBalances(ctx.portfolioTax, {
      traditional: split.liquidTraditional,
      taxable: split.liquidTaxable,
      roth: split.liquidRoth,
    });
    euler = eulerForLiquid(ctx, liq);
  }

  const reserveW = reserveShare * w;
  const drawdownW = Math.max(0, (1 - alpha - reserveShare) * w);
  const resIncNet = liq.reserveRealReturn * reserveW * liq.withdrawalNetFactor;
  const yFloor = spiaFlowsNet.map((flow, t) => (ctx.ssFlows[t] ?? 0) + flow + resIncNet);

  const {
    cons,
    bal: bDraw,
    depletionOffset,
  } = solveYaariDrawdown(ctx, drawdownW, yFloor, liq, euler);
  const guarPvs = remainingGuaranteePvs(
    ctx.params.periodCertainYears,
    ctx.params.realRate,
    spiaFlowsNet
  );

  let utility = 0;
  let expBequest = 0;
  if (alpha > ZERO_WEALTH_EPS && ctx.unitSpiaInflRegimes.length > 0) {
    ctx.unitSpiaInflRegimes.forEach((regimeUnit, idx) => {
      const weight = INFL_WEIGHTS[idx] ?? 0;
      const regSpia = spiaNetFlowsForSplit(ctx, split, regimeUnit);
      const regCons = cons.map((ct, t) =>
        Math.max(
          SUBSISTENCE_MIN,
          SUBSISTENCE_SS_SHARE * (ctx.ssFlows[t] ?? 0),
          ct + ((regSpia[t] ?? 0) - (spiaFlowsNet[t] ?? 0))
        )
      );
      const scored = scoreLifecyclePath(ctx, {
        cons: regCons,
        bDrawGross: bDraw,
        reserveWealthGross: reserveW,
        guarPvs,
        liquidProfile: liq,
        spiaFlowsNet: regSpia,
      });
      utility += weight * scored.utility;
      expBequest += weight * scored.expBequest;
    });
  } else {
    const scored = scoreLifecyclePath(ctx, {
      cons,
      bDrawGross: bDraw,
      reserveWealthGross: reserveW,
      guarPvs,
      liquidProfile: liq,
      spiaFlowsNet,
    });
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
  const w = wealthOverride ?? ctx.totalWealth;
  const maxRes = Math.max(0, 1 - alpha);
  let bestR = 0;
  let bestRes = evaluateAllocation(ctx, alpha, 0, w);
  const hasLtc = ctx.params.ltcShockProb > 0 && ctx.params.ltcShockCost > 0;
  if (maxRes <= ZERO_WEALTH_EPS || (ctx.params.bequestStrength <= 0 && !hasLtc)) {
    return { reserveShare: bestR, path: bestRes };
  }

  let wNet = ctx.portfolioTax.baseLiquid.withdrawalNetFactor;
  if (alpha > ZERO_WEALTH_EPS) {
    const split = buildFundingSplit(ctx.portfolioTax, alpha * ctx.totalWealth);
    wNet = liquidProfileForBalances(ctx.portfolioTax, {
      traditional: split.liquidTraditional,
      taxable: split.liquidTaxable,
      roth: split.liquidRoth,
    }).withdrawalNetFactor;
  }
  const candidates = Array.from(
    { length: RESERVE_GRID_STEPS },
    (_, i) => maxRes * ((i + 1) / RESERVE_GRID_STEPS)
  );
  const targetRes = hasLtc ? ctx.params.ltcShockCost / wNet / w : 0;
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
    bestReserveForAlpha(ctx, 0, scale * ctx.totalWealth).path.utility;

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

interface StageState {
  alpha: number;
  reserve: number;
  path: PathResult;
}

function optimizeStage(
  ctx: LifecycleContext,
  loA: number,
  hiA: number,
  incumbent: StageState
): StageState {
  const span = hiA - loA;
  if (span <= ZERO_WEALTH_EPS) return incumbent;
  let best = incumbent;
  const candidates: number[] = [];
  for (let i = 1; i <= ALPHA_COARSE_STEPS; i++) {
    candidates.push(loA + span * (i / ALPHA_COARSE_STEPS));
  }
  const p = ctx.params;
  if (p.ltcShockProb > 0 && p.ltcShockCost > 0) {
    const wNet = ctx.portfolioTax.baseLiquid.withdrawalNetFactor;
    const liqBoundary = Math.max(0, 1 - p.ltcShockCost / wNet / ctx.totalWealth);
    if (liqBoundary > loA && liqBoundary < hiA) candidates.push(liqBoundary);
  }
  for (const alpha of candidates) {
    const cand = bestReserveForAlpha(ctx, alpha);
    if (cand.path.utility > best.path.utility) {
      best = { alpha, reserve: cand.reserveShare, path: cand.path };
    }
  }
  if (best.alpha > loA) {
    const halfWin = 0.05 * span;
    const fLo = Math.max(loA, best.alpha - halfWin);
    const fHi = Math.min(hiA, best.alpha + halfWin);
    for (let step = 0; step <= ALPHA_FINE_STEPS; step++) {
      const alpha = fLo + (fHi - fLo) * (step / ALPHA_FINE_STEPS);
      const cand = bestReserveForAlpha(ctx, alpha);
      if (cand.path.utility > best.path.utility) {
        best = { alpha, reserve: cand.reserveShare, path: cand.path };
      }
    }
  }
  return best;
}

function runSequentialOptimization(ctx: LifecycleContext): {
  best: StageState;
  baseReserve: number;
  basePath: PathResult;
} {
  const baseCand = bestReserveForAlpha(ctx, 0);
  let best: StageState = { alpha: 0, reserve: baseCand.reserveShare, path: baseCand.path };
  const w = ctx.totalWealth;
  if (w <= ZERO_WEALTH_EPS)
    return { best, baseReserve: baseCand.reserveShare, basePath: baseCand.path };

  const trEnd = ctx.params.traditionalBalance / w;
  const txEnd = (ctx.params.traditionalBalance + ctx.params.taxableBalance) / w;

  if (trEnd > ZERO_WEALTH_EPS) {
    best = optimizeStage(ctx, 0, trEnd, best);
  }
  if (Math.abs(best.alpha - trEnd) <= ZERO_WEALTH_EPS && txEnd - trEnd > ZERO_WEALTH_EPS) {
    best = optimizeStage(ctx, trEnd, txEnd, best);
  }
  if (Math.abs(best.alpha - txEnd) <= ZERO_WEALTH_EPS && 1 - txEnd > ZERO_WEALTH_EPS) {
    best = optimizeStage(ctx, txEnd, 1, best);
  }
  return { best, baseReserve: baseCand.reserveShare, basePath: baseCand.path };
}

/** Ultra-fast exact recommended annuity dollars for NYT inline sensitivity sparklines (skips AEW bisection). */
export function quickRecommendedAnnuityDollars(
  params: SpiaParams,
  pricing: SpiaPricing,
  anchors: MortalityAnchors
): number {
  const w = totalWealth(params);
  if (w < 10_000) return 0;
  const ctx = buildLifecycleContext(params, pricing, anchors, true);
  const { best } = runSequentialOptimization(ctx);
  if (best.alpha < MIN_RECOMMENDED_SHARE) return 0;
  const thresholdU = bestReserveForAlpha(ctx, 0, MIN_RECOMMENDED_AEW * w).path.utility;
  return best.path.utility >= thresholdU ? best.alpha * w : 0;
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
  const { best, baseReserve, basePath } = runSequentialOptimization(ctx);
  const w = ctx.totalWealth;
  const fullPath = computeFullAew ? evaluateAllocation(ctx, 1, 0) : best.path;
  const aewOpt = computeAew ? Math.max(1, solveAew(ctx, best.path.utility, basePath.utility)) : 1;
  const aewFull =
    computeAew && computeFullAew ? solveAew(ctx, fullPath.utility, basePath.utility) : aewOpt;
  const split = buildFundingSplit(ctx.portfolioTax, best.alpha * w);
  const spiaFlows = spiaNetFlowsForSplit(ctx, split, ctx.unitSpia);
  const optLiq = liquidProfileForBalances(ctx.portfolioTax, {
    traditional: split.liquidTraditional,
    taxable: split.liquidTaxable,
    roth: split.liquidRoth,
  });
  const idx85 = Math.max(
    0,
    Math.min(best.path.consumption.length - 1, AGE_85 - params.purchaseAge)
  );
  const guar85 = (ctx.ssFlows[idx85] ?? 0) + (spiaFlows[idx85] ?? 0);
  const initSpiaNet = spiaFlows[0] ?? 0;

  return {
    optimal: {
      optimalAnnuityShare: best.alpha,
      optimalReserveShare: best.reserve,
      optimalDrawdownShare: Math.max(0, 1 - best.alpha - best.reserve),
      baseReserveShare: baseReserve,
      annuityTraditionalDollars: split.traditional,
      annuityTaxableDollars: split.taxable,
      annuityRothDollars: split.roth,
      liquidTraditionalDollars: split.liquidTraditional,
      liquidTaxableDollars: split.liquidTaxable,
      liquidRothDollars: split.liquidRoth,
      effectiveAfterTaxMwr: split.effectiveAfterTaxMwr,
      liquidEquityWeight: ctx.portfolioTax.liquidEquityWeight,
      liquidCeRealReturn: optLiq.liquidCeRealReturn,
      upfrontTaxCostDollars: split.upfrontTaxDollars,
      initialAfterTaxSpiaIncome: initSpiaNet,
      initialAfterTaxGuaranteedIncome: (ctx.ssFlows[0] ?? 0) + initSpiaNet,
      aewOptimal: aewOpt,
      aewFullSpia: aewFull,
      welfareGainDollars: (aewOpt - 1) * w,
      guaranteedFloorShareAt85: Math.min(
        1,
        guar85 / Math.max(best.path.consumption[idx85] ?? 1, 1)
      ),
    },
    optPath: best.path,
    fullPath,
    basePath,
    ctx,
  };
}
