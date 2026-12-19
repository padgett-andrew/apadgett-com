import { GAUSS_HERMITE_11_NODES, GAUSS_HERMITE_11_WEIGHTS } from "../lib/quadrature";
import { NFL_RUNTIME_DATA } from "./runtime-data";
import type { KickerProfile, KickPosterior } from "./types";

const STANDARD_DOME_AIR_DENSITY = NFL_RUNTIME_DATA.meta.standard_dome_air_density;
const SEASON_END_MATCH = NFL_RUNTIME_DATA.meta.seasons.match(/(\d{4})\s*$/);
const TARGET_SEASON = SEASON_END_MATCH ? Number(SEASON_END_MATCH[1]) : 2026;
const SEASON_CENTER = TARGET_SEASON - 2021;

export const DOME_REFERENCE_ELEVATION_FT = 10;
export const ISOTROPIC_WIND_FACTOR = 2 / Math.PI;

const R_DRY = 287.058;
const R_VAPOR = 461.495;
const LONG_FG_YARDS = 50;
const HINGE_DISTANCE_YARDS = 52;
const DOME_EQUIV_MIN_YARDS = 25;
const DOME_EQUIV_MAX_YARDS = 80;

export { GAUSS_HERMITE_11_NODES, GAUSS_HERMITE_11_WEIGHTS };

export function expit(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

export function computeAirDensity(tempF: number, elevationFt: number, isOutdoor: boolean): number {
  const effTemp = isOutdoor ? tempF : 70;
  const tempC = ((effTemp - 32) * 5) / 9;
  const tempK = tempC + 273.15;
  const slpPa = 29.92 * 3386.389;
  const elevM = Math.max(0, elevationFt) * 0.3048;
  const pStation = slpPa * (1 - 2.25577e-5 * elevM) ** 5.25588;
  const eSat = 610.94 * Math.exp((17.625 * tempC) / (tempC + 243.04));
  const pVapor = (isOutdoor ? 0.5 : 0.45) * eSat;
  const pDry = Math.max(1000, pStation - pVapor);
  return pDry / (R_DRY * tempK) + pVapor / (R_VAPOR * tempK);
}

export function buildKickFeatures(
  dist: number,
  isOutdoor: boolean,
  tempF: number,
  windMph: number,
  windAngleDeg: number,
  elevationFt: number,
  hasPrecip = false
): { x: number[]; rho: number; crosswind: number; axial: number } {
  const effTemp = isOutdoor ? tempF : 70;
  const effWind = isOutdoor ? Math.max(0, windMph) : 0;
  const rho = computeAirDensity(effTemp, elevationFt, isOutdoor);

  let crosswind = 0;
  let axial = 0;
  if (isOutdoor && effWind > 0) {
    if (!Number.isFinite(windAngleDeg) || windAngleDeg < 0) {
      // Unknown wind direction: exact isotropic expectation E[|sin(theta)|] = E[|cos(theta)|] = 2/pi
      crosswind = effWind * ISOTROPIC_WIND_FACTOR;
      axial = effWind * ISOTROPIC_WIND_FACTOR;
    } else {
      const rad = (windAngleDeg * Math.PI) / 180;
      crosswind = Math.abs(effWind * Math.sin(rad));
      axial = Math.abs(effWind * Math.cos(rad));
    }
  }

  const distC = dist - LONG_FG_YARDS;
  const distLongHinge = Math.max(0, dist - HINGE_DISTANCE_YARDS);
  const outdoorNum = isOutdoor ? 1 : 0;
  const airDensityDelta = (rho - STANDARD_DOME_AIR_DENSITY) * 10;
  const coldBallStiffness = (outdoorNum * Math.max(0, 45 - effTemp)) / 10;
  const precipNum = isOutdoor && hasPrecip ? 1 : 0;

  return {
    x: [
      1,
      distC,
      distLongHinge,
      SEASON_CENTER,
      outdoorNum,
      airDensityDelta,
      coldBallStiffness,
      crosswind,
      axial,
      precipNum,
    ],
    rho,
    crosswind,
    axial,
  };
}

export function expectedExpitNormal(mean: number, sd: number): number {
  if (sd <= 0) return expit(mean);
  let total = 0;
  for (let i = 0; i < GAUSS_HERMITE_11_NODES.length; i++) {
    const node = GAUSS_HERMITE_11_NODES[i];
    const weight = GAUSS_HERMITE_11_WEIGHTS[i];
    if (node === undefined || weight === undefined) continue;
    total += weight * expit(mean + node * sd);
  }
  return total;
}

export function predictKickPosterior(
  dist: number,
  isOutdoor: boolean,
  tempF: number,
  windMph: number,
  windAngleDeg: number,
  elevationFt: number,
  kicker: KickerProfile,
  hasPrecip = false
): KickPosterior {
  const { x, rho, crosswind, axial } = buildKickFeatures(
    dist,
    isOutdoor,
    tempF,
    windMph,
    windAngleDeg,
    elevationFt,
    hasPrecip
  );
  const beta = NFL_RUNTIME_DATA.interactive.kick_beta;
  const cov = NFL_RUNTIME_DATA.interactive.kick_cov_fixed;

  let etaFixed = 0;
  for (let i = 0; i < beta.length; i++) {
    etaFixed += (x[i] ?? 0) * (beta[i] ?? 0);
  }

  let fixedVar = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i] ?? 0;
    const covRow = cov[i];
    if (!covRow) continue;
    for (let j = 0; j < x.length; j++) {
      fixedVar += xi * (covRow[j] ?? 0) * (x[j] ?? 0);
    }
  }

  let crossCov = 0;
  if (kicker.cov_beta_theta && kicker.cov_beta_theta.length === x.length) {
    for (let i = 0; i < x.length; i++) {
      crossCov += (x[i] ?? 0) * (kicker.cov_beta_theta[i] ?? 0);
    }
  }

  const etaMean = etaFixed + kicker.theta_mean;
  const etaVar = Math.max(1e-8, fixedVar + kicker.theta_sd * kicker.theta_sd + 2 * crossCov);
  const etaSd = Math.sqrt(etaVar);

  return {
    mean: expectedExpitNormal(etaMean, etaSd),
    p05: expit(etaMean - 1.6448536269514722 * etaSd),
    p95: expit(etaMean + 1.6448536269514722 * etaSd),
    etaMean: etaFixed,
    rho,
    crosswind,
    axial,
  };
}

