import {
  evaluateQuickAnnuityDollarsBatch,
  type SpiaParams,
} from "@apadgett/decision-engine/studies";
import { addSvgText, clearSvg, measureSvgWidth, svgEl } from "../lib/svg";
import { formatCompactDollars } from "./copy";
import {
  ACCOUNT_SLIDER_MAX,
  accountBalanceToSliderIndex,
  chartFracToHealth,
  healthToChartFrac,
  sliderIndexToAccountBalance,
} from "./scales";
import type { SparklineKey, SparklinePoint, SparklineSeries } from "./types";

const SAMPLE_STEPS = 16;
const SPARK_HEIGHT = 54;
const PAD_L = 5;
const PAD_R = 5;
const PAD_T = 16;
const PAD_B = 6;
const PLOT_H = SPARK_HEIGHT - PAD_T - PAD_B;

export const SPARKLINE_KEYS: readonly SparklineKey[] = [
  "traditional",
  "taxable",
  "roth",
  "age",
  "spending",
  "ss",
  "health",
];

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function niceSparkCeiling(maxVal: number): number {
  const safe = Math.max(25_000, maxVal * 1.12);
  const step =
    safe <= 100_000 ? 25_000 : safe <= 500_000 ? 50_000 : safe <= 1_500_000 ? 100_000 : 250_000;
  return Math.ceil(safe / step) * step;
}

export function currentSliderFrac(key: SparklineKey, params: SpiaParams): number {
  switch (key) {
    case "traditional":
      return accountBalanceToSliderIndex(params.traditionalBalance) / ACCOUNT_SLIDER_MAX;
    case "taxable":
      return accountBalanceToSliderIndex(params.taxableBalance) / ACCOUNT_SLIDER_MAX;
    case "roth":
      return accountBalanceToSliderIndex(params.rothBalance) / ACCOUNT_SLIDER_MAX;
    case "age":
      return clamp01((params.purchaseAge - 40) / 40);
    case "spending":
      return clamp01((params.targetAnnualSpending - 25_000) / 275_000);
    case "ss":
      return clamp01(params.ssAnnualReal / 100_000);
    case "health":
      return healthToChartFrac(params.healthMultiplier);
  }
}

function paramsAtFrac(key: SparklineKey, base: SpiaParams, frac: number): SpiaParams {
  const f = clamp01(frac);
  switch (key) {
    case "traditional":
      return {
        ...base,
        traditionalBalance: sliderIndexToAccountBalance(Math.round(f * ACCOUNT_SLIDER_MAX)),
      };
    case "taxable":
      return {
        ...base,
        taxableBalance: sliderIndexToAccountBalance(Math.round(f * ACCOUNT_SLIDER_MAX)),
      };
    case "roth":
      return {
        ...base,
        rothBalance: sliderIndexToAccountBalance(Math.round(f * ACCOUNT_SLIDER_MAX)),
      };
    case "age": {
      const age = Math.round(40 + f * 40);
      const minPlan = Math.min(110, Math.max(80, age + 5));
      return { ...base, purchaseAge: age, planningAge: Math.max(base.planningAge, minPlan) };
    }
    case "spending":
      return { ...base, targetAnnualSpending: Math.round(25 + f * 275) * 1_000 };
    case "ss":
      return { ...base, ssAnnualReal: Math.round(f * 100) * 1_000 };
    case "health":
      return { ...base, healthMultiplier: chartFracToHealth(f) };
  }
}

export function buildSparklineSeries(
  key: SparklineKey,
  params: SpiaParams,
  currentDollars: number
): SparklineSeries {
  const curFrac = currentSliderFrac(key, params);
  const fracs: number[] = [];
  for (let i = 0; i <= SAMPLE_STEPS; i++) {
    fracs.push(i / SAMPLE_STEPS);
  }
  const hasExactCur = fracs.some((f) => Math.abs(f - curFrac) < 1e-4);
  if (!hasExactCur) fracs.push(curFrac);
  fracs.sort((a, b) => a - b);

  const evalIndices: number[] = [];
  const batchParams: SpiaParams[] = [];
  for (let i = 0; i < fracs.length; i++) {
    const xFrac = fracs[i]!;
    if (Math.abs(xFrac - curFrac) >= 1e-4) {
      evalIndices.push(i);
      batchParams.push(paramsAtFrac(key, params, xFrac));
    }
  }
  const batchDollars =
    batchParams.length > 0 ? evaluateQuickAnnuityDollarsBatch(batchParams) : new Float64Array(0);
  const values = new Array<number>(fracs.length).fill(currentDollars);
  for (let i = 0; i < evalIndices.length; i++) {
    values[evalIndices[i]!] = batchDollars[i] ?? 0;
  }

  const points: SparklinePoint[] = fracs.map((xFrac, idx) => ({
    xFrac,
    annuityDollars: values[idx] ?? currentDollars,
  }));

  let maxDollars = currentDollars;
  for (const pt of points) {
    if (pt.annuityDollars > maxDollars) maxDollars = pt.annuityDollars;
  }

  let refXFrac: number | undefined;
  let refLabel: string | undefined;
  if (key === "health") {
    refXFrac = healthToChartFrac(1);
    refLabel = "Avg";
  } else if (key === "age" && params.ssAnnualReal > 0) {
    refXFrac = clamp01((params.ssStartAge - 40) / 40);
    refLabel = `SS ${params.ssStartAge}`;
  }

  return {
    key,
    points,
    currentXFrac: curFrac,
    currentDollars,
    maxDollars,
    refXFrac,
    refLabel,
  };
}

