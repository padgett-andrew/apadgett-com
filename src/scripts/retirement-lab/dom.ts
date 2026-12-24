import { queryByIds } from "../lib/svg";
import {
  formatMcAgeReadout,
  IDLE_MC_READOUT,
  type McFanGeometry,
  renderMcFanChart,
} from "./mc-fan-chart";
import {
  formatCompactCurrency,
  formatCurrency,
  formatSignedCompact,
  formatSignedCurrency,
} from "./presets";
import {
  formatRothYearReadout,
  IDLE_ROTH_READOUT,
  type RothChartGeometry,
  renderRothLadderChart,
} from "./roth-chart";
import { renderSsMatrix } from "./ss-matrix";
import { renderStateTaxChart } from "./state-tax-chart";
import type {
  RetirementLabComputation,
  RetirementLabState,
  RothConversionLabResult,
  StateTaxSweepResult,
} from "./types";

const HTML_IDS = [
  "ret-wasm-timing",
  // Panel 1: 50-State 2026 Tax Comparator
  "ret-income-val",
  "ret-tax-ss-val",
  "ret-out-state-tax",
  "ret-out-fed-tax",
  "ret-out-eff-rate",
  "ret-out-state-rank",
  "ret-out-state-notes",
  "ret-state-table-body",
  // Panel 2: Roth Conversion Ladder & IRMAA
  "ret-trad-val",
  "ret-taxable-val",
  "ret-roth-val",
  "ret-roth-window-val",
  "ret-out-roth-saved",
  "ret-out-roth-converted",
  "ret-out-roth-wealth90",
  "ret-out-roth-rmd",
  "ret-out-roth-irmaa",
  "ret-out-roth-rec",
  "ret-roth-readout",
  "ret-roth-sweep-body",
  // Panel 3: 4x4 Couples Social Security Matrix
  "ret-ss-p1-pia-val",
  "ret-ss-p2-pia-val",
  "ret-out-ss-opt",
  "ret-out-ss-pv-gain",
  "ret-out-ss-survivor",
  "ret-out-ss-breakeven",
  "ret-out-ss-bridge",
  "ret-ss-matrix",
  // Panel 4: 1928-2025 Block-Bootstrap Monte Carlo
  "ret-mc-cur-age-val",
  "ret-mc-ret-age-val",
  "ret-mc-spend-val",
  "ret-mc-eq-val",
  "ret-out-mc-success",
  "ret-out-mc-fi",
  "ret-out-mc-p50-end",
  "ret-out-mc-p10-end",
  "ret-out-mc-tax",
  "ret-mc-readout",
] as const;

const INPUT_IDS = [
  "ret-income",
  "ret-tax-ss",
  "ret-trad",
  "ret-taxable",
  "ret-roth",
  "ret-roth-start",
  "ret-roth-end",
  "ret-avoid-irmaa",
  "ret-pay-taxable",
  "ret-ss-p1-pia",
  "ret-ss-p2-pia",
  "ret-mc-cur-age",
  "ret-mc-ret-age",
  "ret-mc-spend",
  "ret-mc-eq",
  "ret-mc-adopt",
] as const;

const SELECT_IDS = [
  "ret-state",
  "ret-filing",
  "ret-bracket",
  "ret-ss-p1-age",
  "ret-ss-p2-age",
  "ret-ss-health",
  "ret-ss-bridge-mode",
  "ret-mc-withdrawal",
  "ret-mc-model",
] as const;

export interface RetirementElements {
  el: Record<(typeof HTML_IDS)[number], HTMLElement>;
  input: Record<(typeof INPUT_IDS)[number], HTMLInputElement>;
  select: Record<(typeof SELECT_IDS)[number], HTMLSelectElement>;
  stateSvg: SVGSVGElement;
  rothSvg: SVGSVGElement;
  mcSvg: SVGSVGElement;
  liveStatus: HTMLElement | null;
  resetBtn: HTMLButtonElement | null;
  copyBtn: HTMLButtonElement | null;
}

