import { buildChartLinePath, computeChartLeftPad } from "@apadgett/design/charts";
import {
  buildPrevalenceCurve,
  formatPrevalencePct,
  formatRegimeLabel,
  formatRegimeShortLabel,
} from "./math";
import type { CurvePoint, RegimeId, ScreeningEvaluation, ScreeningParams } from "./types";

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

const MIN_PREV = 0.0005;
const MAX_PREV = 0.5;
const LOG_MIN = Math.log10(MIN_PREV);
const LOG_MAX = Math.log10(MAX_PREV);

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

export interface RegimeCurveRenderState {
  curve: CurvePoint[];
  padL: number;
  plotW: number;
  W: number;
  H: number;
  padT: number;
  padB: number;
  xOfPrev: (p: number) => number;
  yOfPpv: (ppv: number) => number;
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
  svg: SVGSVGElement,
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

    svg.appendChild(
      svgEl("rect", {
        x: x0.toFixed(1),
        y: layout.padT,
        width: bandW.toFixed(1),
        height: layout.plotH,
        class: regimeBandClass(run.regime),
      })
    );

    if (bandW >= shortMinW) {
      const label = svgEl("text", {
        x: (x0 + bandW / 2).toFixed(1),
        y: (layout.padT - 8).toFixed(1),
        "text-anchor": "middle",
        class: "scr-regime-label",
      });
      label.textContent =
        bandW >= fullMinW ? formatRegimeLabel(run.regime) : formatRegimeShortLabel(run.regime);
      svg.appendChild(label);
    }
  }
}

function renderGridAxes(
  svg: SVGSVGElement,
  yTickVals: readonly number[],
  layout: CurveLayout
): void {
  for (const val of yTickVals) {
    const y = layout.yOfPpv(val);
    svg.appendChild(
      svgEl("line", {
        x1: layout.padL,
        y1: y.toFixed(1),
        x2: layout.padL + layout.plotW,
        y2: y.toFixed(1),
        class: "lab-grid-line",
      })
    );
    const lbl = svgEl("text", {
      x: layout.padL - 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
    lbl.textContent = `${Math.round(val * 100)}%`;
    svg.appendChild(lbl);
  }

  const xTicks = layout.isCompact ? [0.001, 0.01, 0.1, 0.5] : [0.0005, 0.002, 0.01, 0.05, 0.2, 0.5];
  for (const p of xTicks) {
    const x = layout.xOfPrev(p);
    svg.appendChild(
      svgEl("line", {
        x1: x.toFixed(1),
        y1: layout.padT,
        x2: x.toFixed(1),
        y2: layout.padT + layout.plotH,
        class: "lab-grid-line",
      })
    );
    const lbl = svgEl("text", {
      x: x.toFixed(1),
      y: layout.H - 8,
      "text-anchor": "middle",
      class: "lab-axis-label",
    });
    lbl.textContent = formatPrevalencePct(p);
    svg.appendChild(lbl);
  }
}

function findNearestCurvePoint(
  curve: readonly CurvePoint[],
  targetPrev: number
): CurvePoint | undefined {
  let focusPoint = curve[0];
  let bestDiff = Number.POSITIVE_INFINITY;
  const targetLog = Math.log10(targetPrev);
  for (const pt of curve) {
    const diff = Math.abs(Math.log10(pt.prevalence) - targetLog);
    if (diff < bestDiff) {
      bestDiff = diff;
      focusPoint = pt;
    }
  }
  return focusPoint;
}

function renderFocusOverlay(
  svg: SVGSVGElement,
  curve: readonly CurvePoint[],
  params: ScreeningParams,
  evalResult: ScreeningEvaluation,
  scrubPrev: number | null,
  layout: CurveLayout
): void {
  const focusPrev = scrubPrev ?? params.prevalence;
  const clampedFocus = Math.max(MIN_PREV, Math.min(MAX_PREV, focusPrev));
  const mx = layout.xOfPrev(clampedFocus);
  const focusPoint = findNearestCurvePoint(curve, clampedFocus);

  const singlePpv =
    scrubPrev === null || !focusPoint ? evalResult.single.ppv : focusPoint.ppvSingle;
  const twoStagePpv =
    scrubPrev === null || !focusPoint ? evalResult.twoStage.ppv : focusPoint.ppvTwoStage;
  const singleY = layout.yOfPpv(singlePpv);
  const twoStageY = layout.yOfPpv(twoStagePpv);
  const activePpv = params.twoStageEnabled ? twoStagePpv : singlePpv;
  const activeY = params.twoStageEnabled ? twoStageY : singleY;

  const yStar = layout.yOfPpv(evalResult.thresholdPStar);
  svg.appendChild(
    svgEl("line", {
      x1: layout.padL,
      y1: yStar.toFixed(1),
      x2: layout.padL + layout.plotW,
      y2: yStar.toFixed(1),
      class: "scr-threshold-line",
    })
  );
  const starOnLeft = mx > layout.padL + layout.plotW * 0.48 && Math.abs(activeY - yStar) < 24;
  const starLbl = svgEl("text", {
    x: (starOnLeft ? layout.padL + 6 : layout.padL + layout.plotW - 4).toFixed(1),
    y: Math.max(layout.padT + 14, yStar - 6).toFixed(1),
    "text-anchor": starOnLeft ? "start" : "end",
    class: "scr-halo-label",
  });
  starLbl.textContent = `Action cutoff ${(evalResult.thresholdPStar * 100).toFixed(1)}%`;
  svg.appendChild(starLbl);

  svg.appendChild(
    svgEl("line", {
      x1: mx.toFixed(1),
      y1: layout.padT,
      x2: mx.toFixed(1),
      y2: layout.padT + layout.plotH,
      class: scrubPrev === null ? "lab-marker-line" : "scr-scrub-line",
    })
  );
  svg.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: singleY.toFixed(1),
      r: params.twoStageEnabled ? 4.5 : 6,
      class: "scr-marker-dot",
    })
  );
  svg.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: twoStageY.toFixed(1),
      r: params.twoStageEnabled ? 6 : 4.5,
      class: "scr-marker-twostage",
    })
  );

  const placeLeft = mx > layout.padL + layout.plotW * 0.56;
  const callout = svgEl("text", {
    x: (placeLeft ? mx - 10 : mx + 10).toFixed(1),
    y: Math.max(layout.padT + 16, Math.min(layout.padT + layout.plotH - 8, activeY - 10)).toFixed(
      1
    ),
    "text-anchor": placeLeft ? "end" : "start",
    class: "scr-halo-label",
  });
  callout.textContent = `${formatPrevalencePct(clampedFocus)} · ${(activePpv * 100).toFixed(1)}% real`;
  svg.appendChild(callout);
}

