import {
  type ColaMode,
  initDecisionEngine,
  type Sex,
  type SpiaEvaluation,
  type SpiaParams,
} from "@apadgett/decision-engine/studies";
import { bindCopyLinkButton, createDebouncedAnnouncer } from "./lib/a11y";
import { measureSvgWidth, observeElementWidth, prefersReducedMotion } from "./lib/svg";
import { createHistoryUrlSync } from "./lib/url-sync";
import { showWasmLoadError } from "./lib/wasm-status";
import {
  DEFAULT_SPIA_PRESET_ID,
  formatGuaranteedPaycheck,
  formatSpiaPresetName,
} from "./spia-lab/copy";
import {
  querySpiaElements,
  type RANGE_INPUT_IDS,
  refreshSpiaSettled,
  renderSpiaState,
  type SparklineCache,
  type SpiaElements,
  syncSpiaControls,
} from "./spia-lab/dom";
import { SPIA_RUNTIME_DATA, type SpiaRuntimePreset } from "./spia-lab/runtime-data";
import {
  ACCOUNT_SLIDER_MAX,
  HEALTH_SLIDER_MAX,
  sliderIndexToAccountBalance,
  sliderPosToHealth,
} from "./spia-lab/scales";
import type { SparklineKey } from "./spia-lab/types";
import {
  isSpiaParamsEqualToPreset,
  parseSpiaUrlState,
  serializeSpiaUrlState,
  spiaPresetToParams,
} from "./spia-lab/url-state";
import { buildSpiaVerdictCopy } from "./spia-lab/verdict";

const SPARKLINE_RANGE_MAP: ReadonlyArray<
  readonly [SparklineKey, (typeof RANGE_INPUT_IDS)[number]]
> = [
  ["traditional", "spia-trad"],
  ["taxable", "spia-taxb"],
  ["roth", "spia-roth"],
  ["age", "spia-age"],
  ["spending", "spia-spending"],
  ["ss", "spia-ss"],
  ["health", "spia-health"],
];

