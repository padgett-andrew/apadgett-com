import {
  evaluateSpia,
  type SpiaEvaluation,
  type SpiaParams,
} from "@apadgett/decision-engine/studies";
import { queryByIds } from "../lib/svg";
import { computeAllocationSegments, renderAllocationBar } from "./allocation-bar";
import {
  buildAccountActionRows,
  formatBequestLabel,
  formatBreakevenDisplay,
  formatCompactDollars,
  formatDollars,
  formatGuaranteedPaycheck,
  formatHealthSummary,
  formatLiquidKeptDisplay,
  formatSafetyLabel,
  isAnnuityRecommended,
  recommendedAnnuityDollars,
} from "./copy";
import { accountBalanceToSliderIndex, healthToSliderPos } from "./scales";
import {
  buildSparklineSeries,
  currentSliderFrac,
  renderSparklineSvg,
  SPARKLINE_KEYS,
} from "./sparklines";
import type { SparklineKey, SparklineSeries } from "./types";
import { buildSpiaVerdictCopy, findAnnuityCrossoverAge } from "./verdict";

const HTML_IDS = [
  "spia-verdict-headline",
  "spia-verdict-summary",
  "spia-alloc-legend",
  "spia-account-plan",
  "spia-out-paycheck",
  "spia-out-paycheck-note",
  "spia-out-liquid",
  "spia-out-liquid-note",
  "spia-out-breakeven",
  "spia-out-breakeven-note",
  "spia-mobile-bar-title",
  "spia-mobile-bar-sub",
  "spia-total-wealth",
  "spia-trad-val",
  "spia-taxb-val",
  "spia-roth-val",
  "spia-age-val",
  "spia-spending-val",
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
] as const;

export const RANGE_INPUT_IDS = [
  "spia-trad",
  "spia-taxb",
  "spia-roth",
  "spia-age",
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
] as const;

const SELECT_IDS = ["spia-ss-age", "spia-cola", "spia-sex", "spia-certain"] as const;

export interface SpiaElements {
  el: Record<(typeof HTML_IDS)[number], HTMLElement>;
  range: Record<(typeof RANGE_INPUT_IDS)[number], HTMLInputElement>;
  select: Record<(typeof SELECT_IDS)[number], HTMLSelectElement>;
  allocSvg: SVGSVGElement;
  sparks: Record<SparklineKey, SVGSVGElement>;
  verdictPanel: HTMLElement | null;
  mobileBar: HTMLElement | null;
  liveStatus: HTMLElement | null;
  resetBtn: HTMLButtonElement | null;
  copyBtn: HTMLButtonElement | null;
}

export function querySpiaElements(): SpiaElements | null {
  const el = queryByIds(HTML_IDS, HTMLElement);
  const range = queryByIds(RANGE_INPUT_IDS, HTMLInputElement);
  const select = queryByIds(SELECT_IDS, HTMLSelectElement);
  const allocSvg = document.getElementById("spia-alloc-svg");
  if (!el || !range || !select || !(allocSvg instanceof SVGSVGElement)) {
    return null;
  }

  const sparks = {} as Record<SparklineKey, SVGSVGElement>;
  for (const key of SPARKLINE_KEYS) {
    const node = document.getElementById(`spia-spark-${key}`);
    if (!(node instanceof SVGSVGElement)) return null;
    sparks[key] = node;
  }

  const verdictPanel = document.getElementById("spia-verdict-panel");
  const mobileBar = document.getElementById("spia-mobile-bar");
  const liveStatus = document.getElementById("spia-live-status");
  const resetBtn = document.getElementById("spia-reset-btn");
  const copyBtn = document.getElementById("spia-copy-link");

  return {
    el,
    range,
    select,
    allocSvg,
    sparks,
    verdictPanel: verdictPanel instanceof HTMLElement ? verdictPanel : null,
    mobileBar: mobileBar instanceof HTMLElement ? mobileBar : null,
    liveStatus: liveStatus instanceof HTMLElement ? liveStatus : null,
    resetBtn: resetBtn instanceof HTMLButtonElement ? resetBtn : null,
    copyBtn: copyBtn instanceof HTMLButtonElement ? copyBtn : null,
  };
}

export function syncSpiaControls(els: SpiaElements, state: SpiaParams): void {
  els.range["spia-trad"].value = String(accountBalanceToSliderIndex(state.traditionalBalance));
  els.range["spia-taxb"].value = String(accountBalanceToSliderIndex(state.taxableBalance));
  els.range["spia-roth"].value = String(accountBalanceToSliderIndex(state.rothBalance));
  els.range["spia-age"].value = String(state.purchaseAge);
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
  els.select["spia-ss-age"].value = String(state.ssStartAge);
  els.select["spia-cola"].value = state.colaMode;
  els.select["spia-sex"].value = state.sex;
  els.select["spia-certain"].value = String(state.periodCertainYears);
}

