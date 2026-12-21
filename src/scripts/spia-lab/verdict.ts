import { findWinnerStrategyId, formatCompactDollars, formatDollars, formatSignedPct } from "./copy";
import type { ColaMode, SpiaEvaluation, SpiaParams, StrategyId } from "./types";
import { RISK_NEUTRAL_EPS } from "./utility";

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
  readonly winnerId: StrategyId;
  readonly winnerAew: number;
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

function winnerPlainName(winnerId: StrategyId): string {
  if (winnerId === "equities_100") return "100% equities portfolio";
  if (winnerId === "self_insure_60_40") return "60/40 portfolio";
  if (winnerId === "pre_ss_bridge") return "pre-Social Security bridge plus equities";
  if (winnerId === "tips_ladder") return "liquid bond ladder";
  return "immediate annuity plan";
}

function buildVerdictContext(params: SpiaParams, ev: SpiaEvaluation): VerdictContext {
  const sharePct = Math.round(ev.optimal.optimalAnnuityShare * 100);
  const isFullAnnuity = sharePct >= 100;
  const annuityAmt = isFullAnnuity ? params.wealth : params.wealth * ev.optimal.optimalAnnuityShare;
  const winnerId = findWinnerStrategyId(ev.strategies);
  const winnerRow = ev.strategies.find((row) => row.strategyId === winnerId);
  const ssTiming =
    params.purchaseAge < params.ssStartAge ? ` starting at age ${params.ssStartAge}` : "";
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
        ? ` on top of ${formatDollars(params.ssAnnualReal)}/yr in Social Security${ssTiming}`
        : "",
    winnerId,
    winnerAew: winnerRow?.aew ?? ev.optimal.aewOptimal,
  };
}

function buildSkipVerdict(
  params: SpiaParams,
  ctx: VerdictContext
): { headline: string; summary: string } | null {
  const portfolioWins =
    ctx.winnerId === "equities_100" ||
    ctx.winnerId === "self_insure_60_40" ||
    ctx.winnerId === "pre_ss_bridge";
  const winnerLabel = winnerPlainName(ctx.winnerId);

  if (ctx.sharePct <= 0) {
    if (portfolioWins) {
      return {
        headline: "Skip the annuity and keep your savings invested and liquid.",
        summary: `A ${winnerLabel} leads on lifetime value here, and even among bond-only plans, keeping all ${formatCompactDollars(params.wealth)} liquid beats locking into ${ctx.colaPhrase} contract.`,
      };
    }
    return {
      headline: "Skip the annuity and keep your savings liquid.",
      summary: `With insurer pricing built for longer-lived buyers and your current estate or care-reserve goals, drawing down liquid bonds beats locking into ${ctx.colaPhrase} contract.`,
    };
  }

  if (ctx.sharePct < 5 || ctx.gainFrac * 100 < 0.4) {
    const edgeText = formatSignedPct(ctx.gainFrac);
    if (portfolioWins) {
      return {
        headline: "Skip the annuity and keep your savings invested and liquid.",
        summary: `A ${winnerLabel} leads on lifetime value here, and even among bond-only plans, the tiny ${edgeText} modeled edge from a ${ctx.sharePct}% slice is too thin to justify giving up liquidity.`,
      };
    }
    return {
      headline: "Skip the annuity; the modeled gain is too thin to give up liquidity.",
      summary: `Putting ${ctx.sharePct}% (${formatCompactDollars(ctx.annuityAmt)}) into ${ctx.colaPhrase} contract adds only ${edgeText} over bond drawdown, too small an edge to justify locking up cash permanently.`,
    };
  }

  return null;
}

