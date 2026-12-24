import { bindCopyLinkButton, createDebouncedAnnouncer } from "./lib/a11y";
import { measureSvgWidth, observeElementWidth } from "./lib/svg";
import { createHistoryUrlSync } from "./lib/url-sync";
import { showWasmLoadError } from "./lib/wasm-status";
import {
  computeAllPanels,
  getStateTaxSchedules,
  initDecisionEngine,
} from "./retirement-lab/compute";
import {
  queryRetirementElements,
  type RetirementElements,
  renderRetirementLab,
  syncRetirementControls,
} from "./retirement-lab/dom";
import {
  bindMcChartScrub,
  formatMcAgeReadout,
  IDLE_MC_READOUT,
  type McFanGeometry,
  renderMcFanChart,
} from "./retirement-lab/mc-fan-chart";
import {
  clonePresetState,
  getDefaultRetirementPreset,
  isRetirementStateEqual,
  parseRetirementUrlState,
  RETIREMENT_PRESETS,
  serializeRetirementUrlState,
} from "./retirement-lab/presets";
import {
  bindRothChartScrub,
  formatRothYearReadout,
  IDLE_ROTH_READOUT,
  type RothChartGeometry,
  renderRothLadderChart,
} from "./retirement-lab/roth-chart";
import type {
  FilingStatus,
  RetirementLabComputation,
  RetirementLabState,
  ReturnModelMode,
  StateCode,
  WithdrawalStrategyMode,
} from "./retirement-lab/types";

function bindRetirementControls(
  els: RetirementElements,
  state: RetirementLabState,
  onMutate: (apply: () => void, opts?: { resync?: boolean; immediateUrl?: boolean }) => void
): void {
  const numInputs: ReadonlyArray<
    readonly [keyof RetirementElements["input"], (n: number) => void]
  > = [
    ["ret-income", (n) => (state.retirementIncome = n)],
    ["ret-tax-ss", (n) => (state.taxSsAnnual = n)],
    ["ret-trad", (n) => (state.traditionalBalance = n)],
    ["ret-taxable", (n) => (state.taxableBalance = n)],
    ["ret-roth", (n) => (state.rothBalance = n)],
    [
      "ret-roth-start",
      (n) => {
        state.rothStartAge = Math.round(n);
        if (state.rothEndAge < state.rothStartAge) state.rothEndAge = state.rothStartAge;
      },
    ],
    [
      "ret-roth-end",
      (n) => {
        state.rothEndAge = Math.round(n);
        if (state.rothStartAge > state.rothEndAge) state.rothStartAge = state.rothEndAge;
      },
    ],
    ["ret-ss-p1-pia", (n) => (state.primaryPiaMonthly = n)],
    ["ret-ss-p2-pia", (n) => (state.partnerPiaMonthly = n)],
    [
      "ret-mc-cur-age",
      (n) => {
        state.currentAge = Math.round(n);
        if (state.targetRetirementAge <= state.currentAge) {
          state.targetRetirementAge = Math.min(72, state.currentAge + 1);
        }
      },
    ],
    [
      "ret-mc-ret-age",
      (n) => {
        state.targetRetirementAge = Math.round(n);
        if (state.currentAge >= state.targetRetirementAge) {
          state.currentAge = Math.max(40, state.targetRetirementAge - 1);
        }
      },
    ],
    ["ret-mc-spend", (n) => (state.annualSpend = n)],
    ["ret-mc-eq", (n) => (state.equityPct = n)],
  ];

  for (const [id, assign] of numInputs) {
    const input = els.input[id];
    input.addEventListener("input", () => {
      const needsResync =
        id === "ret-roth-start" ||
        id === "ret-roth-end" ||
        id === "ret-mc-cur-age" ||
        id === "ret-mc-ret-age";
      onMutate(() => assign(Number(input.value)), { resync: needsResync });
    });
  }

  const checkInputs: ReadonlyArray<
    readonly [keyof RetirementElements["input"], (checked: boolean) => void]
  > = [
    ["ret-avoid-irmaa", (c) => (state.avoidIrmaaCliff = c)],
    ["ret-pay-taxable", (c) => (state.payTaxFromTaxable = c)],
    ["ret-mc-adopt", (c) => (state.adoptRothAndSs = c)],
  ];
  for (const [id, assign] of checkInputs) {
    els.input[id].addEventListener("change", () =>
      onMutate(() => assign(els.input[id].checked), { immediateUrl: true })
    );
  }

  const selects: ReadonlyArray<readonly [keyof RetirementElements["select"], (v: string) => void]> =
    [
      ["ret-state", (v) => (state.stateCode = v as StateCode)],
      ["ret-filing", (v) => (state.filingStatus = v as FilingStatus)],
      ["ret-bracket", (v) => (state.targetBracketRatePct = Number(v))],
      ["ret-ss-p1-age", (v) => (state.primaryClaimAge = Number(v))],
      ["ret-ss-p2-age", (v) => (state.partnerClaimAge = Number(v))],
      ["ret-ss-health", (v) => (state.healthMultiplier = Number(v))],
      [
        "ret-ss-bridge-mode",
        (v) => (state.bridgeFundingMode = v === "portfolio" ? "portfolio" : "treasury_ladder"),
      ],
      ["ret-mc-withdrawal", (v) => (state.withdrawalStrategy = v as WithdrawalStrategyMode)],
      ["ret-mc-model", (v) => (state.returnModel = v as ReturnModelMode)],
    ];
  for (const [id, assign] of selects) {
    els.select[id].addEventListener("change", () =>
      onMutate(() => assign(els.select[id].value), { immediateUrl: true })
    );
  }

  els.el["ret-ss-matrix"].addEventListener("click", (ev) => {
    const target =
      ev.target instanceof Element ? ev.target.closest<HTMLButtonElement>("button") : null;
    if (!target) return;
    const p1 = Number(target.dataset.ssPrimary);
    const p2 = Number(target.dataset.ssPartner);
    if (!Number.isFinite(p1) || !Number.isFinite(p2)) return;
    onMutate(
      () => {
        state.primaryClaimAge = p1;
        state.partnerClaimAge = p2;
      },
      { resync: true, immediateUrl: true }
    );
  });
}

