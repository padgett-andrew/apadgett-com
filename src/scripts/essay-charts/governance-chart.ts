import { addText, bindModeTabs, clearSvg, measureWidth, observeChart, svgEl } from "./svg";

interface RepoCeilingRow {
  label: string;
  shortLabel: string;
  maxLines: number;
  files: number;
  stack: string;
  governed: boolean;
}

const REPO_CEILING_ROWS: readonly RepoCeilingRow[] = [
  {
    label: "Household Finance",
    shortLabel: "Finance",
    maxLines: 498,
    files: 415,
    stack: "TS/Solid",
    governed: true,
  },
  {
    label: "Kantorei",
    shortLabel: "Kantorei",
    maxLines: 474,
    files: 192,
    stack: "Astro/React",
    governed: true,
  },
  {
    label: "@apadgett/design",
    shortLabel: "Design pkg",
    maxLines: 395,
    files: 42,
    stack: "Solid/CSS",
    governed: true,
  },
  {
    label: "Minneapolis Weather",
    shortLabel: "Weather",
    maxLines: 390,
    files: 82,
    stack: "Hono/Solid",
    governed: true,
  },
  {
    label: "Macros",
    shortLabel: "Macros",
    maxLines: 384,
    files: 127,
    stack: "Go/Solid",
    governed: true,
  },
  {
    label: "apadgett.com",
    shortLabel: "apadgett.com",
    maxLines: 381,
    files: 60,
    stack: "Astro/TS",
    governed: true,
  },
  {
    label: "Decision Lab",
    shortLabel: "Decision Lab",
    maxLines: 360,
    files: 38,
    stack: "Python",
    governed: true,
  },
  {
    label: "Home Portal (governed)",
    shortLabel: "Portal (after)",
    maxLines: 299,
    files: 19,
    stack: "Node/JS",
    governed: true,
  },
  {
    label: "@apadgett/standards",
    shortLabel: "Standards",
    maxLines: 229,
    files: 10,
    stack: "Node CLI",
    governed: true,
  },
  {
    label: "Home Portal (before — JS)",
    shortLabel: "Portal pre-JS",
    maxLines: 980,
    files: 1,
    stack: "Pre-gate",
    governed: false,
  },
  {
    label: "Home Portal (before — CSS)",
    shortLabel: "Portal pre-CSS",
    maxLines: 880,
    files: 1,
    stack: "Pre-gate",
    governed: false,
  },
];

const GOVERNED_ROWS = REPO_CEILING_ROWS.filter((r) => r.governed);
const BASELINE_ROWS = REPO_CEILING_ROWS.filter((r) => !r.governed);
const ORDERED_CEILING_ROWS = [...GOVERNED_ROWS, ...BASELINE_ROWS];
const GOVERNED_COUNT = GOVERNED_ROWS.length;
const TOTAL_GOVERNED_FILES = GOVERNED_ROWS.reduce((sum, r) => sum + r.files, 0);
const GOVERNED_BY_SCALE = [...GOVERNED_ROWS].sort((a, b) => b.files - a.files);

function renderNumericGrid(
  svg: SVGSVGElement,
  ticks: readonly number[],
  xOf: (val: number) => number,
  padT: number,
  plotBottom: number,
  labelY: number
): void {
  for (const t of ticks) {
    const x = xOf(t);
    svg.appendChild(
      svgEl("line", {
        x1: x.toFixed(1),
        y1: padT,
        x2: x.toFixed(1),
        y2: plotBottom,
        class: "ec-grid",
      })
    );
    addText(svg, `${t}`, {
      x: x.toFixed(1),
      y: labelY,
      "text-anchor": "middle",
      class: "ec-num-muted",
    });
  }
}

function renderCeilingLegend(svg: SVGSVGElement, padL: number, compact: boolean): void {
  const lx = compact ? 4 : padL;
  svg.appendChild(
    svgEl("rect", { x: lx, y: 6, width: 11, height: 10, rx: 2, class: "ec-bar-sage" })
  );
  addText(svg, compact ? "CI-governed" : "CI-governed (0 over 500)", {
    x: lx + 16,
    y: 15,
    class: "ec-label",
  });

  const l2 = compact ? 104 : padL + 174;
  svg.appendChild(
    svgEl("rect", { x: l2, y: 6, width: 11, height: 10, rx: 2, class: "ec-bar-warn" })
  );
  addText(svg, "Before gate (historical)", {
    x: l2 + 16,
    y: 15,
    class: "ec-label",
  });
}

