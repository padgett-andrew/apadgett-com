import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import spiaData from "../src/data/decision-lab-spia.json";
import {
  buildSpiaVerdictCopy,
  formatBequestLabel,
  formatSafetyLabel,
  formatSpiaPresetName,
  formatStrategySubline,
} from "../src/scripts/spia-lab/copy";
import { buildHealthSweep, evaluateSpia } from "../src/scripts/spia-lab/math";
import { survivalCurve } from "../src/scripts/spia-lab/mortality";
import { buildPayoffPoints, formatPayoffReadout } from "../src/scripts/spia-lab/payoff-chart";
import { priceSpia } from "../src/scripts/spia-lab/pricing";
import { SPIA_RUNTIME_DATA } from "../src/scripts/spia-lab/runtime-data";
import type { SpiaParams } from "../src/scripts/spia-lab/types";
import {
  isSpiaParamsEqualToPreset,
  parseSpiaUrlState,
  serializeSpiaUrlState,
  spiaPresetToParams,
} from "../src/scripts/spia-lab/url-state";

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
  it("matches Python pricing, MWR decomposition, breakeven ages, and survival odds across all 6 presets", () => {
    expect(spiaData.presets).toHaveLength(6);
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

  it("matches Python optimal annuity share, AEW, 4 strategy outcomes, and trajectories across all 6 presets", () => {
    for (const preset of spiaData.presets) {
      const ev = evaluateSpia(presetParams(preset));
      const pyOpt = preset.optimal;

      expect(ev.optimal.optimalAnnuityShare, `${preset.id} alpha*`).toBeCloseTo(
        pyOpt.optimal_annuity_share,
        2
      );
      expect(ev.optimal.aewOptimal, `${preset.id} AEW opt`).toBeCloseTo(pyOpt.aew_optimal, 3);
      expect(ev.optimal.aewFullSpia, `${preset.id} AEW full`).toBeCloseTo(pyOpt.aew_full_spia, 3);
      expect(ev.optimal.welfareGainDollars, `${preset.id} gain $`).toBeCloseTo(
        pyOpt.welfare_gain_dollars,
        -1
      );

      for (const pyRow of preset.strategies) {
        const tsRow = ev.strategies.find((s) => s.strategyId === pyRow.strategy_id);
        expect(tsRow, `${preset.id} missing ${pyRow.strategy_id}`).toBeDefined();
        if (!tsRow) continue;
        expect(tsRow.aew, `${preset.id} ${pyRow.strategy_id} AEW`).toBeCloseTo(pyRow.aew, 3);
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
      }
    }
  });

  it("preserves monotonic mortality, MWR, and smooth health-sweep economics", () => {
    const malePop = survivalCurve(65, "male", "general_pop", 1);
    const femalePop = survivalCurve(65, "female", "general_pop", 1);
    const maleAnn = survivalCurve(65, "male", "annuitant", 1);
    expect(femalePop.lifeExpectancy).toBeGreaterThan(malePop.lifeExpectancy);
    expect(maleAnn.lifeExpectancy).toBeGreaterThan(malePop.lifeExpectancy + 3);

    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;
    const sweep = buildHealthSweep(presetParams(baseline));
    const pySweep = spiaData.health_sweep.by_preset.healthy_retiree_65;
    expect(sweep).toHaveLength(20);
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
        expect(cur.optimalAnnuityShare).toBeLessThanOrEqual(prev.optimalAnnuityShare + 1e-6);
      }
    }

    // High inflation makes full nominal annuitization strictly worse than partial
    const inflPreset = spiaData.presets.find((p) => p.id === "inflation_shock")!;
    const inflEval = evaluateSpia(presetParams(inflPreset));
    expect(inflEval.optimal.aewFullSpia).toBeLessThan(0.6);
    expect(inflEval.optimal.aewOptimal).toBeGreaterThan(1);
    expect(buildSpiaVerdictCopy(presetParams(inflPreset), inflEval).headline).toContain(
      "inflation"
    );
  });

  it("round-trips and clamps shareable URL query parameters and formats plain-English preset labels", () => {
    const presets = SPIA_RUNTIME_DATA.presets;
    const defPreset = presets.find((p) => p.id === "healthy_retiree_65")!;
    const defParams = spiaPresetToParams(defPreset);

    expect(serializeSpiaUrlState(defParams, defPreset, defPreset.id)).toBe("");
    expect(isSpiaParamsEqualToPreset(defParams, defPreset)).toBe(true);

    const female = presets.find((p) => p.id === "high_longevity_female")!;
    const custom: SpiaParams = {
      ...spiaPresetToParams(female),
      healthMultiplier: 0.85,
      colaMode: "nominal",
      bequestStrength: 2.4,
    };
    const qs = serializeSpiaUrlState(custom, female, defPreset.id);
    const parsed = parseSpiaUrlState(qs, presets, defPreset);
    expect(parsed.preset.id).toBe("high_longevity_female");
    expect(parsed.activePresetId).toBeNull();
    expect(parsed.params.healthMultiplier).toBeCloseTo(0.85, 2);
    expect(parsed.params.colaMode).toBe("nominal");
    expect(parsed.params.bequestStrength).toBeCloseTo(2.4, 1);

    const hostile = parseSpiaUrlState(
      "?preset=unknown&age=10&health=99&r=5&infl=-2&load=0.9&beq=-5&ltc=99&plan=40&sex=invalid&cola=bad",
      presets,
      defPreset
    );
    expect(hostile.preset.id).toBe("healthy_retiree_65");
    expect(hostile.params.purchaseAge).toBe(55);
    expect(hostile.params.healthMultiplier).toBe(1.6);
    expect(hostile.params.realRate).toBe(0.05);
    expect(hostile.params.inflationRate).toBe(0);
    expect(hostile.params.insurerLoad).toBe(0.12);
    expect(hostile.params.bequestStrength).toBe(0);
    expect(hostile.params.liquidityShockShare).toBe(0.4);
    expect(hostile.params.planningAge).toBeGreaterThan(hostile.params.purchaseAge);

    expect(formatSpiaPresetName("healthy_retiree_65", "Healthy 65")).toBe("Healthy 65-year-old");
    expect(formatSpiaPresetName("social_security_bridge", "SS Bridge")).toBe(
      "Delay Social Security first"
    );
    expect(formatSpiaPresetName("adverse_selection_avg", "Avg Health")).toBe("Average health");
    expect(formatSpiaPresetName("high_longevity_female", "High Longevity")).toBe(
      "Long-lived woman"
    );
    expect(formatSpiaPresetName("inflation_shock", "Inflation")).toBe("High-inflation fixed check");
    expect(formatSpiaPresetName("bequest_and_liquidity", "Bequest & LTC")).toBe(
      "Heirs & care reserve"
    );
  });

  it("reconciles dynamic verdict copy with the winning strategy and handles edge-case sliders cleanly", () => {
    const beqPreset = spiaData.presets.find((p) => p.id === "bequest_and_liquidity")!;
    const beqParams = presetParams(beqPreset);
    const beqEval = evaluateSpia(beqParams);
    const beqVerdict = buildSpiaVerdictCopy(beqParams, beqEval, beqPreset.id);
    expect(beqVerdict.headline).toContain("Skip a private annuity");
    expect(beqVerdict.headline).toContain("safe-bond plans");
    expect(beqVerdict.summary).toContain("60/40 portfolio");

    // Delay Social Security preset recommends delaying to 70 only while age <= 69
    const ssPreset = spiaData.presets.find((p) => p.id === "social_security_bridge")!;
    const ssParams = presetParams(ssPreset);
    const ssEval = evaluateSpia(ssParams);
    const ssVerdict = buildSpiaVerdictCopy(ssParams, ssEval, ssPreset.id);
    expect(ssVerdict.headline).toContain("Delay Social Security to 70 first");

    const ssAge75 = presetParams(ssPreset, { purchaseAge: 75 });
    const ssAge75Eval = evaluateSpia(ssAge75);
    const ssAge75Verdict = buildSpiaVerdictCopy(ssAge75, ssAge75Eval, ssPreset.id);
    expect(ssAge75Verdict.headline).not.toContain("Delay Social Security to 70");

    // Short-lived buyer with 0 SS/bequest/care must NOT falsely claim strong odds past 90
    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;
    const shortLived = presetParams(baseline, {
      healthMultiplier: 1.45,
      ssAnnualReal: 0,
      bequestStrength: 0,
      liquidityShockShare: 0,
    });
    const shortEval = evaluateSpia(shortLived);
    const shortVerdict = buildSpiaVerdictCopy(shortLived, shortEval);
    expect(shortVerdict.summary).not.toContain("living past 90");
    expect(shortVerdict.summary).not.toContain("adds −");

    // Short bond ladder horizon flips rate-boost phrasing cleanly without "adds −X"
    const shortHorizon = presetParams(baseline, { planningAge: 85 });
    const shortHorizonEval = evaluateSpia(shortHorizon);
    expect(shortHorizonEval.pricing.mortalityCreditRateBoost).toBeLessThan(0);
    const horizonVerdict = buildSpiaVerdictCopy(shortHorizon, shortHorizonEval);
    expect(horizonVerdict.summary).not.toContain("adds −");
    expect(horizonVerdict.summary).toContain("below a shorter bond ladder to age 85");

    // Purchase age 80 avoids nonsensical "$500k at 80" day-0 balance subline
    const age80Params = presetParams(baseline, { purchaseAge: 80, planningAge: 95 });
    const age80Eval = evaluateSpia(age80Params);
    const partialRow = age80Eval.strategies.find((s) => s.strategyId === "optimal_partial_spia")!;
    expect(formatStrategySubline(partialRow, 80)).not.toContain("at 80");

    // Clean tier labels with zero raw parameter decimals
    expect(formatBequestLabel(0)).toBe("None");
    expect(formatBequestLabel(0.6)).toBe("Modest");
    expect(formatBequestLabel(3.5)).toBe("Strong");
    expect(formatSafetyLabel(2.0)).toBe("Balanced");
    expect(formatSafetyLabel(3.0)).toBe("Cautious");
    expect(formatSafetyLabel(5.0)).toBe("High safety");

    // Near-tie positive share (<0.4% gain) never falsely says liquid bonds beat annuitizing
    const nearTie = presetParams(baseline, {
      insurerLoad: 0.02,
      healthMultiplier: 1.6,
      bequestStrength: 1.5,
      riskAversion: 1.5,
    });
    const nearTieEval = evaluateSpia(nearTie);
    expect(nearTieEval.optimal.optimalAnnuityShare).toBeGreaterThan(0.05);
    expect((nearTieEval.optimal.aewOptimal - 1) * 100).toBeLessThan(0.4);
    const nearTieVerdict = buildSpiaVerdictCopy(nearTie, nearTieEval);
    expect(nearTieVerdict.summary).not.toContain("drawing down liquid bonds beats");
    expect(nearTieVerdict.summary).toContain("too small an edge");

    // True 0% skip uses "Suggested plan (0%)" and recommends staying liquid
    const zeroSlice = presetParams(baseline, {
      insurerLoad: 0.12,
      healthMultiplier: 1.6,
      bequestStrength: 5,
      liquidityShockShare: 0.4,
    });
    const zeroSliceEval = evaluateSpia(zeroSlice);
    expect(Math.round(zeroSliceEval.optimal.optimalAnnuityShare * 100)).toBe(0);
    expect(
      zeroSliceEval.strategies.find((s) => s.strategyId === "optimal_partial_spia")?.label
    ).toBe("Suggested plan (0%)");
    expect(buildSpiaVerdictCopy(zeroSlice, zeroSliceEval).headline).toContain("Skip the annuity");

    // 99.5%+ rounds to 100% consistently across KPI and summary, and uses "Suggested plan (100%)"
    const fullSnap = presetParams(baseline, {
      purchaseAge: 80,
      planningAge: 85,
      healthMultiplier: 0.75,
      bequestStrength: 0,
      liquidityShockShare: 0,
    });
    const fullSnapEval = evaluateSpia(fullSnap);
    expect(Math.round(fullSnapEval.optimal.optimalAnnuityShare * 100)).toBe(100);
    const fullSnapVerdict = buildSpiaVerdictCopy(fullSnap, fullSnapEval);
    expect(fullSnapVerdict.headline).toContain("fits all of these savings");
    expect(fullSnapVerdict.summary).toContain("Putting all $500k");
    const fullSnapCard = fullSnapEval.strategies.find(
      (s) => s.strategyId === "optimal_partial_spia"
    );
    expect(fullSnapCard?.label).toBe("Suggested plan (100%)");

    // Nominal high-inflation branch never fires "partial slice (about 99%)" when share >= 85%
    const highInflFull = presetParams(baseline, {
      purchaseAge: 80,
      colaMode: "nominal",
      inflationRate: 0.035,
      bequestStrength: 0,
      liquidityShockShare: 0,
      ssAnnualReal: 0,
      healthMultiplier: 0.65,
    });
    const highInflFullEval = evaluateSpia(highInflFull);
    const highInflFullVerdict = buildSpiaVerdictCopy(highInflFull, highInflFullEval);
    expect(highInflFullVerdict.headline).not.toContain("Only buy a partial slice");

    // MWR >= $1.00 uses "above break-even" rather than "close to break-even"
    const zeroLoad = presetParams(baseline, { insurerLoad: 0, healthMultiplier: 0.65 });
    const zeroLoadEval = evaluateSpia(zeroLoad);
    expect(zeroLoadEval.pricing.mwrBuyer).toBeGreaterThanOrEqual(1);
    const zeroLoadVerdict = buildSpiaVerdictCopy(zeroLoad, zeroLoadEval);
    expect(zeroLoadVerdict.summary).toContain("above break-even");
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

  it("renders built Study 03 HTML with plain-English prompts, product comparison, payoff chart, and zero unexplained acronyms", () => {
    const htmlPath = path.join(distDir, "projects", "decision-lab", "spia-annuities", "index.html");
    if (!fs.existsSync(htmlPath)) return;
    const html = fs.readFileSync(htmlPath, "utf8");
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;

    expect(main).toContain("Should I Buy an Annuity?");
    expect(main).toContain('id="spia-lab"');
    expect(main).toContain('id="spia-income-svg"');
    expect(main).toContain('id="spia-longevity-svg"');
    expect(main).toContain('id="spia-payoff-svg"');
    expect(main).toContain("https://www.nber.org/papers/w28557");
    expect(main).toContain("When would payments start?");
    expect(main).toContain("How much savings are you deciding on?");
    expect(main).toContain("Possible late-life care or emergency bill");
    expect(main).toContain("Delay Social Security first");
    expect(main).toContain("Heirs &amp; care reserve");
    expect(main).toContain("Suggested annuity slice");
    expect(main).toContain("spia-swatch-ss");
    expect(main).toContain("spia-waterfall-bar");
    expect(main).toContain("Claim at age 70");
    expect(main).toContain("Lifetime gain vs. bond drawdown");
    expect(main).toContain("compounded to age 70");
    expect(main).toContain("lower is better");
    expect(main).toContain(
      "How Immediate Annuities Compare to Life Insurance and Market-Linked Annuities"
    );
    expect(main).toContain("Pure risk pools");
    expect(main).toContain("Bundled wrappers");
    expect(main).toContain("Term Life Insurance");
    expect(main).toContain("Whole / Permanent Life");
    expect(main).toContain("$464.1 billion");
    // No unexplained raw academic/insurance acronyms or banned AI buzzwords in visible copy
    expect(main).not.toMatch(/>\s*(?:MWR|AEW|CRRA|DRC|SPIA|GLWB|MYGA)\s*</);
    expect(main.toLowerCase()).not.toContain("landscape");
  });
});
