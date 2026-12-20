import type { KickerProfile, LabState } from "./types";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function readNum(query: URLSearchParams, key: string, min: number, max: number): number | null {
  const raw = query.get(key);
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return clamp(n, min, max);
}

function readBool(query: URLSearchParams, key: string): boolean | null {
  const raw = query.get(key);
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return null;
}

function effectiveYardline100(state: LabState): number {
  if (typeof state.yardline100 === "number" && Number.isFinite(state.yardline100)) {
    return clamp(state.yardline100, 1, 99);
  }
  return clamp(state.kickDistance - 18, 22, 55);
}

export function isDefaultSportsState(state: LabState, defaultState: LabState): boolean {
  return (
    state.kickDistance === defaultState.kickDistance &&
    effectiveYardline100(state) === effectiveYardline100(defaultState) &&
    state.isOutdoor === defaultState.isOutdoor &&
    Math.abs(state.tempF - defaultState.tempF) < 0.05 &&
    Math.abs(state.windMph - defaultState.windMph) < 0.05 &&
    Math.abs(state.windAngleDeg - defaultState.windAngleDeg) < 0.05 &&
    Math.abs(state.elevationFt - defaultState.elevationFt) < 0.5 &&
    state.hasPrecip === defaultState.hasPrecip &&
    state.scoreDiff === defaultState.scoreDiff &&
    state.gsr === defaultState.gsr &&
    Math.abs(state.spread - defaultState.spread) < 0.05 &&
    Math.abs(state.totalLine - defaultState.totalLine) < 0.05 &&
    state.timeoutsBefore === defaultState.timeoutsBefore &&
    state.defteamTimeouts === defaultState.defteamTimeouts &&
    state.burnedTimeout === defaultState.burnedTimeout &&
    state.kickerId === defaultState.kickerId &&
    state.ydstogo === defaultState.ydstogo
  );
}

export function parseSportsUrlState(
  search: string,
  defaultState: LabState,
  presets: Record<string, Partial<LabState>>,
  kickers: readonly KickerProfile[]
): { state: LabState; activePreset: string | null } {
  const query = new URLSearchParams(search);
  const presetKey = query.get("preset");
  const matchedPreset = presetKey && presets[presetKey] ? presetKey : null;
  const state: LabState = matchedPreset
    ? { ...defaultState, ...presets[matchedPreset] }
    : { ...defaultState };

  let customized = false;
  const setNum = (key: string, min: number, max: number, apply: (v: number) => void) => {
    const val = readNum(query, key, min, max);
    if (val !== null) {
      apply(val);
      customized = true;
    }
  };

  setNum("dist", 42, 66, (v) => {
    state.kickDistance = Math.round(v);
    state.yardline100 = undefined;
  });
  setNum("yl", 22, 55, (v) => (state.yardline100 = Math.round(v)));
  const outdoor = readBool(query, "outdoor");
  if (outdoor !== null) {
    state.isOutdoor = outdoor;
    customized = true;
  }
  setNum("temp", 0, 95, (v) => (state.tempF = v));
  setNum("wind", 0, 28, (v) => (state.windMph = v));
  setNum("angle", -1, 90, (v) => (state.windAngleDeg = v < 0 ? -1 : v));
  setNum("elev", 0, 7500, (v) => (state.elevationFt = v));
  const precip = readBool(query, "precip");
  if (precip !== null) {
    state.hasPrecip = precip;
    customized = true;
  }
  setNum("score", -14, 17, (v) => (state.scoreDiff = Math.round(v)));
  setNum("gsr", 1, 3600, (v) => (state.gsr = Math.round(v)));
  setNum("spread", -17, 17, (v) => (state.spread = v));
  setNum("total", 34, 58, (v) => (state.totalLine = v));
  setNum("ytg", 1, 20, (v) => (state.ydstogo = Math.round(v)));
  setNum("to", 0, 3, (v) => (state.timeoutsBefore = Math.round(v)));
  setNum("dto", 0, 3, (v) => (state.defteamTimeouts = Math.round(v)));
  const burn = readBool(query, "burn");
  if (burn !== null) {
    state.burnedTimeout = burn;
    customized = true;
  }
  const kickerParam = query.get("kicker");
  if (kickerParam && kickers.some((k) => k.id === kickerParam)) {
    state.kickerId = kickerParam;
    customized = true;
  }

  return {
    state,
    activePreset: customized ? null : (matchedPreset ?? "packers_actual"),
  };
}

export function serializeSportsUrlState(
  state: LabState,
  activePreset: string | null,
  defaultState: LabState
): string {
  if (activePreset === "packers_actual" && isDefaultSportsState(state, defaultState)) {
    return "";
  }
  const query = new URLSearchParams();
  if (activePreset) {
    query.set("preset", activePreset);
    return `?${query.toString()}`;
  }
  if (isDefaultSportsState(state, defaultState)) {
    return "";
  }

  query.set("dist", String(state.kickDistance));
  if (state.yardline100 !== undefined && state.yardline100 !== state.kickDistance - 18) {
    query.set("yl", String(state.yardline100));
  }
  query.set("outdoor", state.isOutdoor ? "1" : "0");
  if (state.isOutdoor) {
    query.set("temp", Number(state.tempF.toFixed(1)).toString());
    query.set("wind", Number(state.windMph.toFixed(1)).toString());
    query.set("angle", Number(state.windAngleDeg.toFixed(1)).toString());
    if (state.hasPrecip) query.set("precip", "1");
  }
  query.set("elev", String(Math.round(state.elevationFt)));
  query.set("score", String(state.scoreDiff));
  query.set("gsr", String(state.gsr));
  query.set("spread", Number(state.spread.toFixed(1)).toString());
  query.set("total", Number(state.totalLine.toFixed(1)).toString());
  query.set("ytg", String(state.ydstogo));
  query.set("to", String(state.timeoutsBefore));
  if (state.defteamTimeouts !== 3) {
    query.set("dto", String(state.defteamTimeouts));
  }
  query.set("burn", state.burnedTimeout ? "1" : "0");
  query.set("kicker", state.kickerId);

  return `?${query.toString()}`;
}
