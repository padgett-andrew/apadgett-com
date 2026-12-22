import { DEFAULT_MORTALITY_ANCHORS, survivalCurve } from "./mortality";
import { HALF_YEAR, tipsLadderPvFactor } from "./pricing";
import { totalWealth } from "./tax";
import type { EarlyRetirementBridge, MortalityAnchors, SpiaParams } from "./types";

const CORP_BRIDGE_SPREAD = 0.0075;
export const BRIDGE_GROWTH_PREMIUM = 0.036;
export const BRIDGE_GROWTH_VOL = 0.128;
const BPS_PER_UNIT = 10_000;

export function evaluateEarlyRetirementBridge(
  params: SpiaParams,
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS
): EarlyRetirementBridge | null {
  const wealth = totalWealth(params);
  if (params.purchaseAge >= params.ssStartAge || params.ssAnnualReal <= 0 || wealth <= 0) {
    return null;
  }

  const bridgeYears = params.ssStartAge - params.purchaseAge;
  const bridgeAnnualReal = Math.min(params.targetAnnualSpending, params.ssAnnualReal);

  const tipsPv = tipsLadderPvFactor(bridgeYears, params.realRate);
  const tipsPayoutRate = 1 / tipsPv;
  const tipsCost = bridgeAnnualReal * tipsPv;

  const corpPv = tipsLadderPvFactor(bridgeYears, params.realRate + CORP_BRIDGE_SPREAD);
  const periodCertainRate = (1 - params.insurerLoad) / corpPv;
  const periodCertainCost = bridgeAnnualReal / periodCertainRate;

  const curveAnn = survivalCurve(params.purchaseAge, params.sex, "annuitant", 1, anchors);
  const discBase = 1 + params.realRate;
  let tempLifePv = 0;
  for (let t = 0; t < bridgeYears; t++) {
    tempLifePv += (curveAnn.midYearSurvival[t] ?? 0) * discBase ** -(t + HALF_YEAR);
  }
  const tempLifeGrossRate = 1 / tempLifePv;
  const tempLifeNetRate = (1 - params.insurerLoad) * tempLifeGrossRate;
  const tempLifeMortBps = (tempLifeGrossRate - tipsPayoutRate) * BPS_PER_UNIT;
  const tempLifeCumMort = 1 - (curveAnn.survival[bridgeYears] ?? 0);

  const remainingWealth = Math.max(0, wealth - tipsCost);
  const bridgeShare = Math.min(1, tipsCost / wealth);

  return {
    purchaseAge: params.purchaseAge,
    ssStartAge: params.ssStartAge,
    bridgeYears,
    bridgeAnnualReal,
    tipsBridgeCost: tipsCost,
    tipsBridgePayoutRate: tipsPayoutRate,
    periodCertainSpiaCost: periodCertainCost,
    periodCertainPayoutRate: periodCertainRate,
    periodCertainCostDiff: periodCertainCost - tipsCost,
    periodCertainMortalityCreditBps: 0,
    tempLifeGrossPayoutRate: tempLifeGrossRate,
    tempLifeNetPayoutRate: tempLifeNetRate,
    tempLifeMortalityCreditBps: tempLifeMortBps,
    tempLifeCumMortalityProb: tempLifeCumMort,
    remainingInvestableWealth: remainingWealth,
    bridgeShareOfWealth: bridgeShare,
  };
}
