import {
  addSvgText,
  bindModeTabs,
  clearSvg,
  measureSvgWidth,
  observeChart,
  renderVerticalAxisGrid,
  svgEl,
} from "../lib/svg";

interface RepoCeilingRow {
  label: string;
  shortLabel: string;
  maxLines: number;
  files: number;
  governed: boolean;
}

const SOFT_TARGET = 400;
const HARD_CAP = 750;

const REPO_CEILING_ROWS: readonly RepoCeilingRow[] = [
  {
    label: "Household Finance",
    shortLabel: "Finance",
    maxLines: 477,
    files: 502,
    governed: true,
  },
  {
    label: "Kantorei",
    shortLabel: "Kantorei",
    maxLines: 433,
    files: 215,
    governed: true,
  },
  {
    label: "Minneapolis Weather",
    shortLabel: "Weather",
    maxLines: 384,
    files: 109,
    governed: true,
  },
  {
    label: "Macros",
    shortLabel: "Macros",
    maxLines: 361,
    files: 129,
    governed: true,
  },
  {
    label: "apadgett.com",
    shortLabel: "apadgett.com",
    maxLines: 360,
    files: 98,
    governed: true,
  },
  {
    label: "Decision Lab (Python)",
    shortLabel: "Decision Lab",
    maxLines: 353,
    files: 40,
    governed: true,
  },
  {
    label: "@apadgett/design",
    shortLabel: "Design",
    maxLines: 350,
    files: 49,
    governed: true,
  },
  {
    label: "@apadgett/standards",
    shortLabel: "Standards",
    maxLines: 341,
    files: 18,
    governed: true,
  },
  {
    label: "Home Portal (after)",
    shortLabel: "Portal (after)",
    maxLines: 283,
    files: 19,
    governed: true,
  },
  {
    label: "Home Portal (JS)",
    shortLabel: "Portal (JS)",
    maxLines: 838,
    files: 1,
    governed: false,
  },
  {
    label: "Home Portal (CSS)",
    shortLabel: "Portal (CSS)",
    maxLines: 747,
    files: 1,
    governed: false,
  },
];

const GOVERNED_ROWS = REPO_CEILING_ROWS.filter((r) => r.governed);
const BASELINE_ROWS = REPO_CEILING_ROWS.filter((r) => !r.governed);
const ORDERED_CEILING_ROWS = [...GOVERNED_ROWS, ...BASELINE_ROWS];
const GOVERNED_COUNT = GOVERNED_ROWS.length;
const TOTAL_GOVERNED_FILES = GOVERNED_ROWS.reduce((sum, r) => sum + r.files, 0);
const TOTAL_GOVERNED_FILES_FMT = TOTAL_GOVERNED_FILES.toLocaleString("en-US");
const GOVERNED_BY_SCALE = [...GOVERNED_ROWS].sort((a, b) => b.files - a.files);

