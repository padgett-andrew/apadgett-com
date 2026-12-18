import { addText, clearSvg, observeChart, svgEl } from "./svg";

interface LambeauRow {
  label: string;
  shortLabel: string;
  makeMean: number;
  makeLow: number;
  makeHigh: number;
  breakeven: number;
  ewpa: string;
  positive: boolean;
}

const LAMBEAU_SCENARIOS: LambeauRow[] = [
  {
    label: "70°F dome · no timeout",
    shortLabel: "70°F dome",
    makeMean: 57.1,
    makeLow: 48.2,
    makeHigh: 65.6,
    breakeven: 57.1,
    ewpa: "+0.01%",
    positive: true,
  },
  {
    label: "30°F Lambeau · no timeout",
    shortLabel: "30°F · no TO",
    makeMean: 47.6,
    makeLow: 38.2,
    makeHigh: 56.9,
    breakeven: 57.1,
    ewpa: "−1.01%",
    positive: false,
  },
  {
    label: "30°F · burned timeout",
    shortLabel: "30°F · burned TO",
    makeMean: 47.6,
    makeLow: 38.2,
    makeHigh: 56.9,
    breakeven: 61.2,
    ewpa: "−1.47%",
    positive: false,
  },
];

export function mountNflLambeauChart(figure: HTMLElement, svg: SVGSVGElement): void {
  observeChart(figure, svg, (W) => {
    clearSvg(svg);
    const compact = W < 544;
    const padL = compact ? 110 : 178;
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
    addText(svg, "Projected make % (90% range)", { x: legX + 24, y: legY + 4, class: "ec-label" });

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
    addText(svg, "Breakeven threshold", {
      x: leg2X + (compact ? 15 : 8),
      y: leg2Y + 4,
      class: "ec-label",
    });

    addText(svg, "Win impact", {
      x: W - 4,
      y: compact ? leg2Y + 4 : padT - 8,
      "text-anchor": "end",
      class: "ec-label",
    });

    for (const t of [35, 45, 55, 65]) {
      const x = xOf(t);
      svg.appendChild(
        svgEl("line", {
          x1: x.toFixed(1),
          y1: padT,
          x2: x.toFixed(1),
          y2: H - padB,
          class: "ec-grid",
        })
      );
      addText(svg, `${t}%`, {
        x: x.toFixed(1),
        y: H - 8,
        "text-anchor": "middle",
        class: "ec-num-muted",
      });
    }

    LAMBEAU_SCENARIOS.forEach((row, idx) => {
      const cy = padT + idx * rowH + rowH * 0.48;
      addText(svg, compact ? row.shortLabel : row.label, {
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
      addText(svg, `${row.makeMean.toFixed(1)}%`, {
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
        addText(svg, `${row.breakeven.toFixed(1)}%`, {
          x: xBe.toFixed(1),
          y: (cy + 25).toFixed(1),
          "text-anchor": "middle",
          class: "ec-num-warn ec-halo",
        });
      }

      addText(svg, row.ewpa, {
        x: W - 4,
        y: cy + 4,
        "text-anchor": "end",
        class: row.positive ? "ec-num-pos" : "ec-num-warn",
      });
    });
  });
}