export function renderRegimeCurveChart(
  svg: SVGSVGElement,
  params: ScreeningParams,
  evalResult: ScreeningEvaluation,
  scrubPrev: number | null = null
): RegimeCurveRenderState {
  const measuredW = Math.round(svg.getBoundingClientRect().width);
  const W = measuredW >= 240 ? Math.min(680, measuredW) : 340;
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
  while (svg.firstChild) svg.removeChild(svg.firstChild);

  const curve = buildPrevalenceCurve(params, 96, MIN_PREV, MAX_PREV);
  const xOfPrev = (p: number) => {
    const clamped = Math.max(MIN_PREV, Math.min(MAX_PREV, p));
    return padL + ((Math.log10(clamped) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * plotW;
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

  renderRegimeBands(svg, curve, layout);
  renderGridAxes(svg, yTickVals, layout);

  const xAt = (i: number) => xOfPrev(curve[i]?.prevalence ?? MIN_PREV);
  const twoStagePath = buildChartLinePath(
    curve.map((pt) => pt.ppvTwoStage),
    xAt,
    yOfPpv
  );
  const singlePath = buildChartLinePath(
    curve.map((pt) => pt.ppvSingle),
    xAt,
    yOfPpv
  );
  if (twoStagePath) {
    svg.appendChild(svgEl("path", { d: twoStagePath, class: "scr-curve-twostage" }));
  }
  if (singlePath) {
    svg.appendChild(svgEl("path", { d: singlePath, class: "scr-curve-single" }));
  }

  renderFocusOverlay(svg, curve, params, evalResult, scrubPrev, layout);
  return { curve, padL, plotW, W, H, padT, padB, xOfPrev, yOfPpv };
}
