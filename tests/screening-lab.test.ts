import { beforeAll, describe, expect, it } from "vitest";
import screeningData from "../src/data/decision-lab-screening.json";
import {
  buildPrevalenceCurve,
  evaluateScreening,
  gaussianCopulaJointProb,
  initDecisionEngine,
} from "../src/scripts/screening-lab/format";
import { allocateIconCounts } from "../src/scripts/screening-lab/icon-array-chart";
import { SCREENING_RUNTIME_PRESETS } from "../src/scripts/screening-lab/runtime-data";
import type { ScreeningParams } from "../src/scripts/screening-lab/types";
import {
  parseScreeningUrlState,
  screeningPresetToParams,
  serializeScreeningUrlState,
} from "../src/scripts/screening-lab/url-state";

function presetToParams(
  preset: (typeof screeningData.presets)[number],
  overrides: Partial<ScreeningParams> = {}
): ScreeningParams {
  const { prevalence, test1, test2, costs, default_rho } = preset.parameters;
  return {
    prevalence,
    sensitivity: test1.sensitivity,
    specificity: test1.specificity,
    fpCost: costs.fp_cost,
    harmRatio: costs.fn_cost / costs.fp_cost,
    testCost: test1.cost,
    confirmSensitivity: test2.sensitivity,
    confirmSpecificity: test2.specificity,
    confirmTestCost: test2.cost,
    correlation: default_rho,
    twoStageEnabled: true,
    ...overrides,
  };
}

