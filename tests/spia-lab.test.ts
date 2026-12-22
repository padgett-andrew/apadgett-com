import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import spiaData from "../src/data/decision-lab-spia.json";
import { computeAllocationSegments } from "../src/scripts/spia-lab/allocation-bar";
import { evaluateEarlyRetirementBridge } from "../src/scripts/spia-lab/bridge";
import {
  findWinnerStrategyId,
  formatAccountHelper,
  formatAfterTaxMwrNote,
  formatBequestLabel,
  formatBridgeCallout,
  formatGuaranteedPaycheck,
  formatIncomeReadout,
  formatSafetyLabel,
  formatShareBreakdown,
  formatShareKpiValue,
  formatSpendingSummary,
  formatSpiaPresetName,
  formatStrategySubline,
  isAnnuityRecommended,
  resolveDisplayedStrategies,
} from "../src/scripts/spia-lab/copy";
import { buildHealthSweep, evaluateSpia } from "../src/scripts/spia-lab/math";
import { survivalCurve } from "../src/scripts/spia-lab/mortality";
import { buildPayoffPoints, formatPayoffReadout } from "../src/scripts/spia-lab/payoff-chart";
import { priceSpia } from "../src/scripts/spia-lab/pricing";
import { SPIA_RUNTIME_DATA } from "../src/scripts/spia-lab/runtime-data";
import {
  chartFracToHealth,
  HEALTH_SLIDER_MAX,
  healthToChartFrac,
  healthToSliderPos,
  sliderIndexToWealth,
  sliderPosToHealth,
  WEALTH_SLIDER_MAX,
  wealthToSliderIndex,
} from "../src/scripts/spia-lab/scales";
import type { AccountType, SpiaParams } from "../src/scripts/spia-lab/types";
import {
  isSpiaParamsEqualToPreset,
  parseSpiaUrlState,
  serializeSpiaUrlState,
  spiaPresetToParams,
} from "../src/scripts/spia-lab/url-state";
import { buildSpiaVerdictCopy } from "../src/scripts/spia-lab/verdict";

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

