import { bindCopyLinkButton, createDebouncedAnnouncer } from "./lib/a11y";
import { measureSvgWidth, observeElementWidth, prefersReducedMotion } from "./lib/svg";
import { createHistoryUrlSync } from "./lib/url-sync";
import { bindAxisScrub } from "./spia-lab/chart-scrub";
import {
  DEFAULT_SPIA_PRESET_ID,
  formatAccountName,
  formatGuaranteedPaycheck,
  formatShareKpiValue,
  formatSpiaPresetName,
  formatValuePerDollar,
} from "./spia-lab/copy";
import {
  querySpiaElements,
  type RANGE_INPUT_IDS,
  renderSpiaState,
  type SpiaElements,
  syncSpiaControls,
  updateIncomeReadoutText,
  updateLongevityReadoutText,
} from "./spia-lab/dom";
import {
  type IncomeChartRenderState,
  renderIncomeChart,
  updateIncomeChartFocus,
} from "./spia-lab/income-chart";
import {
  fracToHealthMultiplier,
  type LongevityChartRenderState,
  renderLongevityChart,
  updateLongevityChartFocus,
} from "./spia-lab/longevity-chart";
import { evaluateHealthPoint, evaluateSpia } from "./spia-lab/math";
import { MAX_HEALTH_MULT, MIN_HEALTH_MULT } from "./spia-lab/mortality";
import { initPayoffChart } from "./spia-lab/payoff-chart";
import { SPIA_RUNTIME_DATA, type SpiaRuntimePreset } from "./spia-lab/runtime-data";
import {
  chartFracToHealth,
  healthToChartFrac,
  sliderIndexToWealth,
  sliderPosToHealth,
} from "./spia-lab/scales";
import type {
  AccountType,
  ColaMode,
  HealthSweepPoint,
  Sex,
  SpiaEvaluation,
  SpiaParams,
} from "./spia-lab/types";
import {
  isSpiaParamsEqualToPreset,
  parseSpiaUrlState,
  serializeSpiaUrlState,
  spiaPresetToParams,
} from "./spia-lab/url-state";

function bindSpiaControls(
  els: SpiaElements,
  state: SpiaParams,
  onChange: (apply: () => void, sweepInvalidated: boolean) => void
): void {
  const rangeBindings: ReadonlyArray<
    readonly [(typeof RANGE_INPUT_IDS)[number], (v: number) => void, boolean]
  > = [
    [
      "spia-age",
      (v) => {
        state.purchaseAge = Math.round(v);
        const minPlan = Math.min(110, Math.max(80, state.purchaseAge + 5));
        if (state.planningAge < minPlan) {
          state.planningAge = minPlan;
          els.range["spia-plan-age"].value = String(state.planningAge);
        }
      },
      true,
    ],
    ["spia-wealth", (v) => (state.wealth = sliderIndexToWealth(v)), true],
    ["spia-spending", (v) => (state.targetAnnualSpending = Math.round(v) * 1_000), true],
    ["spia-health", (v) => (state.healthMultiplier = sliderPosToHealth(v)), false],
    ["spia-ss", (v) => (state.ssAnnualReal = Math.round(v)), true],
    ["spia-bequest", (v) => (state.bequestStrength = Math.round(v * 10) / 10), true],
    ["spia-ltc-prob", (v) => (state.ltcShockProb = Math.round(v) / 100), true],
    ["spia-gamma", (v) => (state.riskAversion = Math.round(v * 10) / 10), true],
    ["spia-ltc-cost", (v) => (state.ltcShockCost = Math.round(v) * 1_000), true],
    ["spia-tax-rate", (v) => (state.marginalTaxRate = Math.round(v) / 100), true],
    ["spia-embedded-gain", (v) => (state.embeddedGainShare = Math.round(v) / 100), true],
    ["spia-real-rate", (v) => (state.realRate = Math.round(v * 100) / 10_000), true],
    ["spia-inflation", (v) => (state.inflationRate = Math.round(v * 100) / 10_000), true],
    ["spia-load", (v) => (state.insurerLoad = Math.round(v * 10) / 1_000), true],
    [
      "spia-plan-age",
      (v) => (state.planningAge = Math.min(110, Math.max(state.purchaseAge + 5, Math.round(v)))),
      true,
    ],
  ];

  for (const [id, assign, invalidatesSweep] of rangeBindings) {
    els.range[id].addEventListener("input", () =>
      onChange(() => assign(Number(els.range[id].value)), invalidatesSweep)
    );
  }

  for (const btn of els.accountBtns) {
    btn.addEventListener("click", () => {
      const acct = btn.dataset.spiaAccount as AccountType | undefined;
      if (acct && acct !== state.accountType) {
        onChange(() => (state.accountType = acct), true);
      }
    });
  }

  els.select["spia-ss-age"].addEventListener("change", () =>
    onChange(() => (state.ssStartAge = Number(els.select["spia-ss-age"].value)), true)
  );
  els.select["spia-cola"].addEventListener("change", () =>
    onChange(() => (state.colaMode = els.select["spia-cola"].value as ColaMode), true)
  );
  els.select["spia-sex"].addEventListener("change", () =>
    onChange(() => (state.sex = els.select["spia-sex"].value as Sex), true)
  );
  els.select["spia-certain"].addEventListener("change", () =>
    onChange(() => (state.periodCertainYears = Number(els.select["spia-certain"].value)), true)
  );
}

