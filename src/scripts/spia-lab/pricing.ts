import { DEFAULT_MORTALITY_ANCHORS, survivalCurve, survivalProbAtAge } from "./mortality";
import { buildPortfolioTaxContext, paramsToBalances, totalWealth } from "./tax";
import type {
  AccountType,
  ColaMode,
  MortalityAnchors,
  SpiaParams,
  SpiaPricing,
  SurvivalCurve,
} from "./types";

export const HALF_YEAR = 0.5;
const FIXED_COLA_3PCT = 0.03;
const UNIT_PREMIUM = 100_000;

export function ssFlowSchedule(
  purchaseAge: number,
  ssStartAge: number,
  ssAnnualReal: number,
  nYears: number
): number[] {
  const out: number[] = [];
  for (let t = 0; t < nYears; t++) {
    out.push(purchaseAge + t >= ssStartAge ? ssAnnualReal : 0);
  }
  return out;
}

function effectiveColaRate(colaMode: ColaMode, inflationRate: number): number {
  if (colaMode === "real_cpi") return inflationRate;
  if (colaMode === "fixed_3pct") return FIXED_COLA_3PCT;
  return 0;
}

export function realPayoutPathPerDollar(
  nYears: number,
  marketPayoutRate: number,
  colaMode: ColaMode,
  inflationRate: number
): number[] {
  const cola = effectiveColaRate(colaMode, inflationRate);
  const realGrowth = (1 + cola) / (1 + inflationRate);
  const out: number[] = [];
  for (let t = 0; t < nYears; t++) {
    out.push(marketPayoutRate * realGrowth ** t);
  }
  return out;
}

export function buildInflRegimeSpiaPaths(params: SpiaParams, rate: number, n: number): number[][] {
  if (params.colaMode === "real_cpi" || params.inflationRate <= 0) return [];
  const cola = effectiveColaRate(params.colaMode, params.inflationRate);
  const sigma = 0.025 * Math.min(1.5, params.inflationRate / 0.0225);
  const states = [
    Math.max(0, params.inflationRate - sigma),
    params.inflationRate,
    params.inflationRate + sigma,
  ];
  return states.map((piR) => {
    const ratio = (1 + cola) / (1 + piR);
    return Array.from({ length: n }, (_, t) => rate * ratio ** t);
  });
}

export function remainingGuaranteePvs(
  periodCertainYears: number,
  realRate: number,
  spiaFlows: readonly number[]
): number[] {
  const n = spiaFlows.length;
  const out = new Array<number>(n).fill(0);
  if (periodCertainYears <= 0) return out;
  const disc = 1 + realRate;
  const limit = Math.min(periodCertainYears, n);
  for (let t = 0; t < limit; t++) {
    let pv = 0;
    for (let k = t + 1; k < limit; k++) pv += (spiaFlows[k] ?? 0) * disc ** -(k - t + HALF_YEAR);
    out[t] = pv;
  }
  return out;
}

function annuityPvFactor(
  curve: SurvivalCurve,
  realRate: number,
  inflationRate: number,
  colaMode: ColaMode,
  periodCertainYears = 0
): number {
  const cola = effectiveColaRate(colaMode, inflationRate);
  const realGrowth = (1 + cola) / (1 + inflationRate);
  const discBase = 1 + realRate;
  let total = 0;
  for (let t = 0; t < curve.midYearSurvival.length; t++) {
    const sMid = curve.midYearSurvival[t] ?? 0;
    const payProb = t < periodCertainYears ? 1 : sMid;
    total += payProb * realGrowth ** t * discBase ** -(t + HALF_YEAR);
  }
  return total;
}

export function tipsLadderPvFactor(years: number, realRate: number): number {
  const n = Math.max(1, years);
  const discBase = 1 + realRate;
  let total = 0;
  for (let t = 0; t < n; t++) {
    total += discBase ** -(t + HALF_YEAR);
  }
  return total;
}

