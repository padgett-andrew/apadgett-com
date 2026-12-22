import {
  findWinnerStrategyId,
  formatCompactDollars,
  formatDollars,
  formatSignedPct,
  formatValuePerDollar,
  isAnnuityRecommended,
} from "./copy";
import { RISK_NEUTRAL_EPS } from "./tax";
import type { ColaMode, SpiaEvaluation, SpiaParams, StrategyId } from "./types";

interface VerdictContext {
  readonly sharePct: number;
  readonly liquidPct: number;
  readonly gainFrac: number;
  readonly colaPhrase: string;
  readonly isFullAnnuity: boolean;
  readonly annuityAmt: number;
  readonly liquidAmt: number;
  readonly annuityPaycheckNet: number;
  readonly ssClause: string;
  readonly winnerId: StrategyId;
  readonly eqPct: number;
  readonly bondPct: number;
}

function formatColaPhrase(mode: ColaMode): string {
  if (mode === "real_cpi") return "an inflation-adjusted";
  if (mode === "fixed_3pct") return "a 3% annual step-up";
  return "a fixed-dollar";
}

function buildTaxClause(params: SpiaParams, ev: SpiaEvaluation): string {
  if (params.accountType === "traditional_ira") {
    return "From a Traditional IRA, switching pays $0 upfront tax";
  }
  if (params.accountType === "roth_ira") {
    return "In a Roth IRA, payouts are tax-free, though keeping Roth dollars in stocks is usually more valuable if you also hold a Traditional IRA";
  }
  if (ev.pricing.upfrontTaxRate > 0.0005) {
    return `Selling appreciated taxable shares triggers a ${(ev.pricing.upfrontTaxRate * 100).toFixed(1)}% upfront capital-gains tax`;
  }
  return "In a taxable account without embedded gains, upfront tax is $0";
}

function buildVerdictContext(params: SpiaParams, ev: SpiaEvaluation): VerdictContext {
  const sharePct = Math.round(ev.optimal.optimalAnnuityShare * 100);
  const isFullAnnuity = sharePct >= 100;
  const annuityAmt = isFullAnnuity ? params.wealth : params.wealth * ev.optimal.optimalAnnuityShare;
  const winnerId = findWinnerStrategyId(ev.strategies);
  const ssTiming =
    params.purchaseAge < params.ssStartAge ? ` starting at age ${params.ssStartAge}` : "";
  const eqPct = Math.round(ev.optimal.liquidEquityWeight * 100);
  return {
    sharePct,
    liquidPct: Math.max(0, 100 - sharePct),
    gainFrac: ev.optimal.aewOptimal - 1,
    colaPhrase: formatColaPhrase(params.colaMode),
    isFullAnnuity,
    annuityAmt,
    liquidAmt: isFullAnnuity ? 0 : params.wealth * (1 - ev.optimal.optimalAnnuityShare),
    annuityPaycheckNet: ev.optimal.initialAfterTaxSpiaIncome,
    ssClause:
      params.ssAnnualReal >= 500
        ? ` on top of ${formatDollars(params.ssAnnualReal)}/yr in Social Security${ssTiming}`
        : "",
    winnerId,
    eqPct,
    bondPct: Math.max(0, 100 - eqPct),
  };
}

function buildEarlyOrBridgeVerdict(
  params: SpiaParams,
  ev: SpiaEvaluation,
  ctx: VerdictContext,
  activePresetId: string | null
): { headline: string; summary: string } | null {
  if (activePresetId === "social_security_bridge" && params.purchaseAge < params.ssStartAge) {
    if (isAnnuityRecommended(ev)) {
      return {
        headline: `Delay Social Security to ${params.ssStartAge} first, then consider a ${ctx.sharePct}% private annuity.`,
        summary: `Bridging to age ${params.ssStartAge} buys a higher inflation-adjusted lifetime return than any private insurer offers. After securing that floor, putting ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract adds ${formatDollars(ctx.annuityPaycheckNet)}/yr after tax while keeping ${formatCompactDollars(ctx.liquidAmt)} invested and liquid.`,
      };
    }
    return {
      headline: `Delay Social Security to age ${params.ssStartAge} first and skip a private annuity.`,
      summary: `Bridging to age ${params.ssStartAge} earns a higher inflation-adjusted return than any private insurer offers. Once that ${formatDollars(params.ssAnnualReal)}/yr public paycheck is secured, staying invested without a private annuity delivers essentially the same lifetime value.`,
    };
  }

  if (ev.earlyBridge !== null && params.purchaseAge <= 60 && !isAnnuityRecommended(ev)) {
    const br = ev.earlyBridge;
    const taxNote =
      params.accountType === "taxable" && ev.pricing.upfrontTaxRate > 0.0005
        ? ` and selling appreciated shares triggers ${(ev.pricing.upfrontTaxRate * 100).toFixed(1)}% upfront tax`
        : "";
    return {
      headline: `Skip an annuity at age ${br.purchaseAge}; bridge to Social Security with Treasuries and stay invested.`,
      summary: `Mortality pooling barely pays before age ${br.ssStartAge}${taxNote}. Covering the ${br.bridgeYears}-year gap with inflation-protected Treasuries lets the rest of your ${formatCompactDollars(params.wealth)} compound in a ${ctx.eqPct}/${ctx.bondPct} portfolio.`,
    };
  }

  return null;
}

