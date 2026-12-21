import type {
  EarlyRetirementBridge,
  HealthSweepPoint,
  SpiaEvaluation,
  SpiaParams,
  StrategyId,
  StrategySummary,
  TrajectoryPoint,
} from "./types";
import { RISK_NEUTRAL_EPS } from "./utility";

export const DEFAULT_SPIA_PRESET_ID = "healthy_retiree_65";

const PRESET_DISPLAY_NAMES: Record<string, string> = {
  healthy_retiree_65: "Healthy 65-year-old",
  early_retiree_50: "Early retiree (age 50)",
  social_security_bridge: "Delay Social Security first",
  adverse_selection_avg: "Average health",
  high_longevity_female: "Long-lived woman",
  inflation_shock: "High-inflation fixed check",
  bequest_and_liquidity: "Heirs & high care risk",
};

export function formatSpiaPresetName(id: string, fallback: string): string {
  return PRESET_DISPLAY_NAMES[id] ?? fallback;
}

export function formatDollars(amount: number): string {
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

export function formatCompactDollars(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  if (abs >= 100_000) return `${sign}$${Math.round(abs / 1_000)}k`;
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
}

export function formatSignedPct(fraction: number, decimals = 1): string {
  const pct = fraction * 100;
  if (Math.abs(pct) < 0.05) return "0.0%";
  const sign = pct > 0 ? "+" : "−";
  return `${sign}${Math.abs(pct).toFixed(decimals)}%`;
}

export function formatValuePerDollar(mwr: number): string {
  return `$${mwr.toFixed(2)}`;
}

export function formatSpendingSummary(spending: number, wealth: number): string {
  const ratePct = wealth > 0 ? (spending / wealth) * 100 : 0;
  return `${formatDollars(spending)}/yr · ${ratePct.toFixed(1)}% of net worth`;
}

export function formatHealthSummary(
  purchaseAge: number,
  lifeExpBuyer: number,
  lifeExpPop: number,
  healthMultiplier: number
): string {
  const expAge = (purchaseAge + lifeExpBuyer).toFixed(1);
  const deltaYrs = lifeExpBuyer - lifeExpPop;
  if (Math.abs(healthMultiplier - 1) < 0.03) {
    return `Exp. age ${expAge} · average`;
  }
  const sign = deltaYrs >= 0 ? "+" : "−";
  return `Exp. age ${expAge} · ${sign}${Math.abs(deltaYrs).toFixed(1)} yrs vs. avg.`;
}

export function formatBequestLabel(strength: number): string {
  if (strength <= 0.05) return "None";
  if (strength < 0.5) return "Low";
  if (strength < 1.3) return "Modest";
  if (strength < 2.6) return "Moderate";
  return "Strong";
}

export function formatSafetyLabel(gamma: number): string {
  if (gamma < RISK_NEUTRAL_EPS) return "Risk-neutral";
  if (gamma <= 1) return "Growth-tilted";
  if (gamma <= 2) return "Balanced";
  if (gamma <= 2.5) return "Moderate";
  if (gamma <= 3.5) return "Cautious";
  if (gamma <= 4.5) return "High safety";
  return "Safety-first";
}

export function findWinnerStrategyId(strategies: readonly StrategySummary[]): StrategyId {
  let winnerId: StrategyId = "optimal_partial_spia";
  let bestAew = Number.NEGATIVE_INFINITY;
  for (const row of strategies) {
    if (row.aew > bestAew) {
      bestAew = row.aew;
      winnerId = row.strategyId;
    }
  }
  return winnerId;
}

export function formatShareKpiLabel(ev: SpiaEvaluation): string {
  const winnerId = findWinnerStrategyId(ev.strategies);
  const sharePct = Math.round(ev.optimal.optimalAnnuityShare * 100);
  const gainPct = (ev.optimal.aewOptimal - 1) * 100;
  const annuityLeads =
    (winnerId === "optimal_partial_spia" || winnerId === "full_spia") &&
    sharePct >= 5 &&
    gainPct >= 0.4;
  return annuityLeads ? "Suggested annuity slice" : "Best bond-only annuity slice";
}

export function formatShareBreakdown(params: SpiaParams, ev: SpiaEvaluation): string {
  const sharePct = Math.round(ev.optimal.optimalAnnuityShare * 100);
  const annuityAmt = params.wealth * ev.optimal.optimalAnnuityShare;
  const liquidAmt = params.wealth * (1 - ev.optimal.optimalAnnuityShare);
  if (sharePct <= 0) {
    return `Keep all ${formatCompactDollars(params.wealth)} liquid`;
  }
  if (sharePct >= 100) {
    return `Annuitize all ${formatCompactDollars(params.wealth)}`;
  }
  return `${formatCompactDollars(annuityAmt)} annuity · ${formatCompactDollars(liquidAmt)} liquid`;
}

export function formatMwrNote(ev: SpiaEvaluation): string {
  return `Avg. buyer ${formatValuePerDollar(ev.pricing.mwrGeneralPop)} · breaks even age ${ev.pricing.breakevenPvAge.toFixed(0)}`;
}

export function formatGainNote(ev: SpiaEvaluation): string {
  const mktPct = (ev.pricing.marketPayoutRate * 100).toFixed(1);
  const tipsPct = (ev.pricing.tipsLadderPayoutRate * 100).toFixed(1);
  const gainUsd = ev.optimal.welfareGainDollars;
  if (gainUsd < 500) {
    return `Payout ${mktPct}% vs. ${tipsPct}% bond ladder`;
  }
  return `+${formatCompactDollars(gainUsd)} wealth equivalent · ${mktPct}% vs. ${tipsPct}% bonds`;
}

export function formatStrategySubline(row: StrategySummary, purchaseAge: number): string {
  const start = `${formatCompactDollars(row.initialAnnualRealIncome)}/yr`;
  if (row.strategyId === "tips_ladder" && row.shortfallAge !== null) {
    return `${start} · ends age ${row.shortfallAge}`;
  }
  if (
    (row.strategyId === "equities_100" ||
      row.strategyId === "self_insure_60_40" ||
      row.strategyId === "pre_ss_bridge") &&
    row.shortfallAge !== null &&
    row.shortfallAge < 100
  ) {
    return `${start} · shortfall age ${row.shortfallAge}`;
  }
  if (row.strategyId === "full_spia" || row.annuityShare > 0.99) {
    return `${start} · $0 liquid`;
  }
  if (purchaseAge >= 80) {
    return row.expectedRealBequest >= 500
      ? `${start} · ${formatCompactDollars(row.expectedRealBequest)} avg. estate`
      : `${start} · guaranteed for life`;
  }
  return `${start} · ${formatCompactDollars(row.liquidityAtAge80)} at 80`;
}

export interface BridgeCalloutCopy {
  readonly heading: string;
  readonly tipsValue: string;
  readonly tipsNote: string;
  readonly certainValue: string;
  readonly certainNote: string;
  readonly tempValue: string;
  readonly tempNote: string;
}

export function formatBridgeCallout(
  bridge: EarlyRetirementBridge,
  wealth: number
): BridgeCalloutCopy {
  const diffAbs = Math.abs(bridge.periodCertainCostDiff);
  const diffNote =
    diffAbs < 500
      ? "similar cost"
      : bridge.periodCertainCostDiff < 0
        ? `${formatCompactDollars(diffAbs)} less upfront`
        : `${formatCompactDollars(diffAbs)} more upfront`;
  const tempCreditPct = (bridge.tempLifeMortalityCreditBps / 100).toFixed(2);
  const tempNetPct = (bridge.tempLifeNetPayoutRate * 100).toFixed(1);
  const tipsPct = (bridge.tipsBridgePayoutRate * 100).toFixed(1);
  const diePct = (bridge.tempLifeCumMortalityProb * 100).toFixed(1);
  const tipsNote =
    bridge.tipsBridgeCost > wealth
      ? `Exceeds ${formatCompactDollars(wealth)} net worth`
      : `${Math.round(bridge.bridgeShareOfWealth * 100)}% of net worth · ${formatCompactDollars(bridge.remainingInvestableWealth)} stays invested`;

  return {
    heading: `Pre-Social Security bridge (ages ${bridge.purchaseAge} to ${bridge.ssStartAge} · ${formatDollars(bridge.bridgeAnnualReal)}/yr gap)`,
    tipsValue: formatCompactDollars(bridge.tipsBridgeCost),
    tipsNote,
    certainValue: formatCompactDollars(bridge.periodCertainSpiaCost),
    certainNote: `$0 mortality credit · ${diffNote} · illiquid, no inflation link`,
    tempValue: `+${tempCreditPct}%`,
    tempNote: `gross credit (${diePct}% die before ${bridge.ssStartAge}) · ${tempNetPct}% net vs. ${tipsPct}% Treasuries`,
  };
}

export const IDLE_INCOME_READOUT = "Hover, tap, or use arrow keys to inspect each age";
export const IDLE_LONGEVITY_READOUT =
  "Hover, tap, or use arrow keys to inspect · Click or press Enter to apply";

export function formatIncomeReadout(pt: TrajectoryPoint): string {
  const alivePct = Math.round(pt.survivalBuyer * 100);
  const compLabel = pt.incomePreSsBridge !== null ? "Bridge + stocks" : "Bonds";
  const compVal = pt.incomePreSsBridge ?? pt.incomeTipsLadder;
  return `Age ${pt.age} · ${alivePct}% alive · Annuity plan ${formatCompactDollars(pt.incomeOptimalSpia)}/yr · ${compLabel} ${formatCompactDollars(compVal)}/yr · Full ${formatCompactDollars(pt.incomeFullSpia)}/yr`;
}

export function formatLongevityReadout(pt: HealthSweepPoint): string {
  return `Exp. age ${pt.expectedAge.toFixed(1)} · ${formatValuePerDollar(pt.mwrBuyer)} per $1 · Bond-only slice ${Math.round(pt.optimalAnnuityShare * 100)}% · ${formatSignedPct(pt.aewOptimal - 1)} wealth`;
}
