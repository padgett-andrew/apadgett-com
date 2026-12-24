import { buildChartLinePath, computeChartLeftPad } from "@apadgett/design/charts";
import { addSvgText, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";
import {
  buildPrevalenceCurve,
  evaluateScreening,
  formatPrevalencePct,
  formatRegimeLabel,
  formatRegimeShortLabel,
  LOG_MAX_PREVALENCE,
  LOG_MIN_PREVALENCE,
  MAX_PREVALENCE,
  MIN_PREVALENCE,
} from "./format";
import type { CurvePoint, RegimeId, ScreeningEvaluation, ScreeningParams } from "./types";

function regimeBandClass(regime: RegimeId): string {
  switch (regime) {
    case "never_test":
      return "scr-band-never";
    case "single_test":
      return "scr-band-single";
    case "two_stage_confirm":
      return "scr-band-twostage";
    case "always_intervene":
      return "scr-band-always";
  }
}

interface CurveLayout {
  W: number;
  H: number;
  isCompact: boolean;
  padL: number;
  padT: number;
  padB: number;
  plotW: number;
  plotH: number;
  xOfPrev: (p: number) => number;
  yOfPpv: (ppv: number) => number;
}

export interface RegimeCurveRenderState {
  curve: readonly CurvePoint[];
  layout: CurveLayout;
  focusLayer: SVGGElement;
  padL: number;
  plotW: number;
  W: number;
  H: number;
  padT: number;
  padB: number;
  xOfPrev: (p: number) => number;
  yOfPpv: (ppv: number) => number;
}

function buildRegimeRuns(
  curve: readonly CurvePoint[]
): Array<{ regime: RegimeId; startIdx: number; endIdx: number }> {
  const runs: Array<{ regime: RegimeId; startIdx: number; endIdx: number }> = [];
  for (let i = 0; i < curve.length; i++) {
    const pt = curve[i];
    if (!pt) continue;
    const last = runs[runs.length - 1];
    if (last && last.regime === pt.optimalRegime) {
      last.endIdx = i;
    } else {
      runs.push({ regime: pt.optimalRegime, startIdx: i, endIdx: i });
    }
  }
  return runs;
}

function renderRegimeBands(
  layer: Element,
  curve: readonly CurvePoint[],
  layout: CurveLayout
): void {
  const runs = buildRegimeRuns(curve);
  const fullMinW = layout.isCompact ? 102 : 118;
  const shortMinW = layout.isCompact ? 46 : 56;

  for (let rIdx = 0; rIdx < runs.length; rIdx++) {
    const run = runs[rIdx];
    if (!run) continue;
    const startPt = curve[run.startIdx];
    const nextPt = curve[Math.min(curve.length - 1, run.endIdx + 1)];
    if (!startPt || !nextPt) continue;

    const x0 = rIdx === 0 ? layout.padL : layout.xOfPrev(startPt.prevalence);
    const x1 =
      rIdx === runs.length - 1 ? layout.padL + layout.plotW : layout.xOfPrev(nextPt.prevalence);
    const bandW = Math.max(0, x1 - x0);
    if (bandW < 1) continue;

    layer.appendChild(
      svgEl("rect", {
        x: x0.toFixed(1),
        y: layout.padT,
        width: bandW.toFixed(1),
        height: layout.plotH,
        class: regimeBandClass(run.regime),
      })
    );

    if (bandW >= shortMinW) {
      addSvgText(
        layer,
        bandW >= fullMinW ? formatRegimeLabel(run.regime) : formatRegimeShortLabel(run.regime),
        {
          x: (x0 + bandW / 2).toFixed(1),
          y: (layout.padT - 8).toFixed(1),
          "text-anchor": "middle",
          class: "scr-regime-label",
        }
      );
    }
  }
}

function renderGridAxes(layer: Element, yTickVals: readonly number[], layout: CurveLayout): void {
  for (const val of yTickVals) {
    const y = layout.yOfPpv(val);
    layer.appendChild(
      svgEl("line", {
        x1: layout.padL,
        y1: y.toFixed(1),
        x2: layout.padL + layout.plotW,
        y2: y.toFixed(1),
        class: "lab-grid-line",
      })
    );
    addSvgText(layer, `${Math.round(val * 100)}%`, {
      x: layout.padL - 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
  }

  const xTicks = layout.isCompact ? [0.001, 0.01, 0.1, 0.5] : [0.0005, 0.002, 0.01, 0.05, 0.2, 0.5];
  for (const p of xTicks) {
    const x = layout.xOfPrev(p);
    layer.appendChild(
      svgEl("line", {
        x1: x.toFixed(1),
        y1: layout.padT,
        x2: x.toFixed(1),
        y2: layout.padT + layout.plotH,
        class: "lab-grid-line",
      })
    );
    addSvgText(layer, formatPrevalencePct(p), {
      x: x.toFixed(1),
      y: layout.H - 8,
      "text-anchor": "middle",
      class: "lab-axis-label",
    });
  }
}

function placeFocusLabels(
  mx: number,
  activeY: number,
  yStar: number,
  calloutText: string,
  starText: string,
  layout: CurveLayout
) {
  const calloutW = calloutText.length * 8 + 8;
  const minX = layout.padL + 4;
  const maxX = layout.W - 4;
  const placeLeft = mx + 10 + calloutW > maxX || mx > layout.padL + layout.plotW * 0.56;
  const calloutX = placeLeft
    ? Math.max(minX + calloutW, Math.min(maxX, mx - 10))
    : Math.max(minX, Math.min(maxX - calloutW, mx + 10));
  const cLeft = placeLeft ? calloutX - calloutW : calloutX;
  const cRight = placeLeft ? calloutX : calloutX + calloutW;

  const starW = starText.length * 8 + 8;
  const starRightEdge = layout.padL + layout.plotW - 4;
  const starLeftEdge = layout.padL + 6;
  const starOnLeft = cRight > starRightEdge - starW - 6 && starLeftEdge + starW + 6 < cLeft;
  const starX = starOnLeft ? starLeftEdge : starRightEdge;
  const starLeft = starOnLeft ? starX : starX - starW;
  const starRight = starOnLeft ? starX + starW : starX;
  const starY = Math.max(layout.padT + 14, Math.min(layout.padT + layout.plotH - 6, yStar - 6));

  let calloutY = Math.max(layout.padT + 16, Math.min(layout.padT + layout.plotH - 8, activeY - 10));
  const horizOverlap = cLeft < starRight + 6 && cRight > starLeft - 6;
  if (horizOverlap && Math.abs(calloutY - starY) < 20) {
    const aboveY = starY - 20;
    calloutY =
      aboveY >= layout.padT + 16 ? aboveY : Math.min(layout.padT + layout.plotH - 8, starY + 20);
  }
  return { placeLeft, calloutX, calloutY, starOnLeft, starX, starY };
}

function renderFocusOverlay(
  layer: SVGGElement,
  params: ScreeningParams,
  evalResult: ScreeningEvaluation,
  scrubPrev: number | null,
  layout: CurveLayout,
  scrubbedEval?: ScreeningEvaluation
): void {
  clearSvg(layer);
  const focusPrev = scrubPrev ?? params.prevalence;
  const clampedFocus = Math.max(MIN_PREVALENCE, Math.min(MAX_PREVALENCE, focusPrev));
  const mx = layout.xOfPrev(clampedFocus);

  // Evaluate exact PPV at clampedFocus during scrub so chart callout & text readout match identically
  const focusEval =
    scrubPrev !== null
      ? (scrubbedEval ?? evaluateScreening({ ...params, prevalence: clampedFocus }))
      : evalResult;
  const singlePpv = focusEval.single.ppv;
  const twoStagePpv = focusEval.twoStage.ppv;
  const singleY = layout.yOfPpv(singlePpv);
  const twoStageY = layout.yOfPpv(twoStagePpv);
  const activePpv = params.twoStageEnabled ? twoStagePpv : singlePpv;
  const activeY = params.twoStageEnabled ? twoStageY : singleY;
  const yStar = layout.yOfPpv(evalResult.thresholdPStar);

  const calloutText = `${formatPrevalencePct(clampedFocus)} · ${(activePpv * 100).toFixed(1)}% real`;
  const starText = `Needed to act ${(evalResult.thresholdPStar * 100).toFixed(1)}%`;
  const pos = placeFocusLabels(mx, activeY, yStar, calloutText, starText, layout);

  addSvgText(layer, starText, {
    x: pos.starX.toFixed(1),
    y: pos.starY.toFixed(1),
    "text-anchor": pos.starOnLeft ? "start" : "end",
    class: "scr-halo-label",
  });

  layer.appendChild(
    svgEl("line", {
      x1: mx.toFixed(1),
      y1: layout.padT,
      x2: mx.toFixed(1),
      y2: layout.padT + layout.plotH,
      class: scrubPrev === null ? "lab-marker-line" : "scr-scrub-line",
    })
  );
  layer.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: singleY.toFixed(1),
      r: params.twoStageEnabled ? 4.5 : 6,
      class: "scr-marker-dot",
    })
  );
  layer.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: twoStageY.toFixed(1),
      r: params.twoStageEnabled ? 6 : 4.5,
      class: "scr-marker-twostage",
    })
  );

  addSvgText(layer, calloutText, {
    x: pos.calloutX.toFixed(1),
    y: pos.calloutY.toFixed(1),
    "text-anchor": pos.placeLeft ? "end" : "start",
    class: "scr-halo-label",
  });
}

