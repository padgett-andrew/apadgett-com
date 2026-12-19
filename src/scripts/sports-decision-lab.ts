import labData from "../data/decision-lab-nfl.json";
import { measureSvgWidth, observeElementWidth, prefersReducedMotion, queryByIds } from "./lib/svg";
import {
  fmtSigned,
  formatClock,
  renderCalibrationChart,
  renderEwpaChart,
  syncFlagshipGapBar,
} from "./sports-lab/chart";
import {
  DOME_REFERENCE_ELEVATION_FT,
  evaluateState,
  type KickerProfile,
  type LabState,
} from "./sports-lab/model";
import {
  createDefaultState,
  createPresets,
  type ExplorerPlay,
  explorerPlayToState,
} from "./sports-lab/presets";

const HTML_IDS = [
  "lab-dist-val",
  "lab-temp-val",
  "lab-wind-val",
  "lab-score-val",
  "lab-clock-val",
  "lab-spread-val",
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

const INPUT_IDS = [
  "lab-dist",
  "lab-temp",
  "lab-wind",
  "lab-score",
  "lab-clock",
  "lab-spread",
  "lab-burn-to",
] as const;

const SELECT_IDS = ["lab-env", "lab-wind-angle", "lab-kicker"] as const;

interface LabElements {
  el: Record<(typeof HTML_IDS)[number], HTMLElement>;
  input: Record<(typeof INPUT_IDS)[number], HTMLInputElement>;
  select: Record<(typeof SELECT_IDS)[number], HTMLSelectElement>;
  total: HTMLInputElement | null;
  totalVal: HTMLElement | null;
  kickerNote: HTMLElement | null;
  svg: SVGSVGElement;
  calSvg: SVGSVGElement | null;
  flagshipGapSvg: SVGSVGElement | null;
}

function queryLabElements(): LabElements | null {
  const el = queryByIds(HTML_IDS, HTMLElement);
  const input = queryByIds(INPUT_IDS, HTMLInputElement);
  const select = queryByIds(SELECT_IDS, HTMLSelectElement);
  const svg = document.getElementById("ewpa-curve-svg");
  if (!el || !input || !select || !(svg instanceof SVGSVGElement)) return null;

  const total = document.getElementById("lab-total");
  const totalVal = document.getElementById("lab-total-val");
  const kickerNote = document.getElementById("lab-kicker-note");
  const calSvg = document.getElementById("lab-calibration-svg");
  const flagshipGapSvg = document.getElementById("flagship-gap-svg");

  return {
    el,
    input,
    select,
    total: total instanceof HTMLInputElement ? total : null,
    totalVal: totalVal instanceof HTMLElement ? totalVal : null,
    kickerNote: kickerNote instanceof HTMLElement ? kickerNote : null,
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

function syncSliderAriaValueText(els: LabElements, state: LabState, yardline100: number): void {
  els.input["lab-dist"].setAttribute(
    "aria-valuetext",
    `${state.kickDistance} yards, opponent ${yardline100}`
  );
  els.input["lab-temp"].setAttribute(
    "aria-valuetext",
    state.isOutdoor ? `${state.tempF} degrees Fahrenheit` : "70 degrees Fahrenheit indoors"
  );
  els.input["lab-wind"].setAttribute(
    "aria-valuetext",
    state.isOutdoor ? `${state.windMph} miles per hour` : "0 miles per hour indoors"
  );
  els.input["lab-score"].setAttribute("aria-valuetext", formatScoreDiff(state.scoreDiff));
  els.input["lab-clock"].setAttribute("aria-valuetext", formatClock(state.gsr));
  els.input["lab-spread"].setAttribute("aria-valuetext", formatSpreadLabel(state.spread));
  els.total?.setAttribute("aria-valuetext", `${state.totalLine.toFixed(1)} points`);
}

function syncLabControls(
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
  els.input["lab-temp"].value = String(state.tempF);
  els.input["lab-wind"].value = String(state.windMph);
  const angleStr = String(state.windAngleDeg);
  const hasAngleOption = Array.from(els.select["lab-wind-angle"].options).some(
    (opt) => opt.value === angleStr
  );
  els.select["lab-wind-angle"].value = hasAngleOption ? angleStr : "-1";
  els.input["lab-score"].value = String(state.scoreDiff);
  els.input["lab-clock"].value = String(state.gsr);
  els.input["lab-spread"].value = String(state.spread);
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

function renderLabState(els: LabElements, state: LabState, kicker: KickerProfile): void {
  const res = evaluateState(state, kicker);

  els.el["lab-dist-val"].textContent = `${state.kickDistance} yd · opp ${res.yardline100}`;
  els.el["lab-temp-val"].textContent = state.isOutdoor ? `${state.tempF}°F` : "70°F";
  els.el["lab-wind-val"].textContent = state.isOutdoor ? `${state.windMph} mph` : "0 mph";
  els.el["lab-score-val"].textContent = formatScoreDiff(state.scoreDiff);
  els.el["lab-clock-val"].textContent = formatClock(state.gsr);
  els.el["lab-spread-val"].textContent = formatSpreadLabel(state.spread);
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
  els.el["out-to-cost"].textContent =
    `Burning it costs ${res.timeoutCostPct.toFixed(1)}% in late-game win odds`;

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
  els.el["card-kick"].classList.toggle("lab-option-winner", res.recommended === "Kick FG");
  els.el["card-go"].classList.toggle("lab-option-winner", res.recommended === "Go For It");

  renderEwpaChart(els.svg, state, kicker, res.ewpaMean);
}

function bindLabInputs(
  els: LabElements,
  state: LabState,
  updateField: (apply: () => void, opts?: { resync?: boolean; clearKickerNote?: boolean }) => void
): void {
  const numBindings: ReadonlyArray<readonly [(typeof INPUT_IDS)[number], (v: number) => void]> = [
    ["lab-dist", (v) => (state.kickDistance = v)],
    ["lab-temp", (v) => (state.tempF = v)],
    ["lab-wind", (v) => (state.windMph = v)],
    ["lab-score", (v) => (state.scoreDiff = v)],
    ["lab-clock", (v) => (state.gsr = v)],
    ["lab-spread", (v) => (state.spread = v)],
  ];
  for (const [id, assign] of numBindings) {
    els.input[id].addEventListener("input", () =>
      updateField(() => assign(Number(els.input[id].value)))
    );
  }
  els.total?.addEventListener("input", () =>
    updateField(() => {
      state.totalLine = Number(els.total?.value ?? 45);
    })
  );
  els.select["lab-env"].addEventListener("change", () =>
    updateField(
      () => {
        const v = els.select["lab-env"].value;
        state.isOutdoor = v !== "dome";
        state.elevationFt =
          v === "dome" ? DOME_REFERENCE_ELEVATION_FT : v === "denver" ? 5280 : 640;
      },
      { resync: true }
    )
  );
  els.select["lab-wind-angle"].addEventListener("change", () =>
    updateField(() => {
      state.windAngleDeg = Number(els.select["lab-wind-angle"].value);
    })
  );
  els.select["lab-kicker"].addEventListener("change", () =>
    updateField(
      () => {
        state.kickerId = els.select["lab-kicker"].value;
      },
      { resync: true, clearKickerNote: true }
    )
  );
  els.input["lab-burn-to"].addEventListener("change", () =>
    updateField(() => {
      state.burnedTimeout = els.input["lab-burn-to"].checked;
    })
  );
}

function bindExplorerControls(
  root: HTMLElement,
  state: LabState,
  kickers: readonly KickerProfile[],
  onLoadPlay: (kickerNote: string | null) => void
): void {
  const filterBtns = root.querySelectorAll<HTMLButtonElement>("[data-explorer-filter]");
  const tableRows = root.querySelectorAll<HTMLTableRowElement>("[data-explorer-row]");
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.dataset.explorerFilter ?? "all";
      filterBtns.forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle("lab-chip-active", isActive);
        b.setAttribute("aria-pressed", isActive ? "true" : "false");
      });
      tableRows.forEach((tr) => {
        const team = tr.dataset.team ?? "";
        const burned = tr.dataset.burned === "true";
        const temp = Number(tr.dataset.temp ?? "70");
        const outdoor = tr.dataset.outdoor === "true";
        const show =
          filter === "all" ||
          (filter === "gb" && team === "GB") ||
          (filter === "timeout" && burned) ||
          (filter === "cold" && outdoor && temp <= 42);
        tr.classList.toggle("hidden", !show);
      });
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-load-play]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.loadPlay);
      const play = labData.season_2026_explorer[idx] as ExplorerPlay | undefined;
      if (!play) return;
      const hasKicker = kickers.some((k) => k.name === play.kicker);
      const kickerNote = hasKicker
        ? null
        : `${play.kicker} isn't modeled individually here; using league average.`;
      Object.assign(state, explorerPlayToState(play, kickers, state));
      onLoadPlay(kickerNote);
      document
        .getElementById("lab-simulator")
        ?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    });
  });
}

