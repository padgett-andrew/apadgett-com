/**
 * Thin `@apadgett/decision-engine/studies` WASM adapter for Study 01 (NFL 4th Downs).
 * Replaces duplicate hand-written TypeScript physics, Laplace kicking, WP, and EWPA math.
 */

import {
  computeNflAirDensity,
  evaluateNflEwpaCurve,
  evaluateNflFourthDown,
  initDecisionEngine,
  NFL_DOME_REFERENCE_ELEVATION_FT,
  NFL_ISOTROPIC_WIND_FACTOR,
  type NflKickerProfile,
  type NflLabState,
  type NflModelParams,
  type NflPuntLookupEntry,
  type NflRecommendedAction,
  nflDomeEquivalentDistance,
  nflMissedFgOppYardline100,
  nflTimeoutOptionValue,
  predictNflKickPosterior,
  predictNflWinProb,
} from "@apadgett/decision-engine/studies";
import { NFL_RUNTIME_DATA } from "./runtime-data";
import type { EvalResult, EwpaCurvePoint, KickerProfile, KickPosterior, LabState } from "./types";

export const DOME_REFERENCE_ELEVATION_FT = NFL_DOME_REFERENCE_ELEVATION_FT;
export const ISOTROPIC_WIND_FACTOR = NFL_ISOTROPIC_WIND_FACTOR;
export type { EvalResult, EwpaCurvePoint, KickerProfile, LabState };
export { initDecisionEngine };

const SEASON_END_MATCH = NFL_RUNTIME_DATA.meta.seasons.match(/(\d{4})\s*$/);
const TARGET_SEASON = SEASON_END_MATCH ? Number(SEASON_END_MATCH[1]) : 2026;
const SEASON_CENTER = TARGET_SEASON - 2021;

let cachedModel: NflModelParams | null = null;

function getNflModel(): NflModelParams {
  if (cachedModel) return cachedModel;
  const inter = NFL_RUNTIME_DATA.interactive;
  const puntLookup: Record<string, NflPuntLookupEntry> = {};
  for (const [key, entry] of Object.entries(inter.punt_lookup)) {
    puntLookup[key] = {
      medianOppOwn: entry.median_opp_own,
      oppYl100Quantiles: entry.opp_yl100_quantiles,
      tbPct: entry.tb_pct,
    };
  }
  cachedModel = {
    kickBeta: inter.kick_beta,
    kickCovFixed: inter.kick_cov_fixed,
    wpBeta: inter.wp_beta,
    closeFinishBeta: inter.close_finish_beta,
    lateToValueWp: inter.late_to_value_wp,
    convBeta: inter.conv_beta,
    puntLookup,
    seasonCenter: SEASON_CENTER,
    standardDomeAirDensity: NFL_RUNTIME_DATA.meta.standard_dome_air_density,
  };
  return cachedModel;
}

function toWasmKicker(kicker: KickerProfile): NflKickerProfile {
  return {
    thetaMean: kicker.theta_mean,
    thetaSd: kicker.theta_sd,
    covBetaTheta: kicker.cov_beta_theta ?? null,
  };
}

function toWasmState(state: LabState): NflLabState {
  return {
    kickDistance: state.kickDistance,
    yardline100: state.yardline100 ?? null,
    isOutdoor: state.isOutdoor,
    tempF: state.tempF,
    windMph: state.windMph,
    windAngleDeg: state.windAngleDeg,
    elevationFt: state.elevationFt,
    hasPrecip: state.hasPrecip,
    scoreDiff: state.scoreDiff,
    gsr: state.gsr,
    spread: state.spread,
    totalLine: state.totalLine,
    timeoutsBefore: state.timeoutsBefore,
    defteamTimeouts: state.defteamTimeouts,
    burnedTimeout: state.burnedTimeout,
    ydstogo: state.ydstogo,
  };
}

