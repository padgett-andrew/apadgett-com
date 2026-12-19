import {
  addSvgText,
  bindModeTabs,
  clearSvg,
  measureSvgWidth,
  observeChart,
  renderVerticalAxisGrid,
  svgEl,
} from "../lib/svg";

interface DistanceRow {
  bucket: string;
  coachesGo: number;
  modelGo: number;
}

const DISTANCE_ROWS: DistanceRow[] = [
  { bucket: "4th & 1–2", coachesGo: 88, modelGo: 95 },
  { bucket: "4th & 3–5", coachesGo: 47, modelGo: 88 },
  { bucket: "4th & 6–9", coachesGo: 13, modelGo: 66 },
  { bucket: "4th & 10+", coachesGo: 4, modelGo: 12 },
];

interface MistakeRow {
  label: string;
  shortLabel: string;
  share: number;
  highlight: boolean;
}

const MISTAKE_ROWS: MistakeRow[] = [
  { label: "Punted when math says go", shortLabel: "Punted → Go", share: 47, highlight: true },
  { label: "Kicked FG when math says go", shortLabel: "FG → Go", share: 33, highlight: true },
  { label: "Punted when math says kick", shortLabel: "Punted → FG", share: 12, highlight: false },
  { label: "Went for it when math says kick", shortLabel: "Go → FG", share: 4, highlight: false },
  {
    label: "Kicked or went when math says punt",
    shortLabel: "Go/FG → Punt",
    share: 2,
    highlight: false,
  },
];

const DISTANCE_SUBTITLES = {
  distance:
    "Actual NFL go-for-it rates versus model recommendations across 2,260 gray-zone plays (2021–2026).",
  mistakes:
    "Share of total expected win probability lost by mistake type across 2,260 gray-zone plays (2021–2026).",
} as const;

const formatPct = (val: number) => `${val}%`;

function renderDistanceMode(svg: SVGSVGElement, W: number, compact: boolean): void {
  const padL = compact ? 84 : 96;
  const padR = compact ? 42 : 52;
  const padT = 30;
  const padB = 30;
  const rowH = 52;
  const H = padT + DISTANCE_ROWS.length * rowH + padB;
  const plotW = W - padL - padR;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute(
    "aria-label",
    "Grouped bar chart comparing NFL coach go-for-it rates against model-optimal rates by distance to go"
  );

  const xOf = (pct: number) => padL + (pct / 100) * plotW;

  const lx = compact ? 8 : padL;
  svg.appendChild(
    svgEl("rect", { x: lx, y: 7, width: 12, height: 10, rx: 2, class: "ec-bar-accent" })
  );
  addSvgText(svg, compact ? "Model says go" : "Model recommends go", {
    x: lx + 17,
    y: 16,
    class: "ec-label",
  });
  const l2 = compact ? lx + 122 : padL + 172;
  svg.appendChild(
    svgEl("rect", { x: l2, y: 7, width: 12, height: 10, rx: 2, class: "ec-bar-muted" })
  );
  addSvgText(svg, compact ? "NFL coaches go" : "NFL coaches actually go", {
    x: l2 + 17,
    y: 16,
    class: "ec-label",
  });

  renderVerticalAxisGrid(svg, [0, 25, 50, 75, 100], xOf, {
    padT,
    plotBottom: H - padB,
    labelY: H - 8,
    formatTick: formatPct,
  });

  DISTANCE_ROWS.forEach((row, idx) => {
    const top = padT + idx * rowH + 8;
    const isGap = idx === 1 || idx === 2;

    addSvgText(svg, row.bucket, {
      x: padL - 10,
      y: top + 20,
      "text-anchor": "end",
      class: isGap ? "ec-label-strong" : "ec-label",
    });

    const wModel = (row.modelGo / 100) * plotW;
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: top,
        width: Math.max(2, wModel).toFixed(1),
        height: 14,
        rx: 3,
        class: "ec-bar-accent",
      })
    );
    addSvgText(svg, `${row.modelGo}%`, {
      x: (padL + wModel + 6).toFixed(1),
      y: top + 11,
      class: "ec-num-accent",
    });

    const wCoach = (row.coachesGo / 100) * plotW;
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: top + 18,
        width: Math.max(2, wCoach).toFixed(1),
        height: 14,
        rx: 3,
        class: "ec-bar-muted",
      })
    );
    addSvgText(svg, `${row.coachesGo}%`, {
      x: (padL + wCoach + 6).toFixed(1),
      y: top + 29,
      class: "ec-num-muted",
    });
  });
}

