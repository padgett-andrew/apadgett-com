import { DOME_REFERENCE_ELEVATION_FT, type KickerProfile, type LabState } from "./engine";

export interface ExplorerPlay {
  posteam?: string;
  yardline_100?: number;
  kick_distance: number;
  is_outdoor: boolean;
  temp_f: number;
  wind_mph: number;
  wind_angle_deg?: number | null;
  elevation_ft?: number;
  has_precip?: boolean;
  timeouts_before?: number;
  defteam_timeouts?: number;
  home_team: string;
  score_diff: number;
  qtr: number;
  time?: string;
  posteam_spread?: number;
  total_line?: number;
  ydstogo: number;
  burned_to: boolean;
  kicker: string;
}

const DEFAULT_TIMEOUTS = 3;
const OUTDOOR_DEFAULT_ELEVATION_FT = 640;
const DENVER_ELEVATION_FT = 5280;

/**
 * Convert NFL quarter (1..4, or 5+ for OT) and "MM:SS" quarter clock into game seconds remaining (0..3600).
 * Overtime plays map to their remaining OT clock seconds (clamped within late-game Q4 range).
 */
export function parsePlayClockToGsr(qtr: number, time?: string): number {
  const match = time?.trim().match(/^(\d{1,2}):(\d{2})$/);
  const quarterSeconds = match
    ? Math.max(0, Math.min(900, Number(match[1]) * 60 + Number(match[2])))
    : 450;

  if (qtr === 1) return 2700 + quarterSeconds;
  if (qtr === 2) return 1800 + quarterSeconds;
  if (qtr === 3) return 900 + quarterSeconds;
  if (qtr === 4) return quarterSeconds;
  // Overtime (Q5+): treat remaining OT clock directly as endgame seconds remaining
  return Math.min(600, quarterSeconds);
}

export function createDefaultState(smackId: string): LabState {
  return {
    kickDistance: 59,
    yardline100: 41,
    isOutdoor: true,
    tempF: 30,
    windMph: 9.2,
    windAngleDeg: 50,
    elevationFt: OUTDOOR_DEFAULT_ELEVATION_FT,
    hasPrecip: false,
    scoreDiff: 10,
    gsr: 1100,
    spread: -2.5,
    totalLine: 51.5,
    timeoutsBefore: DEFAULT_TIMEOUTS,
    defteamTimeouts: DEFAULT_TIMEOUTS,
    burnedTimeout: true,
    kickerId: smackId,
    ydstogo: 11,
  };
}