export function updateRegimeCurveFocus(
  geom: RegimeCurveRenderState,
  params: ScreeningParams,
  evalResult: ScreeningEvaluation,
  scrubPrev: number | null,
  scrubbedEval?: ScreeningEvaluation
): void {
  renderFocusOverlay(geom.focusLayer, params, evalResult, scrubPrev, geom.layout, scrubbedEval);
}

export function renderRegimeCurveChart(
  svg: SVGSVGElement,
  params: ScreeningParams,
  evalResult: ScreeningEvaluation,
  scrubPrev: number | null = null
): RegimeCurveRenderState {
  const W = measureSvgWidth(svg, 240, 680, 340);
  const isCompact = W < 440;
  const H = isCompact ? 255 : 285;

  const yTickVals = [0, 0.25, 0.5, 0.75, 1];
  const padL = computeChartLeftPad(
    yTickVals.map((v) => `${Math.round(v * 100)}%`),
    42
  );
  const padR = isCompact ? 14 : 20;
  const padT = 26;
  const padB = 34;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = H - padT - padB;

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clearSvg(svg);

  const curve = buildPrevalenceCurve(params, 96, MIN_PREVALENCE, MAX_PREVALENCE);
  const xOfPrev = (p: number) => {
    const clamped = Math.max(MIN_PREVALENCE, Math.min(MAX_PREVALENCE, p));
    return (
      padL +
      ((Math.log10(clamped) - LOG_MIN_PREVALENCE) / (LOG_MAX_PREVALENCE - LOG_MIN_PREVALENCE)) *
        plotW
    );
  };
  const yOfPpv = (ppv: number) => padT + (1 - Math.max(0, Math.min(1, ppv))) * plotH;
  const layout: CurveLayout = {
    W,
    H,
    isCompact,
    padL,
    padT,
    padB,
    plotW,
    plotH,
    xOfPrev,
    yOfPpv,
  };

  const baseLayer = svgEl("g", { "data-layer": "base" });
  renderRegimeBands(baseLayer, curve, layout);
  renderGridAxes(baseLayer, yTickVals, layout);

  const yStar = yOfPpv(evalResult.thresholdPStar);
  baseLayer.appendChild(
    svgEl("line", {
      x1: padL,
      y1: yStar.toFixed(1),
      x2: padL + plotW,
      y2: yStar.toFixed(1),
      class: "scr-threshold-line",
    })
  );

  const xAt = (i: number) => xOfPrev(curve[i]?.prevalence ?? MIN_PREVALENCE);
  const twoStagePath = buildChartLinePath(
    curve.map((pt) => pt.ppvTwoStage),
    xAt,
    yOfPpv,
    { curve: "monotone" }
  );
  const singlePath = buildChartLinePath(
    curve.map((pt) => pt.ppvSingle),
    xAt,
    yOfPpv,
    { curve: "monotone" }
  );
  if (twoStagePath) {
    baseLayer.appendChild(svgEl("path", { d: twoStagePath, class: "scr-curve-twostage" }));
  }
  if (singlePath) {
    baseLayer.appendChild(svgEl("path", { d: singlePath, class: "scr-curve-single" }));
  }
  svg.appendChild(baseLayer);

  const focusLayer = svgEl("g", { "data-layer": "focus" }) as SVGGElement;
  svg.appendChild(focusLayer);
  renderFocusOverlay(focusLayer, params, evalResult, scrubPrev, layout);

  return { curve, layout, focusLayer, padL, plotW, W, H, padT, padB, xOfPrev, yOfPpv };
}
