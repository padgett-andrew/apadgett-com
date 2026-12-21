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
  healthy_retiree_65: "Healthy 65-year-old",
  social_security_bridge: "Delay Social Security first",
  adverse_selection_avg: "Average health",
  high_longevity_female: "Long-lived woman",
  inflation_shock: "High-inflation fixed check",
  bequest_and_liquidity: "Heirs & care reserve",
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
    return `beats a bond ladder to age ${planningAge} by +${rounded} ${unit}`;
  }
  if (rateBoost <= -0.0005) {
    return `starts ${rounded} ${unit} below a shorter bond ladder to age ${planningAge} while never running out`;
  }
  return `matches a bond ladder to age ${planningAge} at the start while never running out`;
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

interface VerdictContext {
  readonly sharePct: number;
  readonly gainFrac: number;
  readonly colaPhrase: string;
  readonly rateComparison: string;
  readonly isFullAnnuity: boolean;
  readonly annuityAmt: number;
  readonly liquidAmt: number;
  readonly annuityPaycheck: number;
  readonly ssClause: string;
  readonly portfolioWins: boolean;
}

function buildSkipVerdict(
  params: SpiaParams,
  ctx: VerdictContext
): { headline: string; summary: string } | null {
  if (ctx.sharePct <= 0) {
    if (ctx.portfolioWins) {
      return {
        headline: "Skip the annuity and keep your savings invested and liquid.",
        summary: `A 60/40 portfolio leads on lifetime value here, and even among safe-bond plans, keeping all ${formatCompactDollars(params.wealth)} liquid beats locking into ${ctx.colaPhrase} contract.`,
      };
    }
    return {
      headline: "Skip the annuity and keep your savings liquid.",
      summary: `With insurer pricing built for longer-lived buyers and your current estate or care-reserve goals, drawing down liquid bonds beats locking into ${ctx.colaPhrase} contract.`,
    };
  }

  if (ctx.sharePct < 5 || ctx.gainFrac * 100 < 0.4) {
    const edgeText = formatSignedPct(ctx.gainFrac);
    if (ctx.portfolioWins) {
      return {
        headline: "Skip the annuity and keep your savings invested and liquid.",
        summary: `A 60/40 portfolio leads on lifetime value here, and even among safe-bond plans, the tiny ${edgeText} modeled edge from a ${ctx.sharePct}% slice is too thin to justify giving up liquidity.`,
      };
    }
    return {
      headline: "Skip the annuity; the modeled gain is too thin to give up liquidity.",
      summary: `Putting ${ctx.sharePct}% (${formatCompactDollars(ctx.annuityAmt)}) into ${ctx.colaPhrase} contract adds only ${edgeText} over bond drawdown, too small an edge to justify locking up cash permanently.`,
    };
  }

  return null;
}

function buildModerateSliceSummary(ev: SpiaEvaluation, ctx: VerdictContext): string {
  const healthNote =
    ev.pricing.healthSelectionEdge >= 0.03
      ? "Above-average longevity offsets most of the pricing gap"
      : ev.pricing.healthSelectionEdge <= -0.02
        ? "Shorter expected lifespan lowers expected payout per dollar, yet a small slice still guards against outliving savings"
        : "Insurer pricing for longer-lived buyers trims expected return for an average-health buyer";

  return `${healthNote}. Putting ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract starts at ${formatDollars(ctx.annuityPaycheck)}/yr for life while leaving ${formatCompactDollars(ctx.liquidAmt)} liquid for heirs and unexpected care costs.`;
}

function buildVerdictContext(params: SpiaParams, ev: SpiaEvaluation): VerdictContext {
  const sharePct = Math.round(ev.optimal.optimalAnnuityShare * 100);
  const isFullAnnuity = sharePct >= 100;
  const annuityAmt = isFullAnnuity ? params.wealth : params.wealth * ev.optimal.optimalAnnuityShare;
  const portRow = ev.strategies.find((row) => row.strategyId === "self_insure_60_40");
  return {
    sharePct,
    gainFrac: ev.optimal.aewOptimal - 1,
    colaPhrase: formatColaPhrase(params.colaMode),
    rateComparison: formatRateComparison(ev.pricing.mortalityCreditRateBoost, params.planningAge),
    isFullAnnuity,
    annuityAmt,
    liquidAmt: isFullAnnuity ? 0 : params.wealth * (1 - ev.optimal.optimalAnnuityShare),
    annuityPaycheck: annuityAmt * ev.pricing.marketPayoutRate,
    ssClause:
      params.ssAnnualReal >= 500
        ? ` on top of ${formatDollars(params.ssAnnualReal)}/yr in Social Security`
        : "",
    portfolioWins: portRow !== undefined && portRow.aew > ev.optimal.aewOptimal + 1e-4,
  };
}

