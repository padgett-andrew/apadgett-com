import {
  buildChartBandPath,
  buildChartLinePath,
  computeChartLeftPad,
} from "@apadgett/design/charts";
import { addSvgText, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";
import {
  DOME_REFERENCE_ELEVATION_FT,
  type EwpaCurvePoint,
  evaluateEwpaPoint,
  type KickerProfile,
  type LabState,
} from "./model";

const MIN_DIST = 42;
const MAX_DIST = 66;

export interface EwpaChartRenderState {
  W: number;
  padL: number;
  plotW: number;
  minDist: number;
  maxDist: number;
  points: ReadonlyArray<{ d: number; res: EwpaCurvePoint }>;
}

export function formatClock(gsr: number): string {
  const clamped = Math.max(0, Math.min(3600, Math.round(gsr)));
  let qtr: string;
  let rem: number;
  if (clamped > 2700) {
    qtr = "Q1";
    rem = clamped - 2700;
  } else if (clamped > 1800) {
    qtr = "Q2";
    rem = clamped - 1800;
  } else if (clamped > 900) {
    qtr = "Q3";
    rem = clamped - 900;
  } else {
    qtr = "Q4";
    rem = clamped;
  }
  const m = Math.floor(rem / 60);
  const s = Math.floor(rem % 60);
  return `${qtr} ${m}:${s.toString().padStart(2, "0")}`;
}

export function fmtSigned(val: number, digits = 2, suffix = "%"): string {
  const sign = val >= 0 ? "+" : "−";
  return `${sign}${Math.abs(val).toFixed(digits)}${suffix}`;
}

interface EwpaChartGeom {
  W: number;
  H: number;
  isCompact: boolean;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  minY: number;
  maxY: number;
  xScale: (d: number) => number;
  yScale: (y: number) => number;
}

function renderEwpaAxes(
  svg: SVGSVGElement,
  focusDist: number,
  yTickVals: readonly number[],
  geom: EwpaChartGeom
): void {
  for (const val of yTickVals) {
    const y = geom.yScale(val);
    svg.appendChild(
      svgEl("line", {
        x1: geom.padL,
        y1: y.toFixed(1),
        x2: geom.W - geom.padR,
        y2: y.toFixed(1),
        class: "lab-grid-line",
      })
    );
    addSvgText(svg, `${val >= 0 ? "+" : "−"}${Math.abs(val).toFixed(0)}%`, {
      x: geom.padL - 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
  }

  const xTickDists = geom.isCompact ? [42, 50, 58, 66] : [42, 48, 54, 60, 66];
  for (const d of xTickDists) {
    const x = geom.xScale(d);
    addSvgText(svg, `${d} yd`, {
      x: x.toFixed(1),
      y: geom.H - 8,
      "text-anchor": "middle",
      class: d === focusDist ? "lab-axis-label lab-axis-highlight" : "lab-axis-label",
    });
  }

  const y0 = geom.yScale(0);
  svg.appendChild(
    svgEl("line", {
      x1: geom.padL,
      y1: y0.toFixed(1),
      x2: geom.W - geom.padR,
      y2: y0.toFixed(1),
      class: "lab-zero-line",
    })
  );

  addSvgText(svg, "↑ Kicking better", {
    x: geom.W - geom.padR - 2,
    y: (geom.padT + 12).toFixed(1),
    "text-anchor": "end",
    class: "lab-zone-pos",
  });
  addSvgText(svg, "↓ Punting better", {
    x: (geom.padL + 6).toFixed(1),
    y: (geom.H - geom.padB - 8).toFixed(1),
    "text-anchor": "start",
    class: "lab-zone-neg",
  });
}

function renderEwpaMarker(
  svg: SVGSVGElement,
  kickDistance: number,
  ewpaMean: number,
  geom: EwpaChartGeom,
  isScrubbing: boolean
): void {
  const clampedD = Math.max(MIN_DIST, Math.min(MAX_DIST, kickDistance));
  const mx = geom.xScale(clampedD);
  const my = geom.yScale(ewpaMean);

  svg.appendChild(
    svgEl("line", {
      x1: mx.toFixed(1),
      y1: geom.padT,
      x2: mx.toFixed(1),
      y2: geom.H - geom.padB,
      class: isScrubbing ? "scr-scrub-line" : "lab-marker-line",
    })
  );
  svg.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: my.toFixed(1),
      r: isScrubbing ? 7 : 6.5,
      class: ewpaMean >= 0 ? "lab-marker-pos" : "lab-marker-neg",
    })
  );

  const placeLeft = clampedD >= 54;
  addSvgText(svg, `${kickDistance} yd · ${fmtSigned(ewpaMean, 1, "%")}`, {
    x: (placeLeft ? mx - 10 : mx + 10).toFixed(1),
    y: Math.max(geom.padT + 26, Math.min(geom.H - geom.padB - 24, my - 11)).toFixed(1),
    "text-anchor": placeLeft ? "end" : "start",
    class: "lab-axis-label lab-axis-highlight",
  });
}

