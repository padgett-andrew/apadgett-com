import {
  buildChartBandPath,
  buildChartLinePath,
  classifyTouchScrubAxis,
  computeChartLeftPad,
  computeXTickIndices,
} from "@apadgett/design/charts";
import { addSvgText, bindHorizontalTouchScrub, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";
import { formatCompactCurrency } from "./presets";
import type { MonteCarloResult } from "./types";

export const IDLE_MC_READOUT =
  "Hover, tap, or use arrow keys to inspect real portfolio percentiles by age";

export interface McFanGeometry {
  readonly W: number;
  readonly padL: number;
  readonly plotW: number;
  readonly ages: readonly number[];
  readonly mc: MonteCarloResult;
}

export function formatMcAgeReadout(mc: MonteCarloResult, age: number): string {
  const pt = mc.series.find((p) => p.age === age);
  if (!pt) return IDLE_MC_READOUT;
  return `Age ${pt.age} (${pt.year}): Median ${formatCompactCurrency(pt.p50)} · Middle 50% ${formatCompactCurrency(pt.p25)}–${formatCompactCurrency(pt.p75)} · Tough 10% ${formatCompactCurrency(pt.p10)}`;
}

function renderMcAxes(
  svg: SVGSVGElement,
  pts: MonteCarloResult["series"],
  yTicks: readonly number[],
  geom: {
    W: number;
    H: number;
    padL: number;
    padR: number;
    plotW: number;
    isCompact: boolean;
    xAt: (i: number) => number;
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

  for (const idx of computeXTickIndices(pts.length, geom.plotW, geom.isCompact ? 62 : 82)) {
    const pt = pts[idx];
    if (!pt) continue;
    addSvgText(svg, `Age ${pt.age}`, {
      x: geom.xAt(idx).toFixed(1),
      y: geom.H - 8,
      "text-anchor": "middle",
      class: pt.age === activeAge ? "lab-axis-label lab-axis-highlight" : "lab-axis-label",
    });
  }
}

function renderMcMarkers(
  svg: SVGSVGElement,
  pts: MonteCarloResult["series"],
  ages: readonly number[],
  targetRetirementAge: number,
  activeAge: number | null,
  geom: {
    H: number;
    padL: number;
    padT: number;
    padB: number;
    plotW: number;
    xAt: (i: number) => number;
    yOf: (v: number) => number;
  }
): void {
  const retIdx = ages.indexOf(targetRetirementAge);
  if (retIdx >= 0) {
    const rx = geom.xAt(retIdx);
    svg.appendChild(
      svgEl("line", {
        x1: rx.toFixed(1),
        y1: geom.padT,
        x2: rx.toFixed(1),
        y2: geom.H - geom.padB,
        class: "ret-fan-retire-line",
      })
    );
    const placeLeft = rx > geom.padL + geom.plotW * 0.72;
    addSvgText(svg, `Retire ${targetRetirementAge}`, {
      x: (placeLeft ? rx - 6 : rx + 6).toFixed(1),
      y: (geom.padT + 12).toFixed(1),
      "text-anchor": placeLeft ? "end" : "start",
      class: "lab-axis-label",
    });
  }

  const idx = activeAge !== null ? ages.indexOf(activeAge) : -1;
  const pt = idx >= 0 ? pts[idx] : undefined;
  if (!pt) return;
  const cx = geom.xAt(idx);
  svg.appendChild(
    svgEl("line", {
      x1: cx.toFixed(1),
      y1: geom.padT,
      x2: cx.toFixed(1),
      y2: geom.H - geom.padB,
      class: "scr-scrub-line",
    })
  );
  svg.appendChild(
    svgEl("circle", {
      cx: cx.toFixed(1),
      cy: geom.yOf(pt.p50).toFixed(1),
      r: 5.5,
      class: "ret-fan-dot-p50",
    })
  );
  svg.appendChild(
    svgEl("circle", {
      cx: cx.toFixed(1),
      cy: geom.yOf(pt.p10).toFixed(1),
      r: 4.5,
      class: "ret-fan-dot-p10",
    })
  );
}

export function renderMcFanChart(
  svg: SVGSVGElement,
  mc: MonteCarloResult,
  targetRetirementAge: number,
  activeAge: number | null = null
): McFanGeometry {
  const pts = mc.series;
  const ages = pts.map((p) => p.age);
  const W = measureSvgWidth(svg, 260, 700, 360);
  const isCompact = W < 440;
  const H = isCompact ? 255 : 285;

  const rawMax = Math.max(500_000, ...pts.map((p) => p.p90));
  const stepUnit = rawMax > 4_000_000 ? 1_000_000 : rawMax > 1_500_000 ? 500_000 : 250_000;
  const maxY = Math.ceil((rawMax * 1.05) / stepUnit) * stepUnit;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => maxY * f);
  const padL = computeChartLeftPad(
    yTicks.map((v) => (v === 0 ? "$0" : formatCompactCurrency(v))),
    isCompact ? 48 : 58
  );
  const padR = isCompact ? 14 : 20;
  const padT = 22;
  const padB = 34;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = H - padT - padB;
  const denom = Math.max(1, pts.length - 1);
  const xAt = (i: number) => padL + (i / denom) * plotW;
  const yOf = (v: number) => padT + (1 - Math.max(0, Math.min(maxY, v)) / maxY) * plotH;

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clearSvg(svg);

  renderMcAxes(svg, pts, yTicks, { W, H, padL, padR, plotW, isCompact, xAt, yOf }, activeAge);

  const outerBand = buildChartBandPath(
    pts.length,
    pts.map((p) => p.p10),
    pts.map((p) => p.p90),
    xAt,
    yOf,
    { curve: "monotone" }
  );
  if (outerBand) svg.appendChild(svgEl("path", { d: outerBand, class: "ret-fan-outer" }));

  const innerBand = buildChartBandPath(
    pts.length,
    pts.map((p) => p.p25),
    pts.map((p) => p.p75),
    xAt,
    yOf,
    { curve: "monotone" }
  );
  if (innerBand) svg.appendChild(svgEl("path", { d: innerBand, class: "ret-fan-inner" }));

  const p10Path = buildChartLinePath(
    pts.map((p) => p.p10),
    xAt,
    yOf,
    { curve: "monotone" }
  );
  if (p10Path) svg.appendChild(svgEl("path", { d: p10Path, class: "ret-fan-p10" }));

  const p50Path = buildChartLinePath(
    pts.map((p) => p.p50),
    xAt,
    yOf,
    { curve: "monotone" }
  );
  if (p50Path) svg.appendChild(svgEl("path", { d: p50Path, class: "ret-fan-p50" }));

  renderMcMarkers(svg, pts, ages, targetRetirementAge, activeAge, {
    H,
    padL,
    padT,
    padB,
    plotW,
    xAt,
    yOf,
  });

  return { W, padL, plotW, ages, mc };
}

export function bindMcChartScrub(
  svg: SVGSVGElement,
  getGeom: () => McFanGeometry | null,
  onAgeChange: (age: number | null) => void
): void {
  const resolveClientX = (clientX: number): number | null => {
    const geom = getGeom();
    if (!geom || geom.ages.length === 0) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * geom.W;
    const frac = Math.max(0, Math.min(1, (svgX - geom.padL) / Math.max(1, geom.plotW)));
    const idx = Math.round(frac * (geom.ages.length - 1));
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