describe("Decision Lab Study 02 (Screening Thresholds) client-Python parity", () => {
  beforeAll(async () => {
    await initDecisionEngine();
  });

  it("matches exact single-stage Bayes counts, PPV, NPV, and expected losses across all 7 presets", () => {
    expect(screeningData.presets).toHaveLength(7);
    for (const preset of screeningData.presets) {
      const ev = evaluateScreening(presetToParams(preset, { twoStageEnabled: false }));
      const pySingle = preset.cohort_1000.single_test;

      expect(ev.single.tpPer1000, `${preset.id} TP`).toBeCloseTo(pySingle.tp, 1);
      expect(ev.single.fpPer1000, `${preset.id} FP`).toBeCloseTo(pySingle.fp, 1);
      expect(ev.single.fnPer1000, `${preset.id} FN`).toBeCloseTo(pySingle.fn, 1);
      expect(ev.single.tnPer1000, `${preset.id} TN`).toBeCloseTo(pySingle.tn, 1);
      expect(ev.single.ppv, `${preset.id} PPV`).toBeCloseTo(pySingle.ppv, 3);
      expect(ev.single.npv, `${preset.id} NPV`).toBeCloseTo(pySingle.npv, 3);
      expect(ev.thresholdPStar, `${preset.id} p*`).toBeCloseTo(preset.regimes.p_star, 4);

      expect(ev.lossesPerCase.neverTest, `${preset.id} L_never`).toBeCloseTo(
        preset.regimes.expected_loss.never_test,
        4
      );
      expect(ev.lossesPerCase.alwaysIntervene, `${preset.id} L_always`).toBeCloseTo(
        preset.regimes.expected_loss.always_intervene,
        4
      );
      expect(ev.lossesPerCase.singleTest, `${preset.id} L_single`).toBeCloseTo(
        preset.regimes.expected_loss.single_test,
        4
      );
    }
  });

  it("matches Python Gaussian-copula correlated two-stage effective Se/Sp, PPV, losses, and optimal regime", () => {
    for (const preset of screeningData.presets) {
      // Independent (rho = 0)
      const evIndep = evaluateScreening(presetToParams(preset, { correlation: 0 }));
      const pyIndep = preset.cohort_1000.two_stage_independent;
      expect(evIndep.twoStage.effectiveSe, `${preset.id} indep eff_se`).toBeCloseTo(
        pyIndep.eff_se,
        4
      );
      expect(evIndep.twoStage.effectiveSp, `${preset.id} indep eff_sp`).toBeCloseTo(
        pyIndep.eff_sp,
        4
      );
      expect(evIndep.twoStage.ppv, `${preset.id} indep PPV`).toBeCloseTo(pyIndep.ppv, 3);
      expect(evIndep.lossesPerCase.twoStageConfirm, `${preset.id} indep L_2`).toBeCloseTo(
        preset.regimes.expected_loss.two_stage_independent,
        4
      );
      expect(evIndep.optimalRegime, `${preset.id} indep optimal`).toBe(
        preset.regimes.optimal_regime_independent
      );

      // Default correlated rho
      const evRho = evaluateScreening(presetToParams(preset));
      const pyRho = preset.cohort_1000.two_stage_default_rho;
      expect(evRho.twoStage.effectiveSe, `${preset.id} rho eff_se`).toBeCloseTo(pyRho.eff_se, 3);
      expect(evRho.twoStage.effectiveSp, `${preset.id} rho eff_sp`).toBeCloseTo(pyRho.eff_sp, 3);
      expect(evRho.twoStage.ppv, `${preset.id} rho PPV`).toBeCloseTo(pyRho.ppv, 2);
      expect(evRho.lossesPerCase.twoStageConfirm, `${preset.id} rho L_2`).toBeCloseTo(
        preset.regimes.expected_loss.two_stage_default_rho,
        3
      );
      expect(evRho.optimalRegime, `${preset.id} rho optimal`).toBe(
        preset.regimes.optimal_regime_default_rho
      );
    }
  });

  it("verifies whole_body_mri loses to never_test at healthy baseline and flips to two_stage_confirm at elevated risk", () => {
    const mri = screeningData.presets.find((p) => p.id === "whole_body_mri");
    expect(mri, "missing whole_body_mri preset").toBeDefined();

    const baseline = evaluateScreening(presetToParams(mri!));
    expect(baseline.single.ppv).toBeLessThan(0.05);
    expect(baseline.single.fpPer1000).toBeCloseTo(295.5, 1);
    expect(baseline.single.tpPer1000).toBeCloseTo(12.75, 1);
    expect(baseline.optimalRegime).toBe("never_test");
    expect(baseline.lossesPer1000.singleTest).toBeGreaterThan(baseline.lossesPer1000.neverTest);
    expect(baseline.lossesPer1000.twoStageConfirm).toBeGreaterThan(
      baseline.lossesPer1000.neverTest
    );

    const elevated = evaluateScreening(presetToParams(mri!, { prevalence: 0.06 }));
    expect(elevated.optimalRegime).toBe("two_stage_confirm");
    expect(elevated.lossesPer1000.twoStageConfirm).toBeLessThan(elevated.lossesPer1000.neverTest);
  });

  it("demonstrates correlated-error attenuation (higher rho reduces two-stage PPV)", () => {
    expect(gaussianCopulaJointProb(0.5, 0.5, 0)).toBeCloseTo(0.25, 6);
    expect(gaussianCopulaJointProb(0.5, 0.5, 0.5)).toBeGreaterThan(0.32);

    const fraud = screeningData.presets.find((p) => p.id === "payment_fraud")!;
    const lowRho = evaluateScreening(presetToParams(fraud, { correlation: 0 })).twoStage.ppv;
    const midRho = evaluateScreening(presetToParams(fraud, { correlation: 0.25 })).twoStage.ppv;
    const highRho = evaluateScreening(presetToParams(fraud, { correlation: 0.5 })).twoStage.ppv;
    expect(lowRho).toBeGreaterThan(midRho);
    expect(midRho).toBeGreaterThan(highRho);
  });

  it("allocates exactly 1,000 icon-array cells and builds monotonic PPV prevalence curves", () => {
    for (const preset of screeningData.presets) {
      const params = presetToParams(preset);
      const ev = evaluateScreening(params);
      const counts = allocateIconCounts(ev.single);
      expect(counts.tp + counts.fp + counts.fn + counts.tn).toBe(1000);

      const curve = buildPrevalenceCurve(params, 40);
      expect(curve).toHaveLength(40);
      for (let i = 1; i < curve.length; i++) {
        const cur = curve[i];
        const prev = curve[i - 1];
        expect(cur).toBeDefined();
        expect(prev).toBeDefined();
        if (!cur || !prev) continue;
        expect(cur.ppvSingle).toBeGreaterThanOrEqual(prev.ppvSingle - 1e-9);
        expect(cur.ppvTwoStage).toBeGreaterThanOrEqual(prev.ppvTwoStage - 1e-9);
      }
    }
  });

  it("round-trips and clamps shareable Screening Lab URL query parameters and uses clean upstream copy", () => {
    const presets = SCREENING_RUNTIME_PRESETS;
    const defPreset = presets.find((p) => p.id === "whole_body_mri")!;
    const defParams = screeningPresetToParams(defPreset);

    expect(serializeScreeningUrlState(defParams, defPreset, defPreset.id)).toBe("");

    const fraud = presets.find((p) => p.id === "payment_fraud")!;
    const custom = { ...screeningPresetToParams(fraud), prevalence: 0.025, twoStageEnabled: true };
    const qs = serializeScreeningUrlState(custom, fraud, defPreset.id);
    const parsed = parseScreeningUrlState(qs, presets, defPreset);
    expect(parsed.preset.id).toBe("payment_fraud");
    expect(parsed.activePresetId).toBeNull();
    expect(parsed.params.prevalence).toBeCloseTo(0.025, 5);
    expect(parsed.params.twoStageEnabled).toBe(true);

    const hostile = parseScreeningUrlState(
      "?preset=nonexistent&prev=5&se1=2&sp1=0.1&harm=999&rho=0.95",
      presets,
      defPreset
    );
    expect(hostile.preset.id).toBe("whole_body_mri");
    expect(hostile.params.prevalence).toBeCloseTo(0.5, 6);
    expect(hostile.params.sensitivity).toBeCloseTo(0.995, 6);
    expect(hostile.params.specificity).toBeCloseTo(0.5, 6);
    expect(hostile.params.harmRatio).toBe(100);
    expect(hostile.params.correlation).toBe(0.5);

    // Upstream decision-lab presets carry plain-English labels directly
    expect(fraud.short_name).toBe("Payment Fraud");
    expect(fraud.test2_label).toBe("Step-up verification or analyst review");
  });
});