function breakevenAge(
  params: SpiaParams,
  marketPayoutRate: number,
  discounted: boolean,
  maxYears: number
): number {
  const cola = effectiveColaRate(params.colaMode, params.inflationRate);
  const realGrowth = (1 + cola) / (1 + params.inflationRate);
  const discBase = 1 + params.realRate;
  let cumulative = 0;
  for (let t = 0; t < maxYears; t++) {
    let flow = marketPayoutRate * realGrowth ** t;
    if (discounted) flow *= discBase ** -(t + HALF_YEAR);
    const nextCum = cumulative + flow;
    if (nextCum >= 1) {
      const frac = flow > 0 ? (1 - cumulative) / flow : 0;
      return params.purchaseAge + t + frac;
    }
    cumulative = nextCum;
  }
  return params.purchaseAge + maxYears;
}

function afterTaxBreakevenPvAge(
  params: SpiaParams,
  primaryAccount: AccountType,
  unitSpia: readonly number[],
  netFactors: readonly number[]
): number | null {
  const netOutlay =
    primaryAccount === "traditional_ira" ? Math.max(1 - params.marginalTaxRate, 1e-9) : 1;
  const discBase = 1 + params.realRate;
  let cumulative = 0;
  for (let t = 0; t < unitSpia.length; t++) {
    const flow = (unitSpia[t] ?? 0) * (netFactors[t] ?? 1) * discBase ** -(t + HALF_YEAR);
    const nextCum = cumulative + flow;
    if (nextCum >= netOutlay) {
      const frac = flow > 0 ? (netOutlay - cumulative) / flow : 0;
      return params.purchaseAge + t + frac;
    }
    cumulative = nextCum;
  }
  return null;
}

function computePrimaryAfterTaxSummary(
  params: SpiaParams,
  curvePop: SurvivalCurve,
  curveBuyer: SurvivalCurve,
  curveAnn: SurvivalCurve,
  marketRate: number
) {
  const nYears = curveBuyer.midYearSurvival.length;
  const unitSpia = realPayoutPathPerDollar(
    nYears,
    marketRate,
    params.colaMode,
    params.inflationRate
  );
  const taxCtx = buildPortfolioTaxContext(
    paramsToBalances(params),
    params.marginalTaxRate,
    params.embeddedGainShare,
    {
      realRate: params.realRate,
      riskAversion: params.riskAversion,
      marketPayoutRate: marketRate,
      lifeExpectancyAnnuitant: curveAnn.lifeExpectancy,
      periodCertainYears: params.periodCertainYears,
      curveBuyer,
      unitSpia,
    }
  );

  const primary = taxCtx.primaryAccountType;
  const isTaxPrimary = primary === "taxable";
  const primaryFactors =
    primary === "traditional_ira"
      ? taxCtx.tradSpiaNetFactors
      : isTaxPrimary
        ? taxCtx.taxableSpiaNetFactors
        : taxCtx.rothSpiaNetFactors;
  const afterTaxMwrBuyer =
    primary === "traditional_ira"
      ? taxCtx.mwrAfterTaxTrad
      : isTaxPrimary
        ? taxCtx.mwrAfterTaxTaxable
        : taxCtx.mwrAfterTaxRoth;

  const discReal = 1 + params.realRate;
  let pvAfterTaxPop = 0;
  for (let t = 0; t < nYears; t++) {
    const payProb = t < params.periodCertainYears ? 1 : (curvePop.midYearSurvival[t] ?? 0);
    pvAfterTaxPop +=
      payProb * (unitSpia[t] ?? 0) * (primaryFactors[t] ?? 1) * discReal ** -(t + HALF_YEAR);
  }
  const afterTaxMwrGeneralPop =
    primary === "traditional_ira"
      ? pvAfterTaxPop / Math.max(1 - params.marginalTaxRate, 1e-9)
      : pvAfterTaxPop;

  return {
    afterTaxMwrBuyer,
    afterTaxMwrGeneralPop,
    afterTaxBreakevenPvAge: afterTaxBreakevenPvAge(params, primary, unitSpia, primaryFactors),
    exclusionRatio: isTaxPrimary ? taxCtx.exclusionRatio : 0,
    basisRecoveryYears: isTaxPrimary ? taxCtx.basisRecoveryYears : 0,
    upfrontTaxRate: isTaxPrimary ? taxCtx.taxableUpfrontRate : 0,
    taxableUpfrontRate: taxCtx.taxableUpfrontRate,
    ltcgRate: taxCtx.ltcgRate,
    taxSummaryNote: taxCtx.taxSummaryNote,
  };
}