function syncSliderAriaValues(els: SpiaElements, state: SpiaParams, healthText: string): void {
  const entries: ReadonlyArray<readonly [(typeof RANGE_INPUT_IDS)[number], string]> = [
    ["spia-trad", formatCompactDollars(state.traditionalBalance)],
    ["spia-taxb", formatCompactDollars(state.taxableBalance)],
    ["spia-roth", formatCompactDollars(state.rothBalance)],
    ["spia-age", `Age ${state.purchaseAge}`],
    ["spia-spending", `${formatDollars(state.targetAnnualSpending)} per year`],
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
  ];
  for (const [id, text] of entries) els.range[id].setAttribute("aria-valuetext", text);
}

function renderAccountPlanList(
  container: HTMLElement,
  params: SpiaParams,
  ev: SpiaEvaluation
): void {
  const rows = buildAccountActionRows(params, ev);
  container.textContent = "";
  container.classList.toggle("hidden", rows.length === 0);
  for (const row of rows) {
    const item = document.createElement("div");
    item.className = "flex items-baseline justify-between gap-3 py-1.5 text-xs";
    const dt = document.createElement("dt");
    dt.className = "text-muted";
    dt.textContent = row.label;
    const dd = document.createElement("dd");
    dd.className = row.usesAnnuity
      ? "num text-right font-mono font-semibold text-accent-bright"
      : "num text-right font-mono text-text-secondary";
    dd.textContent = row.actionText;
    item.appendChild(dt);
    item.appendChild(dd);
    container.appendChild(item);
  }
}

export type SparklineCache = Partial<Record<SparklineKey, SparklineSeries>> & {
  crossoverAge?: number | null;
};

function renderSpiaSparklines(
  els: SpiaElements,
  state: SpiaParams,
  ev: SpiaEvaluation,
  cache: SparklineCache,
  mode: "all" | "reuse" | SparklineKey
): void {
  const curDollars = recommendedAnnuityDollars(ev);
  if (mode === "reuse") {
    for (const key of SPARKLINE_KEYS) {
      const series = cache[key] ?? buildSparklineSeries(key, state, curDollars);
      cache[key] = series;
      renderSparklineSvg(els.sparks[key], series);
    }
    return;
  }

  if (mode !== "all") {
    const existing = cache[mode];
    const updated: SparklineSeries = existing
      ? {
          ...existing,
          currentXFrac: currentSliderFrac(mode, state),
          currentDollars: curDollars,
          maxDollars: Math.max(existing.maxDollars, curDollars),
        }
      : buildSparklineSeries(mode, state, curDollars);
    cache[mode] = updated;
    renderSparklineSvg(els.sparks[mode], updated);
    return;
  }

  for (const key of SPARKLINE_KEYS) {
    const series = buildSparklineSeries(key, state, curDollars);
    cache[key] = series;
    renderSparklineSvg(els.sparks[key], series);
  }
}

function applyVerdictText(
  els: SpiaElements,
  state: SpiaParams,
  ev: SpiaEvaluation,
  activePresetId: string | null,
  crossoverAge: number | null
): void {
  const verdict = buildSpiaVerdictCopy(state, ev, activePresetId, crossoverAge);
  const recommended = isAnnuityRecommended(ev);
  els.el["spia-verdict-headline"].textContent = verdict.headline;
  els.el["spia-verdict-summary"].textContent = verdict.summary;
  els.el["spia-mobile-bar-title"].textContent = verdict.mobileShort;
  els.el["spia-mobile-bar-title"].classList.toggle("text-accent-bright", recommended);
  els.el["spia-mobile-bar-title"].classList.toggle("text-text", !recommended);
}

export function refreshSpiaSettled(
  els: SpiaElements,
  state: SpiaParams,
  ev: SpiaEvaluation,
  cache: SparklineCache,
  activePresetId: string | null
): void {
  const nextCrossover = isAnnuityRecommended(ev) ? null : findAnnuityCrossoverAge(state);
  cache.crossoverAge = nextCrossover;
  applyVerdictText(els, state, ev, activePresetId, nextCrossover);
  renderSpiaSparklines(els, state, ev, cache, "all");
}

