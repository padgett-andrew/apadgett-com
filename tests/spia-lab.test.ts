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

    expect(formatSpiaPresetName("social_security_bridge", "SS Bridge")).toBe(
      "Social Security Bridge"
    );
    expect(formatSpiaPresetName("bequest_and_liquidity", "Bequest & LTC")).toBe(
      "Bequest & Care Buffer"
    );
  });

  it("reconciles dynamic verdict copy with the winning strategy and handles edge-case sliders cleanly", () => {
    const beqPreset = spiaData.presets.find((p) => p.id === "bequest_and_liquidity")!;
    const beqParams = presetParams(beqPreset);
    const beqEval = evaluateSpia(beqParams);
    const beqVerdict = buildSpiaVerdictCopy(beqParams, beqEval);
    expect(beqVerdict.headline).toContain("60/40 portfolio");
    expect(beqVerdict.headline).toContain("partial annuity");

    // Short-lived buyer with 0 SS/bequest/care still wants high share but must NOT claim "Long expected lifespan"
    const baseline = spiaData.presets.find((p) => p.id === "healthy_retiree_65")!;
    const shortLived = presetParams(baseline, {
      healthMultiplier: 1.45,
      ssAnnualReal: 0,
      bequestStrength: 0,
      liquidityShockShare: 0,
    });
    const shortEval = evaluateSpia(shortLived);
    const shortVerdict = buildSpiaVerdictCopy(shortLived, shortEval);
    expect(shortVerdict.headline).not.toContain("Long expected lifespan");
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
  });

  it("renders built Study 03 HTML with resting citation link, waterfall bars, Social Security legend/bridge, and zero unexplained acronyms", () => {
    const htmlPath = path.join(distDir, "projects", "decision-lab", "spia-annuities", "index.html");
    if (!fs.existsSync(htmlPath)) return;
    const html = fs.readFileSync(htmlPath, "utf8");
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html;

    expect(main).toContain('id="spia-lab"');
    expect(main).toContain('id="spia-income-svg"');
    expect(main).toContain('id="spia-longevity-svg"');
    expect(main).toContain("https://www.nber.org/papers/w28557");
    expect(main).toContain("Social Security Bridge");
    expect(main).toContain("Bequest &amp; Care Buffer");
    expect(main).toContain("spia-swatch-ss");
    expect(main).toContain("spia-waterfall-bar");
    expect(main).toContain("Claim at age 70");
    expect(main).toContain("Lifetime gain vs. bond drawdown");
    expect(main).toContain("compounded to age 70");
    expect(main).toContain("lower is better");
    // No unexplained raw academic acronyms in visible simulator/editorial labels
    expect(main).not.toMatch(/>\s*(?:MWR|AEW|CRRA|DRC|SPIA)\s*</);
  });
});
