import {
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
  readonly useBase: boolean;
  readonly W: number;
  readonly padL: number;
  readonly plotW: number;
  readonly minAge: number;
  readonly maxAge: number;
}

const planIncome = (pt: TrajectoryPoint, useBase: boolean): number =>
  useBase ? pt.incomeBaseNoAnnuity : pt.incomeOptimalSpia;

function niceIncomeCeiling(maxVal: number): number {
  const safe = Math.max(20_000, maxVal * 1.12);
  const step =
    safe <= 60_000 ? 10_000 : safe <= 150_000 ? 20_000 : safe <= 400_000 ? 50_000 : 100_000;
  return Math.ceil(safe / step) * step;
}

function formatAxisDollars(val: number): string {
  if (val === 0) return "$0";
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  return `$${Math.round(val / 1_000)}k`;
}

function svgLine(
  layer: Element,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cls: string
): void {
  layer.appendChild(
    svgEl("line", {
      x1: x1.toFixed(1),
      y1: y1.toFixed(1),
      x2: x2.toFixed(1),
      y2: y2.toFixed(1),
      class: cls,
    })
  );
}

function renderIncomeAxes(
  layer: Element,
  trajectory: readonly TrajectoryPoint[],
  yTicks: readonly number[],
  layout: IncomeLayout
): void {
  for (const val of yTicks) {
    const y = layout.yOfIncome(val);
    svgLine(layer, layout.padL, y, layout.padL + layout.plotW, y, "lab-grid-line");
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
    svgLine(layer, x, layout.padT, x, layout.padT + layout.plotH, "lab-grid-line");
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
  layout: IncomeLayout,
  useBase: boolean
): void {
  clearSvg(layer);
  const defaultAge = Math.min(layout.maxAge, Math.max(layout.minAge, params.planningAge));
  const targetAge = scrubAge ?? defaultAge;
  const pt = trajectory.find((item) => item.age === targetAge) ?? trajectory[trajectory.length - 1];
  if (!pt) return;

  const planVal = planIncome(pt, useBase);
  const compIncome = pt.incomePreSsBridge ?? pt.incomeTipsLadder;
  const mx = layout.xOfAge(pt.age);
  const yPartial = layout.yOfIncome(planVal);
  const yComp = layout.yOfIncome(compIncome);
  const yFull = layout.yOfIncome(pt.incomeFullSpia);
  const ySurv = layout.yOfSurvival(pt.survivalBuyer);
  const yTarget = layout.yOfIncome(params.targetAnnualSpending);

  svgLine(
    layer,
    mx,
    layout.padT,
    mx,
    layout.padT + layout.plotH,
    scrubAge === null ? "lab-marker-line" : "spia-scrub-line"
  );

  const dots: ReadonlyArray<readonly [number, number, string]> = [
    [ySurv, 4, "spia-dot-sage"],
    [yFull, 4.5, "spia-dot-amber"],
    [yComp, 4.5, "spia-dot-teal"],
    [yPartial, scrubAge === null ? 5 : 6, "spia-dot-accent"],
  ];
  for (const [cy, r, cls] of dots) {
    layer.appendChild(svgEl("circle", { cx: mx.toFixed(1), cy: cy.toFixed(1), r, class: cls }));
  }

  const alivePct = Math.round(pt.survivalBuyer * 100);
  const label =
    scrubAge === null
      ? `Age ${pt.age} · ${alivePct}% alive`
      : `Age ${pt.age} · ${formatCompactDollars(planVal)} · ${alivePct}%`;
  const estW = label.length * 7.5 + 10;
  const maxRight = layout.padL + layout.plotW - 4;
  const minLeft = layout.padL + 4;
  const placeLeft = mx + 10 + estW > maxRight || mx > layout.padL + layout.plotW * 0.58;
  const labelX = placeLeft
    ? Math.max(minLeft + estW, Math.min(maxRight, mx - 10))
    : Math.max(minLeft, Math.min(maxRight - estW, mx + 10));

  const curves = [yPartial, yComp, yFull, ySurv, yTarget];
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
    const minDist = Math.min(...curves.map((cy) => Math.abs(candY - 4 - cy)));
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
  renderIncomeFocus(
    state.focusLayer,
    state.trajectory,
    params,
    scrubAge,
    state.layout,
    state.useBase
  );
}

function renderSsOverlay(layer: Element, params: SpiaParams, layout: IncomeLayout): void {
  if (params.ssAnnualReal <= 0 || params.ssStartAge > layout.maxAge) return;
  const x0 = layout.xOfAge(Math.max(layout.minAge, params.ssStartAge));
  const w = Math.max(0, layout.xOfAge(layout.maxAge) - x0);
  const y = layout.yOfIncome(params.ssAnnualReal);
  const h = Math.max(0, layout.padT + layout.plotH - y);
  if (w <= 0 || h <= 0) return;
  layer.appendChild(
    svgEl("rect", {
      x: x0.toFixed(1),
      y: y.toFixed(1),
      width: w.toFixed(1),
      height: h.toFixed(1),
      class: "spia-ss-area",
    })
  );
  if (params.purchaseAge >= params.ssStartAge) return;
  svgLine(layer, x0, layout.padT, x0, layout.padT + layout.plotH, "spia-avg-health-line");
  addSvgText(layer, `Social Security ${params.ssStartAge}`, {
    x: x0.toFixed(1),
    y: (layout.padT - 8).toFixed(1),
    "text-anchor": "middle",
    class: "spia-regime-label",
  });
}

function renderTargetLine(
  layer: Element,
  trajectory: readonly TrajectoryPoint[],
  params: SpiaParams,
  layout: IncomeLayout,
  useBase: boolean
): void {
  const yT = layout.yOfIncome(params.targetAnnualSpending);
  svgLine(layer, layout.padL, yT, layout.padL + layout.plotW, yT, "spia-target-line");
  const text = `Target ${formatCompactDollars(params.targetAnnualSpending)}`;
  const near = trajectory.slice(0, Math.min(6, trajectory.length));
  const ys = near.flatMap((pt) => [
    layout.yOfIncome(planIncome(pt, useBase)),
    layout.yOfIncome(pt.incomePreSsBridge ?? pt.incomeTipsLadder),
    layout.yOfIncome(pt.incomeFullSpia),
  ]);
  const aboveY = Math.max(layout.padT + 14, yT - 7);
  const belowY = Math.min(layout.padT + layout.plotH - 6, yT + 16);
  const dAbove = ys.length ? Math.min(...ys.map((cy) => Math.abs(aboveY - 4 - cy))) : 100;
  const dBelow = ys.length ? Math.min(...ys.map((cy) => Math.abs(belowY - 4 - cy))) : 100;
  const labelY = yT < layout.padT + 22 ? belowY : dBelow > dAbove + 2 ? belowY : aboveY;
  const labelX = layout.padL + 6;
  layer.appendChild(
    svgEl("rect", {
      x: (labelX - 3).toFixed(1),
      y: (labelY - 12).toFixed(1),
      width: (text.length * 7.2 + 8).toFixed(1),
      height: 15,
      rx: 3,
      class: "spia-callout-bg",
    })
  );
  addSvgText(layer, text, {
    x: labelX.toFixed(1),
    y: labelY.toFixed(1),
    "text-anchor": "start",
    class: "spia-target-label",
  });
}

function renderIncomeSeries(
  layer: Element,
  trajectory: readonly TrajectoryPoint[],
  layout: IncomeLayout,
  useBase: boolean
): void {
  const xAt = (i: number) => layout.xOfAge(trajectory[i]?.age ?? layout.minAge);
  const series: ReadonlyArray<readonly [number[], (v: number) => number, string]> = [
    [trajectory.map((pt) => pt.survivalBuyer), layout.yOfSurvival, "spia-curve-survival"],
    [trajectory.map((pt) => pt.incomeFullSpia), layout.yOfIncome, "spia-curve-full"],
    [
      trajectory.map((pt) => pt.incomePreSsBridge ?? pt.incomeTipsLadder),
      layout.yOfIncome,
      "spia-curve-tips",
    ],
    [trajectory.map((pt) => planIncome(pt, useBase)), layout.yOfIncome, "spia-curve-partial"],
  ];
  for (const [vals, yFn, cls] of series) {
    const d = buildChartLinePath(vals, xAt, yFn);
    if (d) layer.appendChild(svgEl("path", { d, class: cls }));
  }
}

export function renderIncomeChart(
  svg: SVGSVGElement,
  trajectory: readonly TrajectoryPoint[],
  params: SpiaParams,
  scrubAge: number | null = null,
  useBase = false
): IncomeChartRenderState {
  const W = measureSvgWidth(svg, 240, 680, 340);
  const isCompact = W < 440;
  const H = isCompact ? 245 : 275;
  let maxRaw = Math.max(20_000, params.targetAnnualSpending);
  for (const pt of trajectory) {
    maxRaw = Math.max(
      maxRaw,
      pt.incomeTipsLadder,
      pt.incomePreSsBridge ?? 0,
      planIncome(pt, useBase),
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
  const padT = 24;
  const padB = 32;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = H - padT - padB;
  const minAge = trajectory[0]?.age ?? params.purchaseAge;
  const maxAge = trajectory[trajectory.length - 1]?.age ?? 100;
  const ageSpan = Math.max(1, maxAge - minAge);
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
    xOfAge: (age) => padL + (Math.max(0, Math.min(ageSpan, age - minAge)) / ageSpan) * plotW,
    yOfIncome: (dollars) => padT + (1 - Math.max(0, Math.min(1, dollars / maxIncome))) * plotH,
    yOfSurvival: (prob) => padT + (1 - Math.max(0, Math.min(1, prob))) * plotH,
  };

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clearSvg(svg);
  const baseLayer = svgEl("g", { "data-layer": "base" });
  renderIncomeAxes(baseLayer, trajectory, yTicks, layout);
  renderSsOverlay(baseLayer, params, layout);
  renderTargetLine(baseLayer, trajectory, params, layout, useBase);
  renderIncomeSeries(baseLayer, trajectory, layout, useBase);
  svg.appendChild(baseLayer);

  const focusLayer = svgEl("g", { "data-layer": "focus" }) as SVGGElement;
  svg.appendChild(focusLayer);
  renderIncomeFocus(focusLayer, trajectory, params, scrubAge, layout, useBase);

  const ageRefPt =
    trajectory.find((pt) => pt.age === params.planningAge) ?? trajectory[trajectory.length - 1];
  if (ageRefPt) {
    const compName = ageRefPt.incomePreSsBridge !== null ? "bridge plus stocks" : "bond ladder";
    const compVal = ageRefPt.incomePreSsBridge ?? ageRefPt.incomeTipsLadder;
    svg.setAttribute(
      "aria-label",
      `Annual after-tax income and survival probability from age ${minAge} to ${maxAge}, against a ${formatCompactDollars(params.targetAnnualSpending)} spending target. At age ${ageRefPt.age}, ${Math.round(ageRefPt.survivalBuyer * 100)}% remain alive with ${formatCompactDollars(planIncome(ageRefPt, useBase))} per year under the suggested split versus ${formatCompactDollars(compVal)} under the ${compName}. Use left and right arrow keys to inspect each age.`
    );
  }
  return { trajectory, layout, focusLayer, useBase, W, padL, plotW, minAge, maxAge };
}
