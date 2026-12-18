import {
  buildChartLinePath,
  classifyTouchScrubAxis,
  computeChartLeftPad,
  type TouchAxisLock,
} from "@apadgett/design/charts";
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
  const yTickLabels = yTickVals.map((v) => `${Math.round(v * 100)}%`);
  const padL = computeChartLeftPad(yTickLabels, 42);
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

  // 1. Optimal action-regime background bands along log-prevalence axis
  const runs: Array<{ regime: RegimeId; startIdx: number; endIdx: number }> = [];
  for (let i = 0; i < curve.length; i++) {
    const regime = curve[i].optimalRegime;
    const last = runs[runs.length - 1];
    if (last && last.regime === regime) {
      last.endIdx = i;
    } else {
      runs.push({ regime, startIdx: i, endIdx: i });
    }
  }

  for (let rIdx = 0; rIdx < runs.length; rIdx++) {
    const run = runs[rIdx];
    const x0 = rIdx === 0 ? padL : xOfPrev(curve[run.startIdx].prevalence);
    const x1 =
      rIdx === runs.length - 1
        ? padL + plotW
        : xOfPrev(curve[Math.min(curve.length - 1, run.endIdx + 1)].prevalence);
    const bandW = Math.max(0, x1 - x0);
    if (bandW < 1) continue;

    svg.appendChild(
      svgEl("rect", {
        x: x0.toFixed(1),
        y: padT,
        width: bandW.toFixed(1),
        height: plotH,
        class: regimeBandClass(run.regime),
      })
    );

    const fullMinW = isCompact ? 102 : 118;
    const shortMinW = isCompact ? 46 : 56;
    if (bandW >= shortMinW) {
      const label = svgEl("text", {
        x: (x0 + bandW / 2).toFixed(1),
        y: (padT - 8).toFixed(1),
        "text-anchor": "middle",
        class: "scr-regime-label",
      });
      label.textContent =
        bandW >= fullMinW ? formatRegimeLabel(run.regime) : formatRegimeShortLabel(run.regime);
      svg.appendChild(label);
    }
  }

  // 2. Gridlines & Y-axis ticks (>= 12px)
  for (const val of yTickVals) {
    const y = yOfPpv(val);
    svg.appendChild(
      svgEl("line", {
        x1: padL,
        y1: y.toFixed(1),
        x2: padL + plotW,
        y2: y.toFixed(1),
        class: "lab-grid-line",
      })
    );
    const lbl = svgEl("text", {
      x: padL - 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
    lbl.textContent = `${Math.round(val * 100)}%`;
    svg.appendChild(lbl);
  }

  // 3. Collision-free log X-axis ticks
  const xTicks = isCompact
    ? [0.001, 0.01, 0.1, 0.5]
    : [0.0005, 0.002, 0.01, 0.05, 0.2, 0.5];
  for (const p of xTicks) {
    const x = xOfPrev(p);
    svg.appendChild(
      svgEl("line", {
        x1: x.toFixed(1),
        y1: padT,
        x2: x.toFixed(1),
        y2: padT + plotH,
        class: "lab-grid-line",
      })
    );
    const lbl = svgEl("text", {
      x: x.toFixed(1),
      y: H - 8,
      "text-anchor": "middle",
      class: "lab-axis-label",
    });
    lbl.textContent = formatPrevalencePct(p);
    svg.appendChild(lbl);
  }

  // 4. Curves: Two-stage (dashed) & Single-stage (solid)
  const xAt = (i: number) => xOfPrev(curve[i].prevalence);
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

  // 5. Current scenario marker (or scrubbed marker)
  const focusPrev = scrubPrev ?? params.prevalence;
  const clampedFocus = Math.max(MIN_PREV, Math.min(MAX_PREV, focusPrev));
  const mx = xOfPrev(clampedFocus);

  let focusPoint = curve[0];
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const pt of curve) {
    const diff = Math.abs(Math.log10(pt.prevalence) - Math.log10(clampedFocus));
    if (diff < bestDiff) {
      bestDiff = diff;
      focusPoint = pt;
    }
  }

  const singleY =
    scrubPrev === null ? yOfPpv(evalResult.single.ppv) : yOfPpv(focusPoint.ppvSingle);
  const twoStageY =
    scrubPrev === null ? yOfPpv(evalResult.twoStage.ppv) : yOfPpv(focusPoint.ppvTwoStage);
  const activePpv =
    scrubPrev === null
      ? evalResult.active.ppv
      : params.twoStageEnabled
        ? focusPoint.ppvTwoStage
        : focusPoint.ppvSingle;
  const activeY = params.twoStageEnabled ? twoStageY : singleY;

  // 6. Horizontal break-even risk line p* = c_FP / (c_FP + c_FN)
  const yStar = yOfPpv(evalResult.thresholdPStar);
  svg.appendChild(
    svgEl("line", {
      x1: padL,
      y1: yStar.toFixed(1),
      x2: padL + plotW,
      y2: yStar.toFixed(1),
      class: "scr-threshold-line",
    })
  );
  const starOnLeft = mx > padL + plotW * 0.48 && Math.abs(activeY - yStar) < 24;
  const starLbl = svgEl("text", {
    x: (starOnLeft ? padL + 6 : padL + plotW - 4).toFixed(1),
    y: Math.max(padT + 14, yStar - 6).toFixed(1),
    "text-anchor": starOnLeft ? "start" : "end",
    class: "scr-halo-label",
  });
  starLbl.textContent = `Action cutoff ${(evalResult.thresholdPStar * 100).toFixed(1)}%`;
  svg.appendChild(starLbl);

  svg.appendChild(
    svgEl("line", {
      x1: mx.toFixed(1),
      y1: padT,
      x2: mx.toFixed(1),
      y2: padT + plotH,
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

  const placeLeft = mx > padL + plotW * 0.56;
  const callout = svgEl("text", {
    x: (placeLeft ? mx - 10 : mx + 10).toFixed(1),
    y: Math.max(padT + 16, Math.min(padT + plotH - 8, activeY - 10)).toFixed(1),
    "text-anchor": placeLeft ? "end" : "start",
    class: "scr-halo-label",
  });
  callout.textContent = `${formatPrevalencePct(clampedFocus)} · ${(activePpv * 100).toFixed(1)}% real`;
  svg.appendChild(callout);

  return { curve, padL, plotW, W, H, padT, padB, xOfPrev, yOfPpv };
}

export function bindRegimeChartScrub(
  svg: SVGSVGElement,
  getGeometry: () => RegimeCurveRenderState | null,
  onScrub: (prevalence: number | null) => void
): void {
  let pointerActive = false;
  let touchStart: { x: number; y: number } | null = null;
  let axisLock: TouchAxisLock = "pending";

  const clientXToPrevalence = (clientX: number): number | null => {
    const geom = getGeometry();
    if (!geom) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * geom.W;
    const frac = Math.max(0, Math.min(1, (svgX - geom.padL) / geom.plotW));
    return 10 ** (LOG_MIN + frac * (LOG_MAX - LOG_MIN));
  };

  svg.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    if (ev.pointerType === "mouse" || pointerActive) {
      onScrub(clientXToPrevalence(ev.clientX));
    }
  });

  svg.addEventListener("pointerleave", (ev) => {
    if (ev.pointerType !== "touch") onScrub(null);
  });

  svg.addEventListener(
    "touchstart",
    (ev) => {
      const t = ev.touches[0];
      if (!t) return;
      touchStart = { x: t.clientX, y: t.clientY };
      axisLock = "pending";
      pointerActive = true;
    },
    { passive: true }
  );

  svg.addEventListener(
    "touchmove",
    (ev) => {
      const t = ev.touches[0];
      if (!t || !touchStart) return;
      if (axisLock === "pending") {
        axisLock = classifyTouchScrubAxis(touchStart.x, touchStart.y, t.clientX, t.clientY);
      }
      if (axisLock === "horizontal") {
        onScrub(clientXToPrevalence(t.clientX));
      }
    },
    { passive: true }
  );

  const endTouch = () => {
    pointerActive = false;
    touchStart = null;
    axisLock = "pending";
    onScrub(null);
  };
  svg.addEventListener("touchend", endTouch, { passive: true });
  svg.addEventListener("touchcancel", endTouch, { passive: true });
}