export function queryRetirementElements(): RetirementElements | null {
  const el = queryByIds(HTML_IDS, HTMLElement);
  const input = queryByIds(INPUT_IDS, HTMLInputElement);
  const select = queryByIds(SELECT_IDS, HTMLSelectElement);
  const stateSvg = document.getElementById("ret-state-svg");
  const rothSvg = document.getElementById("ret-roth-svg");
  const mcSvg = document.getElementById("ret-mc-svg");
  if (
    !el ||
    !input ||
    !select ||
    !(stateSvg instanceof SVGSVGElement) ||
    !(rothSvg instanceof SVGSVGElement) ||
    !(mcSvg instanceof SVGSVGElement)
  ) {
    return null;
  }
  const liveStatus = document.getElementById("ret-live-status");
  const resetBtn = document.getElementById("ret-reset-btn");
  const copyBtn = document.getElementById("ret-copy-link");
  return {
    el,
    input,
    select,
    stateSvg,
    rothSvg,
    mcSvg,
    liveStatus: liveStatus instanceof HTMLElement ? liveStatus : null,
    resetBtn: resetBtn instanceof HTMLButtonElement ? resetBtn : null,
    copyBtn: copyBtn instanceof HTMLButtonElement ? copyBtn : null,
  };
}

export function syncRetirementControls(els: RetirementElements, state: RetirementLabState): void {
  els.select["ret-state"].value = state.stateCode;
  els.select["ret-filing"].value = state.filingStatus;
  els.input["ret-income"].value = String(state.retirementIncome);
  els.input["ret-tax-ss"].value = String(state.taxSsAnnual);

  els.select["ret-bracket"].value = String(state.targetBracketRatePct);
  els.input["ret-trad"].value = String(state.traditionalBalance);
  els.input["ret-taxable"].value = String(state.taxableBalance);
  els.input["ret-roth"].value = String(state.rothBalance);
  els.input["ret-roth-start"].value = String(state.rothStartAge);
  els.input["ret-roth-end"].value = String(state.rothEndAge);
  els.input["ret-avoid-irmaa"].checked = state.avoidIrmaaCliff;
  els.input["ret-pay-taxable"].checked = state.payTaxFromTaxable;

  els.select["ret-ss-p1-age"].value = String(state.primaryClaimAge);
  els.select["ret-ss-p2-age"].value = String(state.partnerClaimAge);
  els.input["ret-ss-p1-pia"].value = String(state.primaryPiaMonthly);
  els.input["ret-ss-p2-pia"].value = String(state.partnerPiaMonthly);
  els.select["ret-ss-health"].value = String(state.healthMultiplier);
  els.select["ret-ss-bridge-mode"].value = state.bridgeFundingMode;

  els.input["ret-mc-cur-age"].value = String(state.currentAge);
  els.input["ret-mc-ret-age"].value = String(state.targetRetirementAge);
  els.input["ret-mc-spend"].value = String(state.annualSpend);
  els.input["ret-mc-eq"].value = String(state.equityPct);
  els.select["ret-mc-withdrawal"].value = state.withdrawalStrategy;
  els.select["ret-mc-model"].value = state.returnModel;
  els.input["ret-mc-adopt"].checked = state.adoptRothAndSs;
}

