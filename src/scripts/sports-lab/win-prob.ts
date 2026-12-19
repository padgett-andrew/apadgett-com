import { expit } from "./kicking";
import { NFL_RUNTIME_DATA } from "./runtime-data";
import type { PuntSummary } from "./types";

const HALF_SECONDS = 1800;

function dotProduct(x: readonly number[], b: readonly number[]): number {
  let eta = 0;
  for (let i = 0; i < b.length; i++) {
    eta += (x[i] ?? 0) * (b[i] ?? 0);
  }
  return eta;
}

function resolveHalfSeconds(gsr: number, hsr?: number): number {
  const clampedGsr = Math.max(0, gsr);
  if (hsr !== undefined) return Math.max(0, hsr);
  return clampedGsr > HALF_SECONDS ? clampedGsr - HALF_SECONDS : clampedGsr;
}

export function isFirstHalfState(gsr: number, hsr?: number): boolean {
  const clampedGsr = Math.max(0, gsr);
  const resolvedHsr = resolveHalfSeconds(clampedGsr, hsr);
  return clampedGsr > HALF_SECONDS || (clampedGsr === HALF_SECONDS && resolvedHsr === 0);
}

/**
 * Advance (gsr, hsr) without wrapping across halftime (1800s) or increasing clock near 0.
 * Mirrors `advance_game_clock` in `decision-lab/studies/nfl_fourth_down/models/wp_features.py`.
 */
export function advanceGameClockState(
  gsr: number,
  elapsedSec: number,
  hsr?: number
): { gsr: number; hsr: number } {
  const elapsed = Math.max(0, elapsedSec);
  const clampedGsr = Math.max(0, gsr);
  const resolvedHsr = resolveHalfSeconds(clampedGsr, hsr);
  if (isFirstHalfState(clampedGsr, resolvedHsr)) {
    return {
      gsr: Math.max(HALF_SECONDS, clampedGsr - elapsed),
      hsr: Math.max(0, resolvedHsr - elapsed),
    };
  }
  return {
    gsr: Math.max(0, clampedGsr - elapsed),
    hsr: Math.max(0, resolvedHsr - elapsed),
  };
}

export function predictWp(
  scoreDiff: number,
  gsr: number,
  yardline100: number,
  posteamSpread: number,
  posteamTo: number,
  defteamTo: number,
  down = 1,
  ydstogo = 10,
  totalLine = 45,
  hsr?: number
): number {
  const b = NFL_RUNTIME_DATA.interactive.wp_beta;
  const clampedGsr = Math.max(0, gsr);
  const tFrac = Math.max(0.002, Math.min(1, clampedGsr / 3600));
  const resolvedHsr = resolveHalfSeconds(clampedGsr, hsr);
  const scoreTimeScaled = scoreDiff / Math.sqrt(clampedGsr + 45);
  const spreadTimeScaled = posteamSpread * Math.sqrt(tFrac);
  const fieldPosAdv = (50 - yardline100) / 50;
  const downPenalty = (down - 1) * (1 - 0.3 * (yardline100 / 100));
  const ydstogoPenalty = Math.log1p(Math.max(1, Math.min(30, ydstogo))) * (down >= 2 ? 1 : 0);

  // End-of-Q2 halftime has gsr === 1800 and hsr === 0 -> still 1st half (secondHalf = 0).
  const secondHalf =
    clampedGsr < HALF_SECONDS || (clampedGsr === HALF_SECONDS && resolvedHsr > 0) ? 1 : 0;
  const closeness = Math.exp(-((Math.abs(scoreDiff) / 11.5) ** 1.5));
  const halfWeight = secondHalf * (0.45 + 0.55 * Math.exp(-clampedGsr / 600));
  const toDiff =
    (Math.sqrt(Math.max(0, Math.min(3, posteamTo))) -
      Math.sqrt(Math.max(0, Math.min(3, defteamTo)))) *
    closeness *
    halfWeight;
  const lateQ4 = clampedGsr <= 300 ? 1 : 0;
  const lateBonus =
    Math.sqrt(Math.max(0, Math.min(3, posteamTo))) *
    Math.exp(-((Math.abs(scoreDiff) / 7.5) ** 1.5)) *
    lateQ4;

  const scoringZoneFp = Math.max(0, fieldPosAdv);
  const scoringZoneFpSq = scoringZoneFp * scoringZoneFp;
  const fieldPosLateQ4 = fieldPosAdv * Math.exp(-clampedGsr / 450);
  const twoMinScoringFp = (resolvedHsr > 0 && resolvedHsr <= 120 ? 1 : 0) * scoringZoneFp;
  const scoreTotalInteraction = scoreTimeScaled * ((totalLine - 45) / 10);

  const x = [
    1,
    scoreTimeScaled,
    scoreDiff / 10,
    spreadTimeScaled,
    fieldPosAdv,
    downPenalty,
    ydstogoPenalty,
    toDiff,
    lateBonus,
    scoringZoneFpSq,
    fieldPosLateQ4,
    twoMinScoringFp,
    scoreTotalInteraction,
  ];
  return expit(dotProduct(x, b));
}

