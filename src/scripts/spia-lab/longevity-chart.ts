import {
  buildChartLinePath,
  computeChartLeftPad,
  computeXTickIndices,
} from "@apadgett/design/charts";
import { addSvgText, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";
import { formatValuePerDollar } from "./copy";
import { buildHealthSweep, evaluateHealthPoint } from "./math";
import { MAX_HEALTH_MULT, MIN_HEALTH_MULT } from "./mortality";
import type { HealthSweepPoint, SpiaEvaluation, SpiaParams } from "./types";

interface LongevityLayout {
  W: number;
  H: number;
  isCompact: boolean;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  plotW: number;
  plotH: number;
  minMwr: number;
  maxMwr: number;
  xOfHealth: (h: number) => number;
  yOfMwr: (mwr: number) => number;
  yOfShare: (share: number) => number;
}

export interface LongevityChartRenderState {
  readonly points: readonly HealthSweepPoint[];
  readonly layout: LongevityLayout;
  readonly focusLayer: SVGGElement;
  readonly W: number;
  readonly padL: number;
  readonly plotW: number;
}

/** Map [0, 1] left-to-right plot fraction to health multiplier (left = shorter life 1.60x, right = longer life 0.65x). */
export function fracToHealthMultiplier(frac: number): number {
  const clamped = Math.max(0, Math.min(1, frac));
  const raw = MAX_HEALTH_MULT - clamped * (MAX_HEALTH_MULT - MIN_HEALTH_MULT);
  return Math.round(raw * 100) / 100;
}

function renderLongevityAxes(
  layer: Element,
  ordered: readonly HealthSweepPoint[],
  mwrTicks: readonly number[],
  layout: LongevityLayout
): void {
  for (const val of mwrTicks) {
    const y = layout.yOfMwr(val);
    layer.appendChild(
      svgEl("line", {
        x1: layout.padL,
        y1: y.toFixed(1),
        x2: layout.padL + layout.plotW,
        y2: y.toFixed(1),
        class: "lab-grid-line",
      })
    );
    addSvgText(layer, formatValuePerDollar(val), {
      x: layout.padL - 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
  }

  for (const share of [0, 0.5, 1]) {
    const y = layout.yOfShare(share);
    addSvgText(layer, `${Math.round(share * 100)}%`, {
      x: layout.padL + layout.plotW + 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "start",
      class: "spia-axis-label-right",
    });
  }

  const tickIndices = computeXTickIndices(ordered.length, layout.plotW, layout.isCompact ? 62 : 76);
  for (const idx of tickIndices) {
    const pt = ordered[idx];
    if (!pt) continue;
    const x = layout.xOfHealth(pt.healthMultiplier);
    layer.appendChild(
      svgEl("line", {
        x1: x.toFixed(1),
        y1: layout.padT,
        x2: x.toFixed(1),
        y2: layout.padT + layout.plotH,
        class: "lab-grid-line",
      })
    );
    addSvgText(layer, `${pt.expectedAge.toFixed(0)}`, {
      x: x.toFixed(1),
      y: layout.H - 8,
      "text-anchor": "middle",
      class: "lab-axis-label",
    });
  }

  const xAvg = layout.xOfHealth(1);
  layer.appendChild(
    svgEl("line", {
      x1: xAvg.toFixed(1),
      y1: layout.padT,
      x2: xAvg.toFixed(1),
      y2: layout.padT + layout.plotH,
      class: "spia-avg-health-line",
    })
  );
  addSvgText(layer, "Avg. health", {
    x: xAvg.toFixed(1),
    y: (layout.padT - 8).toFixed(1),
    "text-anchor": "middle",
    class: "spia-regime-label",
  });
}

function addCalloutWithBg(
  layer: Element,
  text: string,
  x: number,
  y: number,
  anchor: "start" | "end",
  estW: number
): void {
  const boxX = anchor === "end" ? x - estW + 2 : x - 4;
  layer.appendChild(
    svgEl("rect", {
      x: boxX.toFixed(1),
      y: (y - 12).toFixed(1),
      width: (estW + 2).toFixed(1),
      height: 16,
      rx: 3,
      class: "spia-callout-bg",
    })
  );
  addSvgText(layer, text, {
    x: x.toFixed(1),
    y: y.toFixed(1),
    "text-anchor": anchor,
    class: "spia-halo-label",
  });
}

function pickClearCalloutY(
  obstacles: readonly number[],
  candidates: readonly number[],
  avoidY: number | null,
  fallbackY: number
): number {
  let bestY = fallbackY;
  let bestScore = -1;
  for (const candY of candidates) {
    if (avoidY !== null && Math.abs(candY - avoidY) < 20) continue;
    const midY = candY - 4;
    const score = Math.min(...obstacles.map((oy) => Math.abs(midY - oy)));
    if (score > bestScore) {
      bestScore = score;
      bestY = candY;
    }
  }
  return bestY;
}

function renderLongevityFocus(
  layer: SVGGElement,
  params: SpiaParams,
  evalResult: SpiaEvaluation,
  scrubHealth: number | null,
  layout: LongevityLayout,
  scrubbedPoint?: HealthSweepPoint
): void {
  clearSvg(layer);
  const focusH = scrubHealth ?? params.healthMultiplier;
  const clampedH = Math.max(MIN_HEALTH_MULT, Math.min(MAX_HEALTH_MULT, focusH));
  const pt: HealthSweepPoint =
    scrubHealth !== null
      ? (scrubbedPoint ?? evaluateHealthPoint(params, clampedH))
      : {
          healthMultiplier: clampedH,
          expectedAge: params.purchaseAge + evalResult.pricing.lifeExpectancyBuyer,
          mwrBuyer: evalResult.pricing.mwrBuyer,
          optimalAnnuityShare: evalResult.optimal.optimalAnnuityShare,
          aewOptimal: evalResult.optimal.aewOptimal,
          lifeExpectancy: evalResult.pricing.lifeExpectancyBuyer,
          breakevenPvAge: evalResult.pricing.breakevenPvAge,
        };

  const mx = layout.xOfHealth(clampedH);
  const yMwr = layout.yOfMwr(pt.mwrBuyer);
  const yShare = layout.yOfShare(pt.optimalAnnuityShare);
  const yFair = layout.yOfMwr(1);

  const fairText = "Break-even $1.00";
  const calloutText = `Exp. age ${pt.expectedAge.toFixed(1)} · ${formatValuePerDollar(pt.mwrBuyer)} · ${Math.round(pt.optimalAnnuityShare * 100)}%`;
  const calloutW = calloutText.length * 7.5 + 10;
  const minX = layout.padL + 4;
  const maxX = layout.padL + layout.plotW - 4;
  const placeLeft = mx + 10 + calloutW > maxX || mx > layout.padL + layout.plotW * 0.56;
  const calloutX = placeLeft
    ? Math.max(minX + calloutW, Math.min(maxX, mx - 10))
    : Math.max(minX, Math.min(maxX - calloutW, mx + 10));
  const cLeft = placeLeft ? calloutX - calloutW : calloutX;
  const cRight = placeLeft ? calloutX : calloutX + calloutW;

  const fairW = fairText.length * 7.5 + 8;
  const fairLeftEdge = layout.padL + 6;
  const fairRightEdge = layout.padL + layout.plotW - 4;
  const fairOnRight = cLeft < fairLeftEdge + fairW + 6 && cRight < fairRightEdge - fairW - 6;
  const fairX = fairOnRight ? fairRightEdge : fairLeftEdge;
  const topBound = layout.padT + 14;
  const bottomBound = layout.padT + layout.plotH - 8;
  const fairY = Math.max(topBound, Math.min(bottomBound, yFair - 6));
  const fairL = fairOnRight ? fairX - fairW : fairX;
  const fairR = fairOnRight ? fairX : fairX + fairW;
  const avoidFairY = cLeft < fairR + 6 && cRight > fairL - 6 ? fairY : null;

  const calloutY = pickClearCalloutY(
    [yMwr, yShare, yFair],
    [
      topBound,
      Math.max(topBound, Math.min(bottomBound, Math.min(yMwr, yShare) - 16)),
      Math.max(topBound, Math.min(bottomBound, Math.max(yMwr, yShare) + 20)),
      bottomBound,
    ],
    avoidFairY,
    bottomBound
  );

  layer.appendChild(
    svgEl("line", {
      x1: mx.toFixed(1),
      y1: layout.padT,
      x2: mx.toFixed(1),
      y2: layout.padT + layout.plotH,
      class: scrubHealth === null ? "lab-marker-line" : "spia-scrub-line",
    })
  );
  layer.appendChild(
    svgEl("circle", { cx: mx.toFixed(1), cy: yShare.toFixed(1), r: 5, class: "spia-dot-sage" })
  );
  layer.appendChild(
    svgEl("circle", { cx: mx.toFixed(1), cy: yMwr.toFixed(1), r: 6, class: "spia-dot-accent" })
  );
  addCalloutWithBg(layer, fairText, fairX, fairY, fairOnRight ? "end" : "start", fairW);
  addCalloutWithBg(layer, calloutText, calloutX, calloutY, placeLeft ? "end" : "start", calloutW);
}

export function updateLongevityChartFocus(
  state: LongevityChartRenderState,
  params: SpiaParams,
  evalResult: SpiaEvaluation,
  scrubHealth: number | null,
  scrubbedPoint?: HealthSweepPoint
): void {
  renderLongevityFocus(
    state.focusLayer,
    params,
    evalResult,
    scrubHealth,
    state.layout,
    scrubbedPoint
  );
}

export function renderLongevityChart(
  svg: SVGSVGElement,
  params: SpiaParams,
  evalResult: SpiaEvaluation,
  scrubHealth: number | null = null,
  precomputedSweep?: readonly HealthSweepPoint[]
): LongevityChartRenderState {
  const W = measureSvgWidth(svg, 240, 680, 340);
  const isCompact = W < 440;
  const H = isCompact ? 245 : 275;

  // Sweep ordered from shorter lifespan (1.60x) on left to longer lifespan (0.65x) on right
  const rawSweep = precomputedSweep ?? buildHealthSweep(params, undefined, undefined, false);
  const ordered = [...rawSweep].sort((a, b) => b.healthMultiplier - a.healthMultiplier);

  let highestMwr = 1.05;
  let lowestMwr = 0.6;
  for (const pt of ordered) {
    if (pt.mwrBuyer > highestMwr) highestMwr = pt.mwrBuyer;
    if (pt.mwrBuyer < lowestMwr) lowestMwr = pt.mwrBuyer;
  }
  const minMwr = Math.max(0.4, Math.floor(lowestMwr * 10) / 10);
  const maxMwr = Math.min(1.4, Math.ceil((highestMwr + 0.04) * 10) / 10);
  const mwrSpan = Math.max(0.2, maxMwr - minMwr);

  const mwrTicks: number[] = [];
  const tickStep = mwrSpan <= 0.45 ? 0.1 : 0.2;
  for (let v = minMwr; v <= maxMwr + 1e-6; v += tickStep) {
    mwrTicks.push(Number(v.toFixed(2)));
  }

  const padL = computeChartLeftPad(
    mwrTicks.map((v) => formatValuePerDollar(v)),
    48
  );
  const padR = isCompact ? 38 : 44;
  const padT = 26;
  const padB = 32;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = H - padT - padB;

  const xOfHealth = (h: number) => {
    const clamped = Math.max(MIN_HEALTH_MULT, Math.min(MAX_HEALTH_MULT, h));
    const frac = (MAX_HEALTH_MULT - clamped) / (MAX_HEALTH_MULT - MIN_HEALTH_MULT);
    return padL + frac * plotW;
  };
  const yOfMwr = (mwr: number) =>
    padT + (1 - Math.max(0, Math.min(1, (mwr - minMwr) / mwrSpan))) * plotH;
  const yOfShare = (share: number) => padT + (1 - Math.max(0, Math.min(1, share))) * plotH;

  const layout: LongevityLayout = {
    W,
    H,
    isCompact,
    padL,
    padR,
    padT,
    padB,
    plotW,
    plotH,
    minMwr,
    maxMwr,
    xOfHealth,
    yOfMwr,
    yOfShare,
  };

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clearSvg(svg);

  const baseLayer = svgEl("g", { "data-layer": "base" });
  renderLongevityAxes(baseLayer, ordered, mwrTicks, layout);

  const yFair = yOfMwr(1);
  baseLayer.appendChild(
    svgEl("line", {
      x1: padL,
      y1: yFair.toFixed(1),
      x2: padL + plotW,
      y2: yFair.toFixed(1),
      class: "spia-fair-line",
    })
  );

  const xAt = (i: number) => xOfHealth(ordered[i]?.healthMultiplier ?? 1);
  const sharePath = buildChartLinePath(
    ordered.map((pt) => pt.optimalAnnuityShare),
    xAt,
    yOfShare
  );
  const mwrPath = buildChartLinePath(
    ordered.map((pt) => pt.mwrBuyer),
    xAt,
    yOfMwr
  );

  if (sharePath) baseLayer.appendChild(svgEl("path", { d: sharePath, class: "spia-curve-share" }));
  if (mwrPath) baseLayer.appendChild(svgEl("path", { d: mwrPath, class: "spia-curve-mwr" }));
  svg.appendChild(baseLayer);

  const focusLayer = svgEl("g", { "data-layer": "focus" }) as SVGGElement;
  svg.appendChild(focusLayer);
  renderLongevityFocus(focusLayer, params, evalResult, scrubHealth, layout);

  return { points: ordered, layout, focusLayer, W, padL, plotW };
}
