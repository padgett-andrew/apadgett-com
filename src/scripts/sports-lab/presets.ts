import type { KickerProfile, LabState } from "./model";

export interface ExplorerPlay {
  kick_distance: number;
  is_outdoor: boolean;
  temp_f: number;
  wind_mph: number;
  home_team: string;
  score_diff: number;
  qtr: number;
  posteam_spread?: number;
  total_line?: number;
  ydstogo: number;
  burned_to: boolean;
  kicker: string;
}

export function createDefaultState(smackId: string): LabState {
  return {
    kickDistance: 59,
    isOutdoor: true,
    tempF: 30,
    windMph: 9,
    windAngleDeg: 50,
    elevationFt: 640,
    scoreDiff: 10,
    gsr: 1100,
    spread: -2.5,
    totalLine: 51.5,
    timeoutsBefore: 3,
    burnedTimeout: true,
    kickerId: smackId,
    ydstogo: 11,
  };
}

export function createPresets(smackId: string): Record<string, Partial<LabState>> {
  return {
    packers_actual: {
      kickDistance: 59,
      isOutdoor: true,
      tempF: 30,
      windMph: 9,
      windAngleDeg: 50,
      elevationFt: 640,
      scoreDiff: 10,
      gsr: 1100,
      spread: -2.5,
      totalLine: 51.5,
      ydstogo: 11,
      timeoutsBefore: 3,
      burnedTimeout: true,
      kickerId: smackId,
    },
    packers_no_to: {
      kickDistance: 59,
      isOutdoor: true,
      tempF: 30,
      windMph: 9,
      windAngleDeg: 50,
      elevationFt: 640,
      scoreDiff: 10,
      gsr: 1100,
      spread: -2.5,
      totalLine: 51.5,
      ydstogo: 11,
      timeoutsBefore: 3,
      burnedTimeout: false,
      kickerId: smackId,
    },
    packers_dome: {
      kickDistance: 59,
      isOutdoor: false,
      tempF: 70,
      windMph: 0,
      windAngleDeg: 0,
      elevationFt: 840,
      scoreDiff: 10,
      gsr: 1100,
      spread: -2.5,
      totalLine: 51.5,
      ydstogo: 11,
      timeoutsBefore: 3,
      burnedTimeout: false,
      kickerId: smackId,
    },
    mile_high: {
      kickDistance: 59,
      isOutdoor: true,
      tempF: 55,
      windMph: 5,
      windAngleDeg: 45,
      elevationFt: 5280,
      scoreDiff: 3,
      gsr: 600,
      spread: 0,
      totalLine: 45.0,
      ydstogo: 8,
      timeoutsBefore: 3,
      burnedTimeout: false,
      kickerId: "league_avg",
    },
    q4_nailbiter: {
      kickDistance: 56,
      isOutdoor: true,
      tempF: 28,
      windMph: 14,
      windAngleDeg: 90,
      elevationFt: 640,
      scoreDiff: 3,
      gsr: 240,
      spread: -1.5,
      totalLine: 44.0,
      ydstogo: 8,
      timeoutsBefore: 2,
      burnedTimeout: true,
      kickerId: "league_avg",
    },
  };
}

export function explorerPlayToState(
  play: ExplorerPlay,
  kickers: readonly KickerProfile[],
  baseState: LabState
): LabState {
  const foundKicker = kickers.find((k) => k.name === play.kicker);
  return {
    ...baseState,
    kickDistance: play.kick_distance,
    isOutdoor: play.is_outdoor,
    tempF: Math.round(play.temp_f),
    windMph: Math.round(play.wind_mph),
    windAngleDeg: 45,
    elevationFt: play.home_team === "DEN" ? 5280 : 640,
    scoreDiff: play.score_diff,
    gsr: play.qtr === 3 ? 1150 : 480,
    spread: typeof play.posteam_spread === "number" ? play.posteam_spread : 0,
    totalLine: typeof play.total_line === "number" ? play.total_line : 45.0,
    ydstogo: play.ydstogo,
    burnedTimeout: play.burned_to,
    kickerId: foundKicker ? foundKicker.id : "league_avg",
  };
}