export function closeFinishProb(
  scoreDiff: number,
  gsr: number,
  posteamSpread: number,
  hsr?: number
): number {
  if (isFirstHalfState(gsr, hsr)) return 0;
  if (gsr <= 240) {
    return Math.abs(scoreDiff) <= 8 ? 1 : Math.exp(-((Math.abs(scoreDiff) - 8) / 5));
  }
  const leadSign = scoreDiff > 0 ? 1 : scoreDiff < 0 ? -1 : 0;
  const leaderSpread = leadSign * posteamSpread;
  const b = NFL_RUNTIME_DATA.interactive.close_finish_beta;
  const x = [
    1,
    Math.abs(scoreDiff),
    gsr / HALF_SECONDS,
    Math.abs(scoreDiff) / Math.sqrt(Math.max(60, gsr - 200)),
    leaderSpread / 10,
  ];
  return expit(dotProduct(x, b));
}

export function timeoutOptionValue(
  scoreDiff: number,
  gsr: number,
  posteamSpread: number,
  timeoutsBefore: number,
  hsr?: number
): number {
  if (timeoutsBefore <= 0 || isFirstHalfState(gsr, hsr)) return 0;
  const pClose = closeFinishProb(scoreDiff, gsr, posteamSpread, hsr);
  const mult = timeoutsBefore === 3 ? 0.78 : timeoutsBefore === 2 ? 1.0 : 1.28;
  return pClose * NFL_RUNTIME_DATA.interactive.late_to_value_wp * mult;
}

export function expectedPuntWp(
  yardline100: number,
  scoreDiff: number,
  gsr: number,
  spread: number,
  offTo: number,
  defTo: number,
  totalLine = 45
): PuntSummary {
  const clamped = Math.max(30, Math.min(60, Math.round(yardline100)));
  const lookup = NFL_RUNTIME_DATA.interactive.punt_lookup;
  const entry = lookup[String(clamped)] ?? lookup["41"] ?? Object.values(lookup)[0];
  if (!entry || entry.opp_yl100_quantiles.length === 0) {
    return { ewp: 0.5, medianOppOwn: 20, tbPct: 0 };
  }
  const clockAfter = advanceGameClockState(gsr, 6);
  let sumOpp = 0;
  for (const oppYl of entry.opp_yl100_quantiles) {
    sumOpp += predictWp(
      -scoreDiff,
      clockAfter.gsr,
      oppYl,
      -spread,
      defTo,
      offTo,
      1,
      10,
      totalLine,
      clockAfter.hsr
    );
  }
  return {
    ewp: 1 - sumOpp / entry.opp_yl100_quantiles.length,
    medianOppOwn: entry.median_opp_own,
    tbPct: entry.tb_pct,
  };
}