async function initRetirementLab(): Promise<void> {
  const root = document.getElementById("retirement-lab");
  const els = queryRetirementElements();
  if (!root || !els) return;

  const defaultPreset = getDefaultRetirementPreset();
  const initialStateCodes = new Set(
    Array.from(els.select["ret-state"].options, (opt) => opt.value.toUpperCase())
  );
  const hydrated = parseRetirementUrlState(window.location.search, initialStateCodes);
  const state: RetirementLabState = hydrated.state;
  let activePresetId: string | null = hydrated.activePresetId;
  let engineReady = false;
  let latestComp: RetirementLabComputation | null = null;
  let rothGeom: RothChartGeometry | null = null;
  let mcGeom: McFanGeometry | null = null;
  const scrub: { rothAge: number | null; mcAge: number | null } = { rothAge: null, mcAge: null };

  const announce = createDebouncedAnnouncer(els.liveStatus, 350);
  const urlSync = createHistoryUrlSync({ delayMs: 150 });
  const presetBtns = root.querySelectorAll<HTMLButtonElement>("[data-ret-preset]");

  const setActivePreset = (id: string | null): void => {
    activePresetId = id;
    for (const btn of presetBtns) {
      const active = id !== null && btn.dataset.retPreset === id;
      btn.classList.toggle("lab-chip-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
  };

  const buildCurrentUrl = (): string =>
    `${window.location.pathname}${serializeRetirementUrlState(state, activePresetId)}${window.location.hash}`;

  const syncUrlAndReset = (immediate = false): void => {
    const nextUrl = buildCurrentUrl();
    if (immediate) urlSync.flush(nextUrl);
    else urlSync.schedule(nextUrl);
    els.resetBtn?.classList.toggle("hidden", isRetirementStateEqual(state, defaultPreset.state));
  };

  let rafPending = false;
  const renderNow = (shouldAnnounce = false, immediateUrl = false): void => {
    if (!engineReady) return;
    latestComp = computeAllPanels(state);
    const out = renderRetirementLab(els, state, latestComp, scrub);
    rothGeom = out.rothGeom;
    mcGeom = out.mcGeom;
    syncUrlAndReset(immediateUrl);
    if (shouldAnnounce) announce(out.summary);
  };

  const scheduleRender = (shouldAnnounce: boolean, immediateUrl: boolean): void => {
    if (!engineReady) return;
    if (immediateUrl) {
      renderNow(shouldAnnounce, true);
      return;
    }
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      renderNow(shouldAnnounce, false);
    });
  };

  // Sync controls and attach all listeners synchronously before WASM loads so
  // early user interactions are preserved cleanly once the engine initializes.
  setActivePreset(activePresetId);
  syncRetirementControls(els, state);

  bindRetirementControls(els, state, (apply, opts) => {
    apply();
    scrub.rothAge = null;
    scrub.mcAge = null;
    setActivePreset(null);
    if (opts?.resync) syncRetirementControls(els, state);
    scheduleRender(true, Boolean(opts?.immediateUrl));
  });

  for (const btn of presetBtns) {
    btn.addEventListener("click", () => {
      const target = RETIREMENT_PRESETS.find((p) => p.id === btn.dataset.retPreset);
      if (!target) return;
      Object.assign(state, clonePresetState(target));
      scrub.rothAge = null;
      scrub.mcAge = null;
      setActivePreset(target.id);
      syncRetirementControls(els, state);
      renderNow(true, true);
    });
  }

  els.resetBtn?.addEventListener("click", () => {
    Object.assign(state, clonePresetState(defaultPreset));
    scrub.rothAge = null;
    scrub.mcAge = null;
    setActivePreset(defaultPreset.id);
    syncRetirementControls(els, state);
    renderNow(true, true);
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

  bindRothChartScrub(
    els.rothSvg,
    () => rothGeom,
    (age) => {
      if (!latestComp) return;
      scrub.rothAge = age;
      rothGeom = renderRothLadderChart(els.rothSvg, latestComp.roth, age);
      els.el["ret-roth-readout"].textContent =
        age !== null ? formatRothYearReadout(latestComp.roth, age) : IDLE_ROTH_READOUT;
    }
  );

  bindMcChartScrub(
    els.mcSvg,
    () => mcGeom,
    (age) => {
      if (!latestComp) return;
      scrub.mcAge = age;
      mcGeom = renderMcFanChart(els.mcSvg, latestComp.mc, state.targetRetirementAge, age);
      els.el["ret-mc-readout"].textContent =
        age !== null ? formatMcAgeReadout(latestComp.mc, age) : IDLE_MC_READOUT;
    }
  );

  const rerenderChartsOnly = (): void => {
    if (!latestComp) return;
    const out = renderRetirementLab(els, state, latestComp, scrub);
    rothGeom = out.rothGeom;
    mcGeom = out.mcGeom;
  };
  observeElementWidth(
    els.mcSvg,
    () => measureSvgWidth(els.mcSvg, 260, 700, 360),
    rerenderChartsOnly,
    8
  );

  window.addEventListener("pagehide", () => urlSync.flush());

  try {
    await initDecisionEngine();
    // Ensure state selector always reflects all 51 WASM jurisdictions
    const validCodes = new Set(getStateTaxSchedules().map((s) => s.code));
    if (!validCodes.has(state.stateCode)) state.stateCode = defaultPreset.state.stateCode;
    engineReady = true;
    renderNow(false, false);
  } catch (err: unknown) {
    console.error("Failed to initialize Retirement & Tax Strategy Lab:", err);
    showWasmLoadError(root, "retirement strategy lab");
  }
}

function bootRetirementLab(): void {
  void initRetirementLab();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootRetirementLab, { once: true });
} else {
  bootRetirementLab();
}
