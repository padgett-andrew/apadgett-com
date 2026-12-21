import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import spiaData from "../src/data/decision-lab-spia.json";
import { evaluateEarlyRetirementBridge } from "../src/scripts/spia-lab/bridge";
import {
  findWinnerStrategyId,
  formatBequestLabel,
  formatBridgeCallout,
  formatSafetyLabel,
  formatShareKpiLabel,
  formatSpendingSummary,
  formatSpiaPresetName,
  formatStrategySubline,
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
import type { SpiaParams } from "../src/scripts/spia-lab/types";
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
  it("matches Python pricing, MWR decomposition, breakeven ages, and survival odds across all 7 presets", () => {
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

  it("matches Python optimal annuity share, AEW, 5 strategy outcomes, and trajectories across all 7 presets (< 1e-4)", () => {
    for (const preset of spiaData.presets) {
      const ev = evaluateSpia(presetParams(preset));
      const pyOpt = preset.optimal;

      expect(ev.optimal.optimalAnnuityShare, `${preset.id} alpha*`).toBeCloseTo(
        pyOpt.optimal_annuity_share,
        4
      );
      expect(ev.optimal.aewOptimal, `${preset.id} AEW opt`).toBeCloseTo(pyOpt.aew_optimal, 4);
      expect(ev.optimal.aewFullSpia, `${preset.id} AEW full`).toBeCloseTo(pyOpt.aew_full_spia, 4);
      expect(ev.optimal.welfareGainDollars, `${preset.id} gain $`).toBeCloseTo(
        pyOpt.welfare_gain_dollars,
        -1
      );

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
        expect(tsPt.survivalBuyer).toBeCloseTo(preset.trajectory.survival_buyer[i] ?? 0, 4);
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

  it("matches Python early-retirement age-50 bridge math, risk-neutral 100% equities win, and wide [0.25, 3.50] lifespan sweep", () => {
    // 1. Early-retirement age-50 -> age-70 bridge exact parity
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
    expect(findWinnerStrategyId(earlyEval.strategies)).toBe("pre_ss_bridge");
    expect(formatShareKpiLabel(earlyEval)).toBe("Best bond-only annuity slice");
    expect(earlyEval.strategies.find((s) => s.strategyId === "optimal_partial_spia")?.label).toBe(
      "Partial annuity (69%)"
    );
    expect(earlyEval.strategies.find((s) => s.strategyId === "pre_ss_bridge")?.label).toBe(
      "Bridge + stocks (50–70)"
    );
    const age69 = earlyEval.trajectory.find((pt) => pt.age === 69);
    const age70 = earlyEval.trajectory.find((pt) => pt.age === 70);
    expect(age69?.incomeSsFloor).toBe(0);
    expect(age70?.incomeSsFloor).toBe(32_000);
    const earlyVerdict = buildSpiaVerdictCopy(earlyParams, earlyEval, earlyPreset.id);
    expect(earlyVerdict.headline).toContain("Bridge ages 50 to 70");
    expect(earlyVerdict.summary).not.toContain("$528k");

    // 1b. Pre-SS bridge edge cases: $0 SS disables bridge; bridge cost > net worth warns explicitly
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
        "Exceeds $100k net worth"
      );
    }

    // 2. Risk-neutral (gamma = 0) -> 100% Equities decisively wins
    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;
    expect(formatShareKpiLabel(evaluateSpia(presetParams(baseline)))).toBe(
      "Suggested annuity slice"
    );
    const rnParams = presetParams(baseline, { riskAversion: 0 });
    const rnEval = evaluateSpia(rnParams);
    expect(findWinnerStrategyId(rnEval.strategies)).toBe("equities_100");
    expect(formatShareKpiLabel(rnEval)).toBe("Best bond-only annuity slice");
    const eqRow = rnEval.strategies.find((s) => s.strategyId === "equities_100")!;
    const portRow = rnEval.strategies.find((s) => s.strategyId === "self_insure_60_40")!;
    expect(eqRow.aew).toBeGreaterThan(portRow.aew);
    expect(eqRow.aew).toBeGreaterThan(rnEval.optimal.aewOptimal);
    const rnVerdict = buildSpiaVerdictCopy(rnParams, rnEval);
    expect(rnVerdict.headline).toContain("risk-neutral");
    expect(rnVerdict.headline).toContain("100% equities");

    // 3. Wide [0.25, 3.50] 16-point health sweep parity & ~20+ year lifespan span
    const sweep = buildHealthSweep(presetParams(baseline));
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

    // 4. High LTC probability (0..80%) reduces optimal annuity slice monotonically
    const ltc0 = evaluateSpia(presetParams(baseline, { ltcShockProb: 0, ltcShockCost: 250_000 }));
    const ltc80 = evaluateSpia(
      presetParams(baseline, { ltcShockProb: 0.8, ltcShockCost: 250_000 })
    );
    expect(ltc80.optimal.optimalAnnuityShare).toBeLessThan(ltc0.optimal.optimalAnnuityShare);

    // 5. Mortality age 40-80 checks & non-linear slider scales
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
    expect(formatSpendingSummary(88_000, 2_200_000)).toBe("$88,000/yr · 4.0% of net worth");
  });

  it("round-trips and clamps all 17 shareable URL query parameters and formats 7 plain-English preset labels", () => {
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

    const hostile = parseSpiaUrlState(
      "?preset=unknown&age=10&wealth=99999999&spend=999999&ss=500000&ss_age=55&health=99&gamma=-2&r=5&infl=-2&load=0.9&beq=-5&ltc_p=9&ltc_c=999999&plan=40&sex=invalid&cola=bad",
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

  it("reconciles dynamic verdict copy with all 5 strategies and handles edge-case sliders cleanly", () => {
    const beqPreset = spiaData.presets.find((p) => p.id === "bequest_and_liquidity")!;
    const beqParams = presetParams(beqPreset);
    const beqEval = evaluateSpia(beqParams);
    const beqVerdict = buildSpiaVerdictCopy(beqParams, beqEval, beqPreset.id);
    expect(beqVerdict.headline).toContain("Skip a private annuity");
    expect(beqVerdict.summary).toContain("60/40 portfolio");
    expect(formatShareKpiLabel(beqEval)).toBe("Best bond-only annuity slice");

    const ssPreset = spiaData.presets.find((p) => p.id === "social_security_bridge")!;
    const ssParams = presetParams(ssPreset);
    const ssEval = evaluateSpia(ssParams);
    expect(buildSpiaVerdictCopy(ssParams, ssEval, ssPreset.id).headline).toContain(
      "Delay Social Security to 70 first"
    );
    const ssAge75 = presetParams(ssPreset, { purchaseAge: 75 });
    expect(
      buildSpiaVerdictCopy(ssAge75, evaluateSpia(ssAge75), ssPreset.id).headline
    ).not.toContain("Delay Social Security to 70");

    const inflPreset = spiaData.presets.find((p) => p.id === "inflation_shock")!;
    const inflEval = evaluateSpia(presetParams(inflPreset));
    expect(inflEval.optimal.aewFullSpia).toBeLessThan(0.3);
    expect(buildSpiaVerdictCopy(presetParams(inflPreset), inflEval).headline).toContain(
      "inflation"
    );

    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;

    // Short bond ladder horizon flips rate-boost phrasing cleanly without "adds −X"
    const shortHorizon = presetParams(baseline, { planningAge: 85, ltcShockCost: 0 });
    const shortHorizonEval = evaluateSpia(shortHorizon);
    expect(shortHorizonEval.pricing.mortalityCreditRateBoost).toBeLessThan(0);
    const horizonVerdict = buildSpiaVerdictCopy(shortHorizon, shortHorizonEval);
    expect(horizonVerdict.summary).not.toContain("adds −");

    // Purchase age 80 avoids nonsensical day-0 "at 80" balance subline
    const age80Params = presetParams(baseline, { purchaseAge: 80, planningAge: 95 });
    const age80Eval = evaluateSpia(age80Params);
    const partialRow = age80Eval.strategies.find((s) => s.strategyId === "optimal_partial_spia")!;
    expect(formatStrategySubline(partialRow, 80)).not.toContain("at 80");

    // Clean tier labels with concise Risk-neutral at 0.0
    expect(formatBequestLabel(0)).toBe("None");
    expect(formatBequestLabel(0.6)).toBe("Modest");
    expect(formatBequestLabel(3.5)).toBe("Strong");
    expect(formatSafetyLabel(0)).toBe("Risk-neutral");
    expect(formatSafetyLabel(2.0)).toBe("Balanced");
    expect(formatSafetyLabel(3.0)).toBe("Cautious");
    expect(formatSafetyLabel(6.0)).toBe("Safety-first");

    // True 0% skip uses "No annuity (0%)", dynamic KPI label, and recommends staying liquid
    const zeroSlice = presetParams(baseline, {
      insurerLoad: 0.12,
      healthMultiplier: 3.0,
      bequestStrength: 5,
      ltcShockProb: 0.8,
      ltcShockCost: 400_000,
    });
    const zeroSliceEval = evaluateSpia(zeroSlice);
    expect(Math.round(zeroSliceEval.optimal.optimalAnnuityShare * 100)).toBe(0);
    expect(
      zeroSliceEval.strategies.find((s) => s.strategyId === "optimal_partial_spia")?.label
    ).toBe("No annuity (0%)");
    expect(formatShareKpiLabel(zeroSliceEval)).toBe("Best bond-only annuity slice");
    expect(buildSpiaVerdictCopy(zeroSlice, zeroSliceEval).headline).toContain("Skip the annuity");

    // 100% snap reconciles KPI, summary, Card #4 label, and "$0 liquid" subline consistently
    const fullSnap = presetParams(baseline, {
      purchaseAge: 75,
      planningAge: 95,
      healthMultiplier: 0.35,
      bequestStrength: 0,
      ltcShockProb: 0,
      ltcShockCost: 0,
      riskAversion: 5.0,
    });
    const fullSnapEval = evaluateSpia(fullSnap);
    expect(Math.round(fullSnapEval.optimal.optimalAnnuityShare * 100)).toBe(100);
    const fullSnapVerdict = buildSpiaVerdictCopy(fullSnap, fullSnapEval);
    expect(fullSnapVerdict.headline).toContain("fits all of these savings");
    expect(fullSnapVerdict.summary).toContain("Putting all $500k");
    const fullOptRow = fullSnapEval.strategies.find(
      (s) => s.strategyId === "optimal_partial_spia"
    )!;
    expect(fullOptRow.label).toBe("Suggested plan (100%)");
    expect(formatStrategySubline(fullOptRow, 75)).toContain("$0 liquid");

    // MWR >= $1.00 uses "above break-even" rather than "close to break-even"
    const zeroLoad = presetParams(baseline, {
      insurerLoad: 0,
      healthMultiplier: 0.5,
      riskAversion: 4.5,
    });
    const zeroLoadEval = evaluateSpia(zeroLoad);
    expect(zeroLoadEval.pricing.mwrBuyer).toBeGreaterThanOrEqual(1);
    expect(buildSpiaVerdictCopy(zeroLoad, zeroLoadEval).summary).toContain("above break-even");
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

  it("renders built Study 03 HTML with early-retirement bridge, risk-neutral essay, personal tuners, and zero unexplained acronyms", () => {
    const htmlPath = path.join(distDir, "projects", "decision-lab", "spia-annuities", "index.html");
    if (!fs.existsSync(htmlPath)) return;
    const html = fs.readFileSync(htmlPath, "utf8");
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;

    expect(main).toContain("Should I Buy an Annuity?");
    expect(main).toContain('id="spia-lab"');
    expect(main).toContain('id="spia-income-svg"');
    expect(main).toContain('id="spia-longevity-svg"');
    expect(main).toContain('id="spia-payoff-svg"');
    expect(main).toContain('id="spia-bridge-callout"');
    expect(main).toContain('id="spia-out-share-label"');
    expect(main).toContain("When do you want to retire?");
    expect(main).toContain("Net worth at retirement");
    expect(main).toContain("Projected annual spending");
    expect(main).toContain("Expected Social Security benefit");
    expect(main).toContain("When will Social Security start?");
    expect(main).toContain("Chance of severe long-term care need");
    expect(main).toContain("How much do you dislike spending cuts?");
    expect(main).toContain("Estimated late-life care bill");
    expect(main).toContain("Early retiree (age 50)");
    expect(main).toContain("Heirs &amp; high care risk");
    expect(main).toContain("100% equities");
    expect(main).toContain("6.06% payout");
    expect(main).toContain("Inflation-protected Treasury bridge");
    expect(main).toContain("Retiring Early? Why a Bridge Annuity Rarely Beats a Treasury Ladder");
    expect(main).toContain("Why a Risk-Neutral Investor Picks 100% Stocks, and What That Misses");
    const normalizedMain = main.replace(/\s+/g, " ");
    expect(normalizedMain).toContain("wins across typical retirement settings");
    expect(main).toContain('data-spia-jump="early_retiree_50"');
    expect(main).toContain('data-spia-jump="risk_neutral"');
    expect(main).toContain(
      "https://aspe.hhs.gov/reports/ltss-older-americans-risks-financing-2022"
    );
    expect(main).toContain("https://www.carescout.com/cost-of-care");
    expect(main).toContain(
      "https://www.brookings.edu/articles/the-age-of-reason-financial-decisions-over-the-life-cycle-and-implications-for-regulation/"
    );
    expect(main).toContain("https://www.irs.gov/publications/p939");
    expect(main).not.toMatch(/>\s*(?:MWR|AEW|CRRA|DRC|SPIA|GLWB|MYGA|bps|TIPS|LTSS)\s*</);
    expect(main).not.toContain("Pre-SS");
    expect(main).not.toContain("(TIPS)");
    expect(main).not.toContain("LTSS");
    expect(main.toLowerCase()).not.toContain("landscape");
  });
});