function buildSpecialRegimeVerdict(
  params: SpiaParams,
  ev: SpiaEvaluation,
  ctx: VerdictContext,
  activePresetId: string | null
): { headline: string; summary: string } | null {
  if (activePresetId === "social_security_bridge" && params.purchaseAge < params.ssStartAge) {
    if (ctx.winnerId === "optimal_partial_spia" || ctx.winnerId === "full_spia") {
      return {
        headline: `Delay Social Security to ${params.ssStartAge} first, then consider a ${ctx.sharePct}% private annuity.`,
        summary: `Bridging to age ${params.ssStartAge} earns a higher inflation-adjusted return than any private insurer offers. After securing that public floor, putting ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract adds ${formatDollars(ctx.annuityPaycheck)}/yr for life while keeping ${formatCompactDollars(ctx.liquidAmt)} liquid.`,
      };
    }
    return {
      headline: `Delay Social Security to ${params.ssStartAge} first; a liquid portfolio beats a private annuity here.`,
      summary: `Bridging to age ${params.ssStartAge} buys a higher inflation-adjusted payout than any private insurer offers. With that public floor ahead, a ${winnerPlainName(ctx.winnerId)} leads overall; among bond-only plans, a ${ctx.sharePct}% annuity slice still adds ${formatSignedPct(ctx.gainFrac)}.`,
    };
  }

  if (params.colaMode === "nominal" && params.inflationRate >= 0.035 && ctx.sharePct < 85) {
    const inflPct = (params.inflationRate * 100).toFixed(1);
    if (ctx.winnerId === "self_insure_60_40" || ctx.winnerId === "equities_100") {
      const winnerLabel = winnerPlainName(ctx.winnerId);
      return {
        headline: `Skip a fixed-dollar annuity; ${inflPct}% inflation erodes fixed checks while a ${winnerLabel} leads.`,
        summary: `A fixed-dollar payment loses buying power every year, leaving a ${winnerLabel} ahead on lifetime value. Even among bond-only plans, capping the annuity at ${formatCompactDollars(ctx.annuityAmt)} (${ctx.sharePct}%) and keeping ${formatCompactDollars(ctx.liquidAmt)} liquid preserves late-life spending.`,
      };
    }
    return {
      headline: `Only buy a partial slice (about ${ctx.sharePct}%), because ${inflPct}% inflation erodes a fixed check.`,
      summary: `A fixed-dollar payment loses purchasing power every year, so capping the annuity at ${formatCompactDollars(ctx.annuityAmt)} (${formatDollars(ctx.annuityPaycheck)}/yr to start) and keeping ${formatCompactDollars(ctx.liquidAmt)} in inflation-protected bonds preserves late-life spending.`,
    };
  }

  if (ctx.winnerId === "self_insure_60_40" || ctx.winnerId === "equities_100") {
    const winnerLabel = winnerPlainName(ctx.winnerId);
    return {
      headline: `Skip a private annuity if you can handle stock swings; among bond-only plans, a ${ctx.sharePct}% slice still helps.`,
      summary: `A ${winnerLabel} leads on lifetime value under your current spending, estate, and care settings. If you prefer bond-like safety instead of stock volatility, putting ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract starts at ${formatDollars(ctx.annuityPaycheck)}/yr for life and ${ctx.rateComparison}.`,
    };
  }

  if (ctx.winnerId === "tips_ladder") {
    return {
      headline: `A liquid bond ladder to age ${params.planningAge} leads here; skip the annuity.`,
      summary: `Keeping all ${formatCompactDollars(params.wealth)} in liquid inflation-protected bonds beats locking into ${ctx.colaPhrase} contract under your current settings.`,
    };
  }

  return ev ? null : null;
}

function buildAnnuityWinnerVerdict(
  ev: SpiaEvaluation,
  ctx: VerdictContext
): { headline: string; summary: string } {
  if (ctx.sharePct >= 50) {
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

  const healthNote =
    ev.pricing.healthSelectionEdge >= 0.03
      ? "Above-average longevity offsets most of the pricing gap"
      : ev.pricing.healthSelectionEdge <= -0.02
        ? "Shorter expected lifespan lowers expected payout per dollar, yet a small slice still guards against outliving savings"
        : "Insurer pricing for longer-lived buyers trims expected return for an average-health buyer";

  return {
    headline: `Consider a smaller annuity slice (about ${ctx.sharePct}%) and keep most savings liquid.`,
    summary: `${healthNote}. Putting ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract starts at ${formatDollars(ctx.annuityPaycheck)}/yr for life while leaving ${formatCompactDollars(ctx.liquidAmt)} liquid for heirs and unexpected care costs.`,
  };
}

export function buildSpiaVerdictCopy(
  params: SpiaParams,
  ev: SpiaEvaluation,
  activePresetId: string | null = null
): { headline: string; summary: string } {
  const ctx = buildVerdictContext(params, ev);

  if (params.riskAversion < RISK_NEUTRAL_EPS && ctx.winnerId === "equities_100") {
    return {
      headline: "At risk-neutral preferences, 100% equities leads on expected wealth.",
      summary: `Maximizing expected lifetime dollars favors all stocks (${formatSignedPct(ctx.winnerAew - 1)} vs. bond drawdown) over locking cash into an annuity. Guaranteed income only adds value once spending drops hurt, market timing matters, or you want a paycheck on autopilot later in life.`,
    };
  }

  if (ctx.winnerId === "pre_ss_bridge" && ev.earlyBridge !== null) {
    const br = ev.earlyBridge;
    return {
      headline: `Bridge ages ${br.purchaseAge} to ${br.ssStartAge} with Treasury bonds and keep the rest invested.`,
      summary: `Bridging until Social Security begins lets most of your net worth keep compounding in stocks while avoiding early-age annuity lock-in, where mortality credits are tiny before age ${br.ssStartAge} (${formatSignedPct(ctx.winnerAew - 1)} vs. ${formatSignedPct(ctx.gainFrac)} for a bond-only annuity).`,
    };
  }

  const skip = buildSkipVerdict(params, ctx);
  if (skip) return skip;

  const special = buildSpecialRegimeVerdict(params, ev, ctx, activePresetId);
  if (special) return special;

  return buildAnnuityWinnerVerdict(ev, ctx);
}
