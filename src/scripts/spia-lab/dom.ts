import { queryByIds } from "../lib/svg";
import {
  buildSpiaVerdictCopy,
  formatBequestLabel,
  formatCompactDollars,
  formatDollars,
  formatGainNote,
  formatHealthSummary,
  formatIncomeReadout,
  formatLongevityReadout,
  formatMwrNote,
  formatSafetyLabel,
  formatShareBreakdown,
  formatSignedPct,
  formatStrategySubline,
  formatValuePerDollar,
  IDLE_INCOME_READOUT,
  IDLE_LONGEVITY_READOUT,
  LONGEVITY_SLIDER_SUM,
} from "./copy";
import { type IncomeChartRenderState, renderIncomeChart } from "./income-chart";
import { type LongevityChartRenderState, renderLongevityChart } from "./longevity-chart";
import { evaluateHealthPoint, evaluateSpia } from "./math";
import type {
  HealthSweepPoint,
  SpiaEvaluation,
  SpiaParams,
  StrategyId,
  TrajectoryPoint,
} from "./types";

const HTML_IDS = [
  "spia-verdict-headline",
  "spia-verdict-summary",
  "spia-out-share",
  "spia-out-share-note",
  "spia-out-mwr",
  "spia-out-mwr-note",
  "spia-out-gain",
  "spia-out-gain-note",
  "spia-health-val",
  "spia-ss-val",
  "spia-bequest-val",
  "spia-ltc-val",
  "spia-age-val",
  "spia-wealth-val",
  "spia-real-rate-val",
  "spia-inflation-val",
  "spia-load-val",
  "spia-gamma-val",
  "spia-plan-age-val",
  "spia-card-6040",
  "spia-card-tips",
  "spia-card-partial",
  "spia-card-full",
  "spia-label-tips",
  "spia-label-partial",
  "spia-val-6040",
  "spia-val-tips",
  "spia-val-partial",
  "spia-val-full",
  "spia-sub-6040",
  "spia-sub-tips",
  "spia-sub-partial",
  "spia-sub-full",
  "spia-income-readout",
  "spia-longevity-readout",
] as const;

export const RANGE_INPUT_IDS = [
  "spia-health",
  "spia-ss",
  "spia-bequest",
  "spia-ltc",
  "spia-age",
  "spia-wealth",
  "spia-real-rate",
  "spia-inflation",
  "spia-load",
  "spia-gamma",
  "spia-plan-age",
] as const;

const SELECT_IDS = ["spia-cola", "spia-sex", "spia-certain"] as const;

export interface SpiaElements {
  el: Record<(typeof HTML_IDS)[number], HTMLElement>;
  range: Record<(typeof RANGE_INPUT_IDS)[number], HTMLInputElement>;
  select: Record<(typeof SELECT_IDS)[number], HTMLSelectElement>;
  incomeSvg: SVGSVGElement;
  longevitySvg: SVGSVGElement;
  liveStatus: HTMLElement | null;
  resetBtn: HTMLButtonElement | null;
  copyBtn: HTMLButtonElement | null;
  applyScrubBtn: HTMLButtonElement | null;
}

export function querySpiaElements(): SpiaElements | null {
  const el = queryByIds(HTML_IDS, HTMLElement);
  const range = queryByIds(RANGE_INPUT_IDS, HTMLInputElement);
  const select = queryByIds(SELECT_IDS, HTMLSelectElement);
  const incomeSvg = document.getElementById("spia-income-svg");
  const longevitySvg = document.getElementById("spia-longevity-svg");
  if (
    !el ||
    !range ||
    !select ||
    !(incomeSvg instanceof SVGSVGElement) ||
    !(longevitySvg instanceof SVGSVGElement)
  ) {
    return null;
  }
  const liveStatus = document.getElementById("spia-live-status");
  const resetBtn = document.getElementById("spia-reset-btn");
  const copyBtn = document.getElementById("spia-copy-link");
  const applyScrubBtn = document.getElementById("spia-apply-scrub");
  return {
    el,
    range,
    select,
    incomeSvg,
    longevitySvg,
    liveStatus: liveStatus instanceof HTMLElement ? liveStatus : null,
    resetBtn: resetBtn instanceof HTMLButtonElement ? resetBtn : null,
    copyBtn: copyBtn instanceof HTMLButtonElement ? copyBtn : null,
    applyScrubBtn: applyScrubBtn instanceof HTMLButtonElement ? applyScrubBtn : null,
  };
}