function createPresetChipSetter(root: HTMLElement, onSelect: (id: string) => void) {
  const btns = root.querySelectorAll<HTMLButtonElement>("[data-spia-preset]");
  btns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.spiaPreset) onSelect(btn.dataset.spiaPreset);
    });
  });
  return (id: string | null): void => {
    btns.forEach((btn) => {
      const isActive = id !== null && btn.dataset.spiaPreset === id;
      btn.classList.toggle("lab-chip-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };
}

function bindJumpButtons(onJump: (target: string) => void): void {
  document.querySelectorAll<HTMLButtonElement>("[data-spia-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.spiaJump;
      if (id) onJump(id);
    });
  });
}

function formatAnnouncement(label: string, params: SpiaParams, ev: SpiaEvaluation): string {
  const paycheck = formatGuaranteedPaycheck(params, ev);
  return `${label} (${formatAccountName(params.accountType)}): suggested annuity slice ${formatShareKpiValue(ev)}, guaranteed paycheck ${paycheck.value}, after-tax value ${formatValuePerDollar(ev.pricing.afterTaxMwrBuyer)} per dollar.`;
}

interface ChartScrubState {
  scrubAge: number | null;
  scrubHealth: number | null;
  incomeGeom: IncomeChartRenderState | null;
  longevityGeom: LongevityChartRenderState | null;
  latestEval: SpiaEvaluation | null;
  cachedSweep: readonly HealthSweepPoint[] | undefined;
}