// Precompute reference 70°F sea-level dome linear predictor for exact O(1) piecewise-linear inversion
const DOME_REF_X50 = buildKickFeatures(
  LONG_FG_YARDS,
  false,
  70,
  0,
  0,
  DOME_REFERENCE_ELEVATION_FT
).x;
const KICK_BETA = NFL_RUNTIME_DATA.interactive.kick_beta;
const DOME_ETA_50 = DOME_REF_X50.reduce((acc, xi, i) => acc + xi * (KICK_BETA[i] ?? 0), 0);
const DOME_SLOPE_LO = KICK_BETA[1] ?? -0.1;
const DOME_SLOPE_HI = DOME_SLOPE_LO + (KICK_BETA[2] ?? 0);
const DOME_ETA_52 = DOME_ETA_50 + (HINGE_DISTANCE_YARDS - LONG_FG_YARDS) * DOME_SLOPE_LO;

/**
 * Exact O(1) analytical inverse: 70°F sea-level dome distance matching fixed-effects log-odds.
 * Mirrors `HierarchicalKickModel.dome_equivalent_distance` in `decision-lab`.
 */
export function domeEquivalentDistance(targetEtaFixed: number): number {
  if (DOME_SLOPE_LO >= 0 || DOME_SLOPE_HI >= 0) {
    return LONG_FG_YARDS;
  }
  const rawDist =
    targetEtaFixed >= DOME_ETA_52
      ? LONG_FG_YARDS + (targetEtaFixed - DOME_ETA_50) / DOME_SLOPE_LO
      : HINGE_DISTANCE_YARDS + (targetEtaFixed - DOME_ETA_52) / DOME_SLOPE_HI;
  return Math.max(DOME_EQUIV_MIN_YARDS, Math.min(DOME_EQUIV_MAX_YARDS, rawDist));
}
