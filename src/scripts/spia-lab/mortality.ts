import { SPIA_RUNTIME_DATA } from "./runtime-data";
import type { MortalityAnchors, MortalityBasis, Sex, SurvivalCurve } from "./types";

export const MIN_TABLE_AGE = 40;
export const MAX_PURCHASE_AGE = 80;
export const MIN_HEALTH_MULT = 0.25;
export const MAX_HEALTH_MULT = 3.5;

export const DEFAULT_MORTALITY_ANCHORS: MortalityAnchors =
  SPIA_RUNTIME_DATA.mortality_table_anchors;

function logLinearInterp(age: number, xs: readonly number[], ys: readonly number[]): number {
  const lastIdx = xs.length - 1;
  if (lastIdx < 0) return 0;
  const firstAge = xs[0] as number;
  const lastAge = xs[lastIdx] as number;
  if (age <= firstAge) return ys[0] as number;
  if (age >= lastAge) return ys[lastIdx] as number;

  for (let i = 0; i < lastIdx; i++) {
    const x0 = xs[i] as number;
    const x1 = xs[i + 1] as number;
    if (age < x0 || age > x1) continue;
    const y0 = ys[i] as number;
    if (age === x0) return y0;
    const y1 = ys[i + 1] as number;
    if (age === x1) return y1;
    const w = (age - x0) / (x1 - x0);
    return Math.exp((1 - w) * Math.log(y0) + w * Math.log(y1));
  }
  return ys[lastIdx] as number;
}

function applyHazardMultiplier(qx: number, multiplier: number): number {
  if (qx >= 1) return 1;
  if (qx <= 0) return 0;
  if (multiplier === 1) return qx;
  return 1 - (1 - qx) ** multiplier;
}

function annualQxAtAge(
  age: number,
  sex: Sex,
  basis: MortalityBasis = "general_pop",
  healthMultiplier = 1,
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS
): number {
  const maleTable = basis === "annuitant" ? anchors.annuitant_male_qx : anchors.male_qx;
  const femaleTable = basis === "annuitant" ? anchors.annuitant_female_qx : anchors.female_qx;

  let qBase: number;
  if (sex === "male") {
    qBase = logLinearInterp(age, anchors.anchor_ages, maleTable);
  } else if (sex === "female") {
    qBase = logLinearInterp(age, anchors.anchor_ages, femaleTable);
  } else {
    const qm = logLinearInterp(age, anchors.anchor_ages, maleTable);
    const qf = logLinearInterp(age, anchors.anchor_ages, femaleTable);
    qBase = 0.5 * (qm + qf);
  }
  return applyHazardMultiplier(qBase, healthMultiplier);
}

export function survivalProbAtAge(curve: SurvivalCurve, targetAge: number): number {
  const offset = targetAge - curve.purchaseAge;
  if (offset <= 0) return 1;
  if (offset >= curve.survival.length) return 0;
  return curve.survival[offset] ?? 0;
}

export function survivalCurve(
  purchaseAge: number,
  sex: Sex,
  basis: MortalityBasis = "general_pop",
  healthMultiplier = 1,
  anchors: MortalityAnchors = DEFAULT_MORTALITY_ANCHORS
): SurvivalCurve {
  const qx: number[] = [];
  const survival: number[] = [1];
  const ages: number[] = [purchaseAge];

  for (let age = purchaseAge; age <= anchors.terminal_age; age++) {
    const q = annualQxAtAge(age, sex, basis, healthMultiplier, anchors);
    qx.push(q);
    const prevS = survival[survival.length - 1] ?? 0;
    const nextS = age === anchors.terminal_age ? 0 : prevS * (1 - q);
    survival.push(nextS);
    ages.push(age + 1);
  }

  const midYearSurvival: number[] = [];
  const deathProbs: number[] = [];
  for (let i = 0; i < qx.length; i++) {
    const s0 = survival[i] ?? 0;
    const s1 = survival[i + 1] ?? 0;
    midYearSurvival.push(0.5 * (s0 + s1));
    deathProbs.push(s0 - s1);
  }

  let sumAfterZero = 0;
  for (let i = 1; i < survival.length; i++) {
    sumAfterZero += survival[i] ?? 0;
  }
  const lifeExpectancy = sumAfterZero + 0.5;

  const probAt = (targetAge: number): number => {
    const offset = targetAge - purchaseAge;
    if (offset <= 0) return 1;
    if (offset >= survival.length) return 0;
    return survival[offset] ?? 0;
  };

  return {
    purchaseAge,
    sex,
    basis,
    healthMultiplier,
    ages,
    qx,
    survival,
    midYearSurvival,
    deathProbs,
    lifeExpectancy,
    probSurvive85: probAt(85),
    probSurvive90: probAt(90),
    probSurvive95: probAt(95),
  };
}
