import { bindCopyLinkButton, createDebouncedAnnouncer } from "./lib/a11y";
import { measureSvgWidth, observeElementWidth, prefersReducedMotion } from "./lib/svg";
import { createHistoryUrlSync } from "./lib/url-sync";
import { showWasmLoadError } from "./lib/wasm-status";
import {
  type CalibrationChartGeometry,
  renderCalibrationChart,
  syncFlagshipGapBar,
} from "./sports-lab/calibration-chart";
import { type EwpaChartRenderState, renderEwpaChart } from "./sports-lab/chart";
import { bindCalibrationChartScrub, bindEwpaChartScrub } from "./sports-lab/chart-scrub";
import {
  IDLE_CAL_READOUT,
  type INPUT_IDS,
  type LabElements,
  queryLabElements,
  renderLabState,
  syncLabControls,
  updateEwpaReadout,
} from "./sports-lab/dom";
import {
  DOME_REFERENCE_ELEVATION_FT,
  initDecisionEngine,
  type KickerProfile,
  type LabState,
} from "./sports-lab/engine";
import {
  createDefaultState,
  createPresets,
  explorerPlayToState,
  findExplorerKicker,
} from "./sports-lab/presets";
import { NFL_RUNTIME_DATA } from "./sports-lab/runtime-data";
import {
  isDefaultSportsState,
  parseSportsUrlState,
  serializeSportsUrlState,
} from "./sports-lab/url-state";

function bindLabInputs(
  els: LabElements,
  state: LabState,
  updateField: (
    apply: () => void,
    opts?: { resync?: boolean; clearKickerNote?: boolean; immediateUrl?: boolean }
  ) => void
): void {
  const numBindings: ReadonlyArray<readonly [(typeof INPUT_IDS)[number], (v: number) => void]> = [
    [
      "lab-dist",
      (v) => {
        state.kickDistance = v;
        state.yardline100 = undefined;
      },
    ],
    ["lab-temp", (v) => (state.tempF = v)],
    ["lab-wind", (v) => (state.windMph = v)],
    ["lab-score", (v) => (state.scoreDiff = v)],
    ["lab-clock", (v) => (state.gsr = v)],
    ["lab-spread", (v) => (state.spread = v)],
    ["lab-ydstogo", (v) => (state.ydstogo = v)],
    ["lab-timeouts", (v) => (state.timeoutsBefore = v)],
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
        if (!state.isOutdoor) state.hasPrecip = false;
      },
      { resync: true, immediateUrl: true }
    )
  );
  els.select["lab-wind-angle"].addEventListener("change", () =>
    updateField(
      () => {
        state.windAngleDeg = Number(els.select["lab-wind-angle"].value);
      },
      { immediateUrl: true }
    )
  );
  els.select["lab-kicker"].addEventListener("change", () =>
    updateField(
      () => {
        state.kickerId = els.select["lab-kicker"].value;
      },
      { resync: true, clearKickerNote: true, immediateUrl: true }
    )
  );
  els.input["lab-burn-to"].addEventListener("change", () =>
    updateField(
      () => {
        state.burnedTimeout = els.input["lab-burn-to"].checked;
      },
      { immediateUrl: true }
    )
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
      const play = NFL_RUNTIME_DATA.season_2026_explorer[idx];
      if (!play) return;
      const found = findExplorerKicker(play, kickers);
      const kickerNote = found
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

function setupCalibrationAndObservers(
  els: LabElements,
  state: LabState,
  currentKicker: () => KickerProfile,
  getScrubDist: () => number | null,
  isEngineReady: () => boolean,
  onEwpaResize: (geom: EwpaChartRenderState) => void
): void {
  syncFlagshipGapBar(els.flagshipGapSvg);

  const bins = NFL_RUNTIME_DATA.kick_calibration_bins;
  let calGeom: CalibrationChartGeometry | null = null;
  let activeCalBin: number | null = null;

  const renderCal = (): void => {
    if (!els.calSvg) return;
    calGeom = renderCalibrationChart(els.calSvg, bins, activeCalBin);
    if (els.calReadout) {
      const bin = activeCalBin !== null ? bins[activeCalBin] : undefined;
      els.calReadout.textContent = bin
        ? `Predicted ${(bin.pred_mean * 100).toFixed(1)}% vs. actual ${(bin.obs_rate * 100).toFixed(1)}% (${bin.n} kicks)`
        : IDLE_CAL_READOUT;
    }
  };
  if (els.calSvg) {
    renderCal();
    bindCalibrationChartScrub(
      els.calSvg,
      bins,
      () => calGeom,
      (idx) => {
        activeCalBin = idx;
        renderCal();
      }
    );
  }

  observeElementWidth(
    els.svg,
    () => measureSvgWidth(els.svg, 240, 680, 340),
    () => {
      if (!isEngineReady()) return;
      onEwpaResize(renderEwpaChart(els.svg, state, currentKicker(), undefined, getScrubDist()));
    },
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
      () => renderCal(),
      4
    );
  }
}