function updateSliderLabels(els: RetirementElements, state: RetirementLabState): void {
  els.el["ret-income-val"].textContent = `${formatCurrency(state.retirementIncome)}/yr`;
  els.el["ret-tax-ss-val"].textContent = `${formatCurrency(state.taxSsAnnual)}/yr`;
  els.el["ret-trad-val"].textContent = formatCompactCurrency(state.traditionalBalance);
  els.el["ret-taxable-val"].textContent = formatCompactCurrency(state.taxableBalance);
  els.el["ret-roth-val"].textContent = formatCompactCurrency(state.rothBalance);
  const start = Math.min(state.rothStartAge, state.rothEndAge);
  const end = Math.max(state.rothStartAge, state.rothEndAge);
  els.el["ret-roth-window-val"].textContent = `Ages ${start}–${end}`;
  els.el["ret-ss-p1-pia-val"].textContent = `${formatCurrency(state.primaryPiaMonthly)}/mo`;
  els.el["ret-ss-p2-pia-val"].textContent = `${formatCurrency(state.partnerPiaMonthly)}/mo`;
  els.el["ret-mc-cur-age-val"].textContent = `Age ${state.currentAge}`;
  els.el["ret-mc-ret-age-val"].textContent = `Age ${state.targetRetirementAge}`;
  els.el["ret-mc-spend-val"].textContent = `${formatCurrency(state.annualSpend)}/yr`;
  els.el["ret-mc-eq-val"].textContent = `${state.equityPct}% stocks`;

  els.input["ret-income"].setAttribute("aria-valuetext", els.el["ret-income-val"].textContent);
  els.input["ret-tax-ss"].setAttribute("aria-valuetext", els.el["ret-tax-ss-val"].textContent);
  els.input["ret-trad"].setAttribute("aria-valuetext", els.el["ret-trad-val"].textContent);
  els.input["ret-taxable"].setAttribute("aria-valuetext", els.el["ret-taxable-val"].textContent);
  els.input["ret-roth"].setAttribute("aria-valuetext", els.el["ret-roth-val"].textContent);
  els.input["ret-mc-spend"].setAttribute("aria-valuetext", els.el["ret-mc-spend-val"].textContent);
  els.input["ret-mc-eq"].setAttribute("aria-valuetext", els.el["ret-mc-eq-val"].textContent);
}

