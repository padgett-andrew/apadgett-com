import labData from "../../data/decision-lab-nfl.json";
import { expit } from "./kicking";
import type { PuntSummary } from "./types";

function dotProduct(x: readonly number[], b: readonly number[]): number {
  let eta = 0;
  for (let i = 0; i < b.length; i++) {
    eta += (x[i] ?? 0) * (b[i] ?? 0);
  }
  return eta;
}

/**
 * Advance game clock without wrapping across halftime (1800s) or increasing clock near 0.
 */
export function advanceGameClock(gsr: number, elapsedSec: number): number {
  if (gsr > 1800) {
    return Math.max(1800, gsr - elapsedSec);
  }
  return Math.max(0, gsr - elapsedSec);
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
  totalLine = 45
): number {
  const b = labData.interactive.wp_beta;
  const tFrac = Math.max(0.002, Math.min(1, gsr / 3600));
  const hsr = gsr > 1800 ? gsr - 1800 : gsr;
  const scoreTimeScaled = scoreDiff / Math.sqrt(gsr + 45);
  const spreadTimeScaled = posteamSpread * Math.sqrt(tFrac);
  const fieldPosAdv = (50 - yardline100) / 50;
  const downPenalty = (down - 1) * (1 - 0.3 * (yardline100 / 100));
  const ydstogoPenalty = Math.log1p(Math.max(1, Math.min(30, ydstogo))) * (down >= 2 ? 1 : 0);

  const secondHalf = gsr <= 1800 ? 1 : 0;
  const closeness = Math.exp(-((Math.abs(scoreDiff) / 11.5) ** 1.5));
  const halfWeight = secondHalf * (0.45 + 0.55 * Math.exp(-gsr / 600));
  const toDiff =
    (Math.sqrt(Math.max(0, Math.min(3, posteamTo))) -
      Math.sqrt(Math.max(0, Math.min(3, defteamTo)))) *
    closeness *
    halfWeight;
  const lateQ4 = gsr <= 300 ? 1 : 0;
  const lateBonus =
    Math.sqrt(Math.max(0, Math.min(3, posteamTo))) *
    Math.exp(-((Math.abs(scoreDiff) / 7.5) ** 1.5)) *
    lateQ4;

  const scoringZoneFp = Math.max(0, fieldPosAdv);
  const scoringZoneFpSq = scoringZoneFp * scoringZoneFp;
  const fieldPosLateQ4 = fieldPosAdv * Math.exp(-gsr / 450);
  const twoMinScoringFp = (hsr <= 120 ? 1 : 0) * scoringZoneFp;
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

export function closeFinishProb(scoreDiff: number, gsr: number, posteamSpread: number): number {
  if (gsr > 1800) return 0;
  if (gsr <= 240) {
    return Math.abs(scoreDiff) <= 8 ? 1 : Math.exp(-((Math.abs(scoreDiff) - 8) / 5));
  }
  const leadSign = scoreDiff > 0 ? 1 : scoreDiff < 0 ? -1 : 0;
  const leaderSpread = leadSign * posteamSpread;
  const b = labData.interactive.close_finish_beta;
  const x = [
    1,
    Math.abs(scoreDiff),
    gsr / 1800,
    Math.abs(scoreDiff) / Math.sqrt(Math.max(60, gsr - 200)),
    leaderSpread / 10,
  ];
  return expit(dotProduct(x, b));
}

export function timeoutOptionValue(
  scoreDiff: number,
  gsr: number,
  posteamSpread: number,
  timeoutsBefore: number
): number {
  if (timeoutsBefore <= 0 || gsr > 1800) return 0;
  const pClose = closeFinishProb(scoreDiff, gsr, posteamSpread);
  const mult = timeoutsBefore === 3 ? 0.78 : timeoutsBefore === 2 ? 1.0 : 1.28;
  return pClose * labData.interactive.late_to_value_wp * mult;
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
  const lookup = labData.interactive.punt_lookup as Record<
    string,
    { opp_yl100_quantiles: number[]; median_opp_own: number; tb_pct: number }
  >;
  const entry = lookup[String(clamped)] ?? lookup["41"] ?? Object.values(lookup)[0];
  if (!entry || entry.opp_yl100_quantiles.length === 0) {
    return { ewp: 0.5, medianOppOwn: 20, tbPct: 0 };
  }
  const gsrAfter = advanceGameClock(gsr, 6);
  let sumOpp = 0;
  for (const oppYl of entry.opp_yl100_quantiles) {
    sumOpp += predictWp(-scoreDiff, gsrAfter, oppYl, -spread, defTo, offTo, 1, 10, totalLine);
  }
  return {
    ewp: 1 - sumOpp / entry.opp_yl100_quantiles.length,
    medianOppOwn: entry.median_opp_own,
    tbPct: entry.tb_pct,
  };
}
