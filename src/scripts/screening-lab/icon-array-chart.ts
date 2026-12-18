import type { ConfusionMetrics } from "./types";

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export interface IconArrayCounts {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
}

/**
 * Largest-remainder rounding of 1,000 cases into integer counts summing to 1,000,
 * guaranteeing at least 1 visible cell whenever an expected count is >= 0.35.
 */
export function allocateIconCounts(metrics: ConfusionMetrics): IconArrayCounts {
  const raw = [
    { key: "tp" as const, val: Math.max(0, metrics.tpPer1000) },
    { key: "fp" as const, val: Math.max(0, metrics.fpPer1000) },
    { key: "fn" as const, val: Math.max(0, metrics.fnPer1000) },
    { key: "tn" as const, val: Math.max(0, metrics.tnPer1000) },
  ];

  const floors = raw.map((r) => ({
    key: r.key,
    count: Math.floor(r.val),
    rem: r.val - Math.floor(r.val),
    rawVal: r.val,
  }));

  let used = floors.reduce((sum, item) => sum + item.count, 0);
  const byRem = [...floors].sort((a, b) => b.rem - a.rem);
  let idx = 0;
  while (used < 1000 && idx < byRem.length) {
    const item = byRem[idx];
    if (item) {
      item.count += 1;
      used += 1;
    }
    idx += 1;
  }

  // Ensure tiny non-zero TP/FP/FN (>= 0.35 per 1,000) still shows at least 1 icon cell
  const map: IconArrayCounts = { tp: 0, fp: 0, fn: 0, tn: 0 };
  for (const item of floors) map[item.key] = item.count;

  for (const key of ["tp", "fn", "fp"] as const) {
    const rawVal = raw.find((r) => r.key === key)?.val ?? 0;
    if (rawVal >= 0.35 && map[key] === 0 && map.tn > 0) {
      map[key] = 1;
      map.tn -= 1;
    }
  }
  return map;
}

export function renderIconArrayChart(
  svg: SVGSVGElement,
  metrics: ConfusionMetrics,
  stageLabel: string
): IconArrayCounts {
  const measuredW = Math.round(svg.getBoundingClientRect().width);
  const W = measuredW >= 240 ? Math.min(680, measuredW) : 340;
  const isCompact = W < 440;

  const cols = isCompact ? 25 : 40;
  const rows = 1000 / cols; // 40 rows on mobile, 25 rows on desktop
  const gap = isCompact ? 2.5 : 3;
  const padX = 2;
  const padT = 6;
  const padB = 10;

  const cellSize = Math.max(5, Math.floor((W - padX * 2 - gap * (cols - 1)) / cols));
  const gridW = cols * cellSize + (cols - 1) * gap;
  const gridH = rows * cellSize + (rows - 1) * gap;
  const offsetX = Math.max(padX, Math.floor((W - gridW) / 2));
  const H = padT + gridH + padB;
  const radius = Math.min(2.4, cellSize * 0.28);

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  while (svg.firstChild) svg.removeChild(svg.firstChild);

  const counts = allocateIconCounts(metrics);
  const tpEnd = counts.tp;
  const fpEnd = tpEnd + counts.fp;
  const fnEnd = fpEnd + counts.fn;

  const group = svgEl("g", {
    "aria-label": `${stageLabel}: ${counts.tp} real catches, ${counts.fp} false alarms, ${counts.fn} missed cases, ${counts.tn} cleared negatives per 1,000`,
  });

  for (let i = 0; i < 1000; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = offsetX + col * (cellSize + gap);
    const y = padT + row * (cellSize + gap);

    let cls = "scr-cell-tn";
    if (i < tpEnd) cls = "scr-cell-tp";
    else if (i < fpEnd) cls = "scr-cell-fp";
    else if (i < fnEnd) cls = "scr-cell-fn";

    group.appendChild(
      svgEl("rect", {
        x: x.toFixed(1),
        y: y.toFixed(1),
        width: cellSize,
        height: cellSize,
        rx: radius.toFixed(1),
        class: cls,
      })
    );
  }

  svg.appendChild(group);
  return counts;
}
