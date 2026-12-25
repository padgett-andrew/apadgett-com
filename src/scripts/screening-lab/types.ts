import type {
  ConfusionMetrics,
  PrevalenceCurvePoint,
  ScreeningEvaluation,
  ScreeningRegime,
  ScreeningParams as WasmScreeningParams,
} from "@apadgett/decision-engine/studies";

export type RegimeId = ScreeningRegime;
export type CurvePoint = PrevalenceCurvePoint;
export type { ConfusionMetrics, ScreeningEvaluation };

export interface ScreeningParams extends WasmScreeningParams {
  twoStageEnabled: boolean;
}