export function priceSpia(
  params: SpiaParams,
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS
): SpiaPricing {
  const curvePop = survivalCurve(params.purchaseAge, params.sex, "general_pop", 1, anchors);
  const curveAnn = survivalCurve(params.purchaseAge, params.sex, "annuitant", 1, anchors);
  const curveBuyer = survivalCurve(
    params.purchaseAge,
    params.sex,
    "general_pop",
    params.healthMultiplier,
    anchors
  );

  const pvPop = annuityPvFactor(
    curvePop,
    params.realRate,
    params.inflationRate,
    params.colaMode,
    params.periodCertainYears
  );
  const pvAnn = annuityPvFactor(
    curveAnn,
    params.realRate,
    params.inflationRate,
    params.colaMode,
    params.periodCertainYears
  );
  const pvBuyer = annuityPvFactor(
    curveBuyer,
    params.realRate,
    params.inflationRate,
    params.colaMode,
    params.periodCertainYears
  );

  const fairPop = 1 / pvPop;
  const fairAnn = 1 / pvAnn;
  const marketRate = (1 - params.insurerLoad) * fairAnn;
  const tipsYears = Math.max(1, params.planningAge - params.purchaseAge);
  const tipsRate = 1 / tipsLadderPvFactor(tipsYears, params.realRate);
  const creditBoost = marketRate - tipsRate;
  const wealth = totalWealth(params);

  const mwrFair = 1;
  const mwrAnn = 1 - params.insurerLoad;
  const mwrPop = marketRate * pvPop;
  const mwrBuyer = marketRate * pvBuyer;
  const nYears = curveBuyer.midYearSurvival.length;
  const taxSummary = computePrimaryAfterTaxSummary(
    params,
    curvePop,
    curveBuyer,
    curveAnn,
    marketRate
  );

  const beReal = breakevenAge(params, marketRate, false, nYears);
  const bePv = breakevenAge(params, marketRate, true, nYears);
  const beFloor = Math.floor(bePv);
  const beFrac = bePv - beFloor;
  const probBeat =
    (1 - beFrac) * survivalProbAtAge(curveBuyer, beFloor) +
    beFrac * survivalProbAtAge(curveBuyer, beFloor + 1);

  return {
    fairPayoutRateGeneralPop: fairPop,
    fairPayoutRateAnnuitant: fairAnn,
    marketPayoutRate: marketRate,
    annualInitialIncomePer100k: marketRate * UNIT_PREMIUM,
    tipsLadderPayoutRate: tipsRate,
    mortalityCreditRateBoost: creditBoost,
    mortalityCreditAnnualDollars: creditBoost * wealth,
    mwrActuariallyFair: mwrFair,
    mwrAnnuitant: mwrAnn,
    mwrGeneralPop: mwrPop,
    mwrBuyer,
    loadWedge: mwrAnn - mwrFair,
    adverseSelectionWedge: mwrPop - mwrAnn,
    healthSelectionEdge: mwrBuyer - mwrPop,
    breakevenRealAge: beReal,
    breakevenPvAge: bePv,
    probBeatBreakevenPv: probBeat,
    lifeExpectancyBuyer: curveBuyer.lifeExpectancy,
    lifeExpectancyGeneralPop: curvePop.lifeExpectancy,
    lifeExpectancyAnnuitant: curveAnn.lifeExpectancy,
    probSurvive85: curveBuyer.probSurvive85,
    probSurvive90: curveBuyer.probSurvive90,
    probSurvive95: curveBuyer.probSurvive95,
    ...taxSummary,
  };
}
