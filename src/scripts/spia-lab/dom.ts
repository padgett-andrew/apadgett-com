import { queryByIds } from "../lib/svg";
import {
  findWinnerStrategyId,
  formatBequestLabel,
  formatBridgeCallout,
  formatCompactDollars,
  formatDollars,
  formatGainNote,
  formatHealthSummary,
  formatIncomeReadout,
  formatLongevityReadout,
  formatMwrNote,
  formatSafetyLabel,
  formatShareBreakdown,
  formatShareKpiLabel,
  formatSignedPct,
  formatSpendingSummary,
  formatStrategySubline,
  formatValuePerDollar,
  IDLE_INCOME_READOUT,
  IDLE_LONGEVITY_READOUT,
} from "./copy";
import { type IncomeChartRenderState, renderIncomeChart } from "./income-chart";
import { type LongevityChartRenderState, renderLongevityChart } from "./longevity-chart";
import { evaluateHealthPoint, evaluateSpia } from "./math";
import { healthToSliderPos, wealthToSliderIndex } from "./scales";
import type { HealthSweepPoint, SpiaEvaluation, SpiaParams, TrajectoryPoint } from "./types";
import { buildSpiaVerdictCopy } from "./verdict";

const HTML_IDS = [
  "spia-verdict-headline",
  "spia-verdict-summary",
  "spia-out-share-label",
  "spia-out-share",
  "spia-out-share-note",
  "spia-out-mwr",
  "spia-out-mwr-note",
  "spia-out-gain",
  "spia-out-gain-note",
  "spia-bridge-callout",
  "spia-bridge-heading",
  "spia-bridge-tips-val",
  "spia-bridge-tips-note",
  "spia-bridge-certain-val",
  "spia-bridge-certain-note",
  "spia-bridge-temp-val",
  "spia-bridge-temp-note",
  "spia-age-val",
  "spia-wealth-val",
  "spia-spending-val",
  "spia-health-val",
  "spia-ss-val",
  "spia-bequest-val",
  "spia-ltc-prob-val",
  "spia-gamma-val",
  "spia-ltc-cost-val",
  "spia-real-rate-val",
  "spia-inflation-val",
  "spia-load-val",
  "spia-plan-age-val",
  "spia-card-eq",
  "spia-card-6040",
  "spia-card-mid",
  "spia-card-partial",
  "spia-card-full",
  "spia-label-mid",
  "spia-label-partial",
  "spia-val-eq",
  "spia-val-6040",
  "spia-val-mid",
  "spia-val-partial",
  "spia-val-full",
  "spia-sub-eq",
  "spia-sub-6040",
  "spia-sub-mid",
  "spia-sub-partial",
  "spia-sub-full",
  "spia-legend-comp-label",
  "spia-income-readout",
  "spia-longevity-readout",
] as const;

export const RANGE_INPUT_IDS = [
  "spia-age",
  "spia-wealth",
  "spia-spending",
  "spia-health",
  "spia-ss",
  "spia-bequest",
  "spia-ltc-prob",
  "spia-gamma",
  "spia-ltc-cost",
  "spia-real-rate",
  "spia-inflation",
  "spia-load",
  "spia-plan-age",
] as const;

const SELECT_IDS = ["spia-ss-age", "spia-cola", "spia-sex", "spia-certain"] as const;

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
  els.range["spia-age"].value = String(state.purchaseAge);
  els.range["spia-wealth"].value = String(wealthToSliderIndex(state.wealth));
  els.range["spia-spending"].value = String(Math.round(state.targetAnnualSpending / 1_000));
  els.range["spia-health"].value = String(healthToSliderPos(state.healthMultiplier));
  els.range["spia-ss"].value = String(Math.round(state.ssAnnualReal));
  els.range["spia-bequest"].value = state.bequestStrength.toFixed(1);
  els.range["spia-ltc-prob"].value = String(Math.round(state.ltcShockProb * 100));
  els.range["spia-gamma"].value = state.riskAversion.toFixed(1);
  els.range["spia-ltc-cost"].value = String(Math.round(state.ltcShockCost / 1_000));
  els.range["spia-real-rate"].value = (state.realRate * 100).toFixed(2);
  els.range["spia-inflation"].value = (state.inflationRate * 100).toFixed(2);
  els.range["spia-load"].value = (state.insurerLoad * 100).toFixed(1);
  els.range["spia-plan-age"].value = String(state.planningAge);
  els.select["spia-ss-age"].value = String(state.ssStartAge);
  els.select["spia-cola"].value = state.colaMode;
  els.select["spia-sex"].value = state.sex;
  els.select["spia-certain"].value = String(state.periodCertainYears);
}

