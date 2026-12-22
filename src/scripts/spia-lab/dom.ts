import { queryByIds } from "../lib/svg";
import { computeAllocationSegments, renderAllocationBar } from "./allocation-bar";
import {
  formatAccountHelper,
  formatAfterTaxMwrNote,
  formatBequestLabel,
  formatBridgeCallout,
  formatCompactDollars,
  formatDollars,
  formatGuaranteedPaycheck,
  formatHealthSummary,
  formatIncomeReadout,
  formatLongevityReadout,
  formatSafetyLabel,
  formatShareBreakdown,
  formatShareKpiValue,
  formatSignedPct,
  formatSpendingSummary,
  formatStrategySubline,
  formatValuePerDollar,
  IDLE_INCOME_READOUT,
  IDLE_LONGEVITY_READOUT,
  isAnnuityRecommended,
  resolveDisplayedStrategies,
} from "./copy";
import { type IncomeChartRenderState, renderIncomeChart } from "./income-chart";
import { type LongevityChartRenderState, renderLongevityChart } from "./longevity-chart";
import { evaluateHealthPoint, evaluateSpia } from "./math";
import { healthToSliderPos, wealthToSliderIndex } from "./scales";
import type {
  AccountType,
  HealthSweepPoint,
  SpiaEvaluation,
  SpiaParams,
  TrajectoryPoint,
} from "./types";
import { buildSpiaVerdictCopy } from "./verdict";

const HTML_IDS = [
  "spia-verdict-headline",
  "spia-verdict-summary",
  "spia-alloc-legend",
  "spia-out-share",
  "spia-out-share-note",
  "spia-out-paycheck",
  "spia-out-paycheck-note",
  "spia-out-mwr",
  "spia-out-mwr-note",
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
  "spia-account-helper",
  "spia-health-val",
  "spia-ss-val",
  "spia-bequest-val",
  "spia-ltc-prob-val",
  "spia-gamma-val",
  "spia-ltc-cost-val",
  "spia-tax-rate-val",
  "spia-embedded-gain-val",
  "spia-embedded-gain-note",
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
  "spia-tax-rate",
  "spia-embedded-gain",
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
  accountBtns: readonly HTMLButtonElement[];
  allocSvg: SVGSVGElement;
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
  const allocSvg = document.getElementById("spia-alloc-svg");
  const incomeSvg = document.getElementById("spia-income-svg");
  const longevitySvg = document.getElementById("spia-longevity-svg");
  if (
    !el ||
    !range ||
    !select ||
    !(allocSvg instanceof SVGSVGElement) ||
    !(incomeSvg instanceof SVGSVGElement) ||
    !(longevitySvg instanceof SVGSVGElement)
  ) {
    return null;
  }
  const accountBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-spia-account]")
  );
  const liveStatus = document.getElementById("spia-live-status");
  const resetBtn = document.getElementById("spia-reset-btn");
  const copyBtn = document.getElementById("spia-copy-link");
  const applyScrubBtn = document.getElementById("spia-apply-scrub");
  return {
    el,
    range,
    select,
    accountBtns,
    allocSvg,
    incomeSvg,
    longevitySvg,
    liveStatus: liveStatus instanceof HTMLElement ? liveStatus : null,
    resetBtn: resetBtn instanceof HTMLButtonElement ? resetBtn : null,
    copyBtn: copyBtn instanceof HTMLButtonElement ? copyBtn : null,
    applyScrubBtn: applyScrubBtn instanceof HTMLButtonElement ? applyScrubBtn : null,
  };
}