function render51StateTable(tbody: HTMLElement, sweep: StateTaxSweepResult): void {
  tbody.replaceChildren();
  for (const row of sweep.rows) {
    const tr = document.createElement("tr");
    tr.className =
      row.code === sweep.selected.code
        ? "border-b border-border/40 bg-accent-soft/40 font-medium text-text"
        : "border-b border-border/30 text-text-secondary";

    const cells: ReadonlyArray<readonly [string, string]> = [
      [`#${row.rank}`, "py-2 pr-3 font-mono text-xs text-muted"],
      [`${row.name} (${row.code})`, "py-2 pr-3 text-text"],
      [row.regime, "py-2 pr-3 text-xs capitalize text-muted"],
      [
        row.stateTax < 1 ? "$0" : formatCurrency(row.stateTax),
        `num py-2 pr-3 text-right font-mono ${row.stateTax < 1 ? "text-sage" : "text-text"}`,
      ],
      [`${row.effectiveRatePct.toFixed(1)}%`, "num py-2 text-right font-mono text-xs"],
    ];
    for (const [text, cls] of cells) {
      const td = document.createElement("td");
      td.className = cls;
      td.textContent = text;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
}

function renderRothSweepTable(
  tbody: HTMLElement,
  roth: RothConversionLabResult,
  selectedRate: number
): void {
  tbody.replaceChildren();
  for (const entry of roth.bracketSweep) {
    const isSelected = Math.abs(entry.targetBracketRatePct - selectedRate) < 0.1;
    const isRec = Math.abs(entry.targetBracketRatePct - roth.recommendedBracketRatePct) < 0.1;
    const tr = document.createElement("tr");
    tr.className = isSelected
      ? "border-b border-border/40 bg-accent-soft/40 font-medium text-text"
      : "border-b border-border/30 text-text-secondary";

    const label =
      entry.targetBracketRatePct === 0
        ? "0% (No conversion)"
        : `${entry.targetBracketRatePct.toFixed(0)}% bracket${isRec ? " · Best" : ""}`;

    const cells: ReadonlyArray<readonly [string, string]> = [
      [label, "py-2 pr-3 text-text"],
      [formatCompactCurrency(entry.totalConverted), "num py-2 pr-3 text-right font-mono"],
      [
        formatSignedCompact(entry.lifetimeTaxSaved),
        `num py-2 pr-3 text-right font-mono ${entry.lifetimeTaxSaved >= 0 ? "text-sage" : "text-amber"}`,
      ],
      [
        formatSignedCompact(entry.afterTaxWealthDelta),
        `num py-2 pr-3 text-right font-mono ${entry.afterTaxWealthDelta >= 0 ? "text-sage" : "text-amber"}`,
      ],
      [
        `−${Math.max(0, entry.rmdReductionPctAtStart).toFixed(0)}%`,
        "num py-2 text-right font-mono",
      ],
    ];
    for (const [text, cls] of cells) {
      const td = document.createElement("td");
      td.className = cls;
      td.textContent = text;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
}

export function renderRetirementLab(
  els: RetirementElements,
  state: RetirementLabState,
  comp: RetirementLabComputation,
  scrub: { rothAge: number | null; mcAge: number | null }
): { rothGeom: RothChartGeometry; mcGeom: McFanGeometry; summary: string } {
  updateSliderLabels(els, state);

  const msLabel = comp.solveMs < 10 ? comp.solveMs.toFixed(1) : String(Math.round(comp.solveMs));
  els.el["ret-wasm-timing"].textContent = `Solved locally in Rust/WASM in ${msLabel} ms`;

  // Panel 1: 50-State 2026 Tax Comparator
  const sel = comp.stateTax.selected;
  els.el["ret-out-state-tax"].textContent = sel.stateTax < 1 ? "$0" : formatCurrency(sel.stateTax);
  els.el["ret-out-state-tax"].classList.toggle("text-sage", sel.stateTax < 1);
  els.el["ret-out-state-tax"].classList.toggle("text-text", sel.stateTax >= 1);
  els.el["ret-out-fed-tax"].textContent = formatCurrency(sel.federalTax);
  els.el["ret-out-eff-rate"].textContent = `${sel.effectiveRatePct.toFixed(1)}%`;
  const saveVsMax = Math.max(0, comp.stateTax.highest.stateTax - sel.stateTax);
  els.el["ret-out-state-rank"].textContent =
    `#${sel.rank} of 51 (${saveVsMax > 50 ? `saves ${formatCurrency(saveVsMax)}/yr vs. ${comp.stateTax.highest.code}` : "highest-tax state"})`;
  els.el["ret-out-state-notes"].textContent =
    `${sel.name}: ${sel.retirementIncomeNote} ${sel.taxesSocialSecurityNote}`;
  renderStateTaxChart(els.stateSvg, comp.stateTax);
  render51StateTable(els.el["ret-state-table-body"], comp.stateTax);

  // Panel 2: Roth Conversion Ladder & IRMAA
  const r = comp.roth;
  els.el["ret-out-roth-saved"].textContent = formatSignedCurrency(r.lifetimeTaxSaved);
  els.el["ret-out-roth-saved"].classList.toggle("text-sage", r.lifetimeTaxSaved >= 0);
  els.el["ret-out-roth-saved"].classList.toggle("text-amber", r.lifetimeTaxSaved < 0);
  els.el["ret-out-roth-converted"].textContent = formatCompactCurrency(r.totalConverted);
  const wealthDelta = r.afterTaxWealthAt90Converted - r.afterTaxWealthAt90Baseline;
  els.el["ret-out-roth-wealth90"].textContent = formatSignedCompact(wealthDelta);
  els.el["ret-out-roth-wealth90"].classList.toggle("text-sage", wealthDelta >= 0);
  els.el["ret-out-roth-wealth90"].classList.toggle("text-amber", wealthDelta < 0);
  els.el["ret-out-roth-rmd"].textContent = `−${Math.max(0, r.rmdReductionPctAtStart).toFixed(0)}%`;
  els.el["ret-out-roth-irmaa"].textContent =
    r.irmaaYearsAvoided > 0
      ? `${r.irmaaYearsAvoided} yr avoided (${r.irmaaYearsConverted} left)`
      : `${r.irmaaYearsConverted} yr hit`;
  els.el["ret-out-roth-rec"].textContent =
    r.recommendedBracketRatePct === 0
      ? "0% (skip conversions)"
      : `${r.recommendedBracketRatePct.toFixed(0)}% federal bracket`;
  const rothGeom = renderRothLadderChart(els.rothSvg, r, scrub.rothAge);
  els.el["ret-roth-readout"].textContent =
    scrub.rothAge !== null ? formatRothYearReadout(r, scrub.rothAge) : IDLE_ROTH_READOUT;
  renderRothSweepTable(els.el["ret-roth-sweep-body"], r, state.targetBracketRatePct);

  // Panel 3: 4x4 Couples Social Security Matrix
  const ss = comp.ss;
  els.el["ret-out-ss-opt"].textContent = `${ss.optimalPrimaryAge} & ${ss.optimalPartnerAge ?? 67}`;
  els.el["ret-out-ss-pv-gain"].textContent = formatSignedCompact(ss.pvGainVs62);
  els.el["ret-out-ss-pv-gain"].classList.toggle("text-sage", ss.pvGainVs62 >= 0);
  els.el["ret-out-ss-pv-gain"].classList.toggle("text-amber", ss.pvGainVs62 < 0);
  els.el["ret-out-ss-survivor"].textContent =
    `${formatCurrency(ss.survivorMonthlyBenefit)}/mo (+${formatCurrency(Math.max(0, ss.survivorMonthlyGainVs62))})`;
  els.el["ret-out-ss-breakeven"].textContent =
    ss.breakevenAgeVs62 !== null ? `Age ${ss.breakevenAgeVs62.toFixed(1)}` : "Immediate";
  els.el["ret-out-ss-bridge"].textContent =
    ss.bridgeYears > 0
      ? `${formatCompactCurrency(ss.bridgeCostNeeded)} (${ss.bridgeYears} yr)`
      : "$0 (no gap)";
  renderSsMatrix(els.el["ret-ss-matrix"], ss, state.primaryClaimAge, state.partnerClaimAge);

  // Panel 4: 1928-2025 Block-Bootstrap Monte Carlo Fan Chart
  const mc = comp.mc;
  els.el["ret-out-mc-success"].textContent = `${mc.successRatePct.toFixed(1)}%`;
  els.el["ret-out-mc-success"].classList.toggle("text-sage", mc.successRatePct >= 90);
  els.el["ret-out-mc-success"].classList.toggle("text-amber", mc.successRatePct < 90);
  els.el["ret-out-mc-fi"].textContent = formatCompactCurrency(mc.fiNumber);
  els.el["ret-out-mc-p50-end"].textContent = formatCompactCurrency(mc.medianAtEnd);
  els.el["ret-out-mc-p10-end"].textContent = formatCompactCurrency(mc.p10AtEnd);
  els.el["ret-out-mc-tax"].textContent = mc.taxSummary
    ? formatCompactCurrency(mc.taxSummary.medianTotalLifetimeTax)
    : "$0";
  const mcGeom = renderMcFanChart(els.mcSvg, mc, state.targetRetirementAge, scrub.mcAge);
  els.el["ret-mc-readout"].textContent =
    scrub.mcAge !== null ? formatMcAgeReadout(mc, scrub.mcAge) : IDLE_MC_READOUT;

  const summary = `${sel.name} 2026 state tax ${formatCurrency(sel.stateTax)}, Roth tax savings ${formatSignedCurrency(r.lifetimeTaxSaved)}, Monte Carlo success ${mc.successRatePct.toFixed(1)}%.`;
  return { rothGeom, mcGeom, summary };
}
