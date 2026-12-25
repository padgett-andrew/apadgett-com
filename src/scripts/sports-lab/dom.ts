import { queryByIds } from "../lib/svg";
import { type EwpaChartRenderState, fmtSigned, formatClock, renderEwpaChart } from "./chart";
import { evaluateState, type KickerProfile, type LabState } from "./engine";

const IDLE_EWPA_READOUT =
  "Hover, tap, or use arrow keys to inspect distances · Click or press Enter to set";
export const IDLE_CAL_READOUT = "Hover, tap, or use arrow keys to inspect bins";

const HTML_IDS = [
  "lab-dist-val",
  "lab-temp-val",
  "lab-wind-val",
  "lab-score-val",
  "lab-clock-val",
  "lab-spread-val",
  "lab-ydstogo-val",
  "lab-timeouts-val",
  "out-ewpa",
  "out-ewpa-ci",
  "out-rec",
  "out-pmake",
  "out-pmake-ci",
  "out-breakeven",
  "out-to-cost",
  "out-dome-eq",
  "out-punt-wp",
  "out-kick-wp",
  "out-go-wp",
  "card-punt",
  "card-kick",
  "card-go",
] as const;

export const INPUT_IDS = [
  "lab-dist",
  "lab-temp",
  "lab-wind",
  "lab-score",
  "lab-clock",
  "lab-spread",
  "lab-ydstogo",
  "lab-timeouts",
  "lab-burn-to",
] as const;

const SELECT_IDS = ["lab-env", "lab-wind-angle", "lab-kicker"] as const;

export interface LabElements {
  el: Record<(typeof HTML_IDS)[number], HTMLElement>;
  input: Record<(typeof INPUT_IDS)[number], HTMLInputElement>;
  select: Record<(typeof SELECT_IDS)[number], HTMLSelectElement>;
  total: HTMLInputElement | null;
  totalVal: HTMLElement | null;
  kickerNote: HTMLElement | null;
  liveStatus: HTMLElement | null;
  resetBtn: HTMLButtonElement | null;
  copyBtn: HTMLButtonElement | null;
  ewpaReadout: HTMLElement | null;
  applyScrubBtn: HTMLButtonElement | null;
  calReadout: HTMLElement | null;
  svg: SVGSVGElement;
  calSvg: SVGSVGElement | null;
  flagshipGapSvg: SVGSVGElement | null;
}

export function queryLabElements(): LabElements | null {
  const el = queryByIds(HTML_IDS, HTMLElement);
  const input = queryByIds(INPUT_IDS, HTMLInputElement);
  const select = queryByIds(SELECT_IDS, HTMLSelectElement);
  const svg = document.getElementById("ewpa-curve-svg");
  if (!el || !input || !select || !(svg instanceof SVGSVGElement)) return null;

  const optEl = (id: string) => {
    const n = document.getElementById(id);
    return n instanceof HTMLElement ? n : null;
  };
  const optBtn = (id: string) => {
    const n = document.getElementById(id);
    return n instanceof HTMLButtonElement ? n : null;
  };
  const total = document.getElementById("lab-total");
  const calSvg = document.getElementById("lab-calibration-svg");
  const flagshipGapSvg = document.getElementById("flagship-gap-svg");

  return {
    el,
    input,
    select,
    total: total instanceof HTMLInputElement ? total : null,
    totalVal: optEl("lab-total-val"),
    kickerNote: optEl("lab-kicker-note"),
    liveStatus: optEl("lab-live-status"),
    resetBtn: optBtn("lab-reset-btn"),
    copyBtn: optBtn("lab-copy-link"),
    ewpaReadout: optEl("ewpa-curve-readout"),
    applyScrubBtn: optBtn("ewpa-apply-scrub"),
    calReadout: optEl("lab-cal-readout"),
    svg,
    calSvg: calSvg instanceof SVGSVGElement ? calSvg : null,
    flagshipGapSvg: flagshipGapSvg instanceof SVGSVGElement ? flagshipGapSvg : null,
  };
}

function formatScoreDiff(scoreDiff: number): string {
  if (scoreDiff > 0) return `+${scoreDiff}`;
  if (scoreDiff < 0) return `−${Math.abs(scoreDiff)}`;
  return "Tied";
}

function formatSpreadLabel(spread: number): string {
  if (spread > 0) return `Favorite ${spread.toFixed(1)}`;
  if (spread < 0) return `Underdog ${Math.abs(spread).toFixed(1)}`;
  return "Pick'em";
}