function formatRecommendedAction(action: NflRecommendedAction): string {
  switch (action) {
    case "punt":
      return "Punt";
    case "delay_punt":
      return "Delay + Punt";
    case "field_goal":
      return "Field goal";
    case "go_for_it":
      return "Go for it";
  }
}

export function computeAirDensity(tempF: number, elevationFt: number, isOutdoor: boolean): number {
  return computeNflAirDensity({ tempF, elevationFt, isOutdoor });
}

export function missedFgOppYardline100(yardline100: number, kickDistance: number): number {
  return nflMissedFgOppYardline100(yardline100, kickDistance);
}

export function predictKickPosterior(
  kickDistance: number,
  isOutdoor: boolean,
  tempF: number,
  windMph: number,
  windAngleDeg: number,
  elevationFt: number,
  kicker: KickerProfile,
  hasPrecip = false
): KickPosterior {
  return predictNflKickPosterior({
    model: getNflModel(),
    kickDistance,
    isOutdoor,
    tempF,
    windMph,
    windAngleDeg,
    elevationFt,
    kicker: toWasmKicker(kicker),
    hasPrecip,
  });
}

export function domeEquivalentDistance(targetEtaFixed: number): number {
  return nflDomeEquivalentDistance({ model: getNflModel(), targetEtaFixed });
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
  return predictNflWinProb({
    wpBeta: getNflModel().wpBeta,
    scoreDiff,
    gsr,
    yardline100,
    posteamSpread,
    posteamTo,
    defteamTo,
    down,
    ydstogo,
    totalLine,
    hsr: hsr ?? null,
  });
}

export function timeoutOptionValue(
  scoreDiff: number,
  gsr: number,
  posteamSpread: number,
  timeoutsBefore: number,
  hsr?: number
): number {
  const model = getNflModel();
  return nflTimeoutOptionValue({
    closeFinishBeta: model.closeFinishBeta,
    lateToValueWp: model.lateToValueWp,
    scoreDiff,
    gsr,
    posteamSpread,
    timeoutsBefore,
    hsr: hsr ?? null,
  });
}

export function evaluateState(state: LabState, kicker: KickerProfile): EvalResult {
  const raw = evaluateNflFourthDown({
    model: getNflModel(),
    state: toWasmState(state),
    kicker: toWasmKicker(kicker),
  });
  return {
    ...raw,
    recommended: formatRecommendedAction(raw.recommended),
  };
}

export function evaluateEwpaPoint(state: LabState, kicker: KickerProfile): EwpaCurvePoint {
  const res = evaluateNflFourthDown({
    model: getNflModel(),
    state: toWasmState(state),
    kicker: toWasmKicker(kicker),
  });
  return {
    ewpaMean: res.ewpaMean,
    ewpaP05: res.ewpaP05,
    ewpaP95: res.ewpaP95,
  };
}

export function evaluateEwpaCurve(
  state: LabState,
  kicker: KickerProfile,
  distances: readonly number[]
): ReadonlyArray<{ d: number; res: EwpaCurvePoint }> {
  const defaultYl = Math.max(22, Math.min(55, state.kickDistance - 18));
  const usesStandardYl = state.yardline100 === undefined || state.yardline100 === defaultYl;
  if (usesStandardYl) {
    const pts = evaluateNflEwpaCurve({
      model: getNflModel(),
      state: toWasmState(state),
      kicker: toWasmKicker(kicker),
      distances,
    });
    return pts.map((pt) => ({
      d: pt.distance,
      res: { ewpaMean: pt.ewpaMean, ewpaP05: pt.ewpaP05, ewpaP95: pt.ewpaP95 },
    }));
  }
  return distances.map((d) => {
    const shiftedYl = Math.max(
      22,
      Math.min(55, (state.yardline100 ?? defaultYl) + (d - state.kickDistance))
    );
    return {
      d,
      res: evaluateEwpaPoint({ ...state, kickDistance: d, yardline100: shiftedYl }, kicker),
    };
  });
}