function syncSliderAriaValues(
  els: SpiaElements,
  state: SpiaParams,
  healthText: string,
  spendingText: string
): void {
  const entries: ReadonlyArray<readonly [(typeof RANGE_INPUT_IDS)[number], string]> = [
    ["spia-age", `Age ${state.purchaseAge}`],
    ["spia-wealth", formatCompactDollars(state.wealth)],
    ["spia-spending", spendingText],
    ["spia-health", healthText],
    ["spia-ss", `${formatDollars(state.ssAnnualReal)} per year`],
    ["spia-bequest", formatBequestLabel(state.bequestStrength)],
    ["spia-ltc-prob", `${Math.round(state.ltcShockProb * 100)}% chance`],
    ["spia-gamma", formatSafetyLabel(state.riskAversion)],
    ["spia-ltc-cost", formatCompactDollars(state.ltcShockCost)],
    ["spia-real-rate", `${(state.realRate * 100).toFixed(2)}%`],
    ["spia-inflation", `${(state.inflationRate * 100).toFixed(2)}%`],
    ["spia-load", `${(state.insurerLoad * 100).toFixed(1)}%`],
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
  const winnerId = findWinnerStrategyId(ev.strategies);
  const midRow = byId.get("pre_ss_bridge") ?? byId.get("tips_ladder");

  const slots = [
    {
      row: byId.get("equities_100"),
      card: "spia-card-eq",
      val: "spia-val-eq",
      sub: "spia-sub-eq",
    },
    {
      row: byId.get("self_insure_60_40"),
      card: "spia-card-6040",
      val: "spia-val-6040",
      sub: "spia-sub-6040",
    },
    {
      row: midRow,
      card: "spia-card-mid",
      val: "spia-val-mid",
      sub: "spia-sub-mid",
      label: "spia-label-mid" as const,
    },
    {
      row: byId.get("optimal_partial_spia"),
      card: "spia-card-partial",
      val: "spia-val-partial",
      sub: "spia-sub-partial",
      label: "spia-label-partial" as const,
    },
    {
      row: byId.get("full_spia"),
      card: "spia-card-full",
      val: "spia-val-full",
      sub: "spia-sub-full",
    },
  ] as const;

  for (const slot of slots) {
    const row = slot.row;
    if (!row) continue;
    els.el[slot.card].classList.toggle("lab-option-winner", row.strategyId === winnerId);
    els.el[slot.val].textContent = formatSignedPct(row.aew - 1);
    els.el[slot.sub].textContent = formatStrategySubline(row, purchaseAge);
    if ("label" in slot) els.el[slot.label].textContent = row.label;
  }
}

function renderBridgeCallout(els: SpiaElements, ev: SpiaEvaluation, wealth: number): void {
  const br = ev.earlyBridge;
  els.el["spia-bridge-callout"].classList.toggle("hidden", br === null);
  if (!br) return;
  const copy = formatBridgeCallout(br, wealth);
  els.el["spia-bridge-heading"].textContent = copy.heading;
  els.el["spia-bridge-tips-val"].textContent = copy.tipsValue;
  els.el["spia-bridge-tips-note"].textContent = copy.tipsNote;
  els.el["spia-bridge-certain-val"].textContent = copy.certainValue;
  els.el["spia-bridge-certain-note"].textContent = copy.certainNote;
  els.el["spia-bridge-temp-val"].textContent = copy.tempValue;
  els.el["spia-bridge-temp-note"].textContent = copy.tempNote;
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
  const spendingText = formatSpendingSummary(state.targetAnnualSpending, state.wealth);

  els.el["spia-age-val"].textContent = `Age ${state.purchaseAge}`;
  els.el["spia-wealth-val"].textContent = formatCompactDollars(state.wealth);
  els.el["spia-spending-val"].textContent = spendingText;
  els.el["spia-health-val"].textContent = healthText;
  els.el["spia-ss-val"].textContent = `${formatDollars(state.ssAnnualReal)}/yr`;
  els.el["spia-bequest-val"].textContent = formatBequestLabel(state.bequestStrength);
  els.el["spia-ltc-prob-val"].textContent = `${Math.round(state.ltcShockProb * 100)}%`;
  els.el["spia-gamma-val"].textContent = formatSafetyLabel(state.riskAversion);
  els.el["spia-ltc-cost-val"].textContent = formatCompactDollars(state.ltcShockCost);
  els.el["spia-real-rate-val"].textContent = `${(state.realRate * 100).toFixed(2)}%`;
  els.el["spia-inflation-val"].textContent = `${(state.inflationRate * 100).toFixed(2)}%`;
  els.el["spia-load-val"].textContent = `${(state.insurerLoad * 100).toFixed(1)}%`;
  els.el["spia-plan-age-val"].textContent = `Age ${state.planningAge}`;
  syncSliderAriaValues(els, state, healthText, spendingText);

  const verdict = buildSpiaVerdictCopy(state, ev, activePresetId);
  els.el["spia-verdict-headline"].textContent = verdict.headline;
  els.el["spia-verdict-summary"].textContent = verdict.summary;

  els.el["spia-out-share-label"].textContent = formatShareKpiLabel(ev);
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

  renderBridgeCallout(els, ev, state.wealth);
  renderStrategyCards(els, ev, state.purchaseAge);

  els.el["spia-legend-comp-label"].textContent =
    ev.earlyBridge !== null ? "Bridge + stocks" : "Bond ladder";

  const incomeGeom = renderIncomeChart(els.incomeSvg, ev.trajectory, state, scrubAge);
  const agePt =
    scrubAge !== null ? (ev.trajectory.find((pt) => pt.age === scrubAge) ?? null) : null;
  updateIncomeReadoutText(els, agePt);

  const longevityGeom = renderLongevityChart(els.longevitySvg, state, ev, scrubHealth, cachedSweep);
  const healthPt = scrubHealth !== null ? evaluateHealthPoint(state, scrubHealth) : null;
  updateLongevityReadoutText(els, healthPt);

  return { ev, incomeGeom, longevityGeom };
}
