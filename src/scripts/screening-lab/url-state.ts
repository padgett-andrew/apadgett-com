import { MAX_PREVALENCE, MIN_PREVALENCE } from "./format";
import type { ScreeningRuntimePreset } from "./runtime-data";
import type { ScreeningParams } from "./types";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function readNum(params: URLSearchParams, key: string, min: number, max: number): number | null {
  const raw = params.get(key);
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return clamp(n, min, max);
}

export function screeningPresetToParams(preset: ScreeningRuntimePreset): ScreeningParams {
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
    twoStageEnabled: false,
  };
}

export function isScreeningParamsEqualToPreset(
  params: ScreeningParams,
  preset: ScreeningRuntimePreset
): boolean {
  const base = screeningPresetToParams(preset);
  return (
    Math.abs(params.prevalence - base.prevalence) < 1e-6 &&
    Math.abs(params.sensitivity - base.sensitivity) < 1e-4 &&
    Math.abs(params.specificity - base.specificity) < 1e-4 &&
    Math.abs(params.harmRatio - base.harmRatio) < 1e-3 &&
    Math.abs(params.testCost - base.testCost) < 1e-4 &&
    Math.abs(params.confirmSensitivity - base.confirmSensitivity) < 1e-4 &&
    Math.abs(params.confirmSpecificity - base.confirmSpecificity) < 1e-4 &&
    Math.abs(params.confirmTestCost - base.confirmTestCost) < 1e-4 &&
    Math.abs(params.correlation - base.correlation) < 1e-4 &&
    params.twoStageEnabled === base.twoStageEnabled
  );
}

export function parseScreeningUrlState(
  search: string,
  presets: readonly ScreeningRuntimePreset[],
  defaultPreset: ScreeningRuntimePreset
): {
  preset: ScreeningRuntimePreset;
  params: ScreeningParams;
  activePresetId: string | null;
} {
  const query = new URLSearchParams(search);
  const presetParam = query.get("preset");
  const matchedPreset = presetParam ? presets.find((p) => p.id === presetParam) : undefined;
  const preset = matchedPreset ?? defaultPreset;
  const params = screeningPresetToParams(preset);

  let customized = false;
  const prev = readNum(query, "prev", MIN_PREVALENCE, MAX_PREVALENCE);
  if (prev !== null) {
    params.prevalence = prev;
    customized = true;
  }
  const se1 = readNum(query, "se1", 0.5, 0.995);
  if (se1 !== null) {
    params.sensitivity = se1;
    customized = true;
  }
  const sp1 = readNum(query, "sp1", 0.5, 0.999);
  if (sp1 !== null) {
    params.specificity = sp1;
    customized = true;
  }
  const harm = readNum(query, "harm", 1, 100);
  if (harm !== null) {
    params.harmRatio = harm;
    customized = true;
  }
  const rho = readNum(query, "rho", 0, 0.5);
  if (rho !== null) {
    params.correlation = rho;
    customized = true;
  }
  const se2 = readNum(query, "se2", 0.5, 0.995);
  if (se2 !== null) {
    params.confirmSensitivity = se2;
    customized = true;
  }
  const sp2 = readNum(query, "sp2", 0.35, 0.999);
  if (sp2 !== null) {
    params.confirmSpecificity = sp2;
    customized = true;
  }
  const c1 = readNum(query, "c1", 0, 100);
  if (c1 !== null) {
    params.testCost = c1;
    customized = true;
  }
  const c2 = readNum(query, "c2", 0, 200);
  if (c2 !== null) {
    params.confirmTestCost = c2;
    customized = true;
  }
  const twoStageRaw = query.get("twoStage");
  if (twoStageRaw === "1" || twoStageRaw === "true") {
    params.twoStageEnabled = true;
  } else if (twoStageRaw === "0" || twoStageRaw === "false") {
    params.twoStageEnabled = false;
  }

  return {
    preset,
    params,
    activePresetId: customized ? null : preset.id,
  };
}

export function serializeScreeningUrlState(
  params: ScreeningParams,
  preset: ScreeningRuntimePreset,
  defaultPresetId: string
): string {
  const base = screeningPresetToParams(preset);
  const query = new URLSearchParams();

  if (preset.id !== defaultPresetId) {
    query.set("preset", preset.id);
  }
  if (Math.abs(params.prevalence - base.prevalence) >= 1e-6) {
    query.set("prev", Number(params.prevalence.toPrecision(4)).toString());
  }
  if (Math.abs(params.sensitivity - base.sensitivity) >= 1e-4) {
    query.set("se1", params.sensitivity.toFixed(3));
  }
  if (Math.abs(params.specificity - base.specificity) >= 1e-4) {
    query.set("sp1", params.specificity.toFixed(4));
  }
  if (Math.abs(params.harmRatio - base.harmRatio) >= 1e-3) {
    query.set("harm", params.harmRatio.toFixed(2));
  }
  if (Math.abs(params.correlation - base.correlation) >= 1e-4) {
    query.set("rho", params.correlation.toFixed(2));
  }
  if (Math.abs(params.confirmSensitivity - base.confirmSensitivity) >= 1e-4) {
    query.set("se2", params.confirmSensitivity.toFixed(3));
  }
  if (Math.abs(params.confirmSpecificity - base.confirmSpecificity) >= 1e-4) {
    query.set("sp2", params.confirmSpecificity.toFixed(4));
  }
  if (Math.abs(params.testCost - base.testCost) >= 1e-4) {
    query.set("c1", params.testCost.toFixed(3));
  }
  if (Math.abs(params.confirmTestCost - base.confirmTestCost) >= 1e-4) {
    query.set("c2", params.confirmTestCost.toFixed(3));
  }
  if (params.twoStageEnabled) {
    query.set("twoStage", "1");
  }

  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
}