function bindSpiaControls(
  els: SpiaElements,
  state: SpiaParams,
  onInput: (apply: () => void, activeSpark?: SparklineKey) => void,
  onSettledChange: () => void
): void {
  const rangeBindings: ReadonlyArray<
    readonly [(typeof RANGE_INPUT_IDS)[number], (v: number) => void, SparklineKey | undefined]
  > = [
    [
      "spia-trad",
      (v) => (state.traditionalBalance = sliderIndexToAccountBalance(v)),
      "traditional",
    ],
    ["spia-taxb", (v) => (state.taxableBalance = sliderIndexToAccountBalance(v)), "taxable"],
    ["spia-roth", (v) => (state.rothBalance = sliderIndexToAccountBalance(v)), "roth"],
    [
      "spia-age",
      (v) => {
        state.purchaseAge = Math.round(v);
        const minPlan = Math.min(110, Math.max(80, state.purchaseAge + 5));
        if (state.planningAge < minPlan) state.planningAge = minPlan;
      },
      "age",
    ],
    ["spia-spending", (v) => (state.targetAnnualSpending = Math.round(v) * 1_000), "spending"],
    ["spia-health", (v) => (state.healthMultiplier = sliderPosToHealth(v)), "health"],
    ["spia-ss", (v) => (state.ssAnnualReal = Math.round(v)), "ss"],
    ["spia-bequest", (v) => (state.bequestStrength = Math.round(v * 10) / 10), undefined],
    ["spia-ltc-prob", (v) => (state.ltcShockProb = Math.round(v) / 100), undefined],
    ["spia-gamma", (v) => (state.riskAversion = Math.round(v * 10) / 10), undefined],
    ["spia-ltc-cost", (v) => (state.ltcShockCost = Math.round(v) * 1_000), undefined],
    ["spia-tax-rate", (v) => (state.marginalTaxRate = Math.round(v) / 100), undefined],
    ["spia-embedded-gain", (v) => (state.embeddedGainShare = Math.round(v) / 100), undefined],
    ["spia-real-rate", (v) => (state.realRate = Math.round(v * 100) / 10_000), undefined],
    ["spia-inflation", (v) => (state.inflationRate = Math.round(v * 100) / 10_000), undefined],
    ["spia-load", (v) => (state.insurerLoad = Math.round(v * 10) / 1_000), undefined],
  ];

  for (const [id, assign, sparkKey] of rangeBindings) {
    const input = els.range[id];
    input.addEventListener("input", () => onInput(() => assign(Number(input.value)), sparkKey));
    input.addEventListener("change", onSettledChange);
  }

  for (const [key, rangeId] of SPARKLINE_RANGE_MAP) {
    const svg = els.sparks[key];
    const input = els.range[rangeId];
    svg.addEventListener("click", (ev) => {
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const frac = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const min = Number(input.min);
      const max = Number(input.max);
      const step = Number(input.step) || 1;
      const raw = min + frac * (max - min);
      const snapped = Math.round((raw - min) / step) * step + min;
      const clamped = Math.max(min, Math.min(max, snapped));
      input.value = String(clamped);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  const selectBindings: ReadonlyArray<
    readonly [keyof SpiaElements["select"], (v: string) => void]
  > = [
    ["spia-ss-age", (v) => (state.ssStartAge = Number(v))],
    ["spia-cola", (v) => (state.colaMode = v as ColaMode)],
    ["spia-sex", (v) => (state.sex = v as Sex)],
    ["spia-certain", (v) => (state.periodCertainYears = Number(v))],
  ];
  for (const [id, assign] of selectBindings) {
    els.select[id].addEventListener("change", () => {
      onInput(() => assign(els.select[id].value), undefined);
      onSettledChange();
    });
  }
}

function createPresetChipSetter(root: HTMLElement, onSelect: (id: string) => void) {
  const btns = root.querySelectorAll<HTMLButtonElement>("[data-spia-preset]");
  for (const btn of btns) {
    btn.addEventListener("click", () => {
      if (btn.dataset.spiaPreset) onSelect(btn.dataset.spiaPreset);
    });
  }
  return (id: string | null): void => {
    for (const btn of btns) {
      const isActive = id !== null && btn.dataset.spiaPreset === id;
      btn.classList.toggle("lab-chip-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    }
  };
}

function formatAnnouncement(
  label: string,
  params: SpiaParams,
  ev: SpiaEvaluation,
  crossoverAge: number | null
): string {
  const verdict = buildSpiaVerdictCopy(params, ev, null, crossoverAge);
  const paycheck = formatGuaranteedPaycheck(params, ev);
  return `${label}: ${verdict.headline} Guaranteed lifetime income ${paycheck.value}.`;
}

const JUMP_OVERRIDES: Record<string, { label: string; patch: Partial<SpiaParams> }> = {
  risk_neutral: { label: "Risk-neutral (100% stocks)", patch: { riskAversion: 0 } },
  taxable_demo: {
    label: "Taxable brokerage only ($500k, 40% gain)",
    patch: {
      traditionalBalance: 0,
      taxableBalance: 500_000,
      rothBalance: 0,
      embeddedGainShare: 0.4,
    },
  },
  roth_demo: {
    label: "Roth IRA only ($500k)",
    patch: { traditionalBalance: 0, taxableBalance: 0, rothBalance: 500_000 },
  },
  traditional_capped_demo: {
    label: "Small Traditional IRA ($100k) + Taxable ($300k) + Roth ($100k)",
    patch: { traditionalBalance: 100_000, taxableBalance: 300_000, rothBalance: 100_000 },
  },
};

function bindMobileStickyBar(
  verdictPanel: HTMLElement | null,
  mobileBar: HTMLElement | null
): void {
  if (!verdictPanel || !mobileBar || typeof IntersectionObserver === "undefined") return;
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (!entry) return;
      const scrolledPast = !entry.isIntersecting && entry.boundingClientRect.bottom < 80;
      mobileBar.classList.toggle("hidden", !scrolledPast);
      mobileBar.setAttribute("aria-hidden", scrolledPast ? "false" : "true");
    },
    { threshold: 0 }
  );
  observer.observe(verdictPanel);
}

/** Initialize the lean `@apadgett/decision-engine/studies` WASM module before running calculations. */
function ensureSpiaEngineReady(): Promise<void> {
  return initDecisionEngine();
}

function syncSliderBounds(els: SpiaElements): void {
  els.range["spia-trad"].max = String(ACCOUNT_SLIDER_MAX);
  els.range["spia-taxb"].max = String(ACCOUNT_SLIDER_MAX);
  els.range["spia-roth"].max = String(ACCOUNT_SLIDER_MAX);
  els.range["spia-health"].max = String(HEALTH_SLIDER_MAX);
}

function bindSpiaJumpButtons(onJump: (presetId: string) => void): void {
  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-spia-jump]")) {
    btn.addEventListener("click", () => {
      if (btn.dataset.spiaJump) onJump(btn.dataset.spiaJump);
    });
  }
}

async function initSpiaLab(): Promise<void> {
  const root = document.getElementById("spia-lab");
  const presets = SPIA_RUNTIME_DATA.presets;
  const defaultPreset = presets.find((p) => p.id === DEFAULT_SPIA_PRESET_ID) ?? presets[0];
  const els = querySpiaElements();
  if (!root || !defaultPreset || !els) return;

  syncSliderBounds(els);

  const hydrated = parseSpiaUrlState(window.location.search, presets, defaultPreset);
  let activePreset: SpiaRuntimePreset = hydrated.preset;
  let activePresetId: string | null = hydrated.activePresetId;
  const state: SpiaParams = hydrated.params;
  const sparkCache: SparklineCache = {};
  let latestEval: SpiaEvaluation | null = null;
  let sparkTimer: ReturnType<typeof setTimeout> | null = null;
  let engineReady = false;

  const announce = createDebouncedAnnouncer(els.liveStatus, 350);
  const urlSync = createHistoryUrlSync({ delayMs: 150 });
  const buildCurrentUrl = (): string =>
    `${window.location.pathname}${serializeSpiaUrlState(state, activePreset, defaultPreset.id)}${window.location.hash}`;

  const syncUrlAndReset = (immediate = false): void => {
    const nextUrl = buildCurrentUrl();
    if (immediate) urlSync.flush(nextUrl);
    else urlSync.schedule(nextUrl);
    const isDefault =
      activePreset.id === defaultPreset.id && isSpiaParamsEqualToPreset(state, defaultPreset);
    els.resetBtn?.classList.toggle("hidden", isDefault);
  };

  const render = (
    shouldAnnounce = false,
    syncMode: "debounced" | "immediate" | "none" = "debounced",
    reuseSparks = false,
    announceLabel?: string,
    activeSpark?: SparklineKey
  ): void => {
    if (!engineReady) return;
    const sparkMode = reuseSparks ? "reuse" : (activeSpark ?? "all");
    const ev = renderSpiaState(els, state, sparkCache, sparkMode, activePresetId);
    latestEval = ev;
    if (syncMode !== "none") syncUrlAndReset(syncMode === "immediate");
    if (shouldAnnounce) {
      const label = announceLabel ?? formatSpiaPresetName(activePreset.id, activePreset.short_name);
      announce(formatAnnouncement(label, state, ev, sparkCache.crossoverAge ?? null));
    }
  };

  const scheduleFullSparkRefresh = (): void => {
    if (!engineReady) return;
    if (sparkTimer !== null) clearTimeout(sparkTimer);
    sparkTimer = setTimeout(() => {
      sparkTimer = null;
      if (latestEval) refreshSpiaSettled(els, state, latestEval, sparkCache, activePresetId);
    }, 55);
  };

  const flushSparkRefresh = (): void => {
    if (!engineReady) return;
    if (sparkTimer !== null) {
      clearTimeout(sparkTimer);
      sparkTimer = null;
    }
    if (latestEval) refreshSpiaSettled(els, state, latestEval, sparkCache, activePresetId);
  };

  const loadPreset = (presetId: string, scrollToLab = false): void => {
    const override = JUMP_OVERRIDES[presetId];
    const target = override ? defaultPreset : presets.find((p) => p.id === presetId);
    if (!target) return;
    activePreset = target;
    activePresetId = override ? null : target.id;
    Object.assign(state, spiaPresetToParams(target), override ? override.patch : {});
    setActivePresetChip(activePresetId);
    syncSpiaControls(els, state);
    render(true, "immediate", false, override?.label);
    if (scrollToLab) {
      (document.getElementById("spia-simulator") ?? root).scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  const setActivePresetChip = createPresetChipSetter(root, (id) => loadPreset(id, false));

  // Hydrate controls and bind listeners synchronously before awaiting WASM so
  // any early user drag or preset click during initial load is preserved.
  setActivePresetChip(hydrated.activePresetId);
  syncSpiaControls(els, state);

  bindSpiaControls(
    els,
    state,
    (apply, activeSpark) => {
      apply();
      activePresetId = null;
      setActivePresetChip(null);
      if (activeSpark) {
        render(true, "debounced", false, undefined, activeSpark);
      } else {
        render(true, "debounced", true);
      }
      scheduleFullSparkRefresh();
    },
    flushSparkRefresh
  );

  els.resetBtn?.addEventListener("click", () => loadPreset(defaultPreset.id, false));
  bindCopyLinkButton(
    els.copyBtn,
    () => {
      const nextUrl = buildCurrentUrl();
      urlSync.flush(nextUrl);
      return `${window.location.origin}${nextUrl}`;
    },
    { liveRegion: els.liveStatus }
  );
  bindSpiaJumpButtons((presetId) => loadPreset(presetId, true));
  bindMobileStickyBar(els.verdictPanel, els.mobileBar);
  window.addEventListener("pagehide", () => urlSync.flush());

  observeElementWidth(
    els.sparks.age,
    () => measureSvgWidth(els.sparks.age, 140, 560, 220),
    () => render(false, "none", true),
    2
  );
  observeElementWidth(
    els.sparks.traditional,
    () => measureSvgWidth(els.sparks.traditional, 140, 560, 220),
    () => render(false, "none", true),
    2
  );

  try {
    await ensureSpiaEngineReady();
    engineReady = true;
    render(false, "debounced", false);
  } catch (err: unknown) {
    console.error("Failed to initialize SPIA simulator:", err);
    showWasmLoadError(document.getElementById("spia-simulator") ?? root, "annuity calculator");
  }
}

function bootSpiaLab(): void {
  void initSpiaLab();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootSpiaLab, { once: true });
} else {
  bootSpiaLab();
}
