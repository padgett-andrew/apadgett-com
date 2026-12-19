import {
  buildKickFeatures,
  computeAirDensity,
  DOME_REFERENCE_ELEVATION_FT,
  domeEquivalentDistance,
  expectedExpitNormal,
  expit,
  GAUSS_HERMITE_11_NODES,
  GAUSS_HERMITE_11_WEIGHTS,
  ISOTROPIC_WIND_FACTOR,
  predictKickPosterior,
} from "./kicking";
import { NFL_RUNTIME_DATA } from "./runtime-data";
import type { EvalResult, EwpaCurvePoint, KickerProfile, LabState } from "./types";
import {
  advanceGameClockState,
  closeFinishProb,
  expectedPuntWp,
  isFirstHalfState,
  predictWp,
  timeoutOptionValue,
} from "./win-prob";

export type { EvalResult, EwpaCurvePoint, KickerProfile, LabState };
export {
  buildKickFeatures,
  computeAirDensity,
  DOME_REFERENCE_ELEVATION_FT,
  domeEquivalentDistance,
  expectedExpitNormal,
  expit,
  GAUSS_HERMITE_11_NODES,
  GAUSS_HERMITE_11_WEIGHTS,
  ISOTROPIC_WIND_FACTOR,
  predictKickPosterior,
  predictWp,
  timeoutOptionValue,
};

const MIN_HOLD_OFFSET_YARDS = 7;
const ENDZONE_DEPTH_YARDS = 10;
const MIN_MISSED_FG_OPP_OWN_YD = 20;
const MAX_MISSED_FG_OPP_OWN_YD = 99;
const DELAY_PENALTY_YARDS = 5;

function resolveYardline100(state: LabState): number {
  if (typeof state.yardline100 === "number" && Number.isFinite(state.yardline100)) {
    return Math.max(1, Math.min(99, state.yardline100));
  }
  return Math.max(22, Math.min(55, state.kickDistance - 18));
}

/**
 * Return opponent's yardline_100 (yards to kicking team's endzone) after a missed FG.
 * Matches `missed_fg_opp_yardline_100` in `decision-lab`:
 * opponent takes over at `yardline100 + holdOffset` from its own goal line (minimum own 20 -> oppYl100 = 80).
 */
export function missedFgOppYardline100(yardline100: number, kickDistance: number): number {
  const holdOffset = Math.max(
    MIN_HOLD_OFFSET_YARDS,
    kickDistance - yardline100 - ENDZONE_DEPTH_YARDS
  );
  const oppOwnSpot = Math.min(
    MAX_MISSED_FG_OPP_OWN_YD,
    Math.max(MIN_MISSED_FG_OPP_OWN_YD, yardline100 + holdOffset)
  );
  return 100 - oppOwnSpot;
}

function evaluateKickBranchWp(state: LabState, yardline100: number, defTo: number) {
  const clockAfter = advanceGameClockState(state.gsr, 5);
  const firstHalf = isFirstHalfState(state.gsr);

  const wpMakeKeep =
    1 -
    predictWp(
      -(state.scoreDiff + 3),
      clockAfter.gsr,
      70,
      -state.spread,
      defTo,
      state.timeoutsBefore,
      1,
      10,
      state.totalLine,
      clockAfter.hsr
    );
  const toCostMake = firstHalf
    ? 0
    : timeoutOptionValue(
        state.scoreDiff + 3,
        clockAfter.gsr,
        state.spread,
        state.timeoutsBefore,
        clockAfter.hsr
      );
  const wpMakeBurn = Math.max(0, wpMakeKeep - toCostMake);

  const oppYlOnMiss = missedFgOppYardline100(yardline100, state.kickDistance);
  const wpMissKeep =
    1 -
    predictWp(
      -state.scoreDiff,
      clockAfter.gsr,
      oppYlOnMiss,
      -state.spread,
      defTo,
      state.timeoutsBefore,
      1,
      10,
      state.totalLine,
      clockAfter.hsr
    );
  const toCostMiss = firstHalf
    ? 0
    : timeoutOptionValue(
        state.scoreDiff,
        clockAfter.gsr,
        state.spread,
        state.timeoutsBefore,
        clockAfter.hsr
      );
  const wpMissBurn = Math.max(0, wpMissKeep - toCostMiss);

  return { wpMakeKeep, wpMakeBurn, wpMissKeep, wpMissBurn };
}