function initLab(): void {
  const root = document.getElementById("decision-lab");
  if (!root) return;

  const kickers = labData.interactive.kickers as KickerProfile[];
  const smack = kickers.find((k) => k.name.includes("Smack")) ?? kickers[0];
  const els = queryLabElements();
  if (!smack || !els) return;

  const state: LabState = createDefaultState(smack.id);
  const presets = createPresets(smack.id);
  let kickerFallbackNote: string | null = null;
  const presetBtns = root.querySelectorAll<HTMLButtonElement>("[data-preset]");

  const setActivePreset = (activeKey: string | null): void => {
    presetBtns.forEach((b) => {
      const isActive = activeKey !== null && b.dataset.preset === activeKey;
      b.classList.toggle("lab-chip-active", isActive);
      b.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };
  const currentKicker = (): KickerProfile => kickers.find((k) => k.id === state.kickerId) ?? smack;
  const render = (): void => renderLabState(els, state, currentKicker());

  bindLabInputs(els, state, (apply, opts) => {
    apply();
    setActivePreset(null);
    if (opts?.clearKickerNote) kickerFallbackNote = null;
    if (opts?.resync) syncLabControls(els, state, kickerFallbackNote);
    render();
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.preset;
      if (key && presets[key]) {
        Object.assign(state, presets[key]);
        kickerFallbackNote = null;
        setActivePreset(key);
        syncLabControls(els, state, kickerFallbackNote);
        render();
      }
    });
  });

  bindExplorerControls(root, state, kickers, (note) => {
    kickerFallbackNote = note;
    setActivePreset(null);
    syncLabControls(els, state, kickerFallbackNote);
    render();
  });

  syncLabControls(els, state, kickerFallbackNote);
  render();
  syncFlagshipGapBar(els.flagshipGapSvg);
  if (els.calSvg) renderCalibrationChart(els.calSvg, labData.validation.kick_calibration_bins);

  observeElementWidth(
    els.svg,
    () => measureSvgWidth(els.svg, 240, 680, 340),
    () => renderEwpaChart(els.svg, state, currentKicker()),
    8
  );
  if (els.flagshipGapSvg) {
    const gapSvg = els.flagshipGapSvg;
    observeElementWidth(
      gapSvg,
      () => Math.round(gapSvg.getBoundingClientRect().width),
      () => syncFlagshipGapBar(gapSvg),
      4
    );
  }
  if (els.calSvg) {
    const calSvg = els.calSvg;
    observeElementWidth(
      calSvg,
      () => measureSvgWidth(calSvg, 240, 520, 320),
      () => renderCalibrationChart(calSvg, labData.validation.kick_calibration_bins),
      4
    );
  }
}

initLab();
