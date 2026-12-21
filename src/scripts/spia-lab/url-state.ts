import { MAX_HEALTH_MULT, MAX_PURCHASE_AGE, MIN_HEALTH_MULT, MIN_TABLE_AGE } from "./mortality";
import type { SpiaRuntimePreset } from "./runtime-data";
import type { ColaMode, Sex, SpiaParams } from "./types";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function readNum(query: URLSearchParams, key: string, min: number, max: number): number | null {
  const raw = query.get(key);
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return clamp(n, min, max);
}

function isSex(val: string | null): val is Sex {
  return val === "male" || val === "female" || val === "unisex";
}

function isColaMode(val: string | null): val is ColaMode {
  return val === "real_cpi" || val === "nominal" || val === "fixed_3pct";
}

export function spiaPresetToParams(preset: SpiaRuntimePreset): SpiaParams {
  const p = preset.parameters;
  return {
    purchaseAge: p.purchase_age,
    sex: p.sex as Sex,
    wealth: p.wealth,
    targetAnnualSpending: p.target_annual_spending,
    ssAnnualReal: p.ss_annual_real,
    ssStartAge: p.ss_start_age,
    realRate: p.real_rate,
    inflationRate: p.inflation_rate,
    insurerLoad: p.insurer_load,
    colaMode: p.cola_mode as ColaMode,
    periodCertainYears: p.period_certain_years,
    healthMultiplier: p.health_multiplier,
    riskAversion: p.risk_aversion,
    bequestStrength: p.bequest_strength,
    ltcShockProb: p.ltc_shock_prob,
    ltcShockCost: p.ltc_shock_cost,
    planningAge: p.planning_age,
  };
}

export function isSpiaParamsEqualToPreset(params: SpiaParams, preset: SpiaRuntimePreset): boolean {
  const base = spiaPresetToParams(preset);
  return (
    params.purchaseAge === base.purchaseAge &&
    params.sex === base.sex &&
    Math.abs(params.wealth - base.wealth) < 1 &&
    Math.abs(params.targetAnnualSpending - base.targetAnnualSpending) < 1 &&
    Math.abs(params.ssAnnualReal - base.ssAnnualReal) < 1 &&
    params.ssStartAge === base.ssStartAge &&
    Math.abs(params.realRate - base.realRate) < 1e-4 &&
    Math.abs(params.inflationRate - base.inflationRate) < 1e-4 &&
    Math.abs(params.insurerLoad - base.insurerLoad) < 1e-4 &&
    params.colaMode === base.colaMode &&
    params.periodCertainYears === base.periodCertainYears &&
    Math.abs(params.healthMultiplier - base.healthMultiplier) < 1e-3 &&
    Math.abs(params.riskAversion - base.riskAversion) < 1e-3 &&
    Math.abs(params.bequestStrength - base.bequestStrength) < 1e-3 &&
    Math.abs(params.ltcShockProb - base.ltcShockProb) < 1e-3 &&
    Math.abs(params.ltcShockCost - base.ltcShockCost) < 1 &&
    params.planningAge === base.planningAge
  );
}