function renderMistakeMode(svg: SVGSVGElement, W: number, compact: boolean): void {
  const padL = compact ? 104 : 224;
  const padR = 52;
  const padT = 18;
  const padB = 28;
  const rowH = 38;
  const H = padT + MISTAKE_ROWS.length * rowH + padB;
  const plotW = W - padL - padR;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute(
    "aria-label",
    "Horizontal bar chart showing share of expected win probability lost by fourth-down mistake type"
  );

  const xOf = (pct: number) => padL + (pct / 55) * plotW;
  renderVerticalAxisGrid(svg, [0, 15, 30, 45], xOf, {
    padT,
    plotBottom: H - padB,
    labelY: H - 8,
    formatTick: formatPct,
  });

  MISTAKE_ROWS.forEach((row, idx) => {
    const cy = padT + idx * rowH + rowH * 0.5;
    addSvgText(svg, compact ? row.shortLabel : row.label, {
      x: padL - 10,
      y: cy + 4,
      "text-anchor": "end",
      class: row.highlight ? "ec-label-strong" : "ec-label",
    });

    const bw = (row.share / 55) * plotW;
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: (cy - 9).toFixed(1),
        width: Math.max(3, bw).toFixed(1),
        height: 18,
        rx: 3,
        class: row.highlight ? "ec-bar-accent" : "ec-bar-muted",
      })
    );
    addSvgText(svg, `${row.share}%`, {
      x: (padL + bw + 6).toFixed(1),
      y: cy + 4,
      class: row.highlight ? "ec-num-accent" : "ec-num-muted",
    });
  });
}

export function mountNflDistanceChart(figure: HTMLElement, svg: SVGSVGElement): void {
  const subtitleEl = figure.querySelector<HTMLElement>(".editorial-chart-sub");
  const syncSubtitle = (mode: string) => {
    if (subtitleEl) {
      subtitleEl.textContent =
        mode === "mistakes" ? DISTANCE_SUBTITLES.mistakes : DISTANCE_SUBTITLES.distance;
    }
  };
  let renderFn = (_w: number) => {};
  const getMode = bindModeTabs(figure, "distance", (mode) => {
    syncSubtitle(mode);
    renderFn(measureSvgWidth(svg));
  });

  syncSubtitle(getMode());

  renderFn = (W: number) => {
    clearSvg(svg);
    const compact = W < 470;
    if (getMode() === "distance") {
      renderDistanceMode(svg, W, compact);
    } else {
      renderMistakeMode(svg, W, compact);
    }
  };

  observeChart(figure, svg, renderFn);
}

interface CoachRow {
  name: string;
  wp: number;
}

const COACHES_6YR: CoachRow[] = [
  { name: "Mike Vrabel", wp: 0.36 },
  { name: "Nick Sirianni", wp: 0.31 },
  { name: "Matt LaFleur", wp: 0.05 },
  { name: "Todd Bowles", wp: -0.16 },
  { name: "Dennis Allen", wp: -0.2 },
  { name: "Andy Reid", wp: -0.21 },
  { name: "Sean Payton", wp: -0.28 },
  { name: "Robert Saleh", wp: -0.3 },
];

const COACHES_3YR: CoachRow[] = [
  { name: "Nick Sirianni", wp: 0.45 },
  { name: "Raheem Morris", wp: 0.39 },
  { name: "Sean McVay", wp: 0.35 },
  { name: "Dan Campbell", wp: 0.29 },
  { name: "Matt LaFleur", wp: 0.02 },
  { name: "Andy Reid", wp: -0.16 },
  { name: "Mike Tomlin", wp: -0.23 },
  { name: "Sean Payton", wp: -0.29 },
];

