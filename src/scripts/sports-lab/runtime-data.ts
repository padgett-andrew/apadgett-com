import fullNflData from "../../data/decision-lab-nfl.json";
import type { CalibrationBin } from "./calibration-chart";
import type { ExplorerPlay } from "./presets";
import type { KickerProfile } from "./types";

export interface NflRuntimeData {
  readonly meta: {
    readonly seasons: string;
    readonly standard_dome_air_density: number;
  };
  readonly interactive: {
    readonly kick_beta: readonly number[];
    readonly kick_cov_fixed: readonly (readonly number[])[];
    readonly kick_tau: number;
    readonly wp_beta: readonly number[];
    readonly close_finish_beta: readonly number[];
    readonly late_to_value_wp: number;
    readonly conv_beta: readonly number[];
    readonly punt_lookup: Record<
      string,
      {
        readonly opp_yl100_quantiles: readonly number[];
        readonly median_opp_own: number;
        readonly tb_pct: number;
      }
    >;
    readonly kickers: readonly KickerProfile[];
  };
  readonly kick_calibration_bins: readonly CalibrationBin[];
  readonly season_2026_explorer: readonly ExplorerPlay[];
}

/**
 * Slim client runtime payload for Study 01 (NFL 4th Downs).
 * During `astro build`, `astro.config.mjs` replaces this module with the
 * pre-sliced JSON literal so unused `flagship` and `validation` fields are
 * never bundled into browser JS.
 */
export const NFL_RUNTIME_DATA: NflRuntimeData = {
  meta: {
    seasons: fullNflData.meta.seasons,
    standard_dome_air_density: fullNflData.meta.standard_dome_air_density,
  },
  interactive: fullNflData.interactive,
  kick_calibration_bins: fullNflData.validation.kick_calibration_bins,
  season_2026_explorer: fullNflData.season_2026_explorer.map((play) => ({
    posteam: play.posteam,
    home_team: play.home_team,
    qtr: play.qtr,
    time: play.time,
    score_diff: play.score_diff,
    posteam_spread: play.posteam_spread,
    total_line: play.total_line,
    yardline_100: play.yardline_100,
    ydstogo: play.ydstogo,
    kick_distance: play.kick_distance,
    kicker: play.kicker,
    is_outdoor: play.is_outdoor,
    temp_f: play.temp_f,
    wind_mph: play.wind_mph,
    wind_angle_deg: play.wind_angle_deg,
    elevation_ft: play.elevation_ft,
    has_precip: play.has_precip,
    timeouts_before: play.timeouts_before,
    defteam_timeouts: play.defteam_timeouts,
    burned_to: play.burned_to,
  })),
};
