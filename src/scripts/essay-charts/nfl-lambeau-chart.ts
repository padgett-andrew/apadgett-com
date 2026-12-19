import { addSvgText, clearSvg, observeChart, renderVerticalAxisGrid, svgEl } from "../lib/svg";

export interface LambeauRow {
  label: string;
  shortLabel: string;
  makeMean: number;
  makeLow: number;
  makeHigh: number;
  breakeven: number;
  ewpa: string;
  positive: boolean;
}

export const LAMBEAU_SCENARIOS: readonly LambeauRow[] = [
  {
    label: "70°F dome · no timeout",
    shortLabel: "70°F dome",
    makeMean: 56.7,
    makeLow: 47.7,
    makeHigh: 65.2,
    breakeven: 55.7,
    ewpa: "+0.10%",
    positive: true,
  },
  {
    label: "30°F Lambeau · no timeout",
    shortLabel: "30°F, no timeout",
    makeMean: 47.6,
    makeLow: 38.2,
    makeHigh: 57.0,
    breakeven: 55.7,
    ewpa: "−0.84%",
    positive: false,
  },
  {
    label: "30°F · burned timeout",
    shortLabel: "30°F + timeout",
    makeMean: 47.6,
    makeLow: 38.2,
    makeHigh: 57.0,
    breakeven: 60.0,
    ewpa: "−1.29%",
    positive: false,
  },
];

export function mountNflLambeauChart(figure: HTMLElement, svg: SVGSVGElement): void {
  observeChart(figure, svg, (W) => {
    clearSvg(svg);
    const compact = W < 544;
    const padL = compact ? 118 : 178;
    const padR = compact ? 54 : 64;
    const padT = compact ? 48 : 42;
    const padB = 30;
    const rowH = 58;
    const H = padT + LAMBEAU_SCENARIOS.length * rowH + padB;
    const plotW = W - padL - padR;

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const minX = 30;
    const maxX = 70;
    const xOf = (pct: number) => padL + ((pct - minX) / (maxX - minX)) * plotW;

    // Legend (stacked cleanly at top on mobile, single row on desktop)
    const legX = compact ? 4 : padL;
    const legY = 12;
    svg.appendChild(
      svgEl("rect", { x: legX, y: legY - 5, width: 18, height: 10, rx: 3, class: "ec-band" })
    );
    svg.appendChild(svgEl("circle", { cx: legX + 9, cy: legY, r: 4, class: "ec-dot-accent" }));
    addSvgText(svg, "Projected make % (90% range)", {
      x: legX + 24,
      y: legY + 4,
      class: "ec-label",
    });

    const leg2X = compact ? 13 : padL + 220;
    const leg2Y = compact ? 30 : legY;
    svg.appendChild(
      svgEl("line", {
        x1: leg2X,
        y1: leg2Y - 6,
        x2: leg2X,
        y2: leg2Y + 6,
        class: "ec-threshold-line",
      })
    );
    addSvgText(svg, "Breakeven threshold", {
      x: leg2X + (compact ? 15 : 8),
      y: leg2Y + 4,
      class: "ec-label",
    });

    addSvgText(svg, "Win impact", {
      x: W - 4,
      y: compact ? leg2Y + 4 : padT - 8,
      "text-anchor": "end",
      class: "ec-label",
    });

    renderVerticalAxisGrid(svg, [35, 45, 55, 65], xOf, {
      padT,
      plotBottom: H - padB,
      labelY: H - 8,
      formatTick: (t) => `${t}%`,
    });

    LAMBEAU_SCENARIOS.forEach((row, idx) => {
      const cy = padT + idx * rowH + rowH * 0.48;
      addSvgText(svg, compact ? row.shortLabel : row.label, {
        x: padL - 10,
        y: cy + 4,
        "text-anchor": "end",
        class: idx === 2 ? "ec-label-strong" : "ec-label",
      });

      svg.appendChild(
        svgEl("rect", {
          x: padL,
          y: (cy - 4).toFixed(1),
          width: plotW,
          height: 8,
          rx: 4,
          class: "ec-bar-track",
        })
      );

      const xLo = xOf(row.makeLow);
      const xHi = xOf(row.makeHigh);
      svg.appendChild(
        svgEl("rect", {
          x: xLo.toFixed(1),
          y: (cy - 9).toFixed(1),
          width: Math.max(2, xHi - xLo).toFixed(1),
          height: 18,
          rx: 4,
          class: "ec-band",
        })
      );

      const xMean = xOf(row.makeMean);
      svg.appendChild(
        svgEl("circle", {
          cx: xMean.toFixed(1),
          cy: cy.toFixed(1),
          r: 5.5,
          class: row.positive ? "ec-dot-sage" : "ec-dot-accent",
        })
      );
      addSvgText(svg, `${row.makeMean.toFixed(1)}%`, {
        x: xMean.toFixed(1),
        y: (cy - 13).toFixed(1),
        "text-anchor": "middle",
        class: row.positive ? "ec-num-pos ec-halo" : "ec-num-accent ec-halo",
      });

      const xBe = xOf(row.breakeven);
      svg.appendChild(
        svgEl("line", {
          x1: xBe.toFixed(1),
          y1: (cy - 13).toFixed(1),
          x2: xBe.toFixed(1),
          y2: (cy + 13).toFixed(1),
          class: "ec-threshold-line",
        })
      );
      if (!row.positive) {
        addSvgText(svg, `${row.breakeven.toFixed(1)}%`, {
          x: xBe.toFixed(1),
          y: (cy + 25).toFixed(1),
          "text-anchor": "middle",
          class: "ec-num-warn ec-halo",
        });
      }

      addSvgText(svg, row.ewpa, {
        x: W - 4,
        y: cy + 4,
        "text-anchor": "end",
        class: row.positive ? "ec-num-pos" : "ec-num-warn",
      });
    });
  });
}