function formatTimeoutSublabel(state: LabState, timeoutCostPct: number): string {
  if (state.gsr > 1800) {
    return "First-half timeouts reset at halftime (0.0% second-half cost)";
  }
  if (state.timeoutsBefore <= 0) {
    return "No timeouts remaining to burn";
  }
  if (state.burnedTimeout) {
    return `Burning 1 of ${state.timeoutsBefore} costs ${timeoutCostPct.toFixed(1)}% in late-game win odds`;
  }
  const plural = state.timeoutsBefore === 1 ? "timeout" : "timeouts";
  return `Keeping ${state.timeoutsBefore} ${plural} saves ${timeoutCostPct.toFixed(1)}% in late-game win odds`;
}

function syncWindAngleSelect(select: HTMLSelectElement, windAngleDeg: number): void {
  const existingCustom = select.querySelector<HTMLOptionElement>("option[data-custom-angle]");
  const angleStr = String(windAngleDeg);
  const hasStandard = Array.from(select.options).some(
    (opt) => !opt.dataset.customAngle && opt.value === angleStr
  );
  if (hasStandard) {
    existingCustom?.remove();
    select.value = angleStr;
    return;
  }
  if (windAngleDeg < 0) {
    existingCustom?.remove();
    select.value = "-1";
    return;
  }
  const opt = existingCustom ?? document.createElement("option");
  opt.dataset.customAngle = "true";
  opt.value = angleStr;
  opt.textContent = `${Math.round(windAngleDeg)}° (play wind)`;
  if (!existingCustom) select.appendChild(opt);
  select.value = angleStr;
}

function syncSliderAriaValueText(els: LabElements, state: LabState, yardline100: number): void {
  els.input["lab-dist"].setAttribute(
    "aria-valuetext",
    `${state.kickDistance} yards, 4th and ${state.ydstogo}, opponent ${yardline100}`
  );
  els.input["lab-temp"].setAttribute(
    "aria-valuetext",
    state.isOutdoor
      ? `${Math.round(state.tempF)} degrees Fahrenheit`
      : "70 degrees Fahrenheit indoors"
  );
  els.input["lab-wind"].setAttribute(
    "aria-valuetext",
    state.isOutdoor ? `${Math.round(state.windMph)} miles per hour` : "0 miles per hour indoors"
  );
  els.input["lab-score"].setAttribute("aria-valuetext", formatScoreDiff(state.scoreDiff));
  els.input["lab-clock"].setAttribute("aria-valuetext", formatClock(state.gsr));
  els.input["lab-spread"].setAttribute("aria-valuetext", formatSpreadLabel(state.spread));
  els.input["lab-ydstogo"].setAttribute("aria-valuetext", `4th and ${state.ydstogo}`);
  els.input["lab-timeouts"].setAttribute(
    "aria-valuetext",
    `${state.timeoutsBefore} ${state.timeoutsBefore === 1 ? "timeout" : "timeouts"} remaining`
  );
  els.total?.setAttribute("aria-valuetext", `${state.totalLine.toFixed(1)} points`);
}

export function syncLabControls(
  els: LabElements,
  state: LabState,
  kickerFallbackNote: string | null
): void {
  els.input["lab-dist"].value = String(state.kickDistance);
  els.select["lab-env"].value = state.isOutdoor
    ? state.elevationFt > 4000
      ? "denver"
      : "outdoor"
    : "dome";
  els.input["lab-temp"].value = state.isOutdoor ? String(Math.round(state.tempF)) : "70";
  els.input["lab-wind"].value = state.isOutdoor ? String(Math.round(state.windMph)) : "0";
  syncWindAngleSelect(els.select["lab-wind-angle"], state.windAngleDeg);
  els.input["lab-score"].value = String(state.scoreDiff);
  els.input["lab-clock"].value = String(state.gsr);
  els.input["lab-spread"].value = String(state.spread);
  els.input["lab-ydstogo"].value = String(state.ydstogo);
  els.input["lab-timeouts"].value = String(Math.max(0, Math.min(3, state.timeoutsBefore)));
  if (els.total) els.total.value = String(state.totalLine);
  els.select["lab-kicker"].value = state.kickerId;
  els.input["lab-burn-to"].checked = state.burnedTimeout;

  els.input["lab-temp"].disabled = !state.isOutdoor;
  els.input["lab-wind"].disabled = !state.isOutdoor;
  els.select["lab-wind-angle"].disabled = !state.isOutdoor;

  if (els.kickerNote) {
    els.kickerNote.textContent = kickerFallbackNote ?? "";
    els.kickerNote.classList.toggle("hidden", kickerFallbackNote === null);
  }
}

