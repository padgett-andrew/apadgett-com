import fs from "node:fs";
import path from "node:path";
import {
  evaluateEarlyRetirementBridge,
  evaluateQuickAnnuityDollars,
  evaluateQuickAnnuityDollarsBatch,
  evaluateSpia,
  initDecisionEngine,
  priceSpia,
  type SpiaParams,
  survivalCurve,
  totalWealth,
} from "@apadgett/decision-engine/studies";
import { beforeAll, describe, expect, it } from "vitest";
import spiaData from "../src/data/decision-lab-spia.json";
import { computeAllocationSegments } from "../src/scripts/spia-lab/allocation-bar";
import {
  buildAccountActionRows,
  formatBequestLabel,
  formatBreakevenDisplay,
  formatGuaranteedPaycheck,
  formatLiquidKeptDisplay,
  formatSafetyLabel,
  formatSpiaPresetName,
  isAnnuityRecommended,
  recommendedAnnuityDollars,
} from "../src/scripts/spia-lab/copy";
import { SPIA_RUNTIME_DATA } from "../src/scripts/spia-lab/runtime-data";
import {
  ACCOUNT_SLIDER_MAX,
  accountBalanceToSliderIndex,
  chartFracToHealth,
  HEALTH_SLIDER_MAX,
  healthToChartFrac,
  healthToSliderPos,
  sliderIndexToAccountBalance,
  sliderPosToHealth,
} from "../src/scripts/spia-lab/scales";
import {
  buildSparklineSeries,
  computeSparklineGeometry,
  SPARKLINE_KEYS,
} from "../src/scripts/spia-lab/sparklines";
import {
  isSpiaParamsEqualToPreset,
  parseSpiaUrlState,
  serializeSpiaUrlState,
  spiaPresetToParams,
} from "../src/scripts/spia-lab/url-state";
import { buildSpiaVerdictCopy, findAnnuityCrossoverAge } from "../src/scripts/spia-lab/verdict";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");

function presetParams(
  preset: (typeof spiaData.presets)[number],
  overrides: Partial<SpiaParams> = {}
): SpiaParams {
  return {
    ...spiaPresetToParams({
      id: preset.id,
      short_name: preset.short_name,
      parameters: preset.parameters,
    }),
    ...overrides,
  };
}

