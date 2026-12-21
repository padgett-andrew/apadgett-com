import type {
  ColaMode,
  HealthSweepPoint,
  SpiaEvaluation,
  SpiaParams,
  StrategySummary,
  TrajectoryPoint,
} from "./types";

export const DEFAULT_SPIA_PRESET_ID = "healthy_retiree_65";

export const LONGEVITY_SLIDER_SUM = 2.25;

const PRESET_DISPLAY_NAMES: Record<string, string> = {
  healthy_retiree_65: "Healthy 65",
  social_security_bridge: "Social Security Bridge",
  adverse_selection_avg: "Adverse Selection",
  high_longevity_female: "High Longevity",
  inflation_shock: "Inflation Risk",
  bequest_and_liquidity: "Bequest & Care Buffer",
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

export function formatHealthSummary(
  purchaseAge: number,
  lifeExpBuyer: number,
  lifeExpPop: number,
  healthMultiplier: number
): string {
  const expAge = (purchaseAge + lifeExpBuyer).toFixed(1);
  const deltaYrs = lifeExpBuyer - lifeExpPop;
  if (Math.abs(healthMultiplier - 1) < 0.03) {
    return `Exp. age ${expAge} (average)`;
  }
  const sign = deltaYrs >= 0 ? "+" : "−";
  return `Exp. age ${expAge} (${sign}${Math.abs(deltaYrs).toFixed(1)} yrs)`;
}

export function formatBequestLabel(strength: number): string {
  if (strength <= 0.05) return "None";
  if (strength < 0.5) return "Low";
  if (strength < 1.3) return "Modest";
  if (strength < 2.6) return "Moderate";
  return "Strong";
}

export function formatSafetyLabel(gamma: number): string {
  if (gamma <= 2) return "Balanced";
  if (gamma <= 2.5) return "Moderate";
  if (gamma <= 3.5) return "Cautious";
  return "High safety";
}

function formatColaPhrase(mode: ColaMode): string {
  if (mode === "real_cpi") return "an inflation-adjusted";
  if (mode === "fixed_3pct") return "a 3% annual step-up";
  return "a fixed-dollar";
}

function formatRateComparison(rateBoost: number, planningAge: number): string {
  const pts = Math.abs(rateBoost * 100);
  const rounded = pts.toFixed(1);
  const unit = rounded === "1.0" ? "percentage point" : "percentage points";
  if (rateBoost >= 0.0005) {
    return `adds +${rounded} ${unit} over a bond ladder to age ${planningAge}`;
  }
  if (rateBoost <= -0.0005) {
    return `starts ${rounded} ${unit} below a shorter bond ladder to age ${planningAge}, yet never runs out`;
  }
  return `matches a bond ladder to age ${planningAge} in starting payout and never runs out`;
}

export function formatShareBreakdown(params: SpiaParams, ev: SpiaEvaluation): string {
  const annuityAmt = params.wealth * ev.optimal.optimalAnnuityShare;
  const liquidAmt = params.wealth * (1 - ev.optimal.optimalAnnuityShare);
  if (ev.optimal.optimalAnnuityShare < 0.01) {
    return `Keep all ${formatCompactDollars(params.wealth)} liquid`;
  }
  if (ev.optimal.optimalAnnuityShare > 0.99) {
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
    row.strategyId === "self_insure_60_40" &&
    row.shortfallAge !== null &&
    row.shortfallAge < 100
  ) {
    return `${start} · runs dry age ${row.shortfallAge}`;
  }
  if (row.strategyId === "full_spia") {
    return `${start} · $0 liquid`;
  }
  if (purchaseAge >= 80) {
    return row.expectedRealBequest >= 500
      ? `${start} · ${formatCompactDollars(row.expectedRealBequest)} avg. estate`
      : `${start} · guaranteed for life`;
  }
  return `${start} · ${formatCompactDollars(row.liquidityAtAge80)} at 80`;
}

export function buildSpiaVerdictCopy(
  params: SpiaParams,
  ev: SpiaEvaluation
): { headline: string; summary: string } {
  const sharePct = Math.round(ev.optimal.optimalAnnuityShare * 100);
  const gainPct = (ev.optimal.aewOptimal - 1) * 100;
  const colaPhrase = formatColaPhrase(params.colaMode);
  const rateComparison = formatRateComparison(
    ev.pricing.mortalityCreditRateBoost,
    params.planningAge
  );
  const portRow = ev.strategies.find((row) => row.strategyId === "self_insure_60_40");
  const portfolioWins = portRow !== undefined && portRow.aew > ev.optimal.aewOptimal + 1e-4;

  if (sharePct < 5 || gainPct < 0.4) {
    if (portfolioWins) {
      return {
        headline: "A 60/40 portfolio leads here, while safe bonds beat buying an annuity.",
        summary: `Taking stock-market risk delivers the highest modeled lifetime value, and even for bond-only savings, keeping cash liquid outperforms locking into ${colaPhrase} contract.`,
      };
    }
    return {
      headline: "Keeping savings liquid in bond drawdown wins under these assumptions.",
      summary: `With insurer pricing calibrated to longer-lived buyers and your current estate or care-buffer priorities, drawing down liquid bonds outperforms locking into ${colaPhrase} contract.`,
    };
  }

  if (portfolioWins) {
    return {
      headline:
        "A 60/40 portfolio leads on expected return; among safe-bond plans, a partial annuity wins.",
      summary: `Strong estate or care-buffer goals favor keeping savings invested and liquid, yet for retirees sticking to bond-like safety, ${colaPhrase} slice ${rateComparison} while keeping a liquid buffer.`,
    };
  }

  if (params.colaMode === "nominal" && params.inflationRate >= 0.035) {
    return {
      headline: "Partial annuitization works, but inflation makes going all-in destructive.",
      summary: `A fixed-dollar payout loses real purchasing power every year at ${(params.inflationRate * 100).toFixed(1)}% inflation, so capping the annuity and keeping an inflation-protected bond reserve preserves late-life spending.`,
    };
  }

  if (sharePct >= 75 && ev.pricing.mwrBuyer >= 0.9 && ev.pricing.probSurvive90 >= 0.35) {
    return {
      headline: "Long expected lifespan turns mortality pooling into a major lifetime edge.",
      summary: `Strong survival odds past age 90 lift personal value close to break-even while ${colaPhrase} contract ${rateComparison}.`,
    };
  }

  const healthNote =
    ev.pricing.healthSelectionEdge >= 0.03
      ? "Above-average longevity offsets most of the adverse-selection gap"
      : ev.pricing.healthSelectionEdge <= -0.02
        ? "Even with shorter expected lifespan lowering value per dollar, pooling still protects against outliving savings"
        : "Adverse selection and fees trim expected return for an average-health buyer";

  return {
    headline: "Splitting savings between guaranteed lifetime income and liquid bonds wins here.",
    summary: `${healthNote}, while ${colaPhrase} annuity ${rateComparison} and leaves liquid reserves for heirs and late-life care.`,
  };
}

export const IDLE_INCOME_READOUT = "Hover, tap, or use arrow keys to inspect each age";
export const IDLE_LONGEVITY_READOUT =
  "Hover, tap, or use arrow keys to inspect · Click or press Enter to apply";

export function formatIncomeReadout(pt: TrajectoryPoint): string {
  const alivePct = Math.round(pt.survivalBuyer * 100);
  return `Age ${pt.age} · ${alivePct}% alive · Partial ${formatCompactDollars(pt.incomeOptimalSpia)}/yr · Bonds ${formatCompactDollars(pt.incomeTipsLadder)}/yr · Full ${formatCompactDollars(pt.incomeFullSpia)}/yr`;
}

export function formatLongevityReadout(pt: HealthSweepPoint): string {
  return `Exp. age ${pt.expectedAge.toFixed(1)} · ${formatValuePerDollar(pt.mwrBuyer)} per $1 · Optimal ${Math.round(pt.optimalAnnuityShare * 100)}% · ${formatSignedPct(pt.aewOptimal - 1)} wealth`;
}
