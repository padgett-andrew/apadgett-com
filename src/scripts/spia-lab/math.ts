import { BRIDGE_GROWTH_PREMIUM, BRIDGE_GROWTH_VOL, evaluateEarlyRetirementBridge } from "./bridge";
import { optimizeAnnuitization, quickRecommendedAnnuityDollars, solveAew } from "./lifecycle";
import { DEFAULT_MORTALITY_ANCHORS, MAX_PURCHASE_AGE } from "./mortality";
import { HALF_YEAR, priceSpia, tipsLadderPvFactor } from "./pricing";
import {
  EQUITY_100_PREMIUM,
  EQUITY_100_VOL,
  mertonAfterTaxCeReturn,
  PORTFOLIO_60_40_EQUITY_PREMIUM,
  PORTFOLIO_60_40_VOL,
  portfolioTaxDrag,
  RISK_NEUTRAL_EPS,
  totalWealth,
} from "./tax";
import type {
  MortalityAnchors,
  SpiaEvaluation,
  SpiaParams,
  StrategyId,
  StrategySummary,
} from "./types";
import { type LifecycleContext, type PathResult, scoreLifecyclePath } from "./utility";

const EQUITY_WEIGHT_100 = 1;
const EQUITY_WEIGHT_60_40 = 0.6;
const BRIDGE_GROWTH_EQUITY_WEIGHT = 0.8;
const MIN_AMORT_HORIZON = 10;
const MIN_CE_RETURN = -0.9;
const MIN_HALF_GROWTH = 0.3;

function simulateTargetPortfolio(
  ctx: LifecycleContext,
  equityPremium: number,
  volatility: number,
  equityWeight: number
): PathResult {
  const p = ctx.params;
  const baseLiq = ctx.portfolioTax.baseLiquid;
  const wNet = baseLiq.withdrawalNetFactor;
  const n = ctx.curve.midYearSurvival.length;
  const drag =
    baseLiq.taxableAfterTaxWeight *
    portfolioTaxDrag("taxable", equityWeight, p.realRate, p.marginalTaxRate);
  const rCe = mertonAfterTaxCeReturn(p.realRate, p.riskAversion, equityPremium, volatility, drag);
  const halfGrowth = rCe > MIN_CE_RETURN ? (1 + rCe) ** HALF_YEAR : MIN_HALF_GROWTH;
  let bal = ctx.totalWealth;
  const cons: number[] = [];
  const liq: number[] = [];
  let shortfallAge: number | null = null;

  for (let t = 0; t < n; t++) {
    liq.push(bal);
    const ssT = ctx.ssFlows[t] ?? 0;
    const gapNet = Math.max(0, p.targetAnnualSpending - ssT);
    let wantNet: number;
    if (p.riskAversion >= RISK_NEUTRAL_EPS) {
      const remYears = Math.max(MIN_AMORT_HORIZON, p.planningAge - (p.purchaseAge + t));
      wantNet = Math.max(gapNet, (bal * wNet) / tipsLadderPvFactor(remYears, Math.max(0, rCe)));
    } else {
      wantNet = gapNet;
    }
    const wantGross = wantNet / wNet;
    let drawGross = 0;
    if (bal > 1) {
      const maxDraw = bal * halfGrowth;
      drawGross = Math.min(wantGross, maxDraw);
      bal = Math.max(0, (maxDraw - drawGross) * halfGrowth);
    }
    const drawNet = drawGross * wNet;
    if (drawNet < gapNet - 1 && shortfallAge === null) shortfallAge = p.purchaseAge + t;
    cons.push(ssT + drawNet);
  }

  const scored = scoreLifecyclePath(ctx, {
    cons,
    bDrawGross: liq,
    reserveWealthGross: 0,
    guarPvs: new Array<number>(n).fill(0),
    liquidProfile: baseLiq,
  });
  return {
    utility: scored.utility,
    consumption: cons,
    liquidWealth: liq,
    expectedBequest: scored.expBequest,
    depletionAge: shortfallAge,
  };
}

