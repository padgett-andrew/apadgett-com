import {
  buildChartLinePath,
  computeChartLeftPad,
  computeXTickIndices,
} from "@apadgett/design/charts";
import { addSvgText, clearSvg, measureSvgWidth, observeElementWidth, svgEl } from "../lib/svg";
import { bindAxisScrub } from "./chart-scrub";
import type { PayoffCurveData, PayoffPoint } from "./types";

interface PayoffLayout {
  W: number;
  H: number;
  isCompact: boolean;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  plotW: number;
  plotH: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  xOfReturn: (ret: number) => number;
  yOfReturn: (ret: number) => number;
}

interface PayoffChartRenderState {
  readonly points: readonly PayoffPoint[];
  readonly layout: PayoffLayout;
  readonly focusLayer: SVGGElement;
  readonly W: number;
  readonly padL: number;
  readonly plotW: number;
}

const DEFAULT_FOCUS_RETURN = 0.2;

export const IDLE_PAYOFF_READOUT =
  "Hover, tap, or use arrow keys to compare 1-year returns across market swings";

export function buildPayoffPoints(curve: PayoffCurveData): PayoffPoint[] {
  const len = curve.sp500_total_return.length;
  const out: PayoffPoint[] = [];
  for (let i = 0; i < len; i++) {
    out.push({
      sp500TotalReturn: curve.sp500_total_return[i] ?? 0,
      indexFund: curve.index_fund[i] ?? 0,
      rilaBuffer: curve.rila_10_buffer[i] ?? 0,
      fiaFloor: curve.fia_0_floor[i] ?? 0,
      fixedTreasury: curve.fixed_treasury[i] ?? 0,
    });
  }
  return out;
}

function fmtSignedReturn(frac: number, decimals = 1): string {
  const pct = frac * 100;
  if (Math.abs(pct) < 0.05) return "0.0%";
  const sign = pct > 0 ? "+" : "−";
  return `${sign}${Math.abs(pct).toFixed(decimals)}%`;
}

function fmtAxisReturn(frac: number): string {
  const pct = Math.round(frac * 100);
  if (pct === 0) return "0%";
  return pct > 0 ? `+${pct}%` : `−${Math.abs(pct)}%`;
}

export function formatPayoffReadout(pt: PayoffPoint): string {
  return `S&P 500 ${fmtAxisReturn(pt.sp500TotalReturn)} · Index ${fmtSignedReturn(pt.indexFund)} · RILA ${fmtSignedReturn(pt.rilaBuffer)} · FIA ${fmtSignedReturn(pt.fiaFloor)} · Fixed ${fmtSignedReturn(pt.fixedTreasury)}`;
}

