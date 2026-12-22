import { survivalCurve } from "./mortality";
import {
  buildInflRegimeSpiaPaths,
  HALF_YEAR,
  realPayoutPathPerDollar,
  ssFlowSchedule,
} from "./pricing";
import { buildPortfolioTaxContext, paramsToBalances, totalWealth } from "./tax";
import type {
  AnnuityFundingSplit,
  LiquidBucketProfile,
  MortalityAnchors,
  SpiaParams,
  SpiaPricing,
} from "./types";
import {
  buildEulerVectors,
  EULER_ZERO_EPS,
  type EulerVectors,
  type LifecycleContext,
  SHORTFALL_GAMMA_MULT,
  SURPLUS_GAMMA_MULT,
} from "./utility";

const MIN_EULER_GAMMA = 0.5;
const BEQ_FLOOR_MIN = 15_000;
const BEQ_FLOOR_SHARE = 0.35;
const LTC_SHOCK_MIN_AGE = 82;
const LTC_SHOCK_OFFSET = 17;
const LTC_SHOCK_MAX_AGE = 92;
const BISECT_ITERS = 24;
const ZERO_WEALTH_EPS = 1e-6;
const RETURN_EQ_EPS = 1e-12;
const MAX_BISECT_HI = 1e12;

export function buildLifecycleContext(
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
  const balances = paramsToBalances(params);
  const portfolioTax = buildPortfolioTaxContext(
    balances,
    params.marginalTaxRate,
    params.embeddedGainShare,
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
  const inflGross = buildInflRegimeSpiaPaths(params, pricing.marketPayoutRate, n);
  const discReal = 1 + params.realRate;
  const beta = 1 / discReal;
  const effG = Math.max(params.riskAversion, MIN_EULER_GAMMA);
  const invUp = 1 / (effG * SURPLUS_GAMMA_MULT);
  const invDown = 1 / (effG * SHORTFALL_GAMMA_MULT);
  const sEff = curve.midYearSurvival.map((s) => Math.max(s, 0));
  const baseEuler = buildEulerVectors(
    sEff,
    params.realRate,
    portfolioTax.baseLiquid.liquidCeRealReturn,
    params.targetAnnualSpending,
    invUp,
    invDown
  );
  const ssFlows = ssFlowSchedule(params.purchaseAge, params.ssStartAge, params.ssAnnualReal, n);
  const shockAge = Math.min(
    Math.max(LTC_SHOCK_MIN_AGE, params.purchaseAge + LTC_SHOCK_OFFSET),
    LTC_SHOCK_MAX_AGE
  );
  const target = params.targetAnnualSpending;

  return {
    params,
    totalWealth: totalWealth(params),
    pricing,
    curve,
    portfolioTax,
    ssFlows,
    discFactors: Array.from({ length: n }, (_, t) => discReal ** -(t + HALF_YEAR)),
    betaPows: Array.from({ length: n }, (_, t) => beta ** t),
    sEff,
    invGUp: invUp,
    invGDown: invDown,
    baseEuler,
    unitSpia,
    unitSpiaInflRegimes: inflGross,
    bequestRef: Math.max(BEQ_FLOOR_MIN, BEQ_FLOOR_SHARE * target),
    shockIdx: Math.max(0, Math.min(n - 1, shockAge - params.purchaseAge)),
  };
}

export function spiaNetFlowsForSplit(
  ctx: LifecycleContext,
  split: AnnuityFundingSplit,
  unitPath: readonly number[]
): number[] {
  const ptax = ctx.portfolioTax;
  const out = new Array<number>(unitPath.length);
  for (let t = 0; t < unitPath.length; t++) {
    out[t] =
      (split.traditional * (ptax.tradSpiaNetFactors[t] ?? 0) +
        split.taxable * (ptax.taxableSpiaNetFactors[t] ?? 0) +
        split.roth * (ptax.rothSpiaNetFactors[t] ?? 0)) *
      (unitPath[t] ?? 0);
  }
  return out;
}

export function eulerForLiquid(ctx: LifecycleContext, liq: LiquidBucketProfile): EulerVectors {
  if (
    Math.abs(liq.liquidCeRealReturn - ctx.portfolioTax.baseLiquid.liquidCeRealReturn) <
    RETURN_EQ_EPS
  ) {
    return ctx.baseEuler;
  }
  return buildEulerVectors(
    ctx.sEff,
    ctx.params.realRate,
    liq.liquidCeRealReturn,
    ctx.params.targetAnnualSpending,
    ctx.invGUp,
    ctx.invGDown
  );
}

export function solveYaariDrawdown(
  ctx: LifecycleContext,
  drawdownWealthGross: number,
  yFloor: readonly number[],
  liq: LiquidBucketProfile,
  euler: EulerVectors
): { cons: number[]; bal: number[]; depletionOffset: number | null } {
  const n = yFloor.length;
  const wNet = liq.withdrawalNetFactor;
  const drawdownNet = drawdownWealthGross * wNet;
  if (drawdownNet <= ZERO_WEALTH_EPS) {
    return { cons: [...yFloor], bal: new Array<number>(n).fill(0), depletionOffset: null };
  }

  const { discLiq, liqDiscFactors: dfLiq, sTilt, tiltsUp, tiltsDown } = euler;
  const { invGUp, invGDown } = ctx;
  const discHalf = discLiq ** -HALF_YEAR;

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
    drawdownNet / Math.max(euler.dfSum * ctx.params.targetAnnualSpending, 1) + 1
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
