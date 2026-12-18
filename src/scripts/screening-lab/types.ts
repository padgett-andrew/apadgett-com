export type RegimeId =
  | "never_test"
  | "single_test"
  | "two_stage_confirm"
  | "always_intervene";

export interface ScreeningParams {
  prevalence: number;
  sensitivity: number;
  specificity: number;
  fpCost: number; // cost of one false positive in preset's native unit (e.g., 1 harm unit or $18)
  harmRatio: number; // c_FN / c_FP so c_FN = fpCost * harmRatio
  testCost: number; // direct test 1 cost in native unit
  confirmSensitivity: number;
  confirmSpecificity: number;
  confirmTestCost: number; // direct test 2 cost in native unit
  correlation: number; // conditional dependence rho in [0, 0.5]
  twoStageEnabled: boolean;
}

export interface ConfusionMetrics {
  tpPer1000: number;
  fpPer1000: number;
  fnPer1000: number;
  tnPer1000: number;
  positiveRate: number;
  ppv: number;
  npv: number;
  fdr: number;
  forRate: number;
  fpPerTp: number | null;
}

export interface TwoStageMetrics extends ConfusionMetrics {
  stage1PositivesPer1000: number;
  effectiveSe: number;
  effectiveSp: number;
}

export interface RegimeLosses {
  never_test: number;
  single_test: number;
  two_stage_confirm: number;
  always_intervene: number;
}

export interface ScreeningEvaluation {
  single: ConfusionMetrics;
  twoStage: TwoStageMetrics;
  active: ConfusionMetrics;
  lossesPerCase: RegimeLosses;
  lossesPer1000: RegimeLosses;
  optimalRegime: RegimeId;
  thresholdPStar: number;
  singleTestNetBenefitPer1000: number;
  twoStageNetBenefitPer1000: number;
  optimalSavingsVsNeverPer1000: number;
}

export interface CurvePoint {
  prevalence: number;
  ppvSingle: number;
  ppvTwoStage: number;
  optimalRegime: RegimeId;
  singleNetBenefitPer1000: number;
}