function coachDotClass(isFocus: boolean, wp: number): string {
  if (isFocus) return "ec-dot-accent";
  return wp >= 0 ? "ec-dot-sage" : "ec-dot-amber";
}

function coachValueClass(isFocus: boolean, wp: number): string {
  if (isFocus) return "ec-num-accent";
  return wp >= 0 ? "ec-num-pos" : "ec-num-warn";
}

function renderCoachRow(
  svg: SVGSVGElement,
  row: CoachRow,
  cy: number,
  padL: number,
  W: number,
  x0: number,
  xVal: number
): void {
  const isFocus = row.name === "Matt LaFleur";

  addSvgText(svg, row.name, {
    x: padL - 10,
    y: cy + 4,
    "text-anchor": "end",
    class: isFocus ? "ec-label-strong" : "ec-label",
  });

  svg.appendChild(
    svgEl("line", {
      x1: x0.toFixed(1),
      y1: cy.toFixed(1),
      x2: xVal.toFixed(1),
      y2: cy.toFixed(1),
      class: isFocus ? "ec-stem-accent" : "ec-stem",
    })
  );

  svg.appendChild(
    svgEl("circle", {
      cx: xVal.toFixed(1),
      cy: cy.toFixed(1),
      r: isFocus ? 6 : 5,
      class: coachDotClass(isFocus, row.wp),
    })
  );

  const labelSign = row.wp >= 0 ? "+" : "−";
  addSvgText(svg, `${labelSign}${Math.abs(row.wp).toFixed(2)}%`, {
    x: W - 4,
    y: cy + 4,
    "text-anchor": "end",
    class: coachValueClass(isFocus, row.wp),
  });
}

export function mountNflCoachChart(figure: HTMLElement, svg: SVGSVGElement): void {
  let renderFn = (_w: number) => {};
  const getMode = bindModeTabs(figure, "six", () => {
    renderFn(measureSvgWidth(svg));
  });

  renderFn = (W: number) => {
    clearSvg(svg);
    const isSixYear = getMode() === "six";
    const rows = isSixYear ? COACHES_6YR : COACHES_3YR;
    const compact = W < 470;
    const padL = compact ? 102 : 124;
    const padR = compact ? 58 : 66;
    const padT = 22;
    const padB = 30;
    const rowH = 31;
    const H = padT + rows.length * rowH + padB;
    const plotW = W - padL - padR;

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute(
      "aria-label",
      isSixYear
        ? "Lollipop chart ranking NFL head coaches by average gray-zone fourth-down win probability added per play from 2021 to 2026"
        : "Lollipop chart ranking NFL head coaches by average gray-zone fourth-down win probability added per play from 2024 to 2026"
    );

    const minV = -0.38;
    const maxV = 0.5;
    const xOf = (v: number) => padL + ((v - minV) / (maxV - minV)) * plotW;
    const x0 = xOf(0);

    for (const t of [-0.3, 0, 0.3]) {
      const x = xOf(t);
      svg.appendChild(
        svgEl("line", {
          x1: x.toFixed(1),
          y1: padT,
          x2: x.toFixed(1),
          y2: H - padB,
          class: t === 0 ? "ec-axis-line" : "ec-grid",
        })
      );
      const sign = t > 0 ? "+" : t < 0 ? "−" : "";
      addSvgText(svg, `${sign}${Math.abs(t).toFixed(1)}%`, {
        x: x.toFixed(1),
        y: H - 8,
        "text-anchor": "middle",
        class: "ec-num-muted",
      });
    }

    addSvgText(svg, "Typical coach (0.0%)", {
      x: x0.toFixed(1),
      y: 13,
      "text-anchor": "middle",
      class: "ec-label",
    });

    rows.forEach((row, idx) => {
      const cy = padT + idx * rowH + rowH * 0.5;
      renderCoachRow(svg, row, cy, padL, W, x0, xOf(row.wp));
    });
  };

  observeChart(figure, svg, renderFn);
}