export function createPresets(smackId: string): Record<string, Partial<LabState>> {
  return {
    packers_actual: {
      kickDistance: 59,
      yardline100: 41,
      isOutdoor: true,
      tempF: 30,
      windMph: 9.2,
      windAngleDeg: 50,
      elevationFt: OUTDOOR_DEFAULT_ELEVATION_FT,
      hasPrecip: false,
      scoreDiff: 10,
      gsr: 1100,
      spread: -2.5,
      totalLine: 51.5,
      ydstogo: 11,
      timeoutsBefore: DEFAULT_TIMEOUTS,
      defteamTimeouts: DEFAULT_TIMEOUTS,
      burnedTimeout: true,
      kickerId: smackId,
    },
    packers_no_to: {
      kickDistance: 59,
      yardline100: 41,
      isOutdoor: true,
      tempF: 30,
      windMph: 9.2,
      windAngleDeg: 50,
      elevationFt: OUTDOOR_DEFAULT_ELEVATION_FT,
      hasPrecip: false,
      scoreDiff: 10,
      gsr: 1100,
      spread: -2.5,
      totalLine: 51.5,
      ydstogo: 11,
      timeoutsBefore: DEFAULT_TIMEOUTS,
      defteamTimeouts: DEFAULT_TIMEOUTS,
      burnedTimeout: false,
      kickerId: smackId,
    },
    packers_dome: {
      kickDistance: 59,
      yardline100: 41,
      isOutdoor: false,
      tempF: 70,
      windMph: 0,
      windAngleDeg: 0,
      elevationFt: DOME_REFERENCE_ELEVATION_FT,
      hasPrecip: false,
      scoreDiff: 10,
      gsr: 1100,
      spread: -2.5,
      totalLine: 51.5,
      ydstogo: 11,
      timeoutsBefore: DEFAULT_TIMEOUTS,
      defteamTimeouts: DEFAULT_TIMEOUTS,
      burnedTimeout: false,
      kickerId: smackId,
    },
    mile_high: {
      kickDistance: 59,
      yardline100: undefined,
      isOutdoor: true,
      tempF: 55,
      windMph: 5,
      windAngleDeg: -1,
      elevationFt: DENVER_ELEVATION_FT,
      hasPrecip: false,
      scoreDiff: 3,
      gsr: 600,
      spread: 0,
      totalLine: 45.0,
      ydstogo: 8,
      timeoutsBefore: DEFAULT_TIMEOUTS,
      defteamTimeouts: DEFAULT_TIMEOUTS,
      burnedTimeout: false,
      kickerId: "league_avg",
    },
    q4_nailbiter: {
      kickDistance: 56,
      yardline100: undefined,
      isOutdoor: true,
      tempF: 28,
      windMph: 14,
      windAngleDeg: 90,
      elevationFt: OUTDOOR_DEFAULT_ELEVATION_FT,
      hasPrecip: false,
      scoreDiff: 3,
      gsr: 240,
      spread: -1.5,
      totalLine: 44.0,
      ydstogo: 8,
      timeoutsBefore: 2,
      defteamTimeouts: DEFAULT_TIMEOUTS,
      burnedTimeout: true,
      kickerId: "league_avg",
    },
  };
}

export function findExplorerKicker(
  play: Pick<ExplorerPlay, "kicker" | "posteam">,
  kickers: readonly KickerProfile[]
): KickerProfile | undefined {
  if (play.posteam) {
    const exactTeam = kickers.find((k) => k.name === play.kicker && k.team === play.posteam);
    if (exactTeam) return exactTeam;
  }
  return kickers.find((k) => k.name === play.kicker);
}

export function explorerPlayToState(
  play: ExplorerPlay,
  kickers: readonly KickerProfile[],
  baseState: LabState
): LabState {
  const foundKicker = findExplorerKicker(play, kickers);
  const fallbackElevation = !play.is_outdoor
    ? DOME_REFERENCE_ELEVATION_FT
    : play.home_team === "DEN"
      ? DENVER_ELEVATION_FT
      : OUTDOOR_DEFAULT_ELEVATION_FT;
  const elevationFt =
    typeof play.elevation_ft === "number" && Number.isFinite(play.elevation_ft)
      ? play.elevation_ft
      : fallbackElevation;
  const windAngleDeg = !play.is_outdoor
    ? 0
    : typeof play.wind_angle_deg === "number" && Number.isFinite(play.wind_angle_deg)
      ? play.wind_angle_deg
      : -1;
  return {
    ...baseState,
    kickDistance: play.kick_distance,
    yardline100: typeof play.yardline_100 === "number" ? play.yardline_100 : undefined,
    isOutdoor: play.is_outdoor,
    tempF: play.is_outdoor ? play.temp_f : 70,
    windMph: play.is_outdoor ? play.wind_mph : 0,
    windAngleDeg,
    elevationFt,
    hasPrecip: Boolean(play.is_outdoor && play.has_precip),
    scoreDiff: play.score_diff,
    gsr: parsePlayClockToGsr(play.qtr, play.time),
    spread: typeof play.posteam_spread === "number" ? play.posteam_spread : 0,
    totalLine: typeof play.total_line === "number" ? play.total_line : 45.0,
    timeoutsBefore:
      typeof play.timeouts_before === "number" ? play.timeouts_before : DEFAULT_TIMEOUTS,
    defteamTimeouts:
      typeof play.defteam_timeouts === "number" ? play.defteam_timeouts : DEFAULT_TIMEOUTS,
    ydstogo: play.ydstogo,
    burnedTimeout: play.burned_to,
    kickerId: foundKicker ? foundKicker.id : "league_avg",
  };
}