export function parseSpiaUrlState(
  search: string,
  presets: readonly SpiaRuntimePreset[],
  defaultPreset: SpiaRuntimePreset
): {
  preset: SpiaRuntimePreset;
  params: SpiaParams;
  activePresetId: string | null;
} {
  const query = new URLSearchParams(search);
  const presetParam = query.get("preset");
  const matched = presetParam ? presets.find((p) => p.id === presetParam) : undefined;
  const preset = matched ?? defaultPreset;
  const params = spiaPresetToParams(preset);
  let customized = false;

  const setNum = (
    key: string,
    min: number,
    max: number,
    assign: (v: number) => void,
    round = false
  ): void => {
    const val = readNum(query, key, min, max);
    if (val !== null) {
      assign(round ? Math.round(val) : val);
      customized = true;
    }
  };

  setNum("age", MIN_TABLE_AGE, MAX_PURCHASE_AGE, (v) => (params.purchaseAge = v), true);
  const sexRaw = query.get("sex");
  if (isSex(sexRaw)) {
    params.sex = sexRaw;
    customized = true;
  }
  const colaRaw = query.get("cola");
  if (isColaMode(colaRaw)) {
    params.colaMode = colaRaw;
    customized = true;
  }
  setNum("wealth", 100_000, 10_000_000, (v) => (params.wealth = v), true);
  setNum("spend", 25_000, 300_000, (v) => (params.targetAnnualSpending = v), true);
  setNum("ss", 0, 100_000, (v) => (params.ssAnnualReal = v), true);
  setNum("ss_age", 62, 70, (v) => (params.ssStartAge = v), true);
  setNum("r", 0, 0.05, (v) => (params.realRate = v));
  setNum("infl", 0, 0.07, (v) => (params.inflationRate = v));
  setNum("load", 0, 0.12, (v) => (params.insurerLoad = v));
  setNum("certain", 0, 20, (v) => (params.periodCertainYears = v), true);
  setNum("health", MIN_HEALTH_MULT, MAX_HEALTH_MULT, (v) => (params.healthMultiplier = v));
  setNum("gamma", 0, 6, (v) => (params.riskAversion = v));
  setNum("beq", 0, 5, (v) => (params.bequestStrength = v));
  setNum("ltc_p", 0, 0.8, (v) => (params.ltcShockProb = v));
  setNum("ltc_c", 0, 500_000, (v) => (params.ltcShockCost = v), true);
  setNum("plan", 80, 110, (v) => (params.planningAge = v), true);

  const minPlan = Math.min(110, Math.max(80, params.purchaseAge + 5));
  if (params.planningAge < minPlan) {
    params.planningAge = minPlan;
  }

  return {
    preset,
    params,
    activePresetId: customized ? null : preset.id,
  };
}

export function serializeSpiaUrlState(
  params: SpiaParams,
  preset: SpiaRuntimePreset,
  defaultPresetId: string
): string {
  const base = spiaPresetToParams(preset);
  const query = new URLSearchParams();

  if (preset.id !== defaultPresetId) query.set("preset", preset.id);
  if (params.purchaseAge !== base.purchaseAge) query.set("age", String(params.purchaseAge));
  if (params.sex !== base.sex) query.set("sex", params.sex);
  if (params.colaMode !== base.colaMode) query.set("cola", params.colaMode);
  if (Math.abs(params.wealth - base.wealth) >= 1) {
    query.set("wealth", String(Math.round(params.wealth)));
  }
  if (Math.abs(params.targetAnnualSpending - base.targetAnnualSpending) >= 1) {
    query.set("spend", String(Math.round(params.targetAnnualSpending)));
  }
  if (Math.abs(params.ssAnnualReal - base.ssAnnualReal) >= 1) {
    query.set("ss", String(Math.round(params.ssAnnualReal)));
  }
  if (params.ssStartAge !== base.ssStartAge) query.set("ss_age", String(params.ssStartAge));
  if (Math.abs(params.realRate - base.realRate) >= 1e-4) query.set("r", params.realRate.toFixed(4));
  if (Math.abs(params.inflationRate - base.inflationRate) >= 1e-4) {
    query.set("infl", params.inflationRate.toFixed(4));
  }
  if (Math.abs(params.insurerLoad - base.insurerLoad) >= 1e-4) {
    query.set("load", params.insurerLoad.toFixed(3));
  }
  if (params.periodCertainYears !== base.periodCertainYears) {
    query.set("certain", String(params.periodCertainYears));
  }
  if (Math.abs(params.healthMultiplier - base.healthMultiplier) >= 1e-3) {
    query.set("health", params.healthMultiplier.toFixed(2));
  }
  if (Math.abs(params.riskAversion - base.riskAversion) >= 1e-3) {
    query.set("gamma", params.riskAversion.toFixed(1));
  }
  if (Math.abs(params.bequestStrength - base.bequestStrength) >= 1e-3) {
    query.set("beq", params.bequestStrength.toFixed(1));
  }
  if (Math.abs(params.ltcShockProb - base.ltcShockProb) >= 1e-3) {
    query.set("ltc_p", params.ltcShockProb.toFixed(2));
  }
  if (Math.abs(params.ltcShockCost - base.ltcShockCost) >= 1) {
    query.set("ltc_c", String(Math.round(params.ltcShockCost)));
  }
  if (params.planningAge !== base.planningAge) query.set("plan", String(params.planningAge));

  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
}
