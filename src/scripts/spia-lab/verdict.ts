import {
  DEFAULT_MORTALITY_ANCHORS,
  evaluateQuickAnnuityDollars,
  MAX_PURCHASE_AGE,
  type MortalityAnchors,
  RISK_NEUTRAL_EPS,
  type SpiaEvaluation,
  type SpiaParams,
  totalWealth,
} from "@apadgett/decision-engine";
import {
  formatCompactDollars,
  formatDollars,
  formatValuePerDollar,
  isAnnuityRecommended,
} from "./copy";

function joinReasons(items: readonly string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

export interface SpiaVerdictCopy {
  readonly headline: string;
  readonly summary: string;
  readonly mobileShort: string;
}

function collectSkipReasons(params: SpiaParams, ev: SpiaEvaluation): string[] {
  const reasons: string[] = [];
  if (
    params.traditionalBalance < 500 &&
    params.taxableBalance >= 500 &&
    ev.pricing.taxableUpfrontRate > 0.0005
  ) {
    reasons.push(
      `a ${(ev.pricing.taxableUpfrontRate * 100).toFixed(1)}% upfront capital-gains tax`
    );
  }
  if (ev.optimal.effectiveAfterTaxMwr < 0.88) {
    reasons.push(
      `insurer pricing leaving ${formatValuePerDollar(ev.optimal.effectiveAfterTaxMwr)} per dollar`
    );
  }
  if (params.bequestStrength >= 1.5) reasons.push("your estate goal");
  if (params.ltcShockProb >= 0.5 && params.ltcShockCost >= 150_000) {
    reasons.push("late-life care liquidity needs");
  }
  return reasons;
}

function buildEarlyBridgeSkipVerdict(
  ev: SpiaEvaluation,
  crossoverAge: number | null
): SpiaVerdictCopy {
  const br = ev.earlyBridge!;
  const bridgePhrase =
    br.tipsBridgeCost <= ev.totalWealth
      ? `Cover ages ${br.purchaseAge}–${br.ssStartAge} with ${formatCompactDollars(br.tipsBridgeCost)} in inflation-protected Treasuries and keep ${formatCompactDollars(br.remainingInvestableWealth)} invested.`
      : `Hold inflation-protected Treasuries for the ${br.bridgeYears}-year gap before Social Security rather than locking into a low-credit bridge contract.`;
  const revisitNote =
    crossoverAge !== null
      ? ` With these balances, an annuity only starts paying off around age ${crossoverAge} once mortality credits climb.`
      : " Even at older ages, staying invested beats an annuity under these assumptions.";
  return {
    headline:
      crossoverAge !== null
        ? `Skip an annuity at age ${br.purchaseAge} — revisit around age ${crossoverAge}.`
        : `Skip an annuity at age ${br.purchaseAge}.`,
    summary: `Mortality pooling barely pays before age ${br.ssStartAge}. ${bridgePhrase}${revisitNote}`,
    mobileShort:
      crossoverAge !== null
        ? `Skip now · revisit ~${crossoverAge}`
        : `Skip at age ${br.purchaseAge}`,
  };
}

function buildGeneralSkipVerdict(
  params: SpiaParams,
  ev: SpiaEvaluation,
  crossoverAge: number | null
): SpiaVerdictCopy {
  const wealth = ev.totalWealth;
  const allCareCash = ev.optimal.baseReserveShare >= 0.995;
  const reasons = collectSkipReasons(params, ev);
  const lead =
    reasons.length > 0
      ? `Because of ${joinReasons(reasons.slice(0, 3))}, keeping`
      : "Under these settings, keeping";
  const hasRevisit = !allCareCash && crossoverAge !== null;
  let revisitTail = "";
  if (hasRevisit) {
    revisitTail = ` Revisit around age ${crossoverAge}, when higher mortality credits make a contract worth considering.`;
  } else if (!allCareCash && params.purchaseAge < 80) {
    revisitTail = " Staying invested beats an annuity even at older ages under these settings.";
  }
  const headline = allCareCash
    ? `Skip the annuity and hold ${formatCompactDollars(wealth)} in safe care cash.`
    : hasRevisit
      ? `Skip the annuity for now — revisit around age ${crossoverAge}.`
      : `Skip the annuity and keep ${formatCompactDollars(wealth)} invested.`;
  return {
    headline,
    summary: `${lead} your savings liquid beats locking money into an irreversible paycheck.${revisitTail}`,
    mobileShort: hasRevisit ? `Skip now · revisit ~${crossoverAge}` : "Skip · stay invested",
  };
}

function buildSkipVerdict(
  params: SpiaParams,
  ev: SpiaEvaluation,
  activePresetId: string | null,
  crossoverAge: number | null
): SpiaVerdictCopy {
  const wealth = ev.totalWealth;

  if (params.riskAversion < RISK_NEUTRAL_EPS) {
    return {
      headline: "Stay 100% in stocks and skip an annuity.",
      summary:
        "If market swings and spending cuts do not bother you, staying all in stocks beats locking cash into an annuity on expected wealth.",
      mobileShort: "Skip · 100% stocks",
    };
  }

  if (activePresetId === "social_security_bridge" && params.purchaseAge < params.ssStartAge) {
    const revisitAge = crossoverAge !== null ? Math.max(crossoverAge, params.ssStartAge) : null;
    const revisitNote =
      revisitAge !== null
        ? ` Revisit around age ${revisitAge}, once Social Security is running and mortality credits rise.`
        : "";
    return {
      headline: `Delay Social Security to age ${params.ssStartAge} first.`,
      summary: `Bridging to age ${params.ssStartAge} earns more inflation-adjusted income per dollar than a private insurer offers. Once that ${formatDollars(params.ssAnnualReal)}/yr public floor is locked in, keeping your ${formatCompactDollars(wealth)} invested works just as well.${revisitNote}`,
      mobileShort: `Delay SS to age ${params.ssStartAge}`,
    };
  }

  if (ev.earlyBridge !== null && params.purchaseAge <= 60) {
    return buildEarlyBridgeSkipVerdict(ev, crossoverAge);
  }

  if (params.colaMode === "nominal" && params.inflationRate >= 0.035) {
    const inflPct = (params.inflationRate * 100).toFixed(1);
    const revisitNote =
      crossoverAge !== null
        ? ` Revisit around age ${crossoverAge}, when higher payout rates offset inflation drag.`
        : "";
    return {
      headline: `Skip a fixed-dollar annuity at ${inflPct}% inflation.`,
      summary: `Fixed checks lose buying power every year at ${inflPct}% inflation. Keeping your ${formatCompactDollars(wealth)} invested beats locking into fixed dollars today.${revisitNote}`,
      mobileShort: "Skip · high inflation",
    };
  }

  return buildGeneralSkipVerdict(params, ev, crossoverAge);
}

function buildTraditionalBuyVerdict(
  params: SpiaParams,
  ev: SpiaEvaluation,
  annTrad: number,
  liqTotal: number,
  spiaNet: number
): SpiaVerdictCopy {
  const hasOtherAccounts = params.taxableBalance >= 500 || params.rothBalance >= 500;
  const cappedAtTrad = Math.abs(annTrad - params.traditionalBalance) < 1_000 && hasOtherAccounts;
  if (cappedAtTrad) {
    const stopNote =
      params.taxableBalance >= 500 && ev.pricing.taxableUpfrontRate > 0.0005
        ? ` Stop before touching taxable stock, which triggers a ${(ev.pricing.taxableUpfrontRate * 100).toFixed(1)}% upfront capital-gains tax.`
        : " Keep your remaining accounts invested for tax-free growth and liquidity.";
    return {
      headline: `Put your ${formatCompactDollars(annTrad)} Traditional IRA into an annuity.`,
      summary: `Buying from pre-tax savings owes $0 upfront tax and adds ${formatDollars(spiaNet)}/yr after tax for life.${stopNote}`,
      mobileShort: `Buy ${formatCompactDollars(annTrad)} (Traditional)`,
    };
  }
  return {
    headline: `Buy a ${formatCompactDollars(annTrad)} annuity from your Traditional IRA.`,
    summary: `Buying from pre-tax savings owes $0 upfront tax and adds ${formatDollars(spiaNet)}/yr after tax for life, leaving ${formatCompactDollars(liqTotal)} invested and liquid across your accounts.`,
    mobileShort: `Buy ${formatCompactDollars(annTrad)} (Traditional)`,
  };
}

function buildBuyVerdict(
  params: SpiaParams,
  ev: SpiaEvaluation,
  activePresetId: string | null
): SpiaVerdictCopy {
  const opt = ev.optimal;
  const annTotal = opt.optimalAnnuityShare * ev.totalWealth;
  const liqTotal = Math.max(0, ev.totalWealth - annTotal);
  const {
    annuityTraditionalDollars: annTrad,
    annuityTaxableDollars: annTax,
    annuityRothDollars: annRoth,
  } = opt;
  const spiaNet = opt.initialAfterTaxSpiaIncome;
  const upfrontTax = opt.upfrontTaxCostDollars;

  if (activePresetId === "social_security_bridge" && params.purchaseAge < params.ssStartAge) {
    return {
      headline: `Delay Social Security to ${params.ssStartAge}, then buy a ${formatCompactDollars(annTotal)} annuity.`,
      summary: `Bridging to age ${params.ssStartAge} beats private payouts first. Adding a ${formatCompactDollars(annTotal)} contract pays ${formatDollars(spiaNet)}/yr more after tax while keeping ${formatCompactDollars(liqTotal)} liquid.`,
      mobileShort: `Buy ${formatCompactDollars(annTotal)} after SS delay`,
    };
  }

  const usesTrad = annTrad >= 500;
  const usesTax = annTax >= 500;
  const usesRoth = annRoth >= 500;

  if (usesTrad && !usesTax && !usesRoth) {
    return buildTraditionalBuyVerdict(params, ev, annTrad, liqTotal, spiaNet);
  }
  if (usesTrad && usesTax && !usesRoth) {
    const taxPhrase =
      upfrontTax >= 100
        ? ` (${formatDollars(upfrontTax)} upfront capital-gains tax)`
        : " ($0 upfront capital-gains tax)";
    return {
      headline: `Buy a ${formatCompactDollars(annTotal)} annuity: ${formatCompactDollars(annTrad)} Traditional + ${formatCompactDollars(annTax)} Taxable.`,
      summary: `Uses your Traditional IRA first, then adds ${formatCompactDollars(annTax)} from taxable savings${taxPhrase} for ${formatDollars(spiaNet)}/yr after tax while keeping ${formatCompactDollars(liqTotal)} liquid.`,
      mobileShort: `Buy ${formatCompactDollars(annTotal)} annuity`,
    };
  }
  if (!usesTrad && usesTax && !usesRoth) {
    const taxPhrase =
      upfrontTax >= 100
        ? `Selling taxable shares triggers ${formatDollars(upfrontTax)} in upfront capital-gains tax, adding`
        : "With $0 upfront capital-gains tax in this bracket, this adds";
    return {
      headline: `Buy a ${formatCompactDollars(annTax)} annuity from your taxable account.`,
      summary: `${taxPhrase} ${formatDollars(spiaNet)}/yr after tax for life while keeping ${formatCompactDollars(liqTotal)} liquid.`,
      mobileShort: `Buy ${formatCompactDollars(annTax)} (Taxable)`,
    };
  }
  if (!usesTrad && !usesTax && usesRoth) {
    return {
      headline: `Buy a ${formatCompactDollars(annRoth)} annuity from your Roth IRA.`,
      summary: `Adds ${formatDollars(spiaNet)}/yr tax-free for life while keeping ${formatCompactDollars(liqTotal)} invested. If you also hold pre-tax savings, fund an annuity there first so Roth dollars can keep compounding in stocks.`,
      mobileShort: `Buy ${formatCompactDollars(annRoth)} (Roth)`,
    };
  }
  return {
    headline: `Buy a ${formatCompactDollars(annTotal)} annuity across your accounts.`,
    summary: `Funds from Traditional first, then taxable, then Roth to add ${formatDollars(spiaNet)}/yr after tax for life while keeping ${formatCompactDollars(liqTotal)} liquid.`,
    mobileShort: `Buy ${formatCompactDollars(annTotal)} annuity`,
  };
}

/** Earliest integer purchase age (above current age, up to 80) where buying an annuity turns positive. */
export function findAnnuityCrossoverAge(
  params: SpiaParams,
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS
): number | null {
  if (
    totalWealth(params) < 10_000 ||
    params.purchaseAge >= MAX_PURCHASE_AGE ||
    params.riskAversion < RISK_NEUTRAL_EPS
  ) {
    return null;
  }

  const buysAt = (age: number): boolean => {
    const minPlan = Math.min(110, Math.max(80, age + 5));
    const candidate: SpiaParams = {
      ...params,
      purchaseAge: age,
      planningAge: Math.max(params.planningAge, minPlan),
    };
    return evaluateQuickAnnuityDollars(candidate, anchors) >= 1_000;
  };

  let hitAge: number | null = null;
  let prevAge = params.purchaseAge;
  for (let age = params.purchaseAge + 3; age <= MAX_PURCHASE_AGE; age += 3) {
    if (buysAt(age)) {
      hitAge = age;
      break;
    }
    prevAge = age;
  }
  if (hitAge === null && prevAge < MAX_PURCHASE_AGE && buysAt(MAX_PURCHASE_AGE)) {
    hitAge = MAX_PURCHASE_AGE;
  }
  if (hitAge === null) return null;

  for (let age = prevAge + 1; age < hitAge; age++) {
    if (buysAt(age)) return age;
  }
  return hitAge;
}

export function buildSpiaVerdictCopy(
  params: SpiaParams,
  ev: SpiaEvaluation,
  activePresetId: string | null = null,
  crossoverAge?: number | null
): SpiaVerdictCopy {
  if (ev.totalWealth < 10_000) {
    return {
      headline: "Add retirement savings to compare.",
      summary:
        "Raise any account balance above $0 to see whether an immediate annuity fits your plan and which account to fund it from.",
      mobileShort: "Add savings to compare",
    };
  }

  if (!isAnnuityRecommended(ev)) {
    const resolvedCrossover =
      crossoverAge === undefined ? findAnnuityCrossoverAge(params) : crossoverAge;
    return buildSkipVerdict(params, ev, activePresetId, resolvedCrossover);
  }
  return buildBuyVerdict(params, ev, activePresetId);
}
