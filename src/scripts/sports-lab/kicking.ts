import labData from "../../data/decision-lab-nfl.json";
import type { KickerProfile, KickPosterior } from "./types";

const STANDARD_DOME_AIR_DENSITY = labData.meta.standard_dome_air_density;
const R_DRY = 287.058;
const R_VAPOR = 461.495;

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
  const pVapor = (isOutdoor ? 0.55 : 0.45) * eSat;
  const pDry = Math.max(1000, pStation - pVapor);
  return pDry / (R_DRY * tempK) + pVapor / (R_VAPOR * tempK);
}

export function buildKickFeatures(
  dist: number,
  isOutdoor: boolean,
  tempF: number,
  windMph: number,
  windAngleDeg: number,
  elevationFt: number
): { x: number[]; rho: number; crosswind: number; axial: number } {
  const effTemp = isOutdoor ? tempF : 70;
  const effWind = isOutdoor ? windMph : 0;
  const rho = computeAirDensity(effTemp, elevationFt, isOutdoor);
  const rad = (windAngleDeg * Math.PI) / 180;
  const crosswind = isOutdoor ? Math.abs(effWind * Math.sin(rad)) : 0;
  const axial = isOutdoor ? Math.abs(effWind * Math.cos(rad)) : 0;

  const distC = dist - 50;
  const distLongHinge = Math.max(0, dist - 52);
  const seasonC = 2026 - 2021;
  const outdoorNum = isOutdoor ? 1 : 0;
  const airDensityDelta = (rho - STANDARD_DOME_AIR_DENSITY) * 10;
  const coldBallStiffness = (outdoorNum * Math.max(0, 45 - effTemp)) / 10;

  return {
    x: [
      1,
      distC,
      distLongHinge,
      seasonC,
      outdoorNum,
      airDensityDelta,
      coldBallStiffness,
      crosswind,
      axial,
      0,
    ],
    rho,
    crosswind,
    axial,
  };
}

// Exact 11-point Gauss-Hermite nodes z_k = sqrt(2)*x_k and normalized weights w_k / sqrt(pi)
// for standard normal expectations E[g(Z)], exact for polynomials up to degree 21.
export const GAUSS_HERMITE_11_NODES: readonly number[] = [
  -5.188001224374871, -3.936166607129977, -2.865123160643646, -1.876035020154846,
  -0.9288689973810641, 0, 0.9288689973810641, 1.876035020154846, 2.865123160643646,
  3.936166607129977, 5.188001224374871,
];

export const GAUSS_HERMITE_11_WEIGHTS: readonly number[] = [
  8.121849790214924e-7, 0.0001956719302712231, 0.006720285235537279, 0.06613874607105788,
  0.24224029987397, 0.3694083694083694, 0.24224029987397, 0.06613874607105788, 0.006720285235537279,
  0.0001956719302712231, 8.121849790214924e-7,
];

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
  kicker: KickerProfile
): KickPosterior {
  const { x, rho, crosswind, axial } = buildKickFeatures(
    dist,
    isOutdoor,
    tempF,
    windMph,
    windAngleDeg,
    elevationFt
  );
  const beta = labData.interactive.kick_beta;
  const cov = labData.interactive.kick_cov_fixed;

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

export function domeEquivalentDistance(targetEtaFixed: number): number {
  const beta = labData.interactive.kick_beta;
  let bestD = 59;
  let bestErr = Number.POSITIVE_INFINITY;
  for (let d = 30; d <= 75; d += 0.1) {
    const { x } = buildKickFeatures(d, false, 70, 0, 0, 10);
    let eta = 0;
    for (let i = 0; i < beta.length; i++) {
      eta += (x[i] ?? 0) * (beta[i] ?? 0);
    }
    const err = Math.abs(eta - targetEtaFixed);
    if (err < bestErr) {
      bestErr = err;
      bestD = d;
    }
  }
  return bestD;
}
