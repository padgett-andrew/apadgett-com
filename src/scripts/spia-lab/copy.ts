import { RISK_NEUTRAL_EPS } from "./tax";
import type {
  AccountType,
  EarlyRetirementBridge,
  HealthSweepPoint,
  SpiaEvaluation,
  SpiaParams,
  StrategyId,
  StrategySummary,
  TrajectoryPoint,
} from "./types";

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

const ACCOUNT_DISPLAY_NAMES: Record<AccountType, string> = {
  traditional_ira: "Traditional IRA / 401(k)",
  taxable: "Taxable brokerage",
  roth_ira: "Roth IRA",
};

export function formatSpiaPresetName(id: string, fallback: string): string {
  return PRESET_DISPLAY_NAMES[id] ?? fallback;
}

export function formatAccountName(accountType: AccountType): string {
  return ACCOUNT_DISPLAY_NAMES[accountType];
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
  return `${formatDollars(spending)}/yr · ${ratePct.toFixed(1)}% of savings`;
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

export function formatAccountHelper(params: SpiaParams, ev: SpiaEvaluation): string {
  const ordPct = Math.round(params.marginalTaxRate * 100);
  if (params.accountType === "traditional_ira") {
    return `Pre-tax ordinary income (${ordPct}% bracket): $0 upfront tax to buy, and annuity checks satisfy age-73 required withdrawals.`;
  }
  if (params.accountType === "roth_ira") {
    return "Tax-free growth, withdrawals, and inheritance with zero required withdrawals, making Roth space more valuable for stocks than an annuity.";
  }
  const gainPct = Math.round(params.embeddedGainShare * 100);
  const cgPct = Math.round(ev.pricing.ltcgRate * 100);
  const upfrontPct = (ev.pricing.upfrontTaxRate * 100).toFixed(1);
  const exclPct = Math.round(ev.pricing.exclusionRatio * 100);
  const recYrs = ev.pricing.basisRecoveryYears;
  if (ev.pricing.ltcgRate <= 0) {
    return `After-tax account (0% capital-gains bracket): $0 upfront tax; ${exclPct}% of each check is excluded for ${recYrs} yrs, with no basis step-up at death.`;
  }
  if (params.embeddedGainShare <= 0.005) {
    return `After-tax account ($0 upfront capital-gains tax): ${exclPct}% of each check is excluded as return of principal for ${recYrs} yrs, with no basis step-up at death.`;
  }
  return `Selling appreciated shares (${gainPct}% gain at ${cgPct}% capital gains) costs ${upfrontPct}% upfront, excludes ${exclPct}% of each check for ${recYrs} yrs, and forfeits basis step-up at death.`;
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

export function isAnnuityRecommended(ev: SpiaEvaluation): boolean {
  const sharePct = Math.round(ev.optimal.optimalAnnuityShare * 100);
  const gainPct = (ev.optimal.aewOptimal - 1) * 100;
  return sharePct >= 5 && gainPct >= 0.4;
}

export function resolveDisplayedStrategies(ev: SpiaEvaluation): {
  readonly strategies: readonly StrategySummary[];
  readonly winnerId: StrategyId;
} {
  if (isAnnuityRecommended(ev)) {
    return { strategies: ev.strategies, winnerId: findWinnerStrategyId(ev.strategies) };
  }
  const displayed = ev.strategies.map((row) =>
    row.strategyId === "optimal_partial_spia" ? ev.baseStrategy : row
  );
  return { strategies: displayed, winnerId: findWinnerStrategyId(displayed) };
}

export function formatShareKpiValue(ev: SpiaEvaluation): string {
  if (!isAnnuityRecommended(ev)) return "0% (Skip)";
  return `${Math.round(ev.optimal.optimalAnnuityShare * 100)}%`;
}

export function formatShareBreakdown(params: SpiaParams, ev: SpiaEvaluation): string {
  if (!isAnnuityRecommended(ev)) {
    if (params.riskAversion < RISK_NEUTRAL_EPS) {
      return `Keep all ${formatCompactDollars(params.wealth)} in 100% equities`;
    }
    if (ev.earlyBridge && ev.earlyBridge.tipsBridgeCost <= params.wealth) {
      return `${formatCompactDollars(ev.earlyBridge.tipsBridgeCost)} bridge · ${formatCompactDollars(ev.earlyBridge.remainingInvestableWealth)} invested`;
    }
    if (ev.optimal.baseReserveShare > 0.005) {
      const resAmt = params.wealth * ev.optimal.baseReserveShare;
      const invAmt = params.wealth - resAmt;
      return invAmt < 500
        ? `Keep all ${formatCompactDollars(params.wealth)} in care cash`
        : `${formatCompactDollars(invAmt)} invested · ${formatCompactDollars(resAmt)} care cash`;
    }
    return `Keep all ${formatCompactDollars(params.wealth)} invested & liquid`;
  }
  const sharePct = Math.round(ev.optimal.optimalAnnuityShare * 100);
  const annuityAmt = params.wealth * ev.optimal.optimalAnnuityShare;
  const liquidAmt = params.wealth * (1 - ev.optimal.optimalAnnuityShare);
  if (sharePct >= 100) {
    return `Annuitize all ${formatCompactDollars(params.wealth)}`;
  }
  if (ev.optimal.optimalDrawdownShare <= 0.005) {
    return `${formatCompactDollars(annuityAmt)} annuity · ${formatCompactDollars(liquidAmt)} care cash`;
  }
  return `${formatCompactDollars(annuityAmt)} annuity · ${formatCompactDollars(liquidAmt)} invested & liquid`;
}

export interface GuaranteedPaycheckCopy {
  readonly value: string;
  readonly note: string;
}

export function formatGuaranteedPaycheck(
  params: SpiaParams,
  ev: SpiaEvaluation
): GuaranteedPaycheckCopy {
  const recommended = isAnnuityRecommended(ev);
  const spiaNet = recommended ? ev.optimal.initialAfterTaxSpiaIncome : 0;
  const ss = params.ssAnnualReal;
  const budget = params.targetAnnualSpending;
  const budgetShort = formatCompactDollars(budget);

  if (params.purchaseAge < params.ssStartAge && ss > 0) {
    const atSs = ss + spiaNet;
    const pct = Math.round((atSs / Math.max(budget, 1)) * 100);
    if (spiaNet < 100) {
      return {
        value: `${formatDollars(ss)}/yr`,
        note: `Starts age ${params.ssStartAge} (Social Security) · ${pct}% of ${budgetShort} budget`,
      };
    }
    return {
      value: `${formatDollars(atSs)}/yr`,
      note: `From age ${params.ssStartAge} (${pct}% of ${budgetShort} budget) · ${formatDollars(spiaNet)}/yr now`,
    };
  }

  const total = ss + spiaNet;
  const pct = Math.round((total / Math.max(budget, 1)) * 100);
  if (total < 100) {
    return {
      value: "$0/yr",
      note: `0% of your ${budgetShort} budget covered for life`,
    };
  }
  const source =
    spiaNet >= 100 && ss >= 100
      ? "Social Security + annuity"
      : spiaNet >= 100
        ? "annuity only"
        : "Social Security only";
  return {
    value: `${formatDollars(total)}/yr`,
    note: `${pct}% of your ${budgetShort} budget · ${source}`,
  };
}

export function formatAfterTaxMwrNote(params: SpiaParams, ev: SpiaEvaluation): string {
  const beText =
    ev.pricing.afterTaxBreakevenPvAge === null
      ? "No PV break-even"
      : `Breaks even age ${ev.pricing.afterTaxBreakevenPvAge.toFixed(0)}`;
  if (params.accountType === "taxable" && ev.pricing.upfrontTaxRate > 0.0005) {
    const taxPct = (ev.pricing.upfrontTaxRate * 100).toFixed(1);
    return `${beText} · ${taxPct}% upfront tax`;
  }
  return `${beText} · avg. buyer ${formatValuePerDollar(ev.pricing.afterTaxMwrGeneralPop)}`;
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
      ? `Exceeds ${formatCompactDollars(wealth)} investable savings`
      : `${Math.round(bridge.bridgeShareOfWealth * 100)}% of savings · ${formatCompactDollars(bridge.remainingInvestableWealth)} stays invested`;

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

export function formatIncomeReadout(pt: TrajectoryPoint, useBaseNoAnnuity = false): string {
  const alivePct = Math.round(pt.survivalBuyer * 100);
  const compLabel = pt.incomePreSsBridge !== null ? "Bridge + stocks" : "Bonds";
  const compVal = pt.incomePreSsBridge ?? pt.incomeTipsLadder;
  const planVal = useBaseNoAnnuity ? pt.incomeBaseNoAnnuity : pt.incomeOptimalSpia;
  return `Age ${pt.age} · ${alivePct}% alive · Suggested split ${formatCompactDollars(planVal)}/yr · ${compLabel} ${formatCompactDollars(compVal)}/yr · Full ${formatCompactDollars(pt.incomeFullSpia)}/yr`;
}

export function formatLongevityReadout(pt: HealthSweepPoint): string {
  return `Exp. age ${pt.expectedAge.toFixed(1)} · ${formatValuePerDollar(pt.afterTaxMwrBuyer)} after-tax per $1 · Suggested slice ${Math.round(pt.optimalAnnuityShare * 100)}%`;
}
