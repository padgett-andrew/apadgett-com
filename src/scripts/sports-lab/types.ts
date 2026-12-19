export interface KickerProfile {
  id: string;
  name: string;
  team: string;
  attempts: number;
  attempts_50plus: number;
  theta_mean: number;
  theta_sd: number;
  cov_beta_theta?: number[];
  fg_oe_50yd_pct: number;
  note: string;
}

export interface LabState {
  kickDistance: number;
  yardline100?: number; // Explicit line of scrimmage when loaded from a play; otherwise derived as kickDistance - 18
  isOutdoor: boolean;
  tempF: number;
  windMph: number;
  windAngleDeg: number; // -1 = unknown/isotropic (2/pi), 0 = axial, 50 = Lambeau diagonal, 90 = crosswind
  elevationFt: number;
  hasPrecip: boolean;
  scoreDiff: number;
  gsr: number; // game seconds remaining (0..3600 across Q1..Q4)
  spread: number; // posteam spread (negative = underdog)
  totalLine: number; // Vegas game total (O/U)
  timeoutsBefore: number;
  defteamTimeouts: number;
  burnedTimeout: boolean;
  kickerId: string;
  ydstogo: number;
}

export interface KickPosterior {
  mean: number;
  p05: number;
  p95: number;
  etaMean: number;
  rho: number;
  crosswind: number;
  axial: number;
}

export interface PuntSummary {
  ewp: number;
  medianOppOwn: number;
  tbPct: number;
}

export interface EwpaCurvePoint {
  ewpaMean: number;
  ewpaP05: number;
  ewpaP95: number;
}

export interface EvalResult {
  yardline100: number;
  post: KickPosterior;
  domeEquiv: number;
  weatherPenalty: number;
  ewpKickMean: number;
  ewpaMean: number;
  ewpaP05: number;
  ewpaP95: number;
  puntNow: PuntSummary;
  puntDelay: PuntSummary;
  ewpGo: number;
  pConv: number;
  wpMake: number;
  wpMiss: number;
  breakevenActive: number;
  breakevenKeep: number;
  breakevenBurn: number;
  timeoutCostPct: number;
  closeFinishPct: number;
  recommended: string;
}