function renderCeilingLegend(svg: SVGSVGElement, padL: number, compact: boolean): void {
  const lx = compact ? 4 : padL;
  svg.appendChild(
    svgEl("rect", { x: lx, y: 6, width: 11, height: 10, rx: 2, class: "ec-bar-sage" })
  );
  addSvgText(svg, compact ? "<400 target" : "Below 400 target", {
    x: lx + 16,
    y: 15,
    class: "ec-label",
  });

  const l2 = compact ? lx + 108 : lx + 138;
  svg.appendChild(
    svgEl("rect", { x: l2, y: 6, width: 11, height: 10, rx: 2, class: "ec-bar-accent" })
  );
  addSvgText(svg, compact ? "400–750 guarded" : "400–750 (append-guarded)", {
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
    `Horizontal bar chart comparing largest non-allowlisted source files in logical lines across ${GOVERNED_COUNT} size-gated codebases (${TOTAL_GOVERNED_FILES_FMT} governed source files, zero over the 750-line logical cap) against the Home Portal before adding size gates (838 logical lines of JS and 747 of CSS).`
  );

  const maxX = 920;
  const xOf = (lines: number) => padL + (lines / maxX) * plotW;

  renderCeilingLegend(svg, padL, compact);

  const xSoft = xOf(SOFT_TARGET);
  const xCap = xOf(HARD_CAP);

  svg.appendChild(
    svgEl("rect", {
      x: xSoft.toFixed(1),
      y: padT,
      width: (xCap - xSoft).toFixed(1),
      height: H - padB - padT,
      class: "ec-band",
    })
  );

  const ticks = compact ? [0, 400, 750] : [0, 200, 400, 600, 750, 900];
  renderVerticalAxisGrid(svg, ticks, xOf, { padT, plotBottom: H - padB, labelY: H - 8 });

  svg.appendChild(
    svgEl("line", {
      x1: xSoft.toFixed(1),
      y1: padT - 4,
      x2: xSoft.toFixed(1),
      y2: H - padB,
      class: "ec-axis-line",
    })
  );
  addSvgText(svg, compact ? "400 target" : "400 target (+100 cap)", {
    x: (xSoft - 5).toFixed(1),
    y: padT - 11,
    "text-anchor": "end",
    class: "ec-num-accent",
  });

  svg.appendChild(
    svgEl("line", {
      x1: xCap.toFixed(1),
      y1: padT - 4,
      x2: xCap.toFixed(1),
      y2: H - padB,
      class: "ec-threshold-line",
    })
  );
  addSvgText(svg, compact ? "750 cap" : "750 logical cap", {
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
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: (divBaseY + 14).toFixed(1),
        width: 11,
        height: 10,
        rx: 2,
        class: "ec-bar-warn",
      })
    );
    addSvgText(svg, compact ? "Before size gates" : "Before adding size gates", {
      x: padL + 16,
      y: (divBaseY + 23).toFixed(1),
      class: "ec-label ec-halo",
    });
  }

  ORDERED_CEILING_ROWS.forEach((row, idx) => {
    const offset = idx >= GOVERNED_COUNT ? gapAfterGoverned : 0;
    const cy = padT + idx * rowH + offset + rowH * 0.5;
    const inGuardBand = row.governed && row.maxLines > SOFT_TARGET;

    addSvgText(svg, compact ? row.shortLabel : row.label, {
      x: padL - 10,
      y: cy + 4,
      "text-anchor": "end",
      class: row.governed ? "ec-label" : "ec-label-strong",
    });

    const barClass = !row.governed ? "ec-bar-warn" : inGuardBand ? "ec-bar-accent" : "ec-bar-sage";
    const numClass = !row.governed
      ? "ec-num-warn ec-halo"
      : inGuardBand
        ? "ec-num-accent ec-halo"
        : "ec-num-muted ec-halo";

    const bw = (row.maxLines / maxX) * plotW;
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: (cy - 8).toFixed(1),
        width: Math.max(4, bw).toFixed(1),
        height: 16,
        rx: 3,
        class: barClass,
      })
    );

    addSvgText(svg, `${row.maxLines}`, {
      x: (padL + bw + 6).toFixed(1),
      y: cy + 4,
      class: numClass,
    });
  });
}

function renderScaleMode(svg: SVGSVGElement, W: number, compact: boolean): void {
  const padL = compact ? 106 : 182;
  const padR = compact ? 42 : 52;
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
    `Horizontal bar chart showing governed source file counts across ${GOVERNED_COUNT} size-gated codebases totaling ${TOTAL_GOVERNED_FILES_FMT} files${leaderNote}.`
  );

  addSvgText(
    svg,
    compact
      ? `${TOTAL_GOVERNED_FILES_FMT} governed files · ${GOVERNED_COUNT} codebases`
      : `${TOTAL_GOVERNED_FILES_FMT} governed source files across ${GOVERNED_COUNT} codebases`,
    {
      x: compact ? 4 : padL,
      y: 16,
      class: "ec-label",
    }
  );

  const maxFiles = 600;
  const xOf = (n: number) => padL + (n / maxFiles) * plotW;

  const ticks = compact ? [0, 300, 600] : [0, 150, 300, 450, 600];
  renderVerticalAxisGrid(svg, ticks, xOf, { padT, plotBottom: H - padB, labelY: H - 8 });

  GOVERNED_BY_SCALE.forEach((row, idx) => {
    const cy = padT + idx * rowH + rowH * 0.5;
    const isLargest = idx === 0;

    addSvgText(svg, compact ? row.shortLabel : row.label, {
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

    addSvgText(svg, `${row.files}`, {
      x: (padL + bw + 6).toFixed(1),
      y: cy + 4,
      class: isLargest ? "ec-num-accent ec-halo" : "ec-num-pos ec-halo",
    });
  });
}

const GOVERNANCE_SUBTITLES = {
  ceiling:
    "Largest non-allowlisted source file (logical lines, excluding comments and blanks) across nine size-gated codebases versus the ungoverned home portal.",
  scale: "Governed source files in each size-gated codebase, ordered from largest to smallest.",
} as const;

export function mountGovernanceCeilingChart(figure: HTMLElement, svg: SVGSVGElement): void {
  const subtitleEl = figure.querySelector<HTMLElement>(".editorial-chart-sub");
  const syncSubtitle = (mode: string) => {
    if (subtitleEl) {
      subtitleEl.textContent =
        mode === "scale" ? GOVERNANCE_SUBTITLES.scale : GOVERNANCE_SUBTITLES.ceiling;
    }
  };
  let renderFn = (_w: number) => {};
  const getMode = bindModeTabs(figure, "ceiling", (mode) => {
    syncSubtitle(mode);
    renderFn(measureSvgWidth(svg));
  });

  syncSubtitle(getMode());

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
