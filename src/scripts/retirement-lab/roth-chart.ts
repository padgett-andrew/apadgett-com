import {
  buildChartLinePath,
  classifyTouchScrubAxis,
  computeChartLeftPad,
  computeXTickIndices,
} from "@apadgett/design/charts";
import { addSvgText, bindHorizontalTouchScrub, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";
import { formatCompactCurrency, formatCurrency } from "./presets";
import type { RothConversionLabResult } from "./types";

export const IDLE_ROTH_READOUT =
  "Hover, tap, or use arrow keys to inspect each tax year's conversion room and IRMAA headroom";

export interface RothChartGeometry {
  readonly W: number;
  readonly padL: number;
  readonly plotW: number;
  readonly ages: readonly number[];
  readonly result: RothConversionLabResult;
}

export function formatRothYearReadout(result: RothConversionLabResult, age: number): string {
  const row = result.schedule.find((r) => r.age === age);
  if (!row) return IDLE_ROTH_READOUT;
  const magi = row.otherTaxableIncome + row.rothConversion;
  const irmaaNote =
    row.irmaaSurcharge > 1 ? ` · IRMAA ${formatCurrency(row.irmaaSurcharge)}` : " · Below IRMAA";
  return `Age ${row.age}: Convert ${formatCurrency(row.rothConversion)} · MAGI ${formatCurrency(magi)} · Total tax ${formatCurrency(row.totalTax)}${irmaaNote}`;
}

function renderRothGridAndTicks(
  svg: SVGSVGElement,
  rows: RothConversionLabResult["schedule"],
  yTicks: readonly number[],
  geom: {
    W: number;
    H: number;
    padL: number;
    padR: number;
    plotW: number;
    isCompact: boolean;
    xCenter: (i: number) => number;
    yOf: (v: number) => number;
  },
  activeAge: number | null
): void {
  for (const val of yTicks) {
    const y = geom.yOf(val);
    svg.appendChild(
      svgEl("line", {
        x1: geom.padL,
        y1: y.toFixed(1),
        x2: geom.W - geom.padR,
        y2: y.toFixed(1),
        class: "lab-grid-line",
      })
    );
    addSvgText(svg, val === 0 ? "$0" : formatCompactCurrency(val), {
      x: geom.padL - 8,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
  }

  for (const idx of computeXTickIndices(rows.length, geom.plotW, geom.isCompact ? 56 : 74)) {
    const row = rows[idx];
    if (!row) continue;
    addSvgText(svg, `${row.age}`, {
      x: geom.xCenter(idx).toFixed(1),
      y: geom.H - 8,
      "text-anchor": "middle",
      class: row.age === activeAge ? "lab-axis-label lab-axis-highlight" : "lab-axis-label",
    });
  }
}

function renderRothBars(
  svg: SVGSVGElement,
  rows: RothConversionLabResult["schedule"],
  barW: number,
  baseY: number,
  xCenter: (i: number) => number,
  yOf: (v: number) => number
): void {
  rows.forEach((row, i) => {
    const x = xCenter(i) - barW / 2;
    const otherTop = yOf(row.otherTaxableIncome);
    const otherH = Math.max(0, baseY - otherTop);
    const totalTop = yOf(row.otherTaxableIncome + row.rothConversion);
    const convH = Math.max(0, otherTop - totalTop);

    if (otherH > 0.5) {
      svg.appendChild(
        svgEl("rect", {
          x: x.toFixed(1),
          y: otherTop.toFixed(1),
          width: barW.toFixed(1),
          height: otherH.toFixed(1),
          rx: 2,
          class: "ret-roth-base",
        })
      );
    }
    if (convH > 0.5) {
      svg.appendChild(
        svgEl("rect", {
          x: x.toFixed(1),
          y: totalTop.toFixed(1),
          width: barW.toFixed(1),
          height: convH.toFixed(1),
          rx: 2,
          class: row.irmaaSurcharge > 1 ? "ret-roth-irmaa-hit" : "ret-roth-conv",
        })
      );
    }
  });
}

export function renderRothLadderChart(
  svg: SVGSVGElement,
  result: RothConversionLabResult,
  activeAge: number | null = null
): RothChartGeometry {
  const rows = result.schedule.filter((r) => r.age <= 85);
  const ages = rows.map((r) => r.age);
  const W = measureSvgWidth(svg, 260, 700, 360);
  const isCompact = W < 440;
  const H = isCompact ? 248 : 276;

  const maxYRaw = Math.max(
    120_000,
    ...rows.map((r) =>
      Math.max(r.otherTaxableIncome + r.rothConversion, r.bracketCapIncome, r.irmaaThreshold)
    )
  );
  const maxY = Math.ceil(maxYRaw / 50_000) * 50_000;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => maxY * f);
  const padL = computeChartLeftPad(
    yTicks.map((v) => formatCompactCurrency(v)),
    isCompact ? 46 : 54
  );
  const padR = isCompact ? 12 : 18;
  const padT = 18;
  const padB = 32;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = H - padT - padB;
  const stepX = plotW / Math.max(1, rows.length);
  const barW = Math.max(4, Math.min(22, stepX * 0.7));
  const xCenter = (i: number) => padL + (i + 0.5) * stepX;
  const yOf = (v: number) => padT + (1 - Math.max(0, Math.min(maxY, v)) / maxY) * plotH;
  const baseY = yOf(0);

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clearSvg(svg);

  renderRothGridAndTicks(
    svg,
    rows,
    yTicks,
    { W, H, padL, padR, plotW, isCompact, xCenter, yOf },
    activeAge
  );
  renderRothBars(svg, rows, barW, baseY, xCenter, yOf);

  const capPath = buildChartLinePath(
    rows.map((r) => (r.bracketCapIncome > 0 ? r.bracketCapIncome : null)),
    xCenter,
    yOf
  );
  if (capPath) svg.appendChild(svgEl("path", { d: capPath, class: "ret-roth-cap-line" }));

  const irmaaPath = buildChartLinePath(
    rows.map((r) => (r.age >= 63 && r.irmaaThreshold > 0 ? r.irmaaThreshold : null)),
    xCenter,
    yOf
  );
  if (irmaaPath) svg.appendChild(svgEl("path", { d: irmaaPath, class: "ret-roth-irmaa-line" }));

  const activeIdx = activeAge !== null ? ages.indexOf(activeAge) : -1;
  if (activeIdx >= 0) {
    const cx = xCenter(activeIdx);
    svg.appendChild(
      svgEl("line", {
        x1: cx.toFixed(1),
        y1: padT,
        x2: cx.toFixed(1),
        y2: baseY.toFixed(1),
        class: "scr-scrub-line",
      })
    );
  }

  return { W, padL, plotW, ages, result };
}

export function bindRothChartScrub(
  svg: SVGSVGElement,
  getGeom: () => RothChartGeometry | null,
  onAgeChange: (age: number | null) => void
): void {
  const resolveClientX = (clientX: number): number | null => {
    const geom = getGeom();
    if (!geom || geom.ages.length === 0) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * geom.W;
    const frac = Math.max(0, Math.min(1, (svgX - geom.padL) / Math.max(1, geom.plotW)));
    const idx = Math.min(geom.ages.length - 1, Math.floor(frac * geom.ages.length));
    return geom.ages[idx] ?? null;
  };

  svg.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    onAgeChange(resolveClientX(ev.clientX));
  });
  svg.addEventListener("pointerleave", () => onAgeChange(null));

  bindHorizontalTouchScrub(svg, classifyTouchScrubAxis, {
    onHorizontalMove: (clientX) => onAgeChange(resolveClientX(clientX)),
    onTap: (clientX) => onAgeChange(resolveClientX(clientX)),
  });

  let keyIdx = -1;
  svg.addEventListener("keydown", (ev) => {
    const geom = getGeom();
    if (!geom || geom.ages.length === 0) return;
    if (ev.key === "ArrowRight") {
      ev.preventDefault();
      keyIdx = keyIdx < 0 ? 0 : Math.min(geom.ages.length - 1, keyIdx + 1);
      onAgeChange(geom.ages[keyIdx] ?? null);
    } else if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      keyIdx = keyIdx < 0 ? geom.ages.length - 1 : Math.max(0, keyIdx - 1);
      onAgeChange(geom.ages[keyIdx] ?? null);
    } else if (ev.key === "Escape") {
      keyIdx = -1;
      onAgeChange(null);
    }
  });
}
