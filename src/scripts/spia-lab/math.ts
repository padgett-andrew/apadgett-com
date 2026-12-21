import {
  type LifecycleContext,
  optimizeAnnuitization,
  type PathResult,
  scoreLifecyclePath,
  solveAew,
} from "./lifecycle";
import { DEFAULT_MORTALITY_ANCHORS, survivalCurve } from "./mortality";
import { HALF_YEAR, priceSpia } from "./pricing";
import type {
  HealthSweepPoint,
  MortalityAnchors,
  SpiaEvaluation,
  SpiaParams,
  StrategyId,
  StrategySummary,
  TrajectoryPoint,
} from "./types";

const PORTFOLIO_60_40_EQUITY_PREMIUM = 0.024;
const PORTFOLIO_60_40_VOL = 0.115;
const SAFE_WITHDRAWAL_RATE = 0.04;
const TRAJECTORY_MAX_AGE = 100;

const HEALTH_SWEEP_GRID: readonly number[] = Array.from({ length: 20 }, (_, k) =>
  Number((0.65 + 0.05 * k).toFixed(2))
);

function simulateFixedRealDrawdown(
  ctx: LifecycleContext,
  initialWithdrawal: number,
  realReturn: number,
  maxWithdrawalYears: number | null
): PathResult {
  const n = ctx.curve.midYearSurvival.length;
  let bal = ctx.params.wealth;
  const cons: number[] = [];
  const liq: number[] = [];
  let shortfallAge: number | null = null;
  const halfGrowth = (1 + realReturn) ** HALF_YEAR;

  for (let t = 0; t < n; t++) {
    liq.push(bal);
    const allowed = maxWithdrawalYears === null || t < maxWithdrawalYears;
    let draw = 0;
    if (allowed && bal > 1) {
      const maxDraw = bal * halfGrowth;
      draw = Math.min(initialWithdrawal, maxDraw);
      bal = Math.max(0, (maxDraw - draw) * halfGrowth);
      if (draw < initialWithdrawal - 1 && shortfallAge === null) {
        shortfallAge = ctx.params.purchaseAge + t;
      }
    } else if (shortfallAge === null && maxWithdrawalYears !== null && t >= maxWithdrawalYears) {
      shortfallAge = ctx.params.purchaseAge + t;
    }
    cons.push(ctx.params.ssAnnualReal + draw);
  }

  const scored = scoreLifecyclePath(ctx, cons, liq, 0, new Array<number>(n).fill(0));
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
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS
): SpiaEvaluation {
  const pricing = priceSpia(params, anchors);
  const { optimal, optPath, fullPath, basePath, ctx } = optimizeAnnuitization(
    params,
    pricing,
    anchors,
    true
  );
  const curvePop = survivalCurve(params.purchaseAge, params.sex, "general_pop", 1, anchors);

  const rCe6040 =
    params.realRate +
    PORTFOLIO_60_40_EQUITY_PREMIUM -
    0.5 * params.riskAversion * PORTFOLIO_60_40_VOL ** 2;
  const path6040 = simulateFixedRealDrawdown(
    ctx,
    SAFE_WITHDRAWAL_RATE * params.wealth,
    rCe6040,
    null
  );
  const aew6040 = solveAew(ctx, path6040.utility, basePath.utility);

  const tipsYears = Math.max(1, params.planningAge - params.purchaseAge);
  const pathTips = simulateFixedRealDrawdown(
    ctx,
    pricing.tipsLadderPayoutRate * params.wealth,
    params.realRate,
    tipsYears
  );
  const aewTips = solveAew(ctx, pathTips.utility, basePath.utility);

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
      strategyId === "self_insure_60_40" || strategyId === "tips_ladder" ? path.depletionAge : null,
  });

  const optPct = Math.round(optimal.optimalAnnuityShare * 100);
  const optLabel =
    optPct === 0 || optPct === 100 ? `Suggested plan (${optPct}%)` : `Suggested split (${optPct}%)`;

  const strategies: StrategySummary[] = [
    row("self_insure_60_40", "60/40 portfolio (4% rule)", 0, path6040, aew6040),
    row("tips_ladder", `Bond ladder to age ${params.planningAge}`, 0, pathTips, aewTips),
    row("optimal_partial_spia", optLabel, optimal.optimalAnnuityShare, optPath, optimal.aewOptimal),
    row("full_spia", "Full annuity (100%)", 1, fullPath, optimal.aewFullSpia),
  ];

  const endAge = Math.min(TRAJECTORY_MAX_AGE, params.purchaseAge + n - 1);
  const nTraj = endAge - params.purchaseAge + 1;
  const trajectory: TrajectoryPoint[] = [];
  for (let t = 0; t < nTraj; t++) {
    trajectory.push({
      age: params.purchaseAge + t,
      survivalBuyer: ctx.curve.survival[t] ?? 0,
      survivalGeneralPop: curvePop.survival[t] ?? 0,
      incomeTipsLadder: pathTips.consumption[t] ?? 0,
      incomeOptimalSpia: optPath.consumption[t] ?? 0,
      incomeFullSpia: fullPath.consumption[t] ?? 0,
      incomeSsFloor: params.ssAnnualReal,
    });
  }

  return { pricing, optimal, strategies, trajectory };
}

export function evaluateHealthPoint(
  params: SpiaParams,
  healthMultiplier: number,
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS,
  computeAew = true
): HealthSweepPoint {
  const pH: SpiaParams = { ...params, healthMultiplier };
  const pr = priceSpia(pH, anchors);
  const { optimal } = optimizeAnnuitization(pH, pr, anchors, false, computeAew);
  return {
    healthMultiplier,
    expectedAge: params.purchaseAge + pr.lifeExpectancyBuyer,
    mwrBuyer: pr.mwrBuyer,
    optimalAnnuityShare: optimal.optimalAnnuityShare,
    aewOptimal: optimal.aewOptimal,
    lifeExpectancy: pr.lifeExpectancyBuyer,
    breakevenPvAge: pr.breakevenPvAge,
  };
}

export function buildHealthSweep(
  params: SpiaParams,
  grid: readonly number[] = HEALTH_SWEEP_GRID,
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS,
  computeAew = true
): HealthSweepPoint[] {
  return grid.map((h) => evaluateHealthPoint(params, h, anchors, computeAew));
}