function buildSkipVerdict(
  params: SpiaParams,
  ev: SpiaEvaluation,
  ctx: VerdictContext
): { headline: string; summary: string } | null {
  if (isAnnuityRecommended(ev)) return null;

  if (params.colaMode === "nominal" && params.inflationRate >= 0.035) {
    const inflPct = (params.inflationRate * 100).toFixed(1);
    return {
      headline: `Skip a fixed-dollar annuity; ${inflPct}% inflation erodes fixed checks.`,
      summary: `At ${inflPct}% inflation, a fixed paycheck loses buying power every year. Keeping your ${formatCompactDollars(params.wealth)} in a ${ctx.eqPct}/${ctx.bondPct} portfolio with liquid care reserves beats locking cash into a fixed check.`,
    };
  }

  const reasons: string[] = [];
  if (params.accountType === "taxable" && ev.pricing.upfrontTaxRate > 0.0005) {
    reasons.push(
      `a ${(ev.pricing.upfrontTaxRate * 100).toFixed(1)}% upfront capital-gains hit and lost basis step-up`
    );
  }
  if (ev.pricing.afterTaxMwrBuyer < 0.88) {
    reasons.push(
      `insurer pricing leaving ${formatValuePerDollar(ev.pricing.afterTaxMwrBuyer)} after-tax value per dollar`
    );
  }
  if (params.bequestStrength >= 1.5) reasons.push("your estate priority");
  if (params.ltcShockProb >= 0.5 && params.ltcShockCost >= 150_000) {
    reasons.push("late-life care liquidity needs");
  }

  const whyText =
    reasons.length > 0
      ? `Because of ${reasons.slice(0, 2).join(" and ")}, keeping`
      : "Under these settings, keeping";
  const thinNote =
    ctx.sharePct > 0
      ? ` The tiny ${formatSignedPct(ctx.gainFrac)} modeled edge from a ${ctx.sharePct}% slice is too small to justify giving up liquidity.`
      : "";

  return {
    headline: `Skip the annuity and keep your ${formatCompactDollars(params.wealth)} invested and liquid.`,
    summary: `${whyText} your savings in a ${ctx.eqPct}/${ctx.bondPct} portfolio with cash reserves beats locking into ${ctx.colaPhrase} contract.${thinNote}`,
  };
}

function buildAnnuityWinnerVerdict(
  params: SpiaParams,
  ev: SpiaEvaluation,
  ctx: VerdictContext
): { headline: string; summary: string } {
  const gainText = formatSignedPct(ctx.gainFrac);
  const taxLead = buildTaxClause(params, ev);

  if (ctx.isFullAnnuity || ctx.sharePct >= 99) {
    const scope = ctx.isFullAnnuity ? "all" : "nearly all";
    return {
      headline: `An immediate annuity fits ${scope} of these savings.`,
      summary: `${taxLead}. Moving ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract pays ${formatDollars(ctx.annuityPaycheckNet)}/yr after tax for life${ctx.ssClause} (${gainText} vs. staying invested).`,
    };
  }

  const longevityTail =
    ev.pricing.afterTaxMwrBuyer >= 0.92 && ev.pricing.probSurvive90 >= 0.45
      ? ` Strong odds of living past 90 (${Math.round(ev.pricing.probSurvive90 * 100)}%) push after-tax value to ${formatValuePerDollar(ev.pricing.afterTaxMwrBuyer)} per dollar.`
      : "";

  return {
    headline: `Put about ${ctx.sharePct}% into an immediate annuity and keep ${ctx.liquidPct}% invested and liquid.`,
    summary: `${taxLead}. Moving ${formatCompactDollars(ctx.annuityAmt)} into ${ctx.colaPhrase} contract adds ${formatDollars(ctx.annuityPaycheckNet)}/yr after tax for life${ctx.ssClause}, while ${formatCompactDollars(ctx.liquidAmt)} stays invested (${ctx.eqPct}/${ctx.bondPct}) and available for care bills (${gainText} vs. staying invested).${longevityTail}`,
  };
}

export function buildSpiaVerdictCopy(
  params: SpiaParams,
  ev: SpiaEvaluation,
  activePresetId: string | null = null
): { headline: string; summary: string } {
  const ctx = buildVerdictContext(params, ev);

  if (params.riskAversion < RISK_NEUTRAL_EPS) {
    return {
      headline: "At risk-neutral settings, 100% equities leads on expected wealth.",
      summary:
        "If stock swings and spending cuts do not bother you, staying 100% in stocks maximizes expected lifetime dollars over locking cash into an annuity. Guaranteed income only adds value once protecting essential bills, smoothing crashes, or automating late-life paychecks matters.",
    };
  }

  const earlyOrBridge = buildEarlyOrBridgeVerdict(params, ev, ctx, activePresetId);
  if (earlyOrBridge) return earlyOrBridge;

  const skip = buildSkipVerdict(params, ev, ctx);
  if (skip) return skip;

  return buildAnnuityWinnerVerdict(params, ev, ctx);
}