function desiredTipsDrawNet(
  t: number,
  ssT: number,
  cLevel: number,
  ssAnnualReal: number,
  bridgeYears: number,
  wAfter: number,
  pvBridge: number
): number {
  if (cLevel >= ssAnnualReal || bridgeYears === 0) return Math.max(0, cLevel - ssT);
  return t < bridgeYears ? wAfter / pvBridge : 0;
}

function simulateTipsLadder(ctx: LifecycleContext): PathResult {
  const p = ctx.params;
  const baseLiq = ctx.portfolioTax.baseLiquid;
  const wNet = baseLiq.withdrawalNetFactor;
  const rRes = baseLiq.reserveRealReturn;
  const n = ctx.curve.midYearSurvival.length;
  const tipsYears = Math.max(1, p.planningAge - p.purchaseAge);
  const bridgeYears = Math.max(0, Math.min(tipsYears, p.ssStartAge - p.purchaseAge));
  const pvAll = tipsLadderPvFactor(tipsYears, rRes);
  const pvBridge = bridgeYears > 0 ? tipsLadderPvFactor(bridgeYears, rRes) : 0;
  const wAfter = ctx.totalWealth * wNet;
  const cLevel = (wAfter + p.ssAnnualReal * (pvAll - pvBridge)) / pvAll;

  let bal = ctx.totalWealth;
  const cons: number[] = [];
  const liq: number[] = [];
  let shortfallAge: number | null = null;
  const halfGrowth = (1 + rRes) ** HALF_YEAR;

  for (let t = 0; t < n; t++) {
    liq.push(bal);
    const ssT = ctx.ssFlows[t] ?? 0;
    let drawGross = 0;
    if (t < tipsYears && bal > 1) {
      const wantNet = desiredTipsDrawNet(
        t,
        ssT,
        cLevel,
        p.ssAnnualReal,
        bridgeYears,
        wAfter,
        pvBridge
      );
      const wantGross = wantNet / wNet;
      const maxDraw = bal * halfGrowth;
      drawGross = Math.min(wantGross, maxDraw);
      bal = Math.max(0, (maxDraw - drawGross) * halfGrowth);
      if (drawGross * wNet < wantNet - 1 && shortfallAge === null) shortfallAge = p.purchaseAge + t;
    } else if (shortfallAge === null && t >= tipsYears) {
      shortfallAge = p.purchaseAge + t;
    }
    cons.push(ssT + drawGross * wNet);
  }

  const scored = scoreLifecyclePath(ctx, {
    cons,
    bDrawGross: liq,
    reserveWealthGross: 0,
    guarPvs: new Array<number>(n).fill(0),
    liquidProfile: baseLiq,
  });
  return {
    utility: scored.utility,
    consumption: cons,
    liquidWealth: liq,
    expectedBequest: scored.expBequest,
    depletionAge: shortfallAge,
  };
}