export function syncSpiaControls(els: SpiaElements, state: SpiaParams): void {
  els.range["spia-health"].value = (LONGEVITY_SLIDER_SUM - state.healthMultiplier).toFixed(2);
  els.range["spia-ss"].value = String(Math.round(state.ssAnnualReal));
  els.range["spia-bequest"].value = state.bequestStrength.toFixed(1);
  els.range["spia-ltc"].value = String(Math.round(state.liquidityShockShare * 100));
  els.range["spia-age"].value = String(state.purchaseAge);
  els.range["spia-wealth"].value = String(Math.round(state.wealth / 1_000));
  els.range["spia-real-rate"].value = (state.realRate * 100).toFixed(2);
  els.range["spia-inflation"].value = (state.inflationRate * 100).toFixed(2);
  els.range["spia-load"].value = (state.insurerLoad * 100).toFixed(1);
  els.range["spia-gamma"].value = state.riskAversion.toFixed(1);
  els.range["spia-plan-age"].value = String(state.planningAge);
  els.select["spia-cola"].value = state.colaMode;
  els.select["spia-sex"].value = state.sex;
  els.select["spia-certain"].value = String(state.periodCertainYears);
}

function syncSliderAriaValues(els: SpiaElements, state: SpiaParams, healthText: string): void {
  const entries: ReadonlyArray<readonly [(typeof RANGE_INPUT_IDS)[number], string]> = [
    ["spia-health", healthText],
    ["spia-ss", `${formatDollars(state.ssAnnualReal)} per year`],
    ["spia-bequest", formatBequestLabel(state.bequestStrength)],
    [
      "spia-ltc",
      `${Math.round(state.liquidityShockShare * 100)}% (${formatCompactDollars(state.liquidityShockShare * state.wealth)})`,
    ],
    ["spia-age", `Age ${state.purchaseAge}`],
    ["spia-wealth", formatCompactDollars(state.wealth)],
    ["spia-real-rate", `${(state.realRate * 100).toFixed(2)}%`],
    ["spia-inflation", `${(state.inflationRate * 100).toFixed(2)}%`],
    ["spia-load", `${(state.insurerLoad * 100).toFixed(1)}%`],
    ["spia-gamma", formatSafetyLabel(state.riskAversion)],
    ["spia-plan-age", `Age ${state.planningAge}`],
  ];
  for (const [id, text] of entries) els.range[id].setAttribute("aria-valuetext", text);
}

export function updateIncomeReadoutText(els: SpiaElements, pt: TrajectoryPoint | null): void {
  els.el["spia-income-readout"].textContent = pt ? formatIncomeReadout(pt) : IDLE_INCOME_READOUT;
}

export function updateLongevityReadoutText(els: SpiaElements, pt: HealthSweepPoint | null): void {
  els.el["spia-longevity-readout"].textContent = pt
    ? formatLongevityReadout(pt)
    : IDLE_LONGEVITY_READOUT;
  if (els.applyScrubBtn) {
    els.applyScrubBtn.classList.toggle("hidden", pt === null);
    if (pt !== null) {
      els.applyScrubBtn.textContent = `Use lifespan ${pt.expectedAge.toFixed(0)}`;
    }
  }
}

function renderStrategyCards(els: SpiaElements, ev: SpiaEvaluation, purchaseAge: number): void {
  const byId = new Map(ev.strategies.map((row) => [row.strategyId, row]));
  let winnerId: StrategyId = "optimal_partial_spia";
  let bestAew = Number.NEGATIVE_INFINITY;
  for (const row of ev.strategies) {
    if (row.aew > bestAew) {
      bestAew = row.aew;
      winnerId = row.strategyId;
    }
  }

  const cardMap: ReadonlyArray<
    readonly [
      StrategyId,
      "spia-card-6040" | "spia-card-tips" | "spia-card-partial" | "spia-card-full",
      "spia-val-6040" | "spia-val-tips" | "spia-val-partial" | "spia-val-full",
      "spia-sub-6040" | "spia-sub-tips" | "spia-sub-partial" | "spia-sub-full",
    ]
  > = [
    ["self_insure_60_40", "spia-card-6040", "spia-val-6040", "spia-sub-6040"],
    ["tips_ladder", "spia-card-tips", "spia-val-tips", "spia-sub-tips"],
    ["optimal_partial_spia", "spia-card-partial", "spia-val-partial", "spia-sub-partial"],
    ["full_spia", "spia-card-full", "spia-val-full", "spia-sub-full"],
  ];

  for (const [id, cardId, valId, subId] of cardMap) {
    const row = byId.get(id);
    if (!row) continue;
    els.el[cardId].classList.toggle("lab-option-winner", id === winnerId);
    els.el[valId].textContent = formatSignedPct(row.aew - 1);
    els.el[subId].textContent = formatStrategySubline(row, purchaseAge);
    if (id === "tips_ladder") els.el["spia-label-tips"].textContent = row.label;
    if (id === "optimal_partial_spia") els.el["spia-label-partial"].textContent = row.label;
  }
}