function nearestPayoffIndex(points: readonly PayoffPoint[], targetReturn: number): number {
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (!pt) continue;
    const dist = Math.abs(pt.sp500TotalReturn - targetReturn);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function renderPayoffAxes(
  layer: Element,
  points: readonly PayoffPoint[],
  yTicks: readonly number[],
  layout: PayoffLayout
): void {
  for (const val of yTicks) {
    const y = layout.yOfReturn(val);
    layer.appendChild(
      svgEl("line", {
        x1: layout.padL,
        y1: y.toFixed(1),
        x2: layout.padL + layout.plotW,
        y2: y.toFixed(1),
        class: Math.abs(val) < 1e-6 ? "lab-zero-line" : "lab-grid-line",
      })
    );
    addSvgText(layer, fmtAxisReturn(val), {
      x: layout.padL - 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
  }

  const tickIndices = computeXTickIndices(points.length, layout.plotW, layout.isCompact ? 56 : 70);
  for (const idx of tickIndices) {
    const pt = points[idx];
    if (!pt) continue;
    const x = layout.xOfReturn(pt.sp500TotalReturn);
    layer.appendChild(
      svgEl("line", {
        x1: x.toFixed(1),
        y1: layout.padT,
        x2: x.toFixed(1),
        y2: layout.padT + layout.plotH,
        class: Math.abs(pt.sp500TotalReturn) < 1e-6 ? "lab-zero-line" : "lab-grid-line",
      })
    );
    addSvgText(layer, fmtAxisReturn(pt.sp500TotalReturn), {
      x: x.toFixed(1),
      y: layout.H - 8,
      "text-anchor": "middle",
      class: "lab-axis-label",
    });
  }
}

function renderPayoffFocus(
  layer: SVGGElement,
  points: readonly PayoffPoint[],
  scrubIdx: number | null,
  layout: PayoffLayout
): void {
  clearSvg(layer);
  const targetIdx = scrubIdx ?? nearestPayoffIndex(points, DEFAULT_FOCUS_RETURN);
  const pt = points[targetIdx];
  if (!pt) return;

  const mx = layout.xOfReturn(pt.sp500TotalReturn);
  const yIndex = layout.yOfReturn(pt.indexFund);
  const yRila = layout.yOfReturn(pt.rilaBuffer);
  const yFia = layout.yOfReturn(pt.fiaFloor);
  const yFixed = layout.yOfReturn(pt.fixedTreasury);

  layer.appendChild(
    svgEl("line", {
      x1: mx.toFixed(1),
      y1: layout.padT,
      x2: mx.toFixed(1),
      y2: layout.padT + layout.plotH,
      class: scrubIdx === null ? "lab-marker-line" : "spia-scrub-line",
    })
  );

  layer.appendChild(
    svgEl("circle", { cx: mx.toFixed(1), cy: yFixed.toFixed(1), r: 4, class: "spia-dot-sage" })
  );
  layer.appendChild(
    svgEl("circle", { cx: mx.toFixed(1), cy: yFia.toFixed(1), r: 4.5, class: "spia-dot-amber" })
  );
  layer.appendChild(
    svgEl("circle", { cx: mx.toFixed(1), cy: yRila.toFixed(1), r: 4.5, class: "spia-dot-teal" })
  );
  layer.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: yIndex.toFixed(1),
      r: scrubIdx === null ? 5 : 6,
      class: "spia-dot-accent",
    })
  );

  const label = layout.isCompact
    ? `S&P ${fmtAxisReturn(pt.sp500TotalReturn)} · FIA ${fmtSignedReturn(pt.fiaFloor)}`
    : `S&P ${fmtAxisReturn(pt.sp500TotalReturn)} · RILA ${fmtSignedReturn(pt.rilaBuffer)} · FIA ${fmtSignedReturn(pt.fiaFloor)}`;
  const estW = label.length * 7.4 + 10;
  const minLeft = layout.padL + 4;
  const maxRight = layout.padL + layout.plotW - 4;
  const placeLeft = mx + 10 + estW > maxRight || mx > layout.padL + layout.plotW * 0.54;
  const labelX = placeLeft
    ? Math.max(minLeft + estW, Math.min(maxRight, mx - 10))
    : Math.max(minLeft, Math.min(maxRight - estW, mx + 10));

  const curves = [yIndex, yRila, yFia, yFixed];
  const topBound = layout.padT + 14;
  const bottomBound = layout.padT + layout.plotH - 8;
  const candidates = [
    topBound,
    Math.max(topBound, Math.min(bottomBound, Math.min(...curves) - 16)),
    Math.max(topBound, Math.min(bottomBound, Math.max(...curves) + 20)),
    bottomBound,
  ];
  let labelY = topBound;
  let bestClearance = -1;
  for (const candY of candidates) {
    const midY = candY - 4;
    const minDist = Math.min(...curves.map((cy) => Math.abs(midY - cy)));
    if (minDist > bestClearance) {
      bestClearance = minDist;
      labelY = candY;
    }
  }

  const boxX = placeLeft ? labelX - estW + 2 : labelX - 4;
  layer.appendChild(
    svgEl("rect", {
      x: boxX.toFixed(1),
      y: (labelY - 12).toFixed(1),
      width: (estW + 2).toFixed(1),
      height: 16,
      rx: 3,
      class: "spia-callout-bg",
    })
  );
  addSvgText(layer, label, {
    x: labelX.toFixed(1),
    y: labelY.toFixed(1),
    "text-anchor": placeLeft ? "end" : "start",
    class: "spia-halo-label",
  });
}