async function initLab(): Promise<void> {
  const root = document.getElementById("decision-lab");
  if (!root) return;

  const kickers = NFL_RUNTIME_DATA.interactive.kickers;
  const smack = kickers.find((k) => k.name.includes("Smack")) ?? kickers[0];
  const els = queryLabElements();
  if (!smack || !els) return;

  const defaultState = createDefaultState(smack.id);
  const presets = createPresets(smack.id);
  const hydrated = parseSportsUrlState(window.location.search, defaultState, presets, kickers);
  const state: LabState = hydrated.state;
  let activePreset: string | null = hydrated.activePreset;
  let kickerFallbackNote: string | null = null;
  let scrubDist: number | null = null;
  let ewpaGeom: EwpaChartRenderState | null = null;
  let engineReady = false;
  let clearScrubPin = (): void => {};
  const announce = createDebouncedAnnouncer(els.liveStatus, 350);
  const urlSync = createHistoryUrlSync({ delayMs: 150 });
  const presetBtns = root.querySelectorAll<HTMLButtonElement>("[data-preset]");

  const setActivePreset = (activeKey: string | null): void => {
    activePreset = activeKey;
    presetBtns.forEach((b) => {
      const isActive = activeKey !== null && b.dataset.preset === activeKey;
      b.classList.toggle("lab-chip-active", isActive);
      b.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };
  const currentKicker = (): KickerProfile => kickers.find((k) => k.id === state.kickerId) ?? smack;

  const buildCurrentUrl = (): string => {
    const query = serializeSportsUrlState(state, activePreset, defaultState);
    return `${window.location.pathname}${query}${window.location.hash}`;
  };

  const syncUrlAndReset = (immediate = false): void => {
    const nextUrl = buildCurrentUrl();
    if (immediate) urlSync.flush(nextUrl);
    else urlSync.schedule(nextUrl);
    els.resetBtn?.classList.toggle("hidden", isDefaultSportsState(state, defaultState));
  };

  const render = (shouldAnnounce = false, immediateUrl = false): void => {
    if (!engineReady) return;
    const out = renderLabState(els, state, currentKicker(), scrubDist);
    ewpaGeom = out.geom;
    syncUrlAndReset(immediateUrl);
    if (shouldAnnounce) announce(out.summary);
  };

  const applyDistance = (dist: number): void => {
    state.kickDistance = dist;
    state.yardline100 = undefined;
    scrubDist = null;
    clearScrubPin();
    setActivePreset(null);
    syncLabControls(els, state, kickerFallbackNote);
    render(true, true);
  };

  bindLabInputs(els, state, (apply, opts) => {
    apply();
    scrubDist = null;
    clearScrubPin();
    setActivePreset(null);
    if (opts?.clearKickerNote) kickerFallbackNote = null;
    if (opts?.resync) syncLabControls(els, state, kickerFallbackNote);
    render(true, opts?.immediateUrl ?? false);
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.preset;
      if (key && presets[key]) {
        Object.assign(state, presets[key]);
        kickerFallbackNote = null;
        scrubDist = null;
        clearScrubPin();
        setActivePreset(key);
        syncLabControls(els, state, kickerFallbackNote);
        render(true, true);
      }
    });
  });

  els.resetBtn?.addEventListener("click", () => {
    Object.assign(state, createDefaultState(smack.id));
    kickerFallbackNote = null;
    scrubDist = null;
    clearScrubPin();
    setActivePreset("packers_actual");
    syncLabControls(els, state, kickerFallbackNote);
    render(true, true);
  });
  bindCopyLinkButton(
    els.copyBtn,
    () => {
      const nextUrl = buildCurrentUrl();
      urlSync.flush(nextUrl);
      return `${window.location.origin}${nextUrl}`;
    },
    { liveRegion: els.liveStatus }
  );
  els.applyScrubBtn?.addEventListener("click", () => {
    if (scrubDist !== null) applyDistance(scrubDist);
  });

  bindExplorerControls(root, state, kickers, (note) => {
    kickerFallbackNote = note;
    scrubDist = null;
    clearScrubPin();
    setActivePreset(null);
    syncLabControls(els, state, kickerFallbackNote);
    render(true, true);
  });

  const ewpaScrub = bindEwpaChartScrub(els.svg, {
    getGeometry: () => ewpaGeom,
    getCurrentDistance: () => state.kickDistance,
    getScrubDistance: () => scrubDist,
    keepOpenInside: els.applyScrubBtn,
    onApply: applyDistance,
    onScrub: (dist) => {
      if (!engineReady) return;
      scrubDist = dist;
      ewpaGeom = renderEwpaChart(els.svg, state, currentKicker(), undefined, scrubDist);
      updateEwpaReadout(els, scrubDist, ewpaGeom);
    },
  });
  clearScrubPin = ewpaScrub.clearPin;

  window.addEventListener("pagehide", () => urlSync.flush());

  setActivePreset(activePreset);
  syncLabControls(els, state, kickerFallbackNote);
  setupCalibrationAndObservers(
    els,
    state,
    currentKicker,
    () => scrubDist,
    () => engineReady,
    (nextGeom) => {
      ewpaGeom = nextGeom;
    }
  );

  try {
    await initDecisionEngine();
    engineReady = true;
    render(false, false);
  } catch (err: unknown) {
    console.error("Failed to initialize NFL 4th-down simulator:", err);
    showWasmLoadError(document.getElementById("lab-simulator") ?? root, "4th-down simulator");
  }
}

void initLab();
