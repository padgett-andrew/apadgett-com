import {
  buildChartAreaPath,
  buildChartLinePath,
  computeChartLeftPad,
  computeXTickIndices,
} from "@apadgett/design/charts";
import { addSvgText, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";
import { formatCompactDollars } from "./copy";
import type { SpiaParams, TrajectoryPoint } from "./types";

interface IncomeLayout {
  W: number;
  H: number;
  isCompact: boolean;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  plotW: number;
  plotH: number;
  minAge: number;
  maxAge: number;
  maxIncome: number;
  xOfAge: (age: number) => number;
  yOfIncome: (dollars: number) => number;
  yOfSurvival: (prob: number) => number;
}

export interface IncomeChartRenderState {
  readonly trajectory: readonly TrajectoryPoint[];
  readonly layout: IncomeLayout;
  readonly focusLayer: SVGGElement;
  readonly W: number;
  readonly padL: number;
  readonly plotW: number;
  readonly minAge: number;
  readonly maxAge: number;
}

function niceIncomeCeiling(maxVal: number): number {
  const safe = Math.max(20_000, maxVal * 1.12);
  const step = safe <= 60_000 ? 10_000 : safe <= 150_000 ? 20_000 : 50_000;
  return Math.ceil(safe / step) * step;
}

function formatAxisDollars(val: number): string {
  if (val === 0) return "$0";
  return `$${Math.round(val / 1_000)}k`;
}

function renderIncomeAxes(
  layer: Element,
  trajectory: readonly TrajectoryPoint[],
  yTicks: readonly number[],
  layout: IncomeLayout
): void {
  for (const val of yTicks) {
    const y = layout.yOfIncome(val);
    layer.appendChild(
      svgEl("line", {
        x1: layout.padL,
        y1: y.toFixed(1),
        x2: layout.padL + layout.plotW,
        y2: y.toFixed(1),
        class: "lab-grid-line",
      })
    );
    addSvgText(layer, formatAxisDollars(val), {
      x: layout.padL - 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
  }

  for (const pct of [0, 0.5, 1]) {
    const y = layout.yOfSurvival(pct);
    addSvgText(layer, `${Math.round(pct * 100)}%`, {
      x: layout.padL + layout.plotW + 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "start",
      class: "spia-axis-label-right",
    });
  }

  const tickIndices = computeXTickIndices(
    trajectory.length,
    layout.plotW,
    layout.isCompact ? 54 : 68
  );
  for (const idx of tickIndices) {
    const pt = trajectory[idx];
    if (!pt) continue;
    const x = layout.xOfAge(pt.age);
    layer.appendChild(
      svgEl("line", {
        x1: x.toFixed(1),
        y1: layout.padT,
        x2: x.toFixed(1),
        y2: layout.padT + layout.plotH,
        class: "lab-grid-line",
      })
    );
    addSvgText(layer, String(pt.age), {
      x: x.toFixed(1),
      y: layout.H - 8,
      "text-anchor": "middle",
      class: "lab-axis-label",
    });
  }
}

function renderIncomeFocus(
  layer: SVGGElement,
  trajectory: readonly TrajectoryPoint[],
  params: SpiaParams,
  scrubAge: number | null,
  layout: IncomeLayout
): void {
  clearSvg(layer);
  const defaultAge = Math.min(layout.maxAge, Math.max(layout.minAge, params.planningAge));
  const targetAge = scrubAge ?? defaultAge;
  const pt = trajectory.find((item) => item.age === targetAge) ?? trajectory[trajectory.length - 1];
  if (!pt) return;

  const mx = layout.xOfAge(pt.age);
  const yPartial = layout.yOfIncome(pt.incomeOptimalSpia);
  const yTips = layout.yOfIncome(pt.incomeTipsLadder);
  const yFull = layout.yOfIncome(pt.incomeFullSpia);
  const ySurv = layout.yOfSurvival(pt.survivalBuyer);

  layer.appendChild(
    svgEl("line", {
      x1: mx.toFixed(1),
      y1: layout.padT,
      x2: mx.toFixed(1),
      y2: layout.padT + layout.plotH,
      class: scrubAge === null ? "lab-marker-line" : "spia-scrub-line",
    })
  );

  layer.appendChild(
    svgEl("circle", { cx: mx.toFixed(1), cy: ySurv.toFixed(1), r: 4, class: "spia-dot-sage" })
  );
  layer.appendChild(
    svgEl("circle", { cx: mx.toFixed(1), cy: yFull.toFixed(1), r: 4.5, class: "spia-dot-amber" })
  );
  layer.appendChild(
    svgEl("circle", { cx: mx.toFixed(1), cy: yTips.toFixed(1), r: 4.5, class: "spia-dot-teal" })
  );
  layer.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: yPartial.toFixed(1),
      r: scrubAge === null ? 5 : 6,
      class: "spia-dot-accent",
    })
  );

  const alivePct = Math.round(pt.survivalBuyer * 100);
  const label =
    scrubAge === null
      ? `Age ${pt.age} · ${alivePct}% alive`
      : `Age ${pt.age} · ${formatCompactDollars(pt.incomeOptimalSpia)} · ${alivePct}%`;
  const estW = label.length * 7.5 + 10;
  const maxRight = layout.padL + layout.plotW - 4;
  const minLeft = layout.padL + 4;
  const placeLeft = mx + 10 + estW > maxRight || mx > layout.padL + layout.plotW * 0.58;
  const labelX = placeLeft
    ? Math.max(minLeft + estW, Math.min(maxRight, mx - 10))
    : Math.max(minLeft, Math.min(maxRight - estW, mx + 10));

  const curves = [yPartial, yTips, yFull, ySurv];
  const topBound = layout.padT + 14;
  const bottomBound = layout.padT + layout.plotH - 8;
  const candidates = [
    topBound,
    Math.max(topBound, Math.min(bottomBound, Math.min(...curves) - 14)),
    Math.max(topBound, Math.min(bottomBound, Math.max(...curves) + 18)),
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

export function updateIncomeChartFocus(
  state: IncomeChartRenderState,
  params: SpiaParams,
  scrubAge: number | null
): void {
  renderIncomeFocus(state.focusLayer, state.trajectory, params, scrubAge, state.layout);
}

export function renderIncomeChart(
  svg: SVGSVGElement,
  trajectory: readonly TrajectoryPoint[],
  params: SpiaParams,
  scrubAge: number | null = null
): IncomeChartRenderState {
  const W = measureSvgWidth(svg, 240, 680, 340);
  const isCompact = W < 440;
  const H = isCompact ? 245 : 275;

  let maxRaw = 20_000;
  for (const pt of trajectory) {
    maxRaw = Math.max(
      maxRaw,
      pt.incomeTipsLadder,
      pt.incomeOptimalSpia,
      pt.incomeFullSpia,
      pt.incomeSsFloor
    );
  }
  const maxIncome = niceIncomeCeiling(maxRaw);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => maxIncome * f);
  const padL = computeChartLeftPad(
    yTicks.map((v) => formatAxisDollars(v)),
    44
  );
  const padR = isCompact ? 38 : 44;
  const padT = 22;
  const padB = 32;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = H - padT - padB;

  const minAge = trajectory[0]?.age ?? params.purchaseAge;
  const maxAge = trajectory[trajectory.length - 1]?.age ?? 100;
  const ageSpan = Math.max(1, maxAge - minAge);
  const xOfAge = (age: number) =>
    padL + (Math.max(0, Math.min(ageSpan, age - minAge)) / ageSpan) * plotW;
  const yOfIncome = (dollars: number) =>
    padT + (1 - Math.max(0, Math.min(1, dollars / maxIncome))) * plotH;
  const yOfSurvival = (prob: number) => padT + (1 - Math.max(0, Math.min(1, prob))) * plotH;

  const layout: IncomeLayout = {
    W,
    H,
    isCompact,
    padL,
    padR,
    padT,
    padB,
    plotW,
    plotH,
    minAge,
    maxAge,
    maxIncome,
    xOfAge,
    yOfIncome,
    yOfSurvival,
  };

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clearSvg(svg);

  const baseLayer = svgEl("g", { "data-layer": "base" });
  renderIncomeAxes(baseLayer, trajectory, yTicks, layout);

  const xAt = (i: number) => xOfAge(trajectory[i]?.age ?? minAge);
  const ssArea = buildChartAreaPath(
    trajectory.map((pt) => pt.incomeSsFloor),
    xAt,
    yOfIncome,
    padT + plotH
  );
  if (ssArea) {
    baseLayer.appendChild(svgEl("path", { d: ssArea, class: "spia-ss-area" }));
  }

  const survPath = buildChartLinePath(
    trajectory.map((pt) => pt.survivalBuyer),
    xAt,
    yOfSurvival
  );
  const fullPath = buildChartLinePath(
    trajectory.map((pt) => pt.incomeFullSpia),
    xAt,
    yOfIncome
  );
  const tipsPath = buildChartLinePath(
    trajectory.map((pt) => pt.incomeTipsLadder),
    xAt,
    yOfIncome
  );
  const partialPath = buildChartLinePath(
    trajectory.map((pt) => pt.incomeOptimalSpia),
    xAt,
    yOfIncome
  );

  if (survPath) baseLayer.appendChild(svgEl("path", { d: survPath, class: "spia-curve-survival" }));
  if (fullPath) baseLayer.appendChild(svgEl("path", { d: fullPath, class: "spia-curve-full" }));
  if (tipsPath) baseLayer.appendChild(svgEl("path", { d: tipsPath, class: "spia-curve-tips" }));
  if (partialPath) {
    baseLayer.appendChild(svgEl("path", { d: partialPath, class: "spia-curve-partial" }));
  }
  svg.appendChild(baseLayer);

  const focusLayer = svgEl("g", { "data-layer": "focus" }) as SVGGElement;
  svg.appendChild(focusLayer);
  renderIncomeFocus(focusLayer, trajectory, params, scrubAge, layout);

  const age95Pt =
    trajectory.find((pt) => pt.age === params.planningAge) ?? trajectory[trajectory.length - 1];
  if (age95Pt) {
    svg.setAttribute(
      "aria-label",
      `Annual real income and survival probability from age ${minAge} to ${maxAge}. At age ${age95Pt.age}, ${Math.round(age95Pt.survivalBuyer * 100)}% remain alive with ${formatCompactDollars(age95Pt.incomeOptimalSpia)} per year under the partial annuity versus ${formatCompactDollars(age95Pt.incomeTipsLadder)} under the bond ladder. Use left and right arrow keys to inspect each age.`
    );
  }

  return { trajectory, layout, focusLayer, W, padL, plotW, minAge, maxAge };
}