function renderPayoffChart(
  svg: SVGSVGElement,
  points: readonly PayoffPoint[],
  scrubIdx: number | null = null
): PayoffChartRenderState {
  const W = measureSvgWidth(svg, 240, 680, 340);
  const isCompact = W < 440;
  const H = isCompact ? 240 : 270;

  const yTicks = [-0.4, -0.2, 0, 0.2, 0.4];
  const minY = -0.45;
  const maxY = 0.45;
  const minX = points[0]?.sp500TotalReturn ?? -0.4;
  const maxX = points[points.length - 1]?.sp500TotalReturn ?? 0.4;
  const xSpan = Math.max(0.01, maxX - minX);
  const ySpan = maxY - minY;

  const padL = computeChartLeftPad(
    yTicks.map((v) => fmtAxisReturn(v)),
    44
  );
  const padR = isCompact ? 24 : 26;
  const padT = 18;
  const padB = 32;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = H - padT - padB;

  const xOfReturn = (ret: number) =>
    padL + (Math.max(0, Math.min(xSpan, ret - minX)) / xSpan) * plotW;
  const yOfReturn = (ret: number) =>
    padT + (1 - Math.max(0, Math.min(1, (ret - minY) / ySpan))) * plotH;

  const layout: PayoffLayout = {
    W,
    H,
    isCompact,
    padL,
    padR,
    padT,
    padB,
    plotW,
    plotH,
    minX,
    maxX,
    minY,
    maxY,
    xOfReturn,
    yOfReturn,
  };

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clearSvg(svg);

  const baseLayer = svgEl("g", { "data-layer": "base" });
  renderPayoffAxes(baseLayer, points, yTicks, layout);

  const xAt = (i: number) => xOfReturn(points[i]?.sp500TotalReturn ?? minX);
  const fixedPath = buildChartLinePath(
    points.map((pt) => pt.fixedTreasury),
    xAt,
    yOfReturn
  );
  const fiaPath = buildChartLinePath(
    points.map((pt) => pt.fiaFloor),
    xAt,
    yOfReturn
  );
  const rilaPath = buildChartLinePath(
    points.map((pt) => pt.rilaBuffer),
    xAt,
    yOfReturn
  );
  const indexPath = buildChartLinePath(
    points.map((pt) => pt.indexFund),
    xAt,
    yOfReturn
  );

  if (fixedPath)
    baseLayer.appendChild(svgEl("path", { d: fixedPath, class: "spia-curve-treasury" }));
  if (fiaPath) baseLayer.appendChild(svgEl("path", { d: fiaPath, class: "spia-curve-fia" }));
  if (rilaPath) baseLayer.appendChild(svgEl("path", { d: rilaPath, class: "spia-curve-rila" }));
  if (indexPath) baseLayer.appendChild(svgEl("path", { d: indexPath, class: "spia-curve-index" }));
  svg.appendChild(baseLayer);

  const focusLayer = svgEl("g", { "data-layer": "focus" }) as SVGGElement;
  svg.appendChild(focusLayer);
  renderPayoffFocus(focusLayer, points, scrubIdx, layout);

  return { points, layout, focusLayer, W, padL, plotW };
}

export function initPayoffChart(curve: PayoffCurveData): void {
  const svg = document.getElementById("spia-payoff-svg");
  const readout = document.getElementById("spia-payoff-readout");
  if (!(svg instanceof SVGSVGElement) || !(readout instanceof HTMLElement)) return;

  const points = buildPayoffPoints(curve);
  if (points.length === 0) return;

  const defaultIdx = nearestPayoffIndex(points, DEFAULT_FOCUS_RETURN);
  let scrubIdx: number | null = null;
  let state: PayoffChartRenderState | null = null;

  const updateReadout = (idx: number | null): void => {
    const pt = idx !== null ? (points[idx] ?? null) : null;
    readout.textContent = pt ? formatPayoffReadout(pt) : IDLE_PAYOFF_READOUT;
  };

  const render = (): void => {
    state = renderPayoffChart(svg, points, scrubIdx);
    updateReadout(scrubIdx);
  };

  bindAxisScrub<number>(svg, {
    getGeometry: () => state,
    fracToValue: (frac) => Math.round(frac * (points.length - 1)),
    getCurrentValue: () => scrubIdx ?? defaultIdx,
    getScrubValue: () => scrubIdx,
    stepValue: (key, cur, shift) => {
      const step = shift ? 5 : 1;
      if (key === "ArrowLeft" || key === "ArrowDown") return Math.max(0, cur - step);
      if (key === "ArrowRight" || key === "ArrowUp") return Math.min(points.length - 1, cur + step);
      if (key === "Home") return 0;
      if (key === "End") return points.length - 1;
      return null;
    },
    isSameValue: (a, b) => a === b,
    onScrub: (idx) => {
      scrubIdx = idx;
      if (state) renderPayoffFocus(state.focusLayer, state.points, scrubIdx, state.layout);
      else state = renderPayoffChart(svg, points, scrubIdx);
      updateReadout(scrubIdx);
    },
  });

  render();
  observeElementWidth(
    svg,
    () => measureSvgWidth(svg, 240, 680, 340),
    () => render(),
    2
  );
}