export interface SparklineGeometry {
  readonly width: number;
  readonly height: number;
  readonly areaPath: string;
  readonly linePath: string;
  readonly currentX: number;
  readonly currentY: number;
  readonly peakLabel: string;
  readonly hasPeak: boolean;
  readonly refX: number | null;
  readonly refLabel: string | null;
}

export function computeSparklineGeometry(
  series: SparklineSeries,
  width: number
): SparklineGeometry {
  const w = Math.max(120, Math.round(width));
  const plotW = Math.max(40, w - PAD_L - PAD_R);
  const baseY = PAD_T + PLOT_H;
  const hasPeak = series.maxDollars >= 1_000;
  const ceiling = hasPeak ? niceSparkCeiling(series.maxDollars) : 1;

  const xOf = (f: number) => PAD_L + clamp01(f) * plotW;
  const yOf = (d: number) =>
    hasPeak ? PAD_T + (1 - Math.max(0, Math.min(1, d / ceiling))) * PLOT_H : baseY;

  const coords = series.points.map((pt) => [xOf(pt.xFrac), yOf(pt.annuityDollars)] as const);
  const lineParts = coords.map(
    ([x, y], idx) => `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`
  );
  const linePath = lineParts.join(" ");
  const firstX = coords[0]?.[0] ?? PAD_L;
  const lastX = coords[coords.length - 1]?.[0] ?? PAD_L + plotW;
  const areaPath =
    hasPeak && coords.length > 1
      ? `${linePath} L${lastX.toFixed(1)},${baseY.toFixed(1)} L${firstX.toFixed(1)},${baseY.toFixed(1)} Z`
      : "";

  const currentX = xOf(series.currentXFrac);
  const currentY = yOf(series.currentDollars);
  const peakLabel = hasPeak
    ? `Up to ${formatCompactDollars(series.maxDollars)}`
    : "Skip across range";
  const refX = series.refXFrac !== undefined ? xOf(series.refXFrac) : null;
  const showRef = refX !== null && refX > PAD_L + 78 && refX < w - PAD_R - 18;

  return {
    width: w,
    height: SPARK_HEIGHT,
    areaPath,
    linePath,
    currentX,
    currentY,
    peakLabel,
    hasPeak,
    refX: series.refXFrac !== undefined ? xOf(series.refXFrac) : null,
    refLabel: showRef ? (series.refLabel ?? null) : null,
  };
}

export function renderSparklineSvg(svg: SVGSVGElement, series: SparklineSeries): void {
  const width = measureSvgWidth(svg, 140, 560, 220);
  const geom = computeSparklineGeometry(series, width);
  const baseY = PAD_T + PLOT_H;

  svg.setAttribute("viewBox", `0 0 ${geom.width} ${geom.height}`);
  clearSvg(svg);

  svg.appendChild(
    svgEl("line", {
      x1: PAD_L,
      y1: baseY.toFixed(1),
      x2: (geom.width - PAD_R).toFixed(1),
      y2: baseY.toFixed(1),
      class: "spia-spark-baseline",
    })
  );

  if (geom.refX !== null) {
    svg.appendChild(
      svgEl("line", {
        x1: geom.refX.toFixed(1),
        y1: PAD_T,
        x2: geom.refX.toFixed(1),
        y2: baseY.toFixed(1),
        class: "spia-spark-ref",
      })
    );
    if (geom.refLabel) {
      addSvgText(svg, geom.refLabel, {
        x: (geom.width - PAD_R).toFixed(1),
        y: "11",
        "text-anchor": "end",
        class: "spia-spark-label",
      });
    }
  }

  addSvgText(svg, geom.peakLabel, {
    x: PAD_L,
    y: "11",
    "text-anchor": "start",
    class: "spia-spark-label",
  });

  if (geom.areaPath) {
    svg.appendChild(svgEl("path", { d: geom.areaPath, class: "spia-spark-area" }));
  }
  if (geom.linePath) {
    svg.appendChild(
      svgEl("path", {
        d: geom.linePath,
        class: geom.hasPeak ? "spia-spark-line" : "spia-spark-line-flat",
      })
    );
  }

  svg.appendChild(
    svgEl("line", {
      x1: geom.currentX.toFixed(1),
      y1: PAD_T,
      x2: geom.currentX.toFixed(1),
      y2: baseY.toFixed(1),
      class: "spia-spark-marker",
    })
  );
  svg.appendChild(
    svgEl("circle", {
      cx: geom.currentX.toFixed(1),
      cy: geom.currentY.toFixed(1),
      r: series.currentDollars >= 1_000 ? 4 : 3.5,
      class: series.currentDollars >= 1_000 ? "spia-dot-accent" : "spia-dot-muted",
    })
  );
}