describe("Decision Lab Study 03 (Immediate Annuities) client-Python parity", () => {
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

  it("matches Python optimal splits, equity weights, after-tax guarantees, 5 strategies, and trajectories across all 7 presets (< 1e-4)", () => {
    for (const preset of spiaData.presets) {
      const params = presetParams(preset);
      const ev = evaluateSpia(params);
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

      expect(ev.trajectory.length).toBe(preset.trajectory.ages.length);
      for (let i = 0; i < ev.trajectory.length; i++) {
        const tsPt = ev.trajectory[i];
        if (!tsPt) continue;
        expect(tsPt.age).toBe(preset.trajectory.ages[i]);
        expect(tsPt.survivalBuyer).toBeCloseTo(preset.trajectory.survival_buyer[i] ?? 0, 3);
        expect(tsPt.incomeTipsLadder).toBeCloseTo(preset.trajectory.income_tips_ladder[i] ?? 0, 0);
        expect(tsPt.incomeOptimalSpia).toBeCloseTo(
          preset.trajectory.income_optimal_spia[i] ?? 0,
          0
        );
        expect(tsPt.incomeSsFloor).toBeCloseTo(preset.trajectory.income_ss_floor[i] ?? 0, 0);
        if ("income_pre_ss_bridge" in preset.trajectory && preset.trajectory.income_pre_ss_bridge) {
          expect(tsPt.incomePreSsBridge ?? 0).toBeCloseTo(
            preset.trajectory.income_pre_ss_bridge[i] ?? 0,
            0
          );
        }
      }
    }
  });

  it("matches Python asset_location_comparison (< 1e-4) across Traditional IRA, Taxable brokerage, and Roth IRA", () => {
    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;
    const assetLoc = spiaData.asset_location_comparison;
    expect(assetLoc.accounts).toHaveLength(3);

    for (const pyAcct of assetLoc.accounts) {
      const acctParams = presetParams(baseline, {
        accountType: pyAcct.account_type as AccountType,
        marginalTaxRate: assetLoc.marginal_tax_rate,
        embeddedGainShare: assetLoc.embedded_gain_share,
      });
      const ev = evaluateSpia(acctParams);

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
      expect(ev.optimal.optimalReserveShare, `${pyAcct.account_type} res*`).toBeCloseTo(
        pyAcct.optimal_reserve_share,
        4
      );
      expect(ev.optimal.optimalDrawdownShare, `${pyAcct.account_type} draw*`).toBeCloseTo(
        pyAcct.optimal_drawdown_share,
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

      const helper = formatAccountHelper(acctParams, ev);
      expect(helper.length).toBeGreaterThan(40);
      const segs = computeAllocationSegments(acctParams, ev);
      expect(segs.reduce((sum, s) => sum + s.pct, 0)).toBe(100);
    }

    const tradEval = evaluateSpia(presetParams(baseline, { accountType: "traditional_ira" }));
    const taxEval = evaluateSpia(
      presetParams(baseline, { accountType: "taxable", embeddedGainShare: 0.4 })
    );
    expect(tradEval.pricing.afterTaxMwrBuyer).toBeGreaterThan(taxEval.pricing.afterTaxMwrBuyer);
    expect(tradEval.optimal.optimalAnnuityShare).toBeGreaterThan(
      taxEval.optimal.optimalAnnuityShare
    );
    expect(
      formatAfterTaxMwrNote(presetParams(baseline, { accountType: "taxable" }), taxEval)
    ).toContain("6.0% upfront tax");
  });

  it("matches Python early-retirement age-50 bridge math, realistic 0% skips, risk-neutral equities, and wide [0.25, 3.50] sweep", () => {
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
      expect(tsBridge.tempLifeNetPayoutRate).toBeLessThan(tsBridge.tipsBridgePayoutRate);
      expect(tsBridge.remainingInvestableWealth).toBeCloseTo(
        pyBridge.remaining_investable_wealth,
        0
      );
      const callout = formatBridgeCallout(tsBridge, earlyParams.wealth);
      expect(callout.heading).toContain("ages 50 to 70");
      expect(callout.certainNote).toContain("$0 mortality credit");
      expect(callout.tempNote).not.toContain("bps");
      expect(callout.tempNote).not.toContain("TIPS");
    }

    expect(earlyEval.optimal.optimalAnnuityShare).toBe(0);
    expect(formatShareKpiValue(earlyEval)).toBe("0% (Skip)");
    expect(earlyEval.strategies.find((s) => s.strategyId === "optimal_partial_spia")?.label).toBe(
      "Stay invested (0% annuity)"
    );
    const earlySegs = computeAllocationSegments(earlyParams, earlyEval);
    expect(earlySegs.map((s) => [s.id, s.pct])).toEqual([
      ["annuity", 0],
      ["invested", 76],
      ["bridge", 24],
    ]);
    const earlyPaycheck = formatGuaranteedPaycheck(earlyParams, earlyEval);
    expect(earlyPaycheck.value).toBe("$32,000/yr");
    expect(earlyPaycheck.note).toContain("Starts age 70");
    const earlyVerdict = buildSpiaVerdictCopy(earlyParams, earlyEval, earlyPreset.id);
    expect(earlyVerdict.headline).toContain("Skip an annuity at age 50");

    // Pre-SS bridge edge cases: $0 SS disables bridge; bridge cost > savings warns explicitly
    const noSsEarly = presetParams(earlyPreset, { ssAnnualReal: 0 });
    expect(evaluateEarlyRetirementBridge(noSsEarly)).toBeNull();
    expect(evaluateSpia(noSsEarly).earlyBridge).toBeNull();
    expect(evaluateSpia(noSsEarly).strategies.some((s) => s.strategyId === "pre_ss_bridge")).toBe(
      false
    );

    const lowWealthBridge = presetParams(earlyPreset, {
      purchaseAge: 40,
      wealth: 100_000,
      targetAnnualSpending: 200_000,
      ssAnnualReal: 30_000,
      ssStartAge: 70,
    });
    const lowBridgeRes = evaluateEarlyRetirementBridge(lowWealthBridge);
    expect(lowBridgeRes).not.toBeNull();
    if (lowBridgeRes) {
      expect(formatBridgeCallout(lowBridgeRes, lowWealthBridge.wealth).tipsNote).toBe(
        "Exceeds $100k investable savings"
      );
    }

    // Risk-neutral (gamma = 0) -> 0% annuity and 100% equities leads
    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;
    const baseParams = presetParams(baseline);
    const baseEval = evaluateSpia(baseParams);
    expect(formatShareKpiValue(baseEval)).toBe("34%");
    expect(computeAllocationSegments(baseParams, baseEval).map((s) => [s.id, s.pct])).toEqual([
      ["annuity", 34],
      ["invested", 53],
      ["reserve", 13],
    ]);
    const basePaycheck = formatGuaranteedPaycheck(baseParams, baseEval);
    expect(basePaycheck.value).toBe("$35,187/yr");
    expect(basePaycheck.note).toContain("68%");

    const rnParams = presetParams(baseline, { riskAversion: 0 });
    const rnEval = evaluateSpia(rnParams);
    expect(rnEval.optimal.optimalAnnuityShare).toBe(0);
    expect(formatShareKpiValue(rnEval)).toBe("0% (Skip)");
    expect(findWinnerStrategyId(rnEval.strategies)).toBe("equities_100");
    const rnVerdict = buildSpiaVerdictCopy(rnParams, rnEval);
    expect(rnVerdict.headline).toContain("risk-neutral");
    expect(rnVerdict.headline).toContain("100% equities");

    // Wide [0.25, 3.50] 16-point health sweep parity & ~20+ year lifespan span
    const sweep = buildHealthSweep(baseParams);
    const pySweep = spiaData.health_sweep.by_preset.healthy_retiree_65;
    expect(sweep).toHaveLength(16);
    const spanYears = (sweep[0]?.expectedAge ?? 0) - (sweep[sweep.length - 1]?.expectedAge ?? 0);
    expect(spanYears).toBeGreaterThan(20);
    for (let i = 0; i < sweep.length; i++) {
      const cur = sweep[i];
      if (!cur) continue;
      expect(cur.mwrBuyer).toBeCloseTo(pySweep.mwr_buyer[i] ?? 0, 4);
      expect(cur.optimalAnnuityShare).toBeCloseTo(pySweep.optimal_annuity_share[i] ?? 0, 4);
      if (i > 0) {
        const prev = sweep[i - 1];
        if (!prev) continue;
        expect(cur.mwrBuyer).toBeLessThan(prev.mwrBuyer);
        expect(cur.lifeExpectancy).toBeLessThan(prev.lifeExpectancy);
      }
    }

    // High LTC probability reduces optimal annuity slice
    const ltc0 = evaluateSpia(presetParams(baseline, { ltcShockProb: 0, ltcShockCost: 250_000 }));
    const ltc80 = evaluateSpia(
      presetParams(baseline, { ltcShockProb: 0.8, ltcShockCost: 250_000 })
    );
    expect(ltc80.optimal.optimalAnnuityShare).toBeLessThan(ltc0.optimal.optimalAnnuityShare);

    // Mortality age 40-80 checks & non-linear slider scales
    const male40 = survivalCurve(40, "male", "general_pop", 1);
    const female40 = survivalCurve(40, "female", "general_pop", 1);
    expect(female40.lifeExpectancy).toBeGreaterThan(male40.lifeExpectancy);
    expect(sliderIndexToWealth(0)).toBe(100_000);
    expect(sliderIndexToWealth(WEALTH_SLIDER_MAX)).toBe(10_000_000);
    expect(sliderIndexToWealth(wealthToSliderIndex(2_200_000))).toBe(2_200_000);
    expect(sliderPosToHealth(0)).toBe(3.5);
    expect(sliderPosToHealth(HEALTH_SLIDER_MAX)).toBe(0.25);
    expect(chartFracToHealth(healthToChartFrac(1.0))).toBeCloseTo(1.0, 2);
    expect(healthToSliderPos(1.0)).toBeGreaterThan(80);
    expect(healthToSliderPos(1.0)).toBeLessThan(110);
    expect(formatSpendingSummary(88_000, 2_200_000)).toBe("$88,000/yr · 4.0% of savings");
  });

  it("round-trips and clamps all 20 shareable URL query parameters including tax controls", () => {
    const presets = SPIA_RUNTIME_DATA.presets;
    const defPreset = presets.find((p) => p.id === "healthy_retiree_65")!;
    const defParams = spiaPresetToParams(defPreset);

    expect(serializeSpiaUrlState(defParams, defPreset, defPreset.id)).toBe("");
    expect(isSpiaParamsEqualToPreset(defParams, defPreset)).toBe(true);

    const early = presets.find((p) => p.id === "early_retiree_50")!;
    const custom: SpiaParams = {
      ...spiaPresetToParams(early),
      wealth: 5_000_000,
      targetAnnualSpending: 150_000,
      ssStartAge: 67,
      healthMultiplier: 0.45,
      riskAversion: 0,
      ltcShockProb: 0.72,
      ltcShockCost: 300_000,
      accountType: "roth_ira",
      marginalTaxRate: 0.32,
      embeddedGainShare: 0.65,
    };
    const qs = serializeSpiaUrlState(custom, early, defPreset.id);
    const parsed = parseSpiaUrlState(qs, presets, defPreset);
    expect(parsed.preset.id).toBe("early_retiree_50");
    expect(parsed.activePresetId).toBeNull();
    expect(parsed.params.wealth).toBe(5_000_000);
    expect(parsed.params.targetAnnualSpending).toBe(150_000);
    expect(parsed.params.ssStartAge).toBe(67);
    expect(parsed.params.healthMultiplier).toBeCloseTo(0.45, 2);
    expect(parsed.params.riskAversion).toBe(0);
    expect(parsed.params.ltcShockProb).toBeCloseTo(0.72, 2);
    expect(parsed.params.ltcShockCost).toBe(300_000);
    expect(parsed.params.accountType).toBe("roth_ira");
    expect(parsed.params.marginalTaxRate).toBeCloseTo(0.32, 2);
    expect(parsed.params.embeddedGainShare).toBeCloseTo(0.65, 2);

    const hostile = parseSpiaUrlState(
      "?preset=unknown&age=10&wealth=99999999&spend=999999&ss=500000&ss_age=55&health=99&gamma=-2&r=5&infl=-2&load=0.9&beq=-5&ltc_p=9&ltc_c=999999&plan=40&sex=invalid&cola=bad&acct=offshore&tax=0.99&gain=1.5",
      presets,
      defPreset
    );
    expect(hostile.preset.id).toBe("healthy_retiree_65");
    expect(hostile.params.purchaseAge).toBe(40);
    expect(hostile.params.wealth).toBe(10_000_000);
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
    expect(hostile.params.accountType).toBe("traditional_ira");
    expect(hostile.params.marginalTaxRate).toBe(0.37);
    expect(hostile.params.embeddedGainShare).toBe(0.8);
    expect(hostile.params.planningAge).toBeGreaterThanOrEqual(hostile.params.purchaseAge + 5);

    expect(formatSpiaPresetName("healthy_retiree_65", "Healthy 65")).toBe("Healthy 65-year-old");
    expect(formatSpiaPresetName("early_retiree_50", "Early 50")).toBe("Early retiree (age 50)");
    expect(formatSpiaPresetName("social_security_bridge", "SS Bridge")).toBe(
      "Delay Social Security first"
    );
    expect(formatSpiaPresetName("adverse_selection_avg", "Avg Health")).toBe("Average health");
    expect(formatSpiaPresetName("high_longevity_female", "High Longevity")).toBe(
      "Long-lived woman"
    );
    expect(formatSpiaPresetName("inflation_shock", "Inflation")).toBe("High-inflation fixed check");
    expect(formatSpiaPresetName("bequest_and_liquidity", "Bequest & LTC")).toBe(
      "Heirs & high care risk"
    );
  });

  it("reconciles dynamic verdicts, Skip consistency, after-tax KPI #3, and edge cases cleanly", () => {
    const beqPreset = spiaData.presets.find((p) => p.id === "bequest_and_liquidity")!;
    const beqParams = presetParams(beqPreset);
    const beqEval = evaluateSpia(beqParams);
    const beqVerdict = buildSpiaVerdictCopy(beqParams, beqEval, beqPreset.id);
    expect(beqVerdict.headline).toContain("Skip the annuity");
    expect(beqVerdict.summary).toContain("a 6.0% upfront capital-gains tax");
    expect(beqVerdict.summary).not.toMatch(/capital-gains[^,.]*\band\b[^,.]*\band\b/);
    expect(formatShareKpiValue(beqEval)).toBe("0% (Skip)");

    const ssPreset = spiaData.presets.find((p) => p.id === "social_security_bridge")!;
    const ssParams = presetParams(ssPreset);
    const ssEval = evaluateSpia(ssParams);
    expect(buildSpiaVerdictCopy(ssParams, ssEval, ssPreset.id).headline).toContain(
      "Delay Social Security to age 70 first"
    );
    const ssAge75 = presetParams(ssPreset, { purchaseAge: 75 });
    expect(
      buildSpiaVerdictCopy(ssAge75, evaluateSpia(ssAge75), ssPreset.id).headline
    ).not.toContain("Delay Social Security to age 70");

    const inflPreset = spiaData.presets.find((p) => p.id === "inflation_shock")!;
    const inflEval = evaluateSpia(presetParams(inflPreset));
    expect(inflEval.optimal.aewFullSpia).toBeLessThan(0.3);
    expect(buildSpiaVerdictCopy(presetParams(inflPreset), inflEval).headline).toContain(
      "inflation"
    );

    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;

    // Skip-consistency contract across non-zero raw peaks that trigger Skip
    const skipCases: ReadonlyArray<readonly [string, SpiaParams]> = [
      ["taxable_40", presetParams(baseline, { accountType: "taxable", embeddedGainShare: 0.4 })],
      ["taxable_0", presetParams(baseline, { accountType: "taxable", embeddedGainShare: 0 })],
      ["ss_bridge", ssParams],
      ["inflation_shock", presetParams(inflPreset)],
    ];
    for (const [name, p] of skipCases) {
      const ev = evaluateSpia(p);
      expect(isAnnuityRecommended(ev), `${name} should Skip`).toBe(false);
      expect(formatShareKpiValue(ev), `${name} KPI #1`).toBe("0% (Skip)");
      expect(formatShareBreakdown(p, ev), `${name} KPI #1 breakdown`).not.toContain("annuity");
      expect(formatGuaranteedPaycheck(p, ev).note, `${name} KPI #2`).not.toContain("+ annuity");
      const segs = computeAllocationSegments(p, ev);
      expect(segs.find((s) => s.id === "annuity")?.pct, `${name} bar annuity`).toBe(0);
      expect(
        segs.reduce((sum, s) => sum + s.pct, 0),
        `${name} bar sum`
      ).toBe(100);
      const displayed = resolveDisplayedStrategies(ev);
      const card4 = displayed.strategies.find((s) => s.strategyId === "optimal_partial_spia");
      expect(card4?.label, `${name} card 4`).toBe("Stay invested (0% annuity)");
      expect(card4?.aew, `${name} card 4 aew`).toBe(1);
    }

    // Risk-neutral early retiree: bar shows 100% stocks (0% bridge) and highlights 100% equities
    const earlyPreset = spiaData.presets.find((p) => p.id === "early_retiree_50")!;
    const earlyRnParams = presetParams(earlyPreset, { riskAversion: 0 });
    const earlyRnEval = evaluateSpia(earlyRnParams);
    expect(computeAllocationSegments(earlyRnParams, earlyRnEval).map((s) => [s.id, s.pct])).toEqual(
      [
        ["annuity", 0],
        ["invested", 100],
      ]
    );
    expect(resolveDisplayedStrategies(earlyRnEval).winnerId).toBe("equities_100");
    expect(formatIncomeReadout(earlyRnEval.trajectory[0]!, true)).toContain("Suggested split");

    // Verdict edge cases: 0% LTCG bracket, an 8.0% article, all-care-cash (0% invested)
    const zeroLtcg = presetParams(baseline, {
      accountType: "taxable",
      marginalTaxRate: 0.1,
      embeddedGainShare: 0.4,
      healthMultiplier: 0.5,
      riskAversion: 4.0,
    });
    const zeroLtcgEval = evaluateSpia(zeroLtcg);
    expect(isAnnuityRecommended(zeroLtcgEval)).toBe(true);
    expect(buildSpiaVerdictCopy(zeroLtcg, zeroLtcgEval).summary).toContain(
      "0% long-term capital-gains bracket"
    );
    expect(buildSpiaVerdictCopy(zeroLtcg, zeroLtcgEval).summary).not.toContain(
      "without embedded gains"
    );

    const eightPctTax = presetParams(baseline, {
      accountType: "taxable",
      marginalTaxRate: 0.37,
      embeddedGainShare: 0.4,
    });
    const eightPctEval = evaluateSpia(eightPctTax);
    expect(buildSpiaVerdictCopy(eightPctTax, eightPctEval).summary).toContain(
      "an 8.0% upfront capital-gains tax"
    );

    const allCareCashParams = presetParams(baseline, {
      purchaseAge: 80,
      planningAge: 95,
      ssAnnualReal: 0,
      ltcShockProb: 0.8,
      ltcShockCost: 125_000,
      riskAversion: 3.0,
    });
    const allCareCashEval = evaluateSpia(allCareCashParams);
    expect(allCareCashEval.optimal.optimalDrawdownShare).toBeLessThan(0.005);
    const allCareVerdict = buildSpiaVerdictCopy(allCareCashParams, allCareCashEval);
    expect(allCareVerdict.headline).toContain("in safe care cash");
    expect(allCareVerdict.summary).not.toContain("stays invested");

    // After-tax KPI #3 parity: taxable 0% gain compares after-tax vs. after-tax avg buyer
    const advPreset = spiaData.presets.find((p) => p.id === "adverse_selection_avg")!;
    const avgHealthTax0 = presetParams(advPreset, {
      accountType: "taxable",
      embeddedGainShare: 0,
      healthMultiplier: 1.0,
    });
    const avgHealthTax0Eval = evaluateSpia(avgHealthTax0);
    expect(avgHealthTax0Eval.pricing.afterTaxMwrBuyer).toBeCloseTo(
      avgHealthTax0Eval.pricing.afterTaxMwrGeneralPop,
      4
    );
    expect(formatAfterTaxMwrNote(avgHealthTax0, avgHealthTax0Eval)).toContain(
      `avg. buyer $${avgHealthTax0Eval.pricing.afterTaxMwrBuyer.toFixed(2)}`
    );
    const advTax0 = presetParams(advPreset, { accountType: "taxable", embeddedGainShare: 0 });
    const advTax0Eval = evaluateSpia(advTax0);
    expect(advTax0Eval.pricing.afterTaxMwrGeneralPop).toBeLessThan(
      advTax0Eval.pricing.mwrGeneralPop
    );
    expect(formatAfterTaxMwrNote(advTax0, advTax0Eval)).toContain(
      `avg. buyer $${advTax0Eval.pricing.afterTaxMwrGeneralPop.toFixed(2)}`
    );

    const tax40 = presetParams(baseline, { accountType: "taxable", embeddedGainShare: 0.4 });
    const tax40Eval = evaluateSpia(tax40);
    expect(tax40Eval.pricing.afterTaxBreakevenPvAge).not.toBeNull();
    expect(tax40Eval.pricing.afterTaxBreakevenPvAge ?? 0).toBeGreaterThan(
      tax40Eval.pricing.breakevenPvAge
    );

    const noBreakEven = presetParams(baseline, {
      accountType: "taxable",
      marginalTaxRate: 0.37,
      embeddedGainShare: 0.8,
      insurerLoad: 0.12,
      colaMode: "nominal",
      inflationRate: 0.06,
      realRate: 0.04,
    });
    const noBreakEvenEval = evaluateSpia(noBreakEven);
    expect(noBreakEvenEval.pricing.afterTaxBreakevenPvAge).toBeNull();
    expect(formatAfterTaxMwrNote(noBreakEven, noBreakEvenEval)).toContain("No PV break-even");

    // Purchase age 80 avoids nonsensical day-0 "at 80" balance subline
    const age80Params = presetParams(baseline, { purchaseAge: 80, planningAge: 95 });
    const age80Eval = evaluateSpia(age80Params);
    const partialRow = age80Eval.strategies.find((s) => s.strategyId === "optimal_partial_spia")!;
    expect(formatStrategySubline(partialRow, 80)).not.toContain("at 80");

    // Clean tier labels
    expect(formatBequestLabel(0)).toBe("None");
    expect(formatBequestLabel(0.6)).toBe("Modest");
    expect(formatBequestLabel(3.5)).toBe("Strong");
    expect(formatSafetyLabel(0)).toBe("Risk-neutral");
    expect(formatSafetyLabel(2.0)).toBe("Balanced");
    expect(formatSafetyLabel(3.0)).toBe("Cautious");
    expect(formatSafetyLabel(6.0)).toBe("Safety-first");

    // 100% snap reconciles verdict and strategy label cleanly
    const fullSnap = presetParams(baseline, {
      purchaseAge: 75,
      planningAge: 95,
      healthMultiplier: 0.35,
      bequestStrength: 0,
      ltcShockProb: 0,
      ltcShockCost: 0,
      riskAversion: 5.5,
    });
    const fullSnapEval = evaluateSpia(fullSnap);
    expect(Math.round(fullSnapEval.optimal.optimalAnnuityShare * 100)).toBe(100);
    const fullSnapVerdict = buildSpiaVerdictCopy(fullSnap, fullSnapEval);
    expect(fullSnapVerdict.headline).toContain("fits all of these savings");
    const fullOptRow = fullSnapEval.strategies.find(
      (s) => s.strategyId === "optimal_partial_spia"
    )!;
    expect(fullOptRow.label).toBe("Suggested split (100%)");
    expect(formatStrategySubline(fullOptRow, 75)).toContain("$0 liquid");
  });

  it("maps 41 payoff curve scenarios accurately and formats concise 1-year payoff readouts", () => {
    const pts = buildPayoffPoints(SPIA_RUNTIME_DATA.payoff_curve);
    expect(pts).toHaveLength(41);

    const crash30 = pts.find((p) => Math.abs(p.sp500TotalReturn + 0.3) < 1e-6);
    const rally20 = pts.find((p) => Math.abs(p.sp500TotalReturn - 0.2) < 1e-6);
    expect(crash30).toBeDefined();
    expect(rally20).toBeDefined();
    if (!crash30 || !rally20) return;

    expect(crash30.fiaFloor).toBe(0);
    expect(crash30.rilaBuffer).toBeLessThan(-0.2);
    expect(rally20.rilaBuffer).toBeCloseTo(0.16, 4);
    expect(rally20.fiaFloor).toBeCloseTo(0.085, 4);
    expect(rally20.indexFund).toBeGreaterThan(rally20.rilaBuffer);

    const readout = formatPayoffReadout(rally20);
    expect(readout).toContain("S&P 500 +20%");
    expect(readout).toContain("RILA +16.0%");
    expect(readout).toContain("FIA +8.5%");
  });

  it("renders built Study 03 and Hub HTML with cold-visitor intro, grouped controls, allocation bar, tax section, and reconciled labels", () => {
    const htmlPath = path.join(distDir, "projects", "decision-lab", "spia-annuities", "index.html");
    if (!fs.existsSync(htmlPath)) return;
    const html = fs.readFileSync(htmlPath, "utf8");
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;
    const normalizedMain = main.replace(/\s+/g, " ");

    expect(main).toContain("Should I Buy an Annuity?");
    expect(normalizedMain).toContain("All dollar amounts are in today");
    expect(normalizedMain).toContain("Your current age does not change this snapshot");
    expect(main).toContain('id="spia-lab"');
    expect(main).toContain('id="spia-alloc-svg"');
    expect(main).toContain('id="spia-alloc-legend"');
    expect(main).toContain('id="spia-income-svg"');
    expect(main).toContain('id="spia-longevity-svg"');
    expect(main).toContain('id="spia-payoff-svg"');
    expect(main).toContain('id="spia-bridge-callout"');
    expect(main).toContain("Suggested annuity slice");
    expect(main).toContain("Guaranteed lifetime paycheck");
    expect(main).toContain("After-tax value per $1");
    expect(main).toContain("Annual after-tax income and survival odds");
    expect(main).toContain("Your retirement snapshot");
    expect(main).toContain("Your lifespan and Social Security");
    expect(main).toContain("Your trade-offs and safety buffer");
    expect(main).toContain("Investable savings at retirement");
    expect(main).toContain("Where this money sits (tax account)");
    expect(main).toContain('data-spia-account="traditional_ira"');
    expect(main).toContain('data-spia-account="taxable"');
    expect(main).toContain('data-spia-account="roth_ira"');
    expect(main).toContain("Marginal federal tax bracket");
    expect(main).toContain("Embedded taxable gain");
    expect(main).toContain("Where to Buy One? Traditional IRA, Taxable Brokerage, or Roth");
    expect(main).toContain("Qualified Longevity Annuity Contract (QLAC)");
    expect(main).toContain("Skip (14% adds +0.2%)");
    expect(main).toContain("$200k late-life care bill");
    expect(main).not.toContain("$250k late-life care bill");
    expect(main).toContain('data-spia-jump="taxable_demo"');
    expect(main).toContain('data-spia-jump="roth_demo"');
    expect(main).toContain("https://www.irs.gov/publications/p590b");
    expect(main).toContain("https://www.irs.gov/publications/p939");
    expect(main).toContain("https://www.irs.gov/pub/irs-drop/n-25-67.pdf");
    expect(main).toContain("https://www.irs.gov/taxtopics/tc409");
    expect(main).toContain("https://www.law.cornell.edu/uscode/text/26/1014");
    expect(main).toContain("https://www.law.cornell.edu/uscode/text/26/408A");
    expect(main).toContain("https://academic.oup.com/rfs/article-abstract/24/1/279/1576585");
    expect(main).toContain("https://www.nber.org/papers/w12392");
    expect(main).not.toContain("vs. no-annuity bond drawdown");
    expect(main).not.toMatch(
      />\s*(?:MWR|AEW|CRRA|DRC|SPIA|GLWB|MYGA|bps|TIPS|LTSS|RMD|LTCG|QLAC)\s*</
    );
    expect(main).not.toContain("Pre-SS");
    expect(main).not.toContain("(TIPS)");
    expect(main).not.toContain("LTSS");
    expect(main.toLowerCase()).not.toContain("landscape");

    // Hub & project cards reflect equity-blend baseline and tax-account framing
    const hubHtml = fs.readFileSync(
      path.join(distDir, "projects", "decision-lab", "index.html"),
      "utf8"
    );
    expect(hubHtml).toContain("vs. staying invested");
    expect(hubHtml).not.toContain("vs. bonds");
    const projectsHtml = fs.readFileSync(path.join(distDir, "projects", "index.html"), "utf8");
    expect(projectsHtml).toContain("vs. staying invested");
    expect(projectsHtml).not.toContain("vs. bonds");
  });
});