export function updateEwpaReadout(
  els: LabElements,
  scrubDist: number | null,
  geom: EwpaChartRenderState | null
): void {
  const pt = scrubDist !== null ? geom?.points.find((p) => p.d === scrubDist) : undefined;
  if (els.ewpaReadout) {
    els.ewpaReadout.textContent =
      pt && scrubDist !== null
        ? `Inspecting ${scrubDist} yd · ${fmtSigned(pt.res.ewpaMean, 1, "%")} vs. punt (${fmtSigned(pt.res.ewpaP05, 1, "%")} to ${fmtSigned(pt.res.ewpaP95, 1, "%")})`
        : IDLE_EWPA_READOUT;
  }
  if (els.applyScrubBtn) {
    const show = scrubDist !== null && Boolean(pt);
    els.applyScrubBtn.classList.toggle("hidden", !show);
    if (scrubDist !== null) els.applyScrubBtn.textContent = `Use ${scrubDist} yd`;
  }
}

export function renderLabState(
  els: LabElements,
  state: LabState,
  kicker: KickerProfile,
  scrubDist: number | null
): { geom: EwpaChartRenderState; summary: string } {
  const res = evaluateState(state, kicker);

  els.el["lab-dist-val"].textContent =
    `${state.kickDistance} yd · 4th & ${state.ydstogo} · opp ${res.yardline100}`;
  els.el["lab-temp-val"].textContent = state.isOutdoor ? `${Math.round(state.tempF)}°F` : "70°F";
  els.el["lab-wind-val"].textContent = state.isOutdoor
    ? `${Math.round(state.windMph)} mph`
    : "0 mph";
  els.el["lab-score-val"].textContent = formatScoreDiff(state.scoreDiff);
  els.el["lab-clock-val"].textContent = formatClock(state.gsr);
  els.el["lab-spread-val"].textContent = formatSpreadLabel(state.spread);
  els.el["lab-ydstogo-val"].textContent = `4th & ${state.ydstogo}`;
  els.el["lab-timeouts-val"].textContent = String(state.timeoutsBefore);
  if (els.totalVal) els.totalVal.textContent = state.totalLine.toFixed(1);
  syncSliderAriaValueText(els, state, res.yardline100);

  els.el["out-ewpa"].textContent = fmtSigned(res.ewpaMean, 1, "%");
  els.el["out-ewpa"].classList.toggle("text-sage", res.ewpaMean >= 0);
  els.el["out-ewpa"].classList.toggle("text-amber", res.ewpaMean < 0);
  els.el["out-ewpa-ci"].textContent =
    `${fmtSigned(res.ewpaP05, 1, "%")} to ${fmtSigned(res.ewpaP95, 1, "%")}`;
  els.el["out-rec"].textContent = res.recommended;
  els.el["out-pmake"].textContent = `${(res.post.mean * 100).toFixed(1)}%`;
  els.el["out-pmake-ci"].textContent =
    `${(res.post.p05 * 100).toFixed(0)}–${(res.post.p95 * 100).toFixed(0)}% range`;
  els.el["out-breakeven"].textContent = `${(res.breakevenActive * 100).toFixed(1)}%`;
  els.el["out-to-cost"].textContent = formatTimeoutSublabel(state, res.timeoutCostPct);
  els.el["out-dome-eq"].textContent =
    Math.abs(res.weatherPenalty) < 0.3
      ? "No weather penalty"
      : `Plays like ${res.domeEquiv.toFixed(0)} yds indoors`;

  const activePunt = state.burnedTimeout ? res.puntDelay.ewp : res.puntNow.ewp;
  els.el["out-punt-wp"].textContent = `${(activePunt * 100).toFixed(1)}%`;
  els.el["out-kick-wp"].textContent = `${(res.ewpKickMean * 100).toFixed(1)}%`;
  els.el["out-go-wp"].textContent = `${(res.ewpGo * 100).toFixed(1)}%`;

  const puntWins = res.recommended === "Punt" || res.recommended === "Delay + Punt";
  els.el["card-punt"].classList.toggle("lab-option-winner", puntWins);
  els.el["card-kick"].classList.toggle("lab-option-winner", res.recommended === "Field goal");
  els.el["card-go"].classList.toggle("lab-option-winner", res.recommended === "Go for it");

  const geom = renderEwpaChart(els.svg, state, kicker, res.ewpaMean, scrubDist);
  updateEwpaReadout(els, scrubDist, geom);
  const summary = `${state.kickDistance} yards, 4th and ${state.ydstogo}: ${res.recommended}. Win impact ${fmtSigned(res.ewpaMean, 1, "%")}, make odds ${(res.post.mean * 100).toFixed(1)}%.`;
  return { geom, summary };
}