function bindSpiaChartScrubs(
  els: SpiaElements,
  state: SpiaParams,
  ctx: ChartScrubState,
  onApplyHealth: (health: number) => void
): { clearIncomePin: () => void; clearLongevityPin: () => void } {
  const incomeScrub = bindAxisScrub<number>(els.incomeSvg, {
    getGeometry: () => ctx.incomeGeom,
    fracToValue: (frac) => {
      const minA = ctx.incomeGeom?.minAge ?? state.purchaseAge;
      const maxA = ctx.incomeGeom?.maxAge ?? 100;
      return Math.round(minA + frac * (maxA - minA));
    },
    getCurrentValue: () => ctx.scrubAge ?? Math.min(100, state.planningAge),
    getScrubValue: () => ctx.scrubAge,
    stepValue: (key, cur, shift) => {
      const minA = ctx.incomeGeom?.minAge ?? state.purchaseAge;
      const maxA = ctx.incomeGeom?.maxAge ?? 100;
      const step = shift ? 5 : 1;
      if (key === "ArrowLeft" || key === "ArrowDown") return Math.max(minA, cur - step);
      if (key === "ArrowRight" || key === "ArrowUp") return Math.min(maxA, cur + step);
      if (key === "Home") return minA;
      if (key === "End") return maxA;
      return null;
    },
    isSameValue: (a, b) => a === b,
    onScrub: (age) => {
      ctx.scrubAge = age;
      const ev = ctx.latestEval ?? evaluateSpia(state);
      if (ctx.incomeGeom) updateIncomeChartFocus(ctx.incomeGeom, state, ctx.scrubAge);
      else ctx.incomeGeom = renderIncomeChart(els.incomeSvg, ev.trajectory, state, ctx.scrubAge);
      const pt =
        ctx.scrubAge !== null
          ? (ev.trajectory.find((item) => item.age === ctx.scrubAge) ?? null)
          : null;
      updateIncomeReadoutText(els, pt);
    },
  });

  const longevityScrub = bindAxisScrub<number>(els.longevitySvg, {
    getGeometry: () => ctx.longevityGeom,
    fracToValue: fracToHealthMultiplier,
    getCurrentValue: () => ctx.scrubHealth ?? state.healthMultiplier,
    getScrubValue: () => ctx.scrubHealth,
    stepValue: (key, cur, shift) => {
      const step = shift ? 0.1 : 0.04;
      const frac = healthToChartFrac(cur);
      if (key === "ArrowLeft" || key === "ArrowDown") return chartFracToHealth(frac - step);
      if (key === "ArrowRight" || key === "ArrowUp") return chartFracToHealth(frac + step);
      if (key === "Home") return MAX_HEALTH_MULT;
      if (key === "End") return MIN_HEALTH_MULT;
      return null;
    },
    isSameValue: (a, b) => Math.abs(healthToChartFrac(a) - healthToChartFrac(b)) < 0.03,
    keepOpenInside: els.applyScrubBtn,
    onApply: onApplyHealth,
    onScrub: (health) => {
      ctx.scrubHealth = health;
      const ev = ctx.latestEval ?? evaluateSpia(state);
      const pt = ctx.scrubHealth !== null ? evaluateHealthPoint(state, ctx.scrubHealth) : undefined;
      if (ctx.longevityGeom) {
        updateLongevityChartFocus(ctx.longevityGeom, state, ev, ctx.scrubHealth, pt);
      } else {
        ctx.longevityGeom = renderLongevityChart(
          els.longevitySvg,
          state,
          ev,
          ctx.scrubHealth,
          ctx.cachedSweep
        );
      }
      updateLongevityReadoutText(els, pt ?? null);
    },
  });

  return { clearIncomePin: incomeScrub.clearPin, clearLongevityPin: longevityScrub.clearPin };
}

function scrollToSimulator(root: HTMLElement): void {
  const sim = document.getElementById("spia-simulator") ?? root;
  sim.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
}

const JUMP_OVERRIDES: Record<string, { label: string; patch: Partial<SpiaParams> }> = {
  risk_neutral: { label: "Risk-neutral (100% stocks)", patch: { riskAversion: 0 } },
  taxable_demo: {
    label: "Taxable brokerage (40% embedded gain)",
    patch: { accountType: "taxable", embeddedGainShare: 0.4 },
  },
  roth_demo: { label: "Roth IRA", patch: { accountType: "roth_ira" } },
};