function simulatePreSsBridge(ctx: LifecycleContext): PathResult {
  const p = ctx.params;
  const baseLiq = ctx.portfolioTax.baseLiquid;
  const wNet = baseLiq.withdrawalNetFactor;
  const rRes = baseLiq.reserveRealReturn;
  const n = ctx.curve.midYearSurvival.length;
  const bridgeYears = Math.max(1, p.ssStartAge - p.purchaseAge);
  const pvBridge = tipsLadderPvFactor(bridgeYears, rRes);
  const bridgeAnnualNet =
    p.ssAnnualReal > 0 ? Math.min(p.targetAnnualSpending, p.ssAnnualReal) : p.targetAnnualSpending;
  let bridgeBal = Math.min(ctx.totalWealth, (bridgeAnnualNet / wNet) * pvBridge);
  const bridgePayGross = bridgeBal / pvBridge;
  let growthBal = Math.max(0, ctx.totalWealth - bridgeBal);

  const growthDrag =
    baseLiq.taxableAfterTaxWeight *
    portfolioTaxDrag("taxable", BRIDGE_GROWTH_EQUITY_WEIGHT, p.realRate, p.marginalTaxRate);
  const rCeG = mertonAfterTaxCeReturn(
    p.realRate,
    p.riskAversion,
    BRIDGE_GROWTH_PREMIUM,
    BRIDGE_GROWTH_VOL,
    growthDrag
  );
  const hgTips = (1 + rRes) ** HALF_YEAR;
  const hgGrowth = rCeG > MIN_CE_RETURN ? (1 + rCeG) ** HALF_YEAR : MIN_HALF_GROWTH;
  const cons: number[] = [];
  const liq: number[] = [];
  let shortfallAge: number | null = null;

  for (let t = 0; t < n; t++) {
    liq.push(bridgeBal + growthBal);
    const ssT = ctx.ssFlows[t] ?? 0;
    let drawB = 0;
    if (t < bridgeYears && bridgeBal > 1) {
      const maxB = bridgeBal * hgTips;
      drawB = Math.min(bridgePayGross, maxB);
      bridgeBal = Math.max(0, (maxB - drawB) * hgTips);
    }

    const gapGNet = Math.max(0, p.targetAnnualSpending - ssT - drawB * wNet);
    let wantGNet: number;
    if (p.riskAversion >= RISK_NEUTRAL_EPS) {
      const remYears = Math.max(MIN_AMORT_HORIZON, p.planningAge - (p.purchaseAge + t));
      wantGNet = Math.max(
        gapGNet,
        (growthBal * wNet) / tipsLadderPvFactor(remYears, Math.max(0, rCeG))
      );
    } else {
      wantGNet = gapGNet;
    }
    const wantGGross = wantGNet / wNet;

    let drawG = 0;
    if (growthBal > 1) {
      const maxG = growthBal * hgGrowth;
      drawG = Math.min(wantGGross, maxG);
      growthBal = Math.max(0, (maxG - drawG) * hgGrowth);
    }

    const totalInc = ssT + (drawB + drawG) * wNet;
    if (totalInc < p.targetAnnualSpending - 1 && shortfallAge === null) {
      shortfallAge = p.purchaseAge + t;
    }
    cons.push(totalInc);
  }

  const scored = scoreLifecyclePath(ctx, {
    cons,
    bDrawGross: liq,
    reserveWealthGross: 0,
    guarPvs: new Array<number>(n).fill(0),
    liquidProfile: baseLiq,
  });
  return {
    utility: scored.utility,
    consumption: cons,
    liquidWealth: liq,
    expectedBequest: scored.expBequest,
    depletionAge: shortfallAge,
  };
}

