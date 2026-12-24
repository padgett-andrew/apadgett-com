import { addSvgText, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";
import { formatCurrency } from "./presets";
import type { StateTaxComparisonRow, StateTaxSweepResult } from "./types";

const BENCHMARK_CODES = ["MN", "CA", "NY", "CO", "PA", "IL", "FL", "TX"] as const;

export function selectPeerStateRows(sweep: StateTaxSweepResult): readonly StateTaxComparisonRow[] {
  const chosen: StateTaxComparisonRow[] = [];
  const seen = new Set<string>();
  const add = (row: StateTaxComparisonRow | undefined) => {
    if (!row || seen.has(row.code)) return;
    seen.add(row.code);
    chosen.push(row);
  };

  // Always show selected state, top 3 highest-tax states, key regional/retirement-exempt peers, and a $0 state
  add(sweep.selected);
  for (const row of sweep.rows.slice(0, 3)) add(row);
  for (const code of BENCHMARK_CODES) {
    add(sweep.rows.find((r) => r.code === code));
  }
  add(sweep.lowest);

  chosen.sort((a, b) => b.stateTax - a.stateTax || a.name.localeCompare(b.name));
  // Ensure selected state is always preserved even if list trims to 10 rows
  if (chosen.length <= 10) return chosen;
  const trimmed = chosen.slice(0, 9);
  if (!trimmed.some((r) => r.code === sweep.selected.code)) {
    trimmed.push(sweep.selected);
  } else {
    const last = chosen[chosen.length - 1];
    if (last && !trimmed.some((r) => r.code === last.code)) trimmed.push(last);
  }
  return trimmed.sort((a, b) => b.stateTax - a.stateTax || a.name.localeCompare(b.name));
}

function resolveBarClass(isSelected: boolean, isZero: boolean, ratio: number): string {
  if (isSelected) return "ret-bar-selected";
  if (isZero) return "ret-bar-zero";
  return ratio >= 0.65 ? "ret-bar-high" : "ret-bar-mid";
}

function appendStateTaxRow(
  svg: SVGSVGElement,
  row: StateTaxComparisonRow,
  index: number,
  opts: {
    padT: number;
    padL: number;
    rowH: number;
    plotW: number;
    maxTax: number;
    isCompact: boolean;
    selectedCode: string;
  }
): void {
  const barY = opts.padT + index * opts.rowH + 6;
  const barH = 16;
  const isSelected = row.code === opts.selectedCode;
  const isZero = row.stateTax < 1;
  const barW = isZero ? 4 : Math.max(6, (row.stateTax / opts.maxTax) * opts.plotW);
  const textClass = isSelected ? "lab-axis-label lab-axis-highlight" : "lab-axis-label";

  addSvgText(svg, opts.isCompact ? row.code : `${row.name} (${row.code})`, {
    x: opts.padL - 10,
    y: (barY + barH - 3).toFixed(1),
    "text-anchor": "end",
    class: textClass,
  });
  svg.appendChild(
    svgEl("rect", {
      x: opts.padL,
      y: barY.toFixed(1),
      width: opts.plotW.toFixed(1),
      height: barH,
      rx: 4,
      class: "ret-bar-track",
    })
  );
  svg.appendChild(
    svgEl("rect", {
      x: opts.padL,
      y: barY.toFixed(1),
      width: barW.toFixed(1),
      height: barH,
      rx: 4,
      class: resolveBarClass(isSelected, isZero, row.stateTax / opts.maxTax),
    })
  );
  addSvgText(svg, isZero ? "$0" : formatCurrency(row.stateTax), {
    x: (opts.padL + opts.plotW + 8).toFixed(1),
    y: (barY + barH - 3).toFixed(1),
    "text-anchor": "start",
    class: textClass,
  });
}

export function renderStateTaxChart(svg: SVGSVGElement, sweep: StateTaxSweepResult): void {
  const rows = selectPeerStateRows(sweep);
  const W = measureSvgWidth(svg, 260, 700, 360);
  const isCompact = W < 440;
  const rowH = 30;
  const padT = 10;
  const padL = isCompact ? 54 : 118;
  const padR = isCompact ? 68 : 78;
  const H = padT + rows.length * rowH + 12;
  const plotW = Math.max(90, W - padL - padR);
  const maxTax = Math.max(1_000, sweep.highest.stateTax);

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clearSvg(svg);

  rows.forEach((row, index) => {
    appendStateTaxRow(svg, row, index, {
      padT,
      padL,
      rowH,
      plotW,
      maxTax,
      isCompact,
      selectedCode: sweep.selected.code,
    });
  });
}