function initSpiaLab(): void {
  const root = document.getElementById("spia-lab");
  const presets = SPIA_RUNTIME_DATA.presets;
  const defaultPreset = presets.find((p) => p.id === DEFAULT_SPIA_PRESET_ID) ?? presets[0];
  const els = querySpiaElements();
  if (!root || !defaultPreset || !els) return;

  const hydrated = parseSpiaUrlState(window.location.search, presets, defaultPreset);
  let activePreset: SpiaRuntimePreset = hydrated.preset;
  let activePresetId: string | null = hydrated.activePresetId;
  const state: SpiaParams = hydrated.params;
  const chartCtx: ChartScrubState = {
    scrubAge: null,
    scrubHealth: null,
    incomeGeom: null,
    longevityGeom: null,
    latestEval: null,
    cachedSweep: undefined,
  };
  let clearIncomePin = (): void => {};
  let clearLongevityPin = (): void => {};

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
    reuseSweep = false,
    announceLabel?: string
  ): void => {
    const out = renderSpiaState(
      els,
      state,
      chartCtx.scrubAge,
      chartCtx.scrubHealth,
      reuseSweep ? chartCtx.cachedSweep : undefined,
      activePresetId
    );
    chartCtx.latestEval = out.ev;
    chartCtx.incomeGeom = out.incomeGeom;
    chartCtx.longevityGeom = out.longevityGeom;
    chartCtx.cachedSweep = out.longevityGeom.points;
    if (syncMode !== "none") syncUrlAndReset(syncMode === "immediate");
    if (shouldAnnounce) {
      const label = announceLabel ?? formatSpiaPresetName(activePreset.id, activePreset.short_name);
      announce(formatAnnouncement(label, state, out.ev));
    }
  };

  const resetScrubs = (): void => {
    chartCtx.scrubAge = null;
    chartCtx.scrubHealth = null;
    clearIncomePin();
    clearLongevityPin();
  };

  const loadPreset = (presetId: string, scrollToLab = false): void => {
    const override = JUMP_OVERRIDES[presetId];
    const target = override ? defaultPreset : presets.find((p) => p.id === presetId);
    if (!target) return;
    activePreset = target;
    activePresetId = override ? null : target.id;
    Object.assign(state, spiaPresetToParams(target), override ? override.patch : {});
    resetScrubs();
    setActivePresetChip(activePresetId);
    syncSpiaControls(els, state);
    render(true, "immediate", false, override?.label);
    if (scrollToLab) scrollToSimulator(root);
  };

  const setActivePresetChip = createPresetChipSetter(root, (id) => loadPreset(id, false));

  const applyHealthMultiplier = (health: number): void => {
    state.healthMultiplier = Math.max(MIN_HEALTH_MULT, Math.min(MAX_HEALTH_MULT, health));
    chartCtx.scrubHealth = null;
    activePresetId = null;
    clearLongevityPin();
    setActivePresetChip(null);
    syncSpiaControls(els, state);
    render(true, "immediate", true);
  };

  bindSpiaControls(els, state, (apply, sweepInvalidated) => {
    apply();
    resetScrubs();
    activePresetId = null;
    setActivePresetChip(null);
    render(true, "debounced", !sweepInvalidated);
  });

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
  els.applyScrubBtn?.addEventListener("click", () => {
    if (chartCtx.scrubHealth !== null) applyHealthMultiplier(chartCtx.scrubHealth);
  });
  bindJumpButtons((id) => loadPreset(id, true));

  const scrubs = bindSpiaChartScrubs(els, state, chartCtx, applyHealthMultiplier);
  clearIncomePin = scrubs.clearIncomePin;
  clearLongevityPin = scrubs.clearLongevityPin;

  window.addEventListener("pagehide", () => urlSync.flush());

  setActivePresetChip(hydrated.activePresetId);
  syncSpiaControls(els, state);
  render(false, "debounced", false);
  observeElementWidth(
    els.incomeSvg,
    () => measureSvgWidth(els.incomeSvg, 240, 680, 340),
    () => render(false, "none", true),
    2
  );
  initPayoffChart(SPIA_RUNTIME_DATA.payoff_curve);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initSpiaLab);
} else {
  initSpiaLab();
}