export function renderSpiaState(
  els: SpiaElements,
  state: SpiaParams,
  scrubAge: number | null,
  scrubHealth: number | null,
  cachedSweep?: readonly HealthSweepPoint[],
  activePresetId: string | null = null
): {
  ev: SpiaEvaluation;
  incomeGeom: IncomeChartRenderState;
  longevityGeom: LongevityChartRenderState;
} {
  const ev = evaluateSpia(state);
  const healthText = formatHealthSummary(
    state.purchaseAge,
    ev.pricing.lifeExpectancyBuyer,
    ev.pricing.lifeExpectancyGeneralPop,
    state.healthMultiplier
  );

  els.el["spia-health-val"].textContent = healthText;
  els.el["spia-ss-val"].textContent = `${formatDollars(state.ssAnnualReal)}/yr`;
  els.el["spia-bequest-val"].textContent = formatBequestLabel(state.bequestStrength);
  els.el["spia-ltc-val"].textContent =
    `${Math.round(state.liquidityShockShare * 100)}% (${formatCompactDollars(state.liquidityShockShare * state.wealth)})`;
  els.el["spia-age-val"].textContent = `Age ${state.purchaseAge}`;
  els.el["spia-wealth-val"].textContent = formatCompactDollars(state.wealth);
  els.el["spia-real-rate-val"].textContent = `${(state.realRate * 100).toFixed(2)}%`;
  els.el["spia-inflation-val"].textContent = `${(state.inflationRate * 100).toFixed(2)}%`;
  els.el["spia-load-val"].textContent = `${(state.insurerLoad * 100).toFixed(1)}%`;
  els.el["spia-gamma-val"].textContent = formatSafetyLabel(state.riskAversion);
  els.el["spia-plan-age-val"].textContent = `Age ${state.planningAge}`;
  syncSliderAriaValues(els, state, healthText);

  const verdict = buildSpiaVerdictCopy(state, ev, activePresetId);
  els.el["spia-verdict-headline"].textContent = verdict.headline;
  els.el["spia-verdict-summary"].textContent = verdict.summary;

  els.el["spia-out-share"].textContent = `${Math.round(ev.optimal.optimalAnnuityShare * 100)}%`;
  els.el["spia-out-share-note"].textContent = formatShareBreakdown(state, ev);

  els.el["spia-out-mwr"].textContent = formatValuePerDollar(ev.pricing.mwrBuyer);
  els.el["spia-out-mwr"].classList.toggle("text-sage", ev.pricing.mwrBuyer >= 0.9);
  els.el["spia-out-mwr"].classList.toggle("text-amber", ev.pricing.mwrBuyer < 0.9);
  els.el["spia-out-mwr-note"].textContent = formatMwrNote(ev);

  const gainFrac = ev.optimal.aewOptimal - 1;
  els.el["spia-out-gain"].textContent = formatSignedPct(gainFrac);
  els.el["spia-out-gain"].classList.toggle("text-sage", gainFrac >= 0.02);
  els.el["spia-out-gain"].classList.toggle("text-amber", gainFrac < 0.02);
  els.el["spia-out-gain-note"].textContent = formatGainNote(ev);

  renderStrategyCards(els, ev, state.purchaseAge);

  const incomeGeom = renderIncomeChart(els.incomeSvg, ev.trajectory, state, scrubAge);
  const agePt =
    scrubAge !== null ? (ev.trajectory.find((pt) => pt.age === scrubAge) ?? null) : null;
  updateIncomeReadoutText(els, agePt);

  const longevityGeom = renderLongevityChart(els.longevitySvg, state, ev, scrubHealth, cachedSweep);
  const healthPt = scrubHealth !== null ? evaluateHealthPoint(state, scrubHealth) : null;
  updateLongevityReadoutText(els, healthPt);

  return { ev, incomeGeom, longevityGeom };
}