function evaluateGoForItFromState(
  state: LabState,
  yardline100: number,
  ydstogo: number,
  defTo: number,
  burnTimeout: boolean
) {
  const cb = NFL_RUNTIME_DATA.interactive.conv_beta;
  const impliedPosPts = 0.5 * (state.totalLine + state.spread);
  const pConv = expit(
    (cb[0] ?? 0) +
      (cb[1] ?? 0) * ydstogo +
      (cb[2] ?? 0) * Math.log1p(ydstogo) +
      (cb[3] ?? 0) * (yardline100 / 100) +
      (cb[4] ?? 0) * ((impliedPosPts - 22.5) / 5)
  );
  const clockAfter = advanceGameClockState(state.gsr, 6);
  const firstHalf = isFirstHalfState(state.gsr);
  const isGoalToGoTd = ydstogo >= yardline100;

  let convScoreDiff = state.scoreDiff;
  let wpConv: number;
  if (isGoalToGoTd) {
    convScoreDiff = state.scoreDiff + 7;
    wpConv =
      1 -
      predictWp(
        -convScoreDiff,
        clockAfter.gsr,
        70,
        -state.spread,
        defTo,
        state.timeoutsBefore,
        1,
        10,
        state.totalLine,
        clockAfter.hsr
      );
  } else {
    const convYl = Math.max(1, yardline100 - ydstogo - 3);
    const convYtg = Math.min(10, Math.max(1, Math.round(convYl)));
    wpConv = predictWp(
      convScoreDiff,
      clockAfter.gsr,
      convYl,
      state.spread,
      state.timeoutsBefore,
      defTo,
      1,
      convYtg,
      state.totalLine,
      clockAfter.hsr
    );
  }

  let wpFail =
    1 -
    predictWp(
      -state.scoreDiff,
      clockAfter.gsr,
      100 - yardline100,
      -state.spread,
      defTo,
      state.timeoutsBefore,
      1,
      10,
      state.totalLine,
      clockAfter.hsr
    );

  if (burnTimeout && !firstHalf) {
    const toCostConv = timeoutOptionValue(
      convScoreDiff,
      clockAfter.gsr,
      state.spread,
      state.timeoutsBefore,
      clockAfter.hsr
    );
    const toCostFail = timeoutOptionValue(
      state.scoreDiff,
      clockAfter.gsr,
      state.spread,
      state.timeoutsBefore,
      clockAfter.hsr
    );
    wpConv = Math.max(0, wpConv - toCostConv);
    wpFail = Math.max(0, wpFail - toCostFail);
  }
  return { pConv, ewpGo: pConv * wpConv + (1 - pConv) * wpFail };
}

function evaluateGoForItBranch(state: LabState, yardline100: number, defTo: number) {
  if (!state.burnedTimeout) {
    return evaluateGoForItFromState(state, yardline100, state.ydstogo, defTo, false);
  }
  const delayed = evaluateGoForItFromState(
    state,
    Math.min(MAX_MISSED_FG_OPP_OWN_YD, yardline100 + DELAY_PENALTY_YARDS),
    state.ydstogo + DELAY_PENALTY_YARDS,
    defTo,
    false
  );
  if (state.timeoutsBefore <= 0) return delayed;
  const burned = evaluateGoForItFromState(state, yardline100, state.ydstogo, defTo, true);
  return burned.ewpGo >= delayed.ewpGo ? burned : delayed;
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
    recommended = "Field goal";
  }
  if (ewpGo > bestEwp) {
    recommended = "Go for it";
  }
  return recommended;
}

export function evaluateEwpaPoint(state: LabState, kicker: KickerProfile): EwpaCurvePoint {
  const yardline100 = resolveYardline100(state);
  const post = predictKickPosterior(
    state.kickDistance,
    state.isOutdoor,
    state.tempF,
    state.windMph,
    state.windAngleDeg,
    state.elevationFt,
    kicker,
    state.hasPrecip
  );
  const defTo = state.defteamTimeouts;
  const { wpMakeKeep, wpMakeBurn, wpMissKeep, wpMissBurn } = evaluateKickBranchWp(
    state,
    yardline100,
    defTo
  );
  const baselinePunt = expectedPuntWp(
    state.burnedTimeout ? Math.min(60, yardline100 + DELAY_PENALTY_YARDS) : yardline100,
    state.scoreDiff,
    state.gsr,
    state.spread,
    state.timeoutsBefore,
    defTo,
    state.totalLine
  ).ewp;
  const wpMake = state.burnedTimeout ? wpMakeBurn : wpMakeKeep;
  const wpMiss = state.burnedTimeout ? wpMissBurn : wpMissKeep;

  return {
    ewpaMean: (post.mean * wpMake + (1 - post.mean) * wpMiss - baselinePunt) * 100,
    ewpaP05: (post.p05 * wpMake + (1 - post.p05) * wpMiss - baselinePunt) * 100,
    ewpaP95: (post.p95 * wpMake + (1 - post.p95) * wpMiss - baselinePunt) * 100,
  };
}

export function evaluateState(state: LabState, kicker: KickerProfile): EvalResult {
  const yardline100 = resolveYardline100(state);
  const post = predictKickPosterior(
    state.kickDistance,
    state.isOutdoor,
    state.tempF,
    state.windMph,
    state.windAngleDeg,
    state.elevationFt,
    kicker,
    state.hasPrecip
  );
  const domeEquiv = domeEquivalentDistance(post.etaMean);
  const defTo = state.defteamTimeouts;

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
    Math.min(60, yardline100 + DELAY_PENALTY_YARDS),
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