function syncAccountButtons(els: SpiaElements, accountType: AccountType): void {
  for (const btn of els.accountBtns) {
    const active = btn.dataset.spiaAccount === accountType;
    btn.classList.toggle("lab-chip-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  }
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
  els.range["spia-tax-rate"].value = String(Math.round(state.marginalTaxRate * 100));
  els.range["spia-embedded-gain"].value = String(Math.round(state.embeddedGainShare * 100));
  els.range["spia-real-rate"].value = (state.realRate * 100).toFixed(2);
  els.range["spia-inflation"].value = (state.inflationRate * 100).toFixed(2);
  els.range["spia-load"].value = (state.insurerLoad * 100).toFixed(1);
  els.range["spia-plan-age"].value = String(state.planningAge);
  els.select["spia-ss-age"].value = String(state.ssStartAge);
  els.select["spia-cola"].value = state.colaMode;
  els.select["spia-sex"].value = state.sex;
  els.select["spia-certain"].value = String(state.periodCertainYears);
  syncAccountButtons(els, state.accountType);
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
    ["spia-tax-rate", `${Math.round(state.marginalTaxRate * 100)}% bracket`],
    ["spia-embedded-gain", `${Math.round(state.embeddedGainShare * 100)}% embedded gain`],
    ["spia-real-rate", `${(state.realRate * 100).toFixed(2)}%`],
    ["spia-inflation", `${(state.inflationRate * 100).toFixed(2)}%`],
    ["spia-load", `${(state.insurerLoad * 100).toFixed(1)}%`],
    ["spia-plan-age", `Age ${state.planningAge}`],
  ];
  for (const [id, text] of entries) els.range[id].setAttribute("aria-valuetext", text);
}

export function updateIncomeReadoutText(
  els: SpiaElements,
  pt: TrajectoryPoint | null,
  useBaseNoAnnuity = false
): void {
  els.el["spia-income-readout"].textContent = pt
    ? formatIncomeReadout(pt, useBaseNoAnnuity)
    : IDLE_INCOME_READOUT;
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
  const { strategies, winnerId } = resolveDisplayedStrategies(ev);
  const byId = new Map(strategies.map((row) => [row.strategyId, row]));
  const midRow = byId.get("pre_ss_bridge") ?? byId.get("tips_ladder");
  const slots = [
    { row: byId.get("equities_100"), card: "spia-card-eq", val: "spia-val-eq", sub: "spia-sub-eq" },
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
  const isTaxable = state.accountType === "taxable";

  els.el["spia-age-val"].textContent = `Age ${state.purchaseAge}`;
  els.el["spia-wealth-val"].textContent = formatCompactDollars(state.wealth);
  els.el["spia-spending-val"].textContent = spendingText;
  els.el["spia-account-helper"].textContent = formatAccountHelper(state, ev);
  els.el["spia-health-val"].textContent = healthText;
  els.el["spia-ss-val"].textContent = `${formatDollars(state.ssAnnualReal)}/yr`;
  els.el["spia-bequest-val"].textContent = formatBequestLabel(state.bequestStrength);
  els.el["spia-ltc-prob-val"].textContent = `${Math.round(state.ltcShockProb * 100)}%`;
  els.el["spia-gamma-val"].textContent = formatSafetyLabel(state.riskAversion);
  els.el["spia-ltc-cost-val"].textContent = formatCompactDollars(state.ltcShockCost);
  els.el["spia-tax-rate-val"].textContent = `${Math.round(state.marginalTaxRate * 100)}%`;
  els.el["spia-embedded-gain-val"].textContent = isTaxable
    ? `${Math.round(state.embeddedGainShare * 100)}%`
    : "N/A";
  els.range["spia-embedded-gain"].disabled = !isTaxable;
  els.el["spia-embedded-gain-note"].textContent = isTaxable
    ? `Triggers ${(ev.pricing.upfrontTaxRate * 100).toFixed(1)}% upfront capital-gains tax when sold`
    : "Applies only to taxable brokerage accounts";
  els.el["spia-real-rate-val"].textContent = `${(state.realRate * 100).toFixed(2)}%`;
  els.el["spia-inflation-val"].textContent = `${(state.inflationRate * 100).toFixed(2)}%`;
  els.el["spia-load-val"].textContent = `${(state.insurerLoad * 100).toFixed(1)}%`;
  els.el["spia-plan-age-val"].textContent = `Age ${state.planningAge}`;
  syncAccountButtons(els, state.accountType);
  syncSliderAriaValues(els, state, healthText, spendingText);

  const verdict = buildSpiaVerdictCopy(state, ev, activePresetId);
  els.el["spia-verdict-headline"].textContent = verdict.headline;
  els.el["spia-verdict-summary"].textContent = verdict.summary;
  renderAllocationBar(
    els.allocSvg,
    els.el["spia-alloc-legend"],
    computeAllocationSegments(state, ev)
  );

  const recommended = isAnnuityRecommended(ev);
  els.el["spia-out-share"].textContent = formatShareKpiValue(ev);
  els.el["spia-out-share"].classList.toggle("text-accent-bright", recommended);
  els.el["spia-out-share"].classList.toggle("text-text", !recommended);
  els.el["spia-out-share-note"].textContent = formatShareBreakdown(state, ev);

  const paycheck = formatGuaranteedPaycheck(state, ev);
  els.el["spia-out-paycheck"].textContent = paycheck.value;
  els.el["spia-out-paycheck-note"].textContent = paycheck.note;

  els.el["spia-out-mwr"].textContent = formatValuePerDollar(ev.pricing.afterTaxMwrBuyer);
  els.el["spia-out-mwr"].classList.toggle("text-sage", ev.pricing.afterTaxMwrBuyer >= 0.9);
  els.el["spia-out-mwr"].classList.toggle("text-amber", ev.pricing.afterTaxMwrBuyer < 0.9);
  els.el["spia-out-mwr-note"].textContent = formatAfterTaxMwrNote(state, ev);

  renderBridgeCallout(els, ev, state.wealth);
  renderStrategyCards(els, ev, state.purchaseAge);

  els.el["spia-legend-comp-label"].textContent =
    ev.earlyBridge !== null ? "Bridge + stocks" : "Bond ladder";

  const useBase = !recommended;
  const incomeGeom = renderIncomeChart(els.incomeSvg, ev.trajectory, state, scrubAge, useBase);
  const agePt =
    scrubAge !== null ? (ev.trajectory.find((pt) => pt.age === scrubAge) ?? null) : null;
  updateIncomeReadoutText(els, agePt, useBase);

  const longevityGeom = renderLongevityChart(els.longevitySvg, state, ev, scrubHealth, cachedSweep);
  const healthPt = scrubHealth !== null ? evaluateHealthPoint(state, scrubHealth) : null;
  updateLongevityReadoutText(els, healthPt);

  return { ev, incomeGeom, longevityGeom };
}