export function evaluateSpia(
  params: SpiaParams,
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS,
  includeStrategies = false
): SpiaEvaluation {
  const wealth = totalWealth(params);
  const pricing = priceSpia(params, anchors);
  const earlyBridge = evaluateEarlyRetirementBridge(params, anchors);

  if (wealth < 10_000) {
    return {
      totalWealth: wealth,
      pricing,
      optimal: {
        optimalAnnuityShare: 0,
        optimalReserveShare: 0,
        optimalDrawdownShare: 0,
        baseReserveShare: 0,
        annuityTraditionalDollars: 0,
        annuityTaxableDollars: 0,
        annuityRothDollars: 0,
        liquidTraditionalDollars: params.traditionalBalance,
        liquidTaxableDollars: params.taxableBalance,
        liquidRothDollars: params.rothBalance,
        effectiveAfterTaxMwr: pricing.afterTaxMwrBuyer,
        liquidEquityWeight: 0.6,
        liquidCeRealReturn: params.realRate,
        upfrontTaxCostDollars: 0,
        initialAfterTaxSpiaIncome: 0,
        initialAfterTaxGuaranteedIncome:
          params.purchaseAge >= params.ssStartAge ? params.ssAnnualReal : 0,
        aewOptimal: 1,
        aewFullSpia: 1,
        welfareGainDollars: 0,
        guaranteedFloorShareAt85: 0,
      },
      strategies: [],
      earlyBridge,
    };
  }

  const { optimal, optPath, fullPath, basePath, ctx } = optimizeAnnuitization(
    params,
    pricing,
    anchors,
    includeStrategies,
    true
  );

  if (!includeStrategies) {
    return { totalWealth: wealth, pricing, optimal, strategies: [], earlyBridge };
  }

  const pathEq = simulateTargetPortfolio(
    ctx,
    EQUITY_100_PREMIUM,
    EQUITY_100_VOL,
    EQUITY_WEIGHT_100
  );
  const aewEq = solveAew(ctx, pathEq.utility, basePath.utility);

  const path6040 = simulateTargetPortfolio(
    ctx,
    PORTFOLIO_60_40_EQUITY_PREMIUM,
    PORTFOLIO_60_40_VOL,
    EQUITY_WEIGHT_60_40
  );
  const aew6040 = solveAew(ctx, path6040.utility, basePath.utility);

  const pathTips = simulateTipsLadder(ctx);
  const aewTips = solveAew(ctx, pathTips.utility, basePath.utility);

  const hasBridge = params.purchaseAge < params.ssStartAge && params.ssAnnualReal > 0;
  const pathBridge = hasBridge ? simulatePreSsBridge(ctx) : null;
  const aewBridge = pathBridge ? solveAew(ctx, pathBridge.utility, basePath.utility) : null;

  const n = ctx.curve.midYearSurvival.length;
  const idx80 = Math.max(0, Math.min(n - 1, 80 - params.purchaseAge));
  const idx85 = Math.max(0, Math.min(n - 1, 85 - params.purchaseAge));
  const idx95 = Math.max(0, Math.min(n - 1, 95 - params.purchaseAge));

  const row = (
    strategyId: StrategyId,
    label: string,
    annuityShare: number,
    path: PathResult,
    aew: number
  ): StrategySummary => ({
    strategyId,
    label,
    annuityShare,
    initialAnnualRealIncome: path.consumption[0] ?? 0,
    incomeAt85Real: path.consumption[idx85] ?? 0,
    incomeAt95Real: path.consumption[idx95] ?? 0,
    expectedRealBequest: path.expectedBequest,
    liquidityAtAge80: path.liquidWealth[idx80] ?? 0,
    aew,
    shortfallAge:
      strategyId !== "optimal_partial_spia" && strategyId !== "full_spia"
        ? path.depletionAge
        : null,
  });

  const midRow =
    pathBridge !== null && aewBridge !== null
      ? row(
          "pre_ss_bridge",
          `Bridge + stocks (${params.purchaseAge}–${params.ssStartAge})`,
          0,
          pathBridge,
          aewBridge
        )
      : row("tips_ladder", `Bond ladder to ${params.planningAge}`, 0, pathTips, aewTips);

  const strategies: StrategySummary[] = [
    row("equities_100", "100% equities", 0, pathEq, aewEq),
    row("self_insure_60_40", "60/40 portfolio", 0, path6040, aew6040),
    midRow,
    row(
      "optimal_partial_spia",
      `Suggested split (${Math.round(optimal.optimalAnnuityShare * 100)}%)`,
      optimal.optimalAnnuityShare,
      optPath,
      optimal.aewOptimal
    ),
    row("full_spia", "Full annuity (100%)", 1, fullPath, optimal.aewFullSpia),
  ];

  return { totalWealth: wealth, pricing, optimal, strategies, earlyBridge };
}

export function evaluateQuickAnnuityDollars(
  params: SpiaParams,
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS
): number {
  if (totalWealth(params) < 10_000) return 0;
  const pricing = priceSpia(params, anchors);
  return quickRecommendedAnnuityDollars(params, pricing, anchors);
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
