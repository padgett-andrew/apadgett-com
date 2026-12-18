import labData from "../../data/decision-lab-nfl.json";
import {
  buildKickFeatures,
  computeAirDensity,
  domeEquivalentDistance,
  expectedExpitNormal,
  expit,
  GAUSS_HERMITE_11_NODES,
  GAUSS_HERMITE_11_WEIGHTS,
  predictKickPosterior,
} from "./kicking";
import type { EvalResult, KickerProfile, LabState, PuntSummary } from "./types";

export type { EvalResult, KickerProfile, LabState };
export {
  buildKickFeatures,
  computeAirDensity,
  expectedExpitNormal,
  expit,
  GAUSS_HERMITE_11_NODES,
  GAUSS_HERMITE_11_WEIGHTS,
  predictKickPosterior,
};

function dotProduct(x: readonly number[], b: readonly number[]): number {
  let eta = 0;
  for (let i = 0; i < b.length; i++) {
    eta += (x[i] ?? 0) * (b[i] ?? 0);
  }
  return eta;
}

function predictWp(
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

function closeFinishProb(scoreDiff: number, gsr: number, posteamSpread: number): number {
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

function expectedPuntWp(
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
  let sumOpp = 0;
  for (const oppYl of entry.opp_yl100_quantiles) {
    sumOpp += predictWp(
      -scoreDiff,
      Math.max(5, gsr - 6),
      oppYl,
      -spread,
      defTo,
      offTo,
      1,
      10,
      totalLine
    );
  }
  return {
    ewp: 1 - sumOpp / entry.opp_yl100_quantiles.length,
    medianOppOwn: entry.median_opp_own,
    tbPct: entry.tb_pct,
  };
}

function evaluateKickBranchWp(state: LabState, yardline100: number, defTo: number) {
  const wpMakeKeep =
    1 -
    predictWp(
      -(state.scoreDiff + 3),
      Math.max(5, state.gsr - 5),
      70,
      -state.spread,
      defTo,
      state.timeoutsBefore,
      1,
      10,
      state.totalLine
    );
  const toCostMake = timeoutOptionValue(
    state.scoreDiff + 3,
    Math.max(5, state.gsr - 5),
    state.spread,
    state.timeoutsBefore
  );
  const wpMakeBurn = Math.max(0, wpMakeKeep - toCostMake);

  const spotFromOwn = Math.max(20, 100 - (yardline100 + 8));
  const oppYlOnMiss = 100 - spotFromOwn;
  const wpMissKeep =
    1 -
    predictWp(
      -state.scoreDiff,
      Math.max(5, state.gsr - 5),
      oppYlOnMiss,
      -state.spread,
      defTo,
      state.timeoutsBefore,
      1,
      10,
      state.totalLine
    );
  const toCostMiss = timeoutOptionValue(
    state.scoreDiff,
    state.gsr,
    state.spread,
    state.timeoutsBefore
  );
  const wpMissBurn = Math.max(0, wpMissKeep - toCostMiss);

  return { wpMakeKeep, wpMakeBurn, wpMissKeep, wpMissBurn };
}

function evaluateGoForItBranch(state: LabState, yardline100: number, defTo: number) {
  const cb = labData.interactive.conv_beta;
  const impliedPosPts = 0.5 * (state.totalLine + state.spread);
  const pConv = expit(
    (cb[0] ?? 0) +
      (cb[1] ?? 0) * state.ydstogo +
      (cb[2] ?? 0) * Math.log1p(state.ydstogo) +
      (cb[3] ?? 0) * (yardline100 / 100) +
      (cb[4] ?? 0) * ((impliedPosPts - 22.5) / 5)
  );
  const wpConv = predictWp(
    state.scoreDiff,
    Math.max(5, state.gsr - 6),
    Math.max(1, yardline100 - state.ydstogo - 3),
    state.spread,
    state.timeoutsBefore,
    defTo,
    1,
    10,
    state.totalLine
  );
  const wpFail =
    1 -
    predictWp(
      -state.scoreDiff,
      Math.max(5, state.gsr - 6),
      100 - yardline100,
      -state.spread,
      defTo,
      state.timeoutsBefore,
      1,
      10,
      state.totalLine
    );
  return { pConv, ewpGo: pConv * wpConv + (1 - pConv) * wpFail };
}

function selectRecommendedAction(
  burnedTimeout: boolean,
  baselinePunt: number,
  ewpKickMean: number,
  ewpGo: number
): string {
  let recommended = burnedTimeout ? "Delay + Punt" : "Punt";
  let bestEwp = baselinePunt;
  if (ewpKickMean > bestEwp) {
    bestEwp = ewpKickMean;
    recommended = "Kick FG";
  }
  if (ewpGo > bestEwp) {
    recommended = "Go For It";
  }
  return recommended;
}

export function evaluateState(state: LabState, kicker: KickerProfile): EvalResult {
  const yardline100 = Math.max(22, Math.min(55, state.kickDistance - 18));
  const post = predictKickPosterior(
    state.kickDistance,
    state.isOutdoor,
    state.tempF,
    state.windMph,
    state.windAngleDeg,
    state.elevationFt,
    kicker
  );
  const domeEquiv = domeEquivalentDistance(post.etaMean);
  const defTo = 3;

  const { wpMakeKeep, wpMakeBurn, wpMissKeep, wpMissBurn } = evaluateKickBranchWp(
    state,
    yardline100,
    defTo
  );
  const puntNow = expectedPuntWp(
    yardline100,
    state.scoreDiff,
    state.gsr,
    state.spread,
    state.timeoutsBefore,
    defTo,
    state.totalLine
  );
  const puntDelay = expectedPuntWp(
    Math.min(60, yardline100 + 5),
    state.scoreDiff,
    state.gsr,
    state.spread,
    state.timeoutsBefore,
    defTo,
    state.totalLine
  );
  const { pConv, ewpGo } = evaluateGoForItBranch(state, yardline100, defTo);

  const wpMake = state.burnedTimeout ? wpMakeBurn : wpMakeKeep;
  const wpMiss = state.burnedTimeout ? wpMissBurn : wpMissKeep;
  const baselinePunt = state.burnedTimeout ? puntDelay.ewp : puntNow.ewp;

  const ewpKickMean = post.mean * wpMake + (1 - post.mean) * wpMiss;
  const ewpKickP05 = post.p05 * wpMake + (1 - post.p05) * wpMiss;
  const ewpKickP95 = post.p95 * wpMake + (1 - post.p95) * wpMiss;

  const ewpKickKeep = post.mean * wpMakeKeep + (1 - post.mean) * wpMissKeep;
  const ewpKickBurn = post.mean * wpMakeBurn + (1 - post.mean) * wpMissBurn;
  const timeoutCost = Math.max(0, ewpKickKeep - ewpKickBurn);

  const breakevenKeep = Math.max(
    0,
    Math.min(1, (puntNow.ewp - wpMissKeep) / Math.max(1e-6, wpMakeKeep - wpMissKeep))
  );
  const breakevenBurn = Math.max(
    0,
    Math.min(1, (puntDelay.ewp - wpMissBurn) / Math.max(1e-6, wpMakeBurn - wpMissBurn))
  );

  return {
    yardline100,
    post,
    domeEquiv,
    weatherPenalty: domeEquiv - state.kickDistance,
    ewpKickMean,
    ewpaMean: (ewpKickMean - baselinePunt) * 100,
    ewpaP05: (ewpKickP05 - baselinePunt) * 100,
    ewpaP95: (ewpKickP95 - baselinePunt) * 100,
    puntNow,
    puntDelay,
    ewpGo,
    pConv,
    wpMake,
    wpMiss,
    breakevenActive: state.burnedTimeout ? breakevenBurn : breakevenKeep,
    breakevenKeep,
    breakevenBurn,
    timeoutCostPct: timeoutCost * 100,
    closeFinishPct: closeFinishProb(state.scoreDiff, state.gsr, state.spread) * 100,
    recommended: selectRecommendedAction(state.burnedTimeout, baselinePunt, ewpKickMean, ewpGo),
  };
}