function renderCeilingMode(svg: SVGSVGElement, W: number, compact: boolean): void {
  const padL = compact ? 106 : 182;
  const padR = compact ? 42 : 52;
  const padT = 50;
  const padB = 30;
  const rowH = 30;
  const hasBaseline = BASELINE_ROWS.length > 0;
  const gapAfterGoverned = hasBaseline ? 34 : 0;
  const H = padT + ORDERED_CEILING_ROWS.length * rowH + gapAfterGoverned + padB;
  const plotW = W - padL - padR;

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute(
    "aria-label",
    `Horizontal bar chart comparing largest source file line counts across ${GOVERNED_COUNT} CI-governed codebases (${TOTAL_GOVERNED_FILES} files, zero over 500 lines) against the historical before-gate Home Portal baseline (980-line JS and 880-line CSS).`
  );

  const maxX = 1050;
  const xOf = (lines: number) => padL + (lines / maxX) * plotW;

  renderCeilingLegend(svg, padL, compact);

  const ticks = compact ? [0, 500, 1000] : [0, 250, 500, 750, 1000];
  renderNumericGrid(svg, ticks, xOf, padT, H - padB, H - 8);

  const xCap = xOf(500);
  svg.appendChild(
    svgEl("line", {
      x1: xCap.toFixed(1),
      y1: padT - 4,
      x2: xCap.toFixed(1),
      y2: H - padB,
      class: "ec-threshold-line",
    })
  );
  addText(svg, "500-line CI cap", {
    x: xCap.toFixed(1),
    y: padT - 11,
    "text-anchor": "middle",
    class: "ec-num-warn",
  });

  if (hasBaseline) {
    const divBaseY = padT + GOVERNED_COUNT * rowH;
    const divLineY = divBaseY + 8;
    svg.appendChild(
      svgEl("line", {
        x1: padL,
        y1: divLineY.toFixed(1),
        x2: (W - padR).toFixed(1),
        y2: divLineY.toFixed(1),
        class: "ec-grid",
      })
    );
    addText(
      svg,
      compact ? "Before 500-line gate" : "Before the 500-line gate (historical baseline)",
      {
        x: padL,
        y: (divBaseY + 24).toFixed(1),
        class: "ec-label ec-halo",
      }
    );
  }

  ORDERED_CEILING_ROWS.forEach((row, idx) => {
    const offset = idx >= GOVERNED_COUNT ? gapAfterGoverned : 0;
    const cy = padT + idx * rowH + offset + rowH * 0.5;

    addText(svg, compact ? row.shortLabel : row.label, {
      x: padL - 10,
      y: cy + 4,
      "text-anchor": "end",
      class: row.governed ? "ec-label" : "ec-label-strong",
    });

    const bw = (row.maxLines / maxX) * plotW;
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: (cy - 8).toFixed(1),
        width: Math.max(4, bw).toFixed(1),
        height: 16,
        rx: 3,
        class: row.governed ? "ec-bar-sage" : "ec-bar-warn",
      })
    );

    addText(svg, `${row.maxLines}`, {
      x: (padL + bw + 6).toFixed(1),
      y: cy + 4,
      class: row.governed ? "ec-num-muted ec-halo" : "ec-num-warn ec-halo",
    });
  });
}

function renderScaleMode(svg: SVGSVGElement, W: number, compact: boolean): void {
  const padL = compact ? 106 : 182;
  const padR = compact ? 44 : 112;
  const padT = 32;
  const padB = 30;
  const rowH = 32;
  const H = padT + GOVERNED_BY_SCALE.length * rowH + padB;
  const plotW = W - padL - padR;

  const topGoverned = GOVERNED_BY_SCALE[0];
  const leaderNote = topGoverned
    ? `, led by ${topGoverned.label} with ${topGoverned.files} files`
    : "";

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute(
    "aria-label",
    `Horizontal bar chart showing governed source file counts across ${GOVERNED_COUNT} CI-governed codebases totaling ${TOTAL_GOVERNED_FILES} files${leaderNote}.`
  );

  addText(
    svg,
    compact
      ? `${TOTAL_GOVERNED_FILES} governed files · ${GOVERNED_COUNT} codebases`
      : `CI-governed source files (${TOTAL_GOVERNED_FILES} across ${GOVERNED_COUNT} codebases)`,
    {
      x: compact ? 4 : padL,
      y: 16,
      class: "ec-label",
    }
  );

  const maxFiles = 500;
  const xOf = (n: number) => padL + (n / maxFiles) * plotW;

  const ticks = compact ? [0, 250, 500] : [0, 100, 200, 300, 400, 500];
  renderNumericGrid(svg, ticks, xOf, padT, H - padB, H - 8);

  GOVERNED_BY_SCALE.forEach((row, idx) => {
    const cy = padT + idx * rowH + rowH * 0.5;
    const isLargest = idx === 0;

    addText(svg, compact ? row.shortLabel : row.label, {
      x: padL - 10,
      y: cy + 4,
      "text-anchor": "end",
      class: isLargest ? "ec-label-strong" : "ec-label",
    });

    const bw = (row.files / maxFiles) * plotW;
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: (cy - 8.5).toFixed(1),
        width: Math.max(4, bw).toFixed(1),
        height: 17,
        rx: 3,
        class: isLargest ? "ec-bar-accent" : "ec-bar-sage",
      })
    );

    addText(svg, `${row.files}`, {
      x: (padL + bw + 6).toFixed(1),
      y: cy + 4,
      class: isLargest ? "ec-num-accent ec-halo" : "ec-num-pos ec-halo",
    });

    if (!compact) {
      addText(svg, row.stack, {
        x: W - 4,
        y: cy + 4,
        "text-anchor": "end",
        class: "ec-label",
      });
    }
  });
}

export function mountGovernanceCeilingChart(figure: HTMLElement, svg: SVGSVGElement): void {
  let renderFn = (_w: number) => {};
  const getMode = bindModeTabs(figure, "ceiling", () => {
    renderFn(measureWidth(svg));
  });

  renderFn = (W: number) => {
    clearSvg(svg);
    const compact = W < 520;
    if (getMode() === "ceiling") {
      renderCeilingMode(svg, W, compact);
    } else {
      renderScaleMode(svg, W, compact);
    }
  };

  observeChart(figure, svg, renderFn);
}