export function renderEwpaChart(
  svg: SVGSVGElement,
  state: LabState,
  kicker: KickerProfile,
  activeEwpaMean?: number,
  scrubDist: number | null = null
): EwpaChartRenderState {
  const W = measureSvgWidth(svg, 240, 680, 340);
  const isCompact = W < 440;
  const H = isCompact ? 245 : 275;

  const dists: number[] = [];
  for (let d = MIN_DIST; d <= MAX_DIST; d++) dists.push(d);

  const shiftedYardline = (d: number): number | undefined => {
    if (state.yardline100 === undefined) return undefined;
    return Math.max(22, Math.min(55, state.yardline100 + (d - state.kickDistance)));
  };

  const curPts = dists.map((d) => ({
    d,
    res: evaluateEwpaPoint({ ...state, kickDistance: d, yardline100: shiftedYardline(d) }, kicker),
  }));
  const domePts = dists.map((d) => ({
    d,
    res: evaluateEwpaPoint(
      {
        ...state,
        kickDistance: d,
        yardline100: shiftedYardline(d),
        isOutdoor: false,
        tempF: 70,
        windMph: 0,
        windAngleDeg: 0,
        elevationFt: DOME_REFERENCE_ELEVATION_FT,
        hasPrecip: false,
        burnedTimeout: false,
      },
      kicker
    ),
  }));

  const allY = [
    ...curPts.flatMap((p) => [p.res.ewpaP05, p.res.ewpaP95]),
    ...domePts.map((p) => p.res.ewpaMean),
    -2.5,
    2.5,
  ];
  const minY = Math.floor(Math.min(...allY) - 0.5);
  const maxY = Math.ceil(Math.max(...allY) + 0.5);
  const yTicks = 4;
  const yTickVals = Array.from(
    { length: yTicks + 1 },
    (_, i) => minY + ((maxY - minY) * i) / yTicks
  );
  const padL = computeChartLeftPad(
    yTickVals.map((v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(0)}%`),
    isCompact ? 42 : 48
  );
  const padR = isCompact ? 14 : 22;
  const padT = 24;
  const padB = 34;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = H - padT - padB;

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  const xScale = (d: number) => padL + ((d - MIN_DIST) / (MAX_DIST - MIN_DIST)) * plotW;
  const yScale = (y: number) => padT + ((maxY - y) / Math.max(0.5, maxY - minY)) * plotH;
  const geom: EwpaChartGeom = {
    W,
    H,
    isCompact,
    padL,
    padR,
    padT,
    padB,
    minY,
    maxY,
    xScale,
    yScale,
  };

  const focusDist = scrubDist ?? state.kickDistance;
  clearSvg(svg);
  renderEwpaAxes(svg, focusDist, yTickVals, geom);

  const xAt = (i: number) => xScale(dists[i] ?? MIN_DIST);
  const bandPath = buildChartBandPath(
    curPts.length,
    curPts.map((p) => p.res.ewpaP05),
    curPts.map((p) => p.res.ewpaP95),
    xAt,
    yScale
  );
  if (bandPath) {
    svg.appendChild(svgEl("path", { d: bandPath, class: "lab-ci-band" }));
  }

  const domePath = buildChartLinePath(
    domePts.map((p) => p.res.ewpaMean),
    xAt,
    yScale
  );
  if (domePath) {
    svg.appendChild(svgEl("path", { d: domePath, class: "lab-dome-curve" }));
  }

  const curPath = buildChartLinePath(
    curPts.map((p) => p.res.ewpaMean),
    xAt,
    yScale
  );
  if (curPath) {
    svg.appendChild(svgEl("path", { d: curPath, class: "lab-active-curve" }));
  }

  const focusEwpa =
    scrubDist !== null
      ? (curPts[scrubDist - MIN_DIST]?.res.ewpaMean ??
        evaluateEwpaPoint(
          { ...state, kickDistance: scrubDist, yardline100: shiftedYardline(scrubDist) },
          kicker
        ).ewpaMean)
      : (activeEwpaMean ??
        curPts[state.kickDistance - MIN_DIST]?.res.ewpaMean ??
        evaluateEwpaPoint(state, kicker).ewpaMean);

  renderEwpaMarker(svg, focusDist, focusEwpa, geom, scrubDist !== null);
  return { W, padL, plotW, minDist: MIN_DIST, maxDist: MAX_DIST, points: curPts };
}