function buildStrongBuyVerdict(
  ev: SpiaEvaluation,
  ctx: VerdictContext
): { headline: string; summary: string } {
  if (ctx.isFullAnnuity || ctx.sharePct >= 99) {
    const scope = ctx.isFullAnnuity ? "all" : "nearly all";
    const lead = ctx.isFullAnnuity ? "Putting all" : "Putting";
    return {
      headline: `Yes, an immediate annuity fits ${scope} of these savings.`,
      summary: `${lead} ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract pays ${formatDollars(ctx.annuityPaycheck)}/yr for life${ctx.ssClause}, which ${ctx.rateComparison}.`,
    };
  }

  const breakEvenPhrase =
    ev.pricing.mwrBuyer >= 1
      ? "push personal value above break-even"
      : "pull personal value close to break-even";
  const longevityTail =
    ev.pricing.mwrBuyer >= 0.9 && ev.pricing.probSurvive90 >= 0.35
      ? ` Strong odds of living past 90 (${Math.round(ev.pricing.probSurvive90 * 100)}%) ${breakEvenPhrase}.`
      : "";
  return {
    headline: `Yes, put about ${ctx.sharePct}% into an immediate annuity and keep a cash buffer.`,
    summary: `Putting ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract pays ${formatDollars(ctx.annuityPaycheck)}/yr for life${ctx.ssClause}, ${ctx.rateComparison}, and keeps ${formatCompactDollars(ctx.liquidAmt)} liquid.${longevityTail}`,
  };
}

export function buildSpiaVerdictCopy(
  params: SpiaParams,
  ev: SpiaEvaluation,
  activePresetId: string | null = null
): { headline: string; summary: string } {
  const ctx = buildVerdictContext(params, ev);
  const skip = buildSkipVerdict(params, ctx);
  if (skip) return skip;

  if (ctx.portfolioWins) {
    return {
      headline: `Skip a private annuity if you can handle stock swings; among safe-bond plans, a ${ctx.sharePct}% slice still helps.`,
      summary: `Strong estate or emergency-cash goals favor a liquid 60/40 portfolio. If you prefer bond-like safety instead of stock volatility, putting ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract starts at ${formatDollars(ctx.annuityPaycheck)}/yr for life and ${ctx.rateComparison}.`,
    };
  }

  if (activePresetId === "social_security_bridge" && params.purchaseAge <= 69) {
    return {
      headline: `Delay Social Security to 70 first, then consider a ${ctx.sharePct}% private annuity.`,
      summary: `Bridging to age 70 earns a higher inflation-adjusted return than any private insurer offers. After securing that public floor, putting ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract adds ${formatDollars(ctx.annuityPaycheck)}/yr for life while keeping ${formatCompactDollars(ctx.liquidAmt)} liquid.`,
    };
  }

  if (params.colaMode === "nominal" && params.inflationRate >= 0.035 && ctx.sharePct < 85) {
    return {
      headline: `Only buy a partial slice (about ${ctx.sharePct}%), because ${(params.inflationRate * 100).toFixed(1)}% inflation erodes a fixed check.`,
      summary: `A fixed-dollar payment loses purchasing power every year, so capping the annuity at ${formatCompactDollars(ctx.annuityAmt)} (${formatDollars(ctx.annuityPaycheck)}/yr to start) and keeping ${formatCompactDollars(ctx.liquidAmt)} in inflation-protected bonds preserves late-life spending.`,
    };
  }

  if (ctx.sharePct >= 50) return buildStrongBuyVerdict(ev, ctx);

  return {
    headline: `Consider a smaller annuity slice (about ${ctx.sharePct}%) and keep most savings liquid.`,
    summary: buildModerateSliceSummary(ev, ctx),
  };
}

export const IDLE_INCOME_READOUT = "Hover, tap, or use arrow keys to inspect each age";
export const IDLE_LONGEVITY_READOUT =
  "Hover, tap, or use arrow keys to inspect · Click or press Enter to apply";

export function formatIncomeReadout(pt: TrajectoryPoint): string {
  const alivePct = Math.round(pt.survivalBuyer * 100);
  return `Age ${pt.age} · ${alivePct}% alive · Suggested ${formatCompactDollars(pt.incomeOptimalSpia)}/yr · Bonds ${formatCompactDollars(pt.incomeTipsLadder)}/yr · Full ${formatCompactDollars(pt.incomeFullSpia)}/yr`;
}

export function formatLongevityReadout(pt: HealthSweepPoint): string {
  return `Exp. age ${pt.expectedAge.toFixed(1)} · ${formatValuePerDollar(pt.mwrBuyer)} per $1 · Suggested ${Math.round(pt.optimalAnnuityShare * 100)}% · ${formatSignedPct(pt.aewOptimal - 1)} wealth`;
}
