import labData from "../../data/sports-decision-lab.json";
import type { KickerProfile, KickPosterior } from "./types";

export const STANDARD_DOME_AIR_DENSITY = labData.meta.standard_dome_air_density;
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
  for (let i = 0; i < beta.length; i++) etaFixed += x[i] * beta[i];

  let fixedVar = 0;
  for (let i = 0; i < x.length; i++) {
    for (let j = 0; j < x.length; j++) {
      fixedVar += x[i] * cov[i][j] * x[j];
    }
  }

  const etaMean = etaFixed + kicker.theta_mean;
  const etaVar = Math.max(1e-8, fixedVar + kicker.theta_sd * kicker.theta_sd);
  const etaSd = Math.sqrt(etaVar);

  const zs = [-2.5, -2.0, -1.645, -1.25, -0.9, -0.55, -0.25, 0, 0.25, 0.55, 0.9, 1.25, 1.645, 2.0, 2.5];
  let wSum = 0;
  let pSum = 0;
  for (const z of zs) {
    const w = Math.exp(-0.5 * z * z);
    wSum += w;
    pSum += w * expit(etaMean + z * etaSd);
  }

  return {
    mean: pSum / wSum,
    p05: expit(etaMean - 1.645 * etaSd),
    p95: expit(etaMean + 1.645 * etaSd),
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
    for (let i = 0; i < beta.length; i++) eta += x[i] * beta[i];
    const err = Math.abs(eta - targetEtaFixed);
    if (err < bestErr) {
      bestErr = err;
      bestD = d;
    }
  }
  return bestD;
}
