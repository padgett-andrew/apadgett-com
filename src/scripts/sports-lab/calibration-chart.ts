import { buildChartLinePath, computeChartLeftPad } from "@apadgett/design/charts";
import { addSvgText, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";

const CALIBRATION_DRIFT_THRESHOLD = 0.04;

export interface CalibrationBin {
  readonly pred_mean: number;
  readonly obs_rate: number;
  readonly n: number;
}

export interface CalibrationChartGeometry {
  W: number;
  padL: number;
  plotW: number;
  calX: (v: number) => number;
  calY: (v: number) => number;
}

export function renderCalibrationChart(
  svg: SVGSVGElement,
  bins: readonly CalibrationBin[],
  activeBinIdx: number | null = null
): CalibrationChartGeometry {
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
    const isDriftBin = b.obs_rate - b.pred_mean >= CALIBRATION_DRIFT_THRESHOLD;
    const isFocused = activeBinIdx === i;
    const cx = calX(b.pred_mean).toFixed(1);
    const cy = calY(b.obs_rate).toFixed(1);
    if (isFocused) {
      svg.appendChild(svgEl("circle", { cx, cy, r: 9, class: "lab-gap-range" }));
    }
    const dot = svgEl("circle", {
      cx,
      cy,
      r: isFocused ? 6.2 : isDriftBin ? 5.2 : 4.5,
      class: isDriftBin ? "lab-marker-neg" : "lab-cal-dot",
    });
    const title = svgEl("title", {});
    title.textContent = `Predicted ${(b.pred_mean * 100).toFixed(1)}% vs Actual ${(b.obs_rate * 100).toFixed(1)}% (${b.n} kicks)`;
    dot.appendChild(title);
    svg.appendChild(dot);
  });

  return { W, padL, plotW, calX, calY };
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
