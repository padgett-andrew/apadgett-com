import { addText, bindModeTabs, clearSvg, measureWidth, observeChart, svgEl } from "./svg";

interface TaxCompareRow {
  label: string;
  shortLabel: string;
  current: number;
  optimal: number;
}

const ECON_SUBTITLES = {
  compare:
    "Effective US marginal tax rates on human labor versus software and equipment, compared against Acemoglu, Manera, and Restrepo's optimal tax benchmark.",
  era: "Effective US marginal tax rate on software and equipment across depreciation regimes, compared against the 25.5% rate on human labor.",
} as const;

// Acemoglu, Manera, and Restrepo (2020), Brookings Papers on Economic Activity (final published estimates)
const TAX_COMPARE_ROWS: TaxCompareRow[] = [
  {
    label: "Human labor",
    shortLabel: "Human labor",
    current: 25.5,
    optimal: 18.2,
  },
  {
    label: "Software & equipment",
    shortLabel: "Software / equip.",
    current: 5.0,
    optimal: 26.7,
  },
];

interface EraRow {
  era: string;
  rate: number;
  note: string;
}

const SOFTWARE_ERA_ROWS: EraRow[] = [
  { era: "2000", rate: 20.0, note: "Pre-bonus depreciation" },
  { era: "2010s", rate: 10.0, note: "50% bonus depreciation" },
  { era: "Post-2017", rate: 5.0, note: "100% first-year write-off" },
];

function renderPercentGrid(
  svg: SVGSVGElement,
  ticks: readonly number[],
  xOf: (pct: number) => number,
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
    addText(svg, `${t}%`, {
      x: x.toFixed(1),
      y: labelY,
      "text-anchor": "middle",
      class: "ec-num-muted",
    });
  }
}

function renderCompareMode(svg: SVGSVGElement, W: number, compact: boolean): void {
  const padL = compact ? 114 : 158;
  const padR = compact ? 48 : 56;
  const padT = 34;
  const padB = 30;
  const rowH = 58;
  const H = padT + TAX_COMPARE_ROWS.length * rowH + padB;
  const plotW = W - padL - padR;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute(
    "aria-label",
    "Comparison of US effective marginal tax rates on human labor versus software and equipment capital against optimal tax rates"
  );

  const maxX = 32;
  const xOf = (pct: number) => padL + (pct / maxX) * plotW;

  const lx = compact ? 8 : padL;
  svg.appendChild(
    svgEl("rect", { x: lx, y: 7, width: 12, height: 10, rx: 2, class: "ec-bar-accent" })
  );
  addText(svg, compact ? "Current US code" : "Current US tax code", {
    x: lx + 17,
    y: 16,
    class: "ec-label",
  });
  const l2 = compact ? lx + 132 : padL + 162;
  svg.appendChild(
    svgEl("rect", { x: l2, y: 7, width: 12, height: 10, rx: 2, class: "ec-bar-muted" })
  );
  addText(svg, compact ? "Optimal" : "Optimal tax rate", {
    x: l2 + 17,
    y: 16,
    class: "ec-label",
  });

  renderPercentGrid(svg, [0, 10, 20, 30], xOf, padT, H - padB, H - 8);

  TAX_COMPARE_ROWS.forEach((row, idx) => {
    const top = padT + idx * rowH + 10;
    addText(svg, compact ? row.shortLabel : row.label, {
      x: padL - 10,
      y: top + 21,
      "text-anchor": "end",
      class: "ec-label-strong",
    });

    const wCur = (row.current / maxX) * plotW;
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: top,
        width: Math.max(3, wCur).toFixed(1),
        height: 15,
        rx: 3,
        class: "ec-bar-accent",
      })
    );
    addText(svg, `${row.current.toFixed(1)}%`, {
      x: (padL + wCur + 6).toFixed(1),
      y: top + 12,
      class: "ec-num-accent",
    });

    const wOpt = (row.optimal / maxX) * plotW;
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: top + 20,
        width: Math.max(3, wOpt).toFixed(1),
        height: 15,
        rx: 3,
        class: "ec-bar-muted",
      })
    );
    addText(svg, `${row.optimal.toFixed(1)}%`, {
      x: (padL + wOpt + 6).toFixed(1),
      y: top + 32,
      class: "ec-num-muted",
    });
  });
}

function renderEraMode(svg: SVGSVGElement, W: number, compact: boolean): void {
  const padL = compact ? 74 : 90;
  const padR = compact ? 52 : 168;
  const padT = 36;
  const padB = 30;
  const rowH = 44;
  const H = padT + SOFTWARE_ERA_ROWS.length * rowH + padB;
  const plotW = W - padL - padR;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute(
    "aria-label",
    "Effective US marginal tax rate on software and equipment from 2000 through post-2017 compared against human labor at 25.5 percent"
  );

  const maxX = 30;
  const xOf = (pct: number) => padL + (pct / maxX) * plotW;

  renderPercentGrid(svg, [0, 10, 20, 30], xOf, padT, H - padB, H - 8);

  const xLabor = xOf(25.5);
  svg.appendChild(
    svgEl("line", {
      x1: xLabor.toFixed(1),
      y1: padT - 4,
      x2: xLabor.toFixed(1),
      y2: H - padB,
      class: "ec-threshold-line",
    })
  );
  addText(svg, "Human labor (25.5%)", {
    x: Math.min(xLabor, W - 64).toFixed(1),
    y: 22,
    "text-anchor": "middle",
    class: "ec-num-warn",
  });

  SOFTWARE_ERA_ROWS.forEach((row, idx) => {
    const cy = padT + idx * rowH + rowH * 0.5;
    const isLatest = idx === SOFTWARE_ERA_ROWS.length - 1;

    addText(svg, row.era, {
      x: padL - 10,
      y: cy + 4,
      "text-anchor": "end",
      class: isLatest ? "ec-label-strong" : "ec-label",
    });

    const bw = (row.rate / maxX) * plotW;
    svg.appendChild(
      svgEl("rect", {
        x: padL,
        y: (cy - 10).toFixed(1),
        width: Math.max(4, bw).toFixed(1),
        height: 20,
        rx: 4,
        class: isLatest ? "ec-bar-accent" : "ec-bar-muted",
      })
    );
    addText(svg, `~${row.rate.toFixed(0)}%`, {
      x: (padL + bw + 7).toFixed(1),
      y: cy + 4,
      class: isLatest ? "ec-num-accent" : "ec-num-muted",
    });

    if (!compact) {
      addText(svg, row.note, {
        x: W - 4,
        y: cy + 4,
        "text-anchor": "end",
        class: "ec-label",
      });
    }
  });
}

export function mountEconTaxChart(figure: HTMLElement, svg: SVGSVGElement): void {
  const subtitleEl = figure.querySelector<HTMLElement>(".editorial-chart-sub");
  const syncSubtitle = (mode: string) => {
    if (subtitleEl) {
      subtitleEl.textContent = mode === "era" ? ECON_SUBTITLES.era : ECON_SUBTITLES.compare;
    }
  };
  let renderFn = (_w: number) => {};
  const getMode = bindModeTabs(figure, "compare", (mode) => {
    syncSubtitle(mode);
    renderFn(measureWidth(svg));
  });

  syncSubtitle(getMode());

  renderFn = (W: number) => {
    clearSvg(svg);
    const compact = W < 470;
    if (getMode() === "compare") {
      renderCompareMode(svg, W, compact);
    } else {
      renderEraMode(svg, W, compact);
    }
  };

  observeChart(figure, svg, renderFn);
}
