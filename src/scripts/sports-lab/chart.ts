import {
  buildChartBandPath,
  buildChartLinePath,
  computeChartLeftPad,
} from "@apadgett/design/charts";
import { addSvgText, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";
import {
  DOME_REFERENCE_ELEVATION_FT,
  evaluateEwpaPoint,
  type KickerProfile,
  type LabState,
} from "./model";

const MIN_DIST = 42;
const MAX_DIST = 66;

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
  state: LabState,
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
      class: d === state.kickDistance ? "lab-axis-label lab-axis-highlight" : "lab-axis-label",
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
  geom: EwpaChartGeom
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
      class: "lab-marker-line",
    })
  );
  svg.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: my.toFixed(1),
      r: 6.5,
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
  activeEwpaMean?: number
): void {
  const W = measureSvgWidth(svg, 240, 680, 340);
  const isCompact = W < 440;
  const H = isCompact ? 245 : 275;

  const dists: number[] = [];
  for (let d = MIN_DIST; d <= MAX_DIST; d++) dists.push(d);

  const curPts = dists.map((d) => ({
    d,
    res: evaluateEwpaPoint({ ...state, kickDistance: d }, kicker),
  }));
  const domePts = dists.map((d) => ({
    d,
    res: evaluateEwpaPoint(
      {
        ...state,
        kickDistance: d,
        isOutdoor: false,
        tempF: 70,
        windMph: 0,
        windAngleDeg: 0,
        elevationFt: DOME_REFERENCE_ELEVATION_FT,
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

  clearSvg(svg);
  renderEwpaAxes(svg, state, yTickVals, geom);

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

  const markerEwpa =
    activeEwpaMean ??
    curPts[state.kickDistance - MIN_DIST]?.res.ewpaMean ??
    evaluateEwpaPoint(state, kicker).ewpaMean;
  renderEwpaMarker(svg, state.kickDistance, markerEwpa, geom);
}

export interface CalibrationBin {
  readonly pred_mean: number;
  readonly obs_rate: number;
  readonly n: number;
}

export function renderCalibrationChart(svg: SVGSVGElement, bins: readonly CalibrationBin[]): void {
  const W = measureSvgWidth(svg, 240, 520, 320);
  const H = Math.max(210, Math.min(275, Math.round(W * 0.66)));
  const ticks = [0.5, 0.65, 0.8, 0.95] as const;
  const padL = computeChartLeftPad(
    ticks.map((t) => `${Math.round(t * 100)}%`),
    40
  );
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = H - padT - padB;

  const calX = (v: number) => padL + ((v - 0.5) / 0.5) * plotW;
  const calY = (v: number) => padT + ((1.0 - v) / 0.5) * plotH;

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  clearSvg(svg);

  svg.appendChild(
    svgEl("line", {
      x1: calX(0.5).toFixed(1),
      y1: calY(0.5).toFixed(1),
      x2: calX(1.0).toFixed(1),
      y2: calY(1.0).toFixed(1),
      class: "lab-dome-curve",
    })
  );

  for (const t of ticks) {
    const y = calY(t);
    const label = `${Math.round(t * 100)}%`;
    svg.appendChild(
      svgEl("line", {
        x1: padL,
        y1: y.toFixed(1),
        x2: W - padR,
        y2: y.toFixed(1),
        class: "lab-grid-line",
      })
    );
    addSvgText(svg, label, {
      x: padL - 6,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
    addSvgText(svg, label, {
      x: calX(t).toFixed(1),
      y: H - 10,
      "text-anchor": "middle",
      class: "lab-axis-label",
    });
  }

  const linePath = buildChartLinePath(
    bins.map((b) => b.obs_rate),
    (i) => calX(bins[i]?.pred_mean ?? 0.5),
    calY
  );
  if (linePath) {
    svg.appendChild(svgEl("path", { d: linePath, class: "lab-active-curve" }));
  }

  bins.forEach((b, i) => {
    const isDriftBin = i < 2;
    const dot = svgEl("circle", {
      cx: calX(b.pred_mean).toFixed(1),
      cy: calY(b.obs_rate).toFixed(1),
      r: isDriftBin ? 5.2 : 4.5,
      class: isDriftBin ? "lab-marker-neg" : "lab-cal-dot",
    });
    const title = svgEl("title", {});
    title.textContent = `Predicted ${(b.pred_mean * 100).toFixed(1)}% vs Actual ${(b.obs_rate * 100).toFixed(1)}% (${b.n} kicks)`;
    dot.appendChild(title);
    svg.appendChild(dot);
  });
}

export function syncFlagshipGapBar(svg: SVGSVGElement | null): void {
  if (!svg) return;
  const width = Math.round(svg.getBoundingClientRect().width);
  if (width < 120) return;
  const pad = 8;
  const trackW = Math.max(100, width - pad * 2);
  const pctX = (pct: number) => pad + (Math.max(0, Math.min(100, pct)) / 100) * trackW;
  const pMake = Number(svg.dataset.pMake ?? "0");
  const pLo = Number(svg.dataset.pLo ?? "0");
  const pHi = Number(svg.dataset.pHi ?? "0");
  const beBurn = Number(svg.dataset.beBurn ?? "0");

  svg.setAttribute("viewBox", `0 0 ${width} 34`);
  svg.querySelector("[data-gap-track]")?.setAttribute("width", trackW.toFixed(1));
  const rangeEl = svg.querySelector("[data-gap-range]");
  rangeEl?.setAttribute("x", pctX(pLo).toFixed(1));
  rangeEl?.setAttribute("width", (pctX(pHi) - pctX(pLo)).toFixed(1));
  svg.querySelector("[data-gap-dot]")?.setAttribute("cx", pctX(pMake).toFixed(1));
  const burnX = pctX(beBurn).toFixed(1);
  const burnEl = svg.querySelector("[data-gap-burn]");
  burnEl?.setAttribute("x1", burnX);
  burnEl?.setAttribute("x2", burnX);
}