export function renderSpiaState(
  els: SpiaElements,
  state: SpiaParams,
  cache: SparklineCache,
  sparkMode: "all" | "reuse" | SparklineKey = "all",
  activePresetId: string | null = null
): SpiaEvaluation {
  const ev = evaluateSpia(state);
  const healthText = formatHealthSummary(
    state.purchaseAge,
    ev.pricing.lifeExpectancyBuyer,
    ev.pricing.lifeExpectancyGeneralPop,
    state.healthMultiplier
  );
  const hasTaxable = state.taxableBalance >= 500;

  els.el["spia-total-wealth"].textContent = `${formatCompactDollars(ev.totalWealth)} total`;
  els.el["spia-trad-val"].textContent = formatCompactDollars(state.traditionalBalance);
  els.el["spia-taxb-val"].textContent = formatCompactDollars(state.taxableBalance);
  els.el["spia-roth-val"].textContent = formatCompactDollars(state.rothBalance);
  els.el["spia-age-val"].textContent = `Age ${state.purchaseAge}`;
  els.el["spia-spending-val"].textContent =
    `${formatCompactDollars(state.targetAnnualSpending)}/yr`;
  els.el["spia-health-val"].textContent = healthText;
  els.el["spia-ss-val"].textContent = `${formatCompactDollars(state.ssAnnualReal)}/yr`;
  els.el["spia-bequest-val"].textContent = formatBequestLabel(state.bequestStrength);
  els.el["spia-ltc-prob-val"].textContent = `${Math.round(state.ltcShockProb * 100)}%`;
  els.el["spia-gamma-val"].textContent = formatSafetyLabel(state.riskAversion);
  els.el["spia-ltc-cost-val"].textContent = formatCompactDollars(state.ltcShockCost);
  els.el["spia-tax-rate-val"].textContent = `${Math.round(state.marginalTaxRate * 100)}%`;
  els.el["spia-embedded-gain-val"].textContent = hasTaxable
    ? `${Math.round(state.embeddedGainShare * 100)}%`
    : "N/A";
  els.range["spia-embedded-gain"].disabled = !hasTaxable;
  els.el["spia-embedded-gain-note"].textContent = hasTaxable
    ? `Triggers ${(ev.pricing.taxableUpfrontRate * 100).toFixed(1)}% upfront tax if taxable shares are sold`
    : "Applies when your taxable brokerage balance is above $0";
  els.el["spia-real-rate-val"].textContent = `${(state.realRate * 100).toFixed(2)}%`;
  els.el["spia-inflation-val"].textContent = `${(state.inflationRate * 100).toFixed(2)}%`;
  els.el["spia-load-val"].textContent = `${(state.insurerLoad * 100).toFixed(1)}%`;
  syncSliderAriaValues(els, state, healthText);

  const recommended = isAnnuityRecommended(ev);
  if (recommended) {
    cache.crossoverAge = null;
  } else if (
    sparkMode === "all" ||
    cache.crossoverAge === undefined ||
    (sparkMode === "age" && cache.crossoverAge !== null && cache.crossoverAge <= state.purchaseAge)
  ) {
    cache.crossoverAge = findAnnuityCrossoverAge(state);
  }
  applyVerdictText(els, state, ev, activePresetId, cache.crossoverAge ?? null);

  renderAllocationBar(
    els.allocSvg,
    els.el["spia-alloc-legend"],
    computeAllocationSegments(state, ev)
  );
  renderAccountPlanList(els.el["spia-account-plan"], state, ev);

  const paycheck = formatGuaranteedPaycheck(state, ev);
  els.el["spia-out-paycheck"].textContent = paycheck.value;
  els.el["spia-out-paycheck-note"].textContent = paycheck.note;

  const liquid = formatLiquidKeptDisplay(ev);
  els.el["spia-out-liquid"].textContent = liquid.value;
  els.el["spia-out-liquid-note"].textContent = liquid.note;

  const breakeven = formatBreakevenDisplay(ev);
  els.el["spia-out-breakeven"].textContent = breakeven.value;
  els.el["spia-out-breakeven"].classList.toggle(
    "text-sage",
    ev.optimal.effectiveAfterTaxMwr >= 0.9
  );
  els.el["spia-out-breakeven"].classList.toggle(
    "text-amber",
    ev.optimal.effectiveAfterTaxMwr < 0.9
  );
  els.el["spia-out-breakeven-note"].textContent = breakeven.note;
  els.el["spia-mobile-bar-sub"].textContent = `${paycheck.value} for life`;

  renderSpiaSparklines(els, state, ev, cache, sparkMode);
  return ev;
}