describe("Decision Lab Study 03 (Immediate Annuities) multi-account parity & NYT UX", () => {
  beforeAll(async () => {
    await initDecisionEngine();
  });

  it("matches Python pricing, after-tax MWR, exclusion ratios, breakevens, and survival across all 7 presets", () => {
    expect(spiaData.presets).toHaveLength(7);
    for (const preset of spiaData.presets) {
      const pr = priceSpia(presetParams(preset));
      const py = preset.pricing;

      expect(pr.fairPayoutRateGeneralPop, `${preset.id} fair pop`).toBeCloseTo(
        py.fair_payout_rate_general_pop,
        4
      );
      expect(pr.fairPayoutRateAnnuitant, `${preset.id} fair ann`).toBeCloseTo(
        py.fair_payout_rate_annuitant,
        4
      );
      expect(pr.marketPayoutRate, `${preset.id} market rate`).toBeCloseTo(py.market_payout_rate, 4);
      expect(pr.tipsLadderPayoutRate, `${preset.id} tips rate`).toBeCloseTo(
        py.tips_ladder_payout_rate,
        4
      );
      expect(pr.mwrGeneralPop, `${preset.id} MWR pop`).toBeCloseTo(py.mwr_general_pop, 4);
      expect(pr.mwrBuyer, `${preset.id} MWR buyer`).toBeCloseTo(py.mwr_buyer, 4);
      expect(pr.afterTaxMwrBuyer, `${preset.id} after-tax MWR`).toBeCloseTo(
        py.after_tax_mwr_buyer,
        4
      );
      expect(pr.exclusionRatio, `${preset.id} exclusion ratio`).toBeCloseTo(py.exclusion_ratio, 4);
      expect(pr.basisRecoveryYears, `${preset.id} recovery yrs`).toBe(py.basis_recovery_years);
      expect(pr.upfrontTaxRate, `${preset.id} upfront tax`).toBeCloseTo(py.upfront_tax_rate, 4);
      expect(pr.ltcgRate, `${preset.id} ltcg rate`).toBeCloseTo(py.ltcg_rate, 4);
      expect(pr.adverseSelectionWedge, `${preset.id} adv wedge`).toBeCloseTo(
        py.adverse_selection_wedge,
        4
      );
      expect(pr.healthSelectionEdge, `${preset.id} health edge`).toBeCloseTo(
        py.health_selection_edge,
        4
      );
      expect(pr.breakevenRealAge, `${preset.id} BE real`).toBeCloseTo(py.breakeven_real_age, 2);
      expect(pr.breakevenPvAge, `${preset.id} BE PV`).toBeCloseTo(py.breakeven_pv_age, 2);
      expect(pr.lifeExpectancyBuyer, `${preset.id} e_x buyer`).toBeCloseTo(
        py.life_expectancy_buyer,
        2
      );
      expect(pr.probSurvive90, `${preset.id} S(90)`).toBeCloseTo(py.prob_survive_90, 4);
    }
  });

  it("matches Python multi-account optimal splits, per-account dollars, after-tax guarantees, and 5 strategies across all 7 presets (< 1e-4)", () => {
    for (const preset of spiaData.presets) {
      const params = presetParams(preset);
      const ev = evaluateSpia(params, undefined, true);
      const pyOpt = preset.optimal;

      expect(ev.optimal.optimalAnnuityShare, `${preset.id} alpha*`).toBeCloseTo(
        pyOpt.optimal_annuity_share,
        4
      );
      expect(ev.optimal.optimalReserveShare, `${preset.id} reserve*`).toBeCloseTo(
        pyOpt.optimal_reserve_share,
        4
      );
      expect(ev.optimal.optimalDrawdownShare, `${preset.id} drawdown*`).toBeCloseTo(
        pyOpt.optimal_drawdown_share,
        4
      );
      expect(ev.optimal.annuityTraditionalDollars, `${preset.id} ann trad`).toBeCloseTo(
        pyOpt.annuity_traditional_dollars,
        0
      );
      expect(ev.optimal.annuityTaxableDollars, `${preset.id} ann tax`).toBeCloseTo(
        pyOpt.annuity_taxable_dollars,
        0
      );
      expect(ev.optimal.annuityRothDollars, `${preset.id} ann roth`).toBeCloseTo(
        pyOpt.annuity_roth_dollars,
        0
      );
      expect(ev.optimal.effectiveAfterTaxMwr, `${preset.id} eff MWR`).toBeCloseTo(
        pyOpt.effective_after_tax_mwr,
        4
      );
      expect(ev.optimal.upfrontTaxCostDollars, `${preset.id} upfront tax $`).toBeCloseTo(
        pyOpt.upfront_tax_cost_dollars,
        0
      );
      expect(ev.optimal.liquidEquityWeight, `${preset.id} w_eq`).toBeCloseTo(
        pyOpt.liquid_equity_weight,
        4
      );
      expect(ev.optimal.liquidCeRealReturn, `${preset.id} r_liq`).toBeCloseTo(
        pyOpt.liquid_ce_real_return,
        4
      );
      expect(ev.optimal.initialAfterTaxSpiaIncome, `${preset.id} init spia`).toBeCloseTo(
        pyOpt.initial_after_tax_spia_income,
        0
      );
      expect(ev.optimal.initialAfterTaxGuaranteedIncome, `${preset.id} init guar`).toBeCloseTo(
        pyOpt.initial_after_tax_guaranteed_income,
        0
      );
      expect(ev.optimal.aewOptimal, `${preset.id} AEW opt`).toBeCloseTo(pyOpt.aew_optimal, 4);
      expect(ev.optimal.aewFullSpia, `${preset.id} AEW full`).toBeCloseTo(pyOpt.aew_full_spia, 4);
      expect(ev.optimal.welfareGainDollars, `${preset.id} gain $`).toBeCloseTo(
        pyOpt.welfare_gain_dollars,
        -1
      );

      // Quick sparkline helper must agree closely with full evaluation
      const quick = evaluateQuickAnnuityDollars(params);
      expect(quick, `${preset.id} quick sparkline dollars`).toBeCloseTo(
        recommendedAnnuityDollars(ev),
        -1
      );

      const segs = computeAllocationSegments(params, ev);
      expect(
        segs.reduce((sum, s) => sum + s.pct, 0),
        `${preset.id} alloc bar sum`
      ).toBe(100);

      expect(ev.strategies).toHaveLength(5);
      for (const pyRow of preset.strategies) {
        const tsRow = ev.strategies.find((s) => s.strategyId === pyRow.strategy_id);
        expect(tsRow, `${preset.id} missing ${pyRow.strategy_id}`).toBeDefined();
        if (!tsRow) continue;
        expect(tsRow.aew, `${preset.id} ${pyRow.strategy_id} AEW`).toBeCloseTo(pyRow.aew, 4);
        expect(
          tsRow.initialAnnualRealIncome,
          `${preset.id} ${pyRow.strategy_id} init income`
        ).toBeCloseTo(pyRow.initial_annual_real_income, 0);
        expect(tsRow.incomeAt95Real, `${preset.id} ${pyRow.strategy_id} age 95`).toBeCloseTo(
          pyRow.income_at_95_real,
          0
        );
      }
    }
  });

  it("matches Python asset_location_comparison (< 1e-4) and enforces sequential Traditional-first waterfall", () => {
    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;
    const assetLoc = spiaData.asset_location_comparison;
    expect(assetLoc.accounts).toHaveLength(3);

    const singleAccountBalances = (acctType: string, amount: number) => ({
      traditionalBalance: acctType === "traditional_ira" ? amount : 0,
      taxableBalance: acctType === "taxable" ? amount : 0,
      rothBalance: acctType === "roth_ira" ? amount : 0,
    });

    for (const pyAcct of assetLoc.accounts) {
      const acctParams = presetParams(baseline, {
        ...singleAccountBalances(pyAcct.account_type, 500_000),
        marginalTaxRate: assetLoc.marginal_tax_rate,
        embeddedGainShare: assetLoc.embedded_gain_share,
      });
      const ev = evaluateSpia(acctParams, undefined, true);

      expect(ev.pricing.afterTaxMwrBuyer, `${pyAcct.account_type} after-tax MWR`).toBeCloseTo(
        pyAcct.after_tax_mwr_buyer,
        4
      );
      expect(ev.pricing.upfrontTaxRate, `${pyAcct.account_type} upfront tax`).toBeCloseTo(
        pyAcct.upfront_tax_rate,
        4
      );
      expect(ev.pricing.exclusionRatio, `${pyAcct.account_type} excl ratio`).toBeCloseTo(
        pyAcct.exclusion_ratio,
        4
      );
      expect(ev.pricing.basisRecoveryYears, `${pyAcct.account_type} rec yrs`).toBe(
        pyAcct.basis_recovery_years
      );
      expect(ev.optimal.optimalAnnuityShare, `${pyAcct.account_type} alpha*`).toBeCloseTo(
        pyAcct.optimal_annuity_share,
        4
      );
      expect(ev.optimal.aewOptimal, `${pyAcct.account_type} AEW opt`).toBeCloseTo(
        pyAcct.aew_optimal,
        4
      );
      expect(ev.optimal.aewFullSpia, `${pyAcct.account_type} AEW full`).toBeCloseTo(
        pyAcct.aew_full_spia,
        4
      );
      expect(
        ev.optimal.initialAfterTaxGuaranteedIncome,
        `${pyAcct.account_type} guaranteed income`
      ).toBeCloseTo(pyAcct.initial_after_tax_guaranteed_income, 0);
    }

    // Multi-account Traditional-cap boundary: $100k Trad / $300k Taxable / $100k Roth stops cleanly at $100k Trad
    const cappedParams = presetParams(baseline, {
      traditionalBalance: 100_000,
      taxableBalance: 300_000,
      rothBalance: 100_000,
    });
    const cappedEval = evaluateSpia(cappedParams);
    expect(isAnnuityRecommended(cappedEval)).toBe(true);
    expect(cappedEval.optimal.annuityTraditionalDollars).toBeCloseTo(100_000, 0);
    expect(cappedEval.optimal.annuityTaxableDollars).toBe(0);
    expect(cappedEval.optimal.annuityRothDollars).toBe(0);
    expect(cappedEval.optimal.upfrontTaxCostDollars).toBe(0);
    const cappedVerdict = buildSpiaVerdictCopy(cappedParams, cappedEval);
    expect(cappedVerdict.headline).toBe("Put your $100k Traditional IRA into an annuity.");
    expect(cappedVerdict.summary).toContain("6.0% upfront capital-gains tax");

    const cappedRows = buildAccountActionRows(cappedParams, cappedEval);
    expect(cappedRows.map((r) => [r.id, r.usesAnnuity])).toEqual([
      ["traditional", true],
      ["taxable", false],
      ["roth", false],
    ]);
    expect(cappedRows[0]?.actionText).toContain("All $100k");
    expect(cappedRows[1]?.actionText).toContain("Keep all $300k invested");
    expect(cappedRows[2]?.actionText).toContain("Keep all $100k invested");
  });

  it("handles zero-wealth guard, early-retirement bridge, risk-neutral equities, and edge-case verdicts cleanly", () => {
    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;
    const zeroParams = presetParams(baseline, {
      traditionalBalance: 0,
      taxableBalance: 0,
      rothBalance: 0,
    });
    const zeroEval = evaluateSpia(zeroParams);
    expect(totalWealth(zeroParams)).toBe(0);
    expect(isAnnuityRecommended(zeroEval)).toBe(false);
    expect(evaluateQuickAnnuityDollars(zeroParams)).toBe(0);
    expect(buildSpiaVerdictCopy(zeroParams, zeroEval).headline).toBe(
      "Add retirement savings to compare."
    );
    expect(buildAccountActionRows(zeroParams, zeroEval)).toEqual([]);
    expect(formatLiquidKeptDisplay(zeroEval).value).toBe("$0");

    // Early retiree (age 50): $0 annuity, Treasury bridge + invested allocation bar
    const earlyPreset = spiaData.presets.find((p) => p.id === "early_retiree_50")!;
    const earlyParams = presetParams(earlyPreset);
    const earlyEval = evaluateSpia(earlyParams);
    const pyBridge = spiaData.early_retirement_bridge;
    const tsBridge = evaluateEarlyRetirementBridge(earlyParams);
    expect(tsBridge).not.toBeNull();
    if (tsBridge) {
      expect(tsBridge.tipsBridgeCost).toBeCloseTo(pyBridge.tips_bridge_cost, 0);
      expect(tsBridge.periodCertainSpiaCost).toBeCloseTo(pyBridge.period_certain_spia_cost, 0);
      expect(tsBridge.periodCertainMortalityCreditBps).toBe(0);
      expect(tsBridge.tempLifeMortalityCreditBps).toBeCloseTo(
        pyBridge.temp_life_mortality_credit_bps,
        1
      );
      expect(tsBridge.remainingInvestableWealth).toBeCloseTo(
        pyBridge.remaining_investable_wealth,
        0
      );
    }
    expect(earlyEval.optimal.optimalAnnuityShare).toBe(0);
    expect(isAnnuityRecommended(earlyEval)).toBe(false);
    expect(computeAllocationSegments(earlyParams, earlyEval).map((s) => [s.id, s.pct])).toEqual([
      ["annuity", 0],
      ["invested", 76],
      ["bridge", 24],
    ]);
    expect(formatGuaranteedPaycheck(earlyParams, earlyEval).value).toBe("$32,000/yr");
    expect(findAnnuityCrossoverAge(earlyParams)).toBe(67);
    const earlyVerdict = buildSpiaVerdictCopy(earlyParams, earlyEval, earlyPreset.id);
    expect(earlyVerdict.headline).toBe("Skip an annuity at age 50 — revisit around age 67.");
    expect(earlyVerdict.summary).toContain("around age 67");
    expect(earlyVerdict.mobileShort).toBe("Skip now · revisit ~67");

    // Age-55 early retiree shows exact revisit crossover age
    const age55Params = presetParams(earlyPreset, { purchaseAge: 55 });
    const age55Eval = evaluateSpia(age55Params);
    expect(isAnnuityRecommended(age55Eval)).toBe(false);
    expect(findAnnuityCrossoverAge(age55Params)).toBe(67);
    expect(buildSpiaVerdictCopy(age55Params, age55Eval).headline).toBe(
      "Skip an annuity at age 55 — revisit around age 67."
    );

    // Average-health 65-year-old skips today but crosses over at age 72
    const avgPreset = spiaData.presets.find((p) => p.id === "adverse_selection_avg")!;
    const avgParams = presetParams(avgPreset);
    const avgEval = evaluateSpia(avgParams);
    expect(findAnnuityCrossoverAge(avgParams)).toBe(72);
    expect(buildSpiaVerdictCopy(avgParams, avgEval).headline).toBe(
      "Skip the annuity for now — revisit around age 72."
    );

    // Strong bequest + high care risk never flips even by age 80
    const beqPreset = spiaData.presets.find((p) => p.id === "bequest_and_liquidity")!;
    const beqParams = presetParams(beqPreset);
    const beqEval = evaluateSpia(beqParams);
    expect(findAnnuityCrossoverAge(beqParams)).toBeNull();
    expect(buildSpiaVerdictCopy(beqParams, beqEval).summary).toContain(
      "even at older ages under these settings"
    );

    // Risk-neutral -> 100% stocks, 0% annuity, no revisit age
    const rnParams = presetParams(baseline, { riskAversion: 0 });
    const rnEval = evaluateSpia(rnParams);
    expect(isAnnuityRecommended(rnEval)).toBe(false);
    expect(findAnnuityCrossoverAge(rnParams)).toBeNull();
    expect(buildSpiaVerdictCopy(rnParams, rnEval).headline).toContain("100% in stocks");
    expect(computeAllocationSegments(rnParams, rnEval).map((s) => [s.id, s.pct])).toEqual([
      ["annuity", 0],
      ["invested", 100],
    ]);

    // Delay Social Security preset & high-inflation fixed check skip cleanly
    const ssPreset = spiaData.presets.find((p) => p.id === "social_security_bridge")!;
    const ssParams = presetParams(ssPreset);
    const ssEval = evaluateSpia(ssParams);
    expect(isAnnuityRecommended(ssEval)).toBe(false);
    const ssVerdict = buildSpiaVerdictCopy(ssParams, ssEval, ssPreset.id);
    expect(ssVerdict.headline).toContain("Delay Social Security to age 70 first");
    expect(ssVerdict.summary).toContain("Revisit around age 70");

    const inflPreset = spiaData.presets.find((p) => p.id === "inflation_shock")!;
    const inflParams = presetParams(inflPreset);
    const inflEval = evaluateSpia(inflParams);
    expect(isAnnuityRecommended(inflEval)).toBe(false);
    expect(buildSpiaVerdictCopy(inflParams, inflEval, inflPreset.id).headline).toContain(
      "inflation"
    );

    // No break-even display when extreme tax + load + inflation kills PV recovery
    const noBeParams = presetParams(baseline, {
      traditionalBalance: 0,
      taxableBalance: 500_000,
      rothBalance: 0,
      marginalTaxRate: 0.37,
      embeddedGainShare: 0.8,
      insurerLoad: 0.12,
      colaMode: "nominal",
      inflationRate: 0.06,
      realRate: 0.04,
    });
    const noBeEval = evaluateSpia(noBeParams);
    expect(formatBreakevenDisplay(noBeEval).value).toBe("No break-even");

    // Scales & mortality age 40-80 checks
    const male40 = survivalCurve(40, "male", "general_pop", 1);
    const female40 = survivalCurve(40, "female", "general_pop", 1);
    expect(female40.lifeExpectancy).toBeGreaterThan(male40.lifeExpectancy);
    expect(sliderIndexToAccountBalance(0)).toBe(0);
    expect(sliderIndexToAccountBalance(ACCOUNT_SLIDER_MAX)).toBe(5_000_000);
    expect(sliderIndexToAccountBalance(accountBalanceToSliderIndex(1_100_000))).toBe(1_100_000);
    expect(sliderPosToHealth(0)).toBe(3.5);
    expect(sliderPosToHealth(HEALTH_SLIDER_MAX)).toBe(0.25);
    expect(chartFracToHealth(healthToChartFrac(1.0))).toBeCloseTo(1.0, 2);
    expect(healthToSliderPos(1.0)).toBeGreaterThan(80);
    expect(healthToSliderPos(1.0)).toBeLessThan(110);

    // Tier labels
    expect(formatBequestLabel(0)).toBe("None");
    expect(formatBequestLabel(0.6)).toBe("Modest");
    expect(formatBequestLabel(3.5)).toBe("Strong");
    expect(formatSafetyLabel(0)).toBe("Risk-neutral");
    expect(formatSafetyLabel(2.0)).toBe("Balanced");
    expect(formatSafetyLabel(3.0)).toBe("Cautious");
    expect(formatSafetyLabel(6.0)).toBe("Safety-first");
  });

  it("builds valid NYT sensitivity sparkline series & SVG geometry across all 7 primary sliders", () => {
    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;
    const params = presetParams(baseline);
    const ev = evaluateSpia(params);
    const curDollars = recommendedAnnuityDollars(ev);

    expect(SPARKLINE_KEYS).toHaveLength(7);
    for (const key of SPARKLINE_KEYS) {
      const series = buildSparklineSeries(key, params, curDollars);
      expect(series.points.length, `${key} points`).toBeGreaterThanOrEqual(17);
      expect(series.currentDollars, `${key} current dollars`).toBeCloseTo(curDollars, 1);
      const exactVertex = series.points.find(
        (pt) => Math.abs(pt.xFrac - series.currentXFrac) < 1e-4
      );
      expect(exactVertex, `${key} missing exact current vertex on curve`).toBeDefined();
      expect(exactVertex?.annuityDollars, `${key} current vertex matches dot`).toBeCloseTo(
        curDollars,
        1
      );

      const geom = computeSparklineGeometry(series, 220);
      expect(geom.width).toBe(220);
      expect(geom.height).toBe(54);
      expect(geom.linePath.startsWith("M")).toBe(true);
      expect(Number.isFinite(geom.currentX)).toBe(true);
      expect(Number.isFinite(geom.currentY)).toBe(true);
      expect(geom.peakLabel.length).toBeGreaterThan(4);
    }

    // Traditional sparkline should rise as Traditional IRA balance grows
    const tradSeries = buildSparklineSeries("traditional", params, curDollars);
    expect(tradSeries.points[0]?.annuityDollars).toBe(0);
    expect(tradSeries.maxDollars).toBeGreaterThan(150_000);

    // Health sparkline should show 0 at shortest life (left) and positive at longest life (right)
    const healthSeries = buildSparklineSeries("health", params, curDollars);
    expect(healthSeries.points[0]?.annuityDollars).toBe(0);
    expect(healthSeries.points[healthSeries.points.length - 1]?.annuityDollars).toBeGreaterThan(
      150_000
    );
    expect(healthSeries.refLabel).toBe("Avg");

    // Batch WASM helper matches scalar evaluation
    const batchInputs = [
      params,
      { ...params, traditionalBalance: 0, taxableBalance: 0, rothBalance: 0 },
    ];
    const batchOut = evaluateQuickAnnuityDollarsBatch(batchInputs);
    expect(batchOut).toBeInstanceOf(Float64Array);
    expect(batchOut).toHaveLength(2);
    expect(batchOut[0]).toBeCloseTo(evaluateQuickAnnuityDollars(params), 2);
    expect(batchOut[1]).toBe(0);
  });

  it("round-trips and clamps all 21 shareable URL query parameters including trad, taxb, and roth", () => {
    const presets = SPIA_RUNTIME_DATA.presets;
    const defPreset = presets.find((p) => p.id === "healthy_retiree_65")!;
    const defParams = spiaPresetToParams(defPreset);

    expect(serializeSpiaUrlState(defParams, defPreset, defPreset.id)).toBe("");
    expect(isSpiaParamsEqualToPreset(defParams, defPreset)).toBe(true);

    const early = presets.find((p) => p.id === "early_retiree_50")!;
    const custom: SpiaParams = {
      ...spiaPresetToParams(early),
      traditionalBalance: 600_000,
      taxableBalance: 1_500_000,
      rothBalance: 400_000,
      targetAnnualSpending: 150_000,
      ssStartAge: 67,
      healthMultiplier: 0.45,
      riskAversion: 0,
      ltcShockProb: 0.72,
      ltcShockCost: 300_000,
      marginalTaxRate: 0.32,
      embeddedGainShare: 0.65,
    };
    const qs = serializeSpiaUrlState(custom, early, defPreset.id);
    expect(qs).toContain("trad=600000");
    expect(qs).toContain("taxb=1500000");
    expect(qs).toContain("roth=400000");

    const parsed = parseSpiaUrlState(qs, presets, defPreset);
    expect(parsed.preset.id).toBe("early_retiree_50");
    expect(parsed.activePresetId).toBeNull();
    expect(parsed.params.traditionalBalance).toBe(600_000);
    expect(parsed.params.taxableBalance).toBe(1_500_000);
    expect(parsed.params.rothBalance).toBe(400_000);
    expect(parsed.params.targetAnnualSpending).toBe(150_000);
    expect(parsed.params.ssStartAge).toBe(67);
    expect(parsed.params.healthMultiplier).toBeCloseTo(0.45, 2);
    expect(parsed.params.riskAversion).toBe(0);
    expect(parsed.params.ltcShockProb).toBeCloseTo(0.72, 2);
    expect(parsed.params.ltcShockCost).toBe(300_000);
    expect(parsed.params.marginalTaxRate).toBeCloseTo(0.32, 2);
    expect(parsed.params.embeddedGainShare).toBeCloseTo(0.65, 2);

    const hostile = parseSpiaUrlState(
      "?preset=unknown&age=10&trad=-500&taxb=99999999&roth=99999999&spend=999999&ss=500000&ss_age=55&health=99&gamma=-2&r=5&infl=-2&load=0.9&beq=-5&ltc_p=9&ltc_c=999999&plan=40&sex=invalid&cola=bad&tax=0.99&gain=1.5",
      presets,
      defPreset
    );
    expect(hostile.preset.id).toBe("healthy_retiree_65");
    expect(hostile.params.purchaseAge).toBe(40);
    expect(hostile.params.traditionalBalance).toBe(0);
    expect(hostile.params.taxableBalance).toBe(5_000_000);
    expect(hostile.params.rothBalance).toBe(5_000_000);
    expect(hostile.params.targetAnnualSpending).toBe(300_000);
    expect(hostile.params.ssAnnualReal).toBe(100_000);
    expect(hostile.params.ssStartAge).toBe(62);
    expect(hostile.params.healthMultiplier).toBe(3.5);
    expect(hostile.params.riskAversion).toBe(0);
    expect(hostile.params.realRate).toBe(0.05);
    expect(hostile.params.inflationRate).toBe(0);
    expect(hostile.params.insurerLoad).toBe(0.12);
    expect(hostile.params.bequestStrength).toBe(0);
    expect(hostile.params.ltcShockProb).toBe(0.8);
    expect(hostile.params.ltcShockCost).toBe(500_000);
    expect(hostile.params.marginalTaxRate).toBe(0.37);
    expect(hostile.params.embeddedGainShare).toBe(0.8);
    expect(hostile.params.planningAge).toBeGreaterThanOrEqual(hostile.params.purchaseAge + 5);

    expect(formatSpiaPresetName("healthy_retiree_65", "Healthy 65")).toBe("Healthy 65");
    expect(formatSpiaPresetName("early_retiree_50", "Early 50")).toBe("Early retiree (50)");
  });

  it("renders built Study 03 and Hub HTML with NYT sticky verdict, 7 sparklines, 3 account sliders, and tightened editorial", () => {
    const htmlPath = path.join(distDir, "projects", "decision-lab", "spia-annuities", "index.html");
    if (!fs.existsSync(htmlPath)) return;
    const html = fs.readFileSync(htmlPath, "utf8");
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;

    expect(main).toContain("Should I Buy an Annuity?");
    expect(main).toContain('id="spia-lab"');
    expect(main).toContain('id="spia-verdict-panel"');
    expect(main).toContain('id="spia-mobile-bar"');
    expect(main).toContain('id="spia-alloc-svg"');
    expect(main).toContain('id="spia-alloc-legend"');
    expect(main).toContain('id="spia-account-plan"');
    expect(main).toContain('id="spia-trad"');
    expect(main).toContain('id="spia-taxb"');
    expect(main).toContain('id="spia-roth"');
    for (const key of SPARKLINE_KEYS) {
      expect(main, `missing sparkline svg for ${key}`).toContain(`id="spia-spark-${key}"`);
    }
    expect(main).toContain("Where your savings sit");
    expect(main).toContain("Age when buying");
    expect(main).toContain("Timeline, spending, and lifespan");
    expect(main).toContain(
      "More assumptions (risk comfort, heirs, care costs, taxes, and contract)"
    );
    expect(main).toContain("Guaranteed lifetime income");
    expect(main).toContain("Savings kept liquid");
    expect(main).toContain("Break-even age");
    expect(main).toMatch(/<dd\b[^>]*>\s*<span\b[^>]*id="spia-out-paycheck"/);
    expect(main).toContain("Which Account Should Fund an Annuity?");
    expect(main).toContain('data-spia-jump="traditional_capped_demo"');
    expect(main).toContain('data-spia-jump="taxable_demo"');
    expect(main).toContain('data-spia-jump="roth_demo"');
    expect(main).toContain("https://www.irs.gov/publications/p590b");
    expect(main).toContain("https://www.irs.gov/publications/p939");
    expect(main).toContain("https://www.irs.gov/taxtopics/tc409");
    expect(main).toContain("https://www.law.cornell.edu/uscode/text/26/1014");
    expect(main).toContain("https://www.law.cornell.edu/uscode/text/26/408A");
    expect(main).toContain("https://academic.oup.com/rfs/article-abstract/24/1/279/1576585");
    expect(main).not.toContain('id="spia-income-svg"');
    expect(main).not.toContain('id="spia-longevity-svg"');
    expect(main).not.toContain('id="spia-payoff-svg"');
    expect(main).not.toMatch(
      />\s*(?:MWR|AEW|CRRA|DRC|SPIA|GLWB|MYGA|bps|TIPS|LTSS|RMD|LTCG|QLAC)\s*</
    );
    expect(main).not.toContain("Pre-SS");
    expect(main).not.toContain("(TIPS)");
    expect(main).not.toContain("LTSS");
    expect(main.toLowerCase()).not.toContain("landscape");

    // Hub & project cards reflect equity-blend baseline
    const hubHtml = fs.readFileSync(
      path.join(distDir, "projects", "decision-lab", "index.html"),
      "utf8"
    );
    expect(hubHtml).toContain("vs. staying invested");
    expect(hubHtml).not.toContain("vs. bonds");
    const projectsHtml = fs.readFileSync(path.join(distDir, "projects", "index.html"), "utf8");
    expect(projectsHtml).toContain("vs. staying invested");
    expect(projectsHtml).not.toContain("vs. bonds");

    // External WASM asset emitted cleanly in dist/_astro/ with zero inline data: URIs
    const astroDir = path.join(distDir, "_astro");
    const wasmFiles = fs.readdirSync(astroDir).filter((f) => f.endsWith(".wasm"));
    expect(wasmFiles.length, "expected external .wasm asset in dist/_astro").toBeGreaterThanOrEqual(
      1
    );
    const spiaJs = fs
      .readdirSync(astroDir)
      .filter((f) => f.endsWith(".js"))
      .map((f) => fs.readFileSync(path.join(astroDir, f), "utf8"))
      .join("\n");
    expect(spiaJs).not.toContain("data:application/wasm");
  });
});
