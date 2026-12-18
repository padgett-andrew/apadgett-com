import { addText, bindModeTabs, clearSvg, measureWidth, observeChart, svgEl } from "./svg";

interface RepoCeilingRow {
  label: string;
  shortLabel: string;
  maxLines: number;
  files: number;
  maxFile: string;
  governed: boolean;
}

const REPO_CEILING_ROWS: RepoCeilingRow[] = [
  {
    label: "Household Finance",
    shortLabel: "Finance",
    maxLines: 497,
    files: 374,
    maxFile: "TS/Solid",
    governed: true,
  },
  {
    label: "Kantorei",
    shortLabel: "Kantorei",
    maxLines: 488,
    files: 194,
    maxFile: "Astro/React",
    governed: true,
  },
  {
    label: "Decision Lab",
    shortLabel: "Decision Lab",
    maxLines: 485,
    files: 23,
    maxFile: "Python",
    governed: true,
  },
  {
    label: "@apadgett/design",
    shortLabel: "Design pkg",
    maxLines: 481,
    files: 16,
    maxFile: "Solid/CSS",
    governed: true,
  },
  {
    label: "Macros",
    shortLabel: "Macros",
    maxLines: 472,
    files: 108,
    maxFile: "Go/Solid",
    governed: true,
  },
  {
    label: "Minneapolis Weather",
    shortLabel: "Weather",
    maxLines: 429,
    files: 76,
    maxFile: "Hono/Solid",
    governed: true,
  },
  {
    label: "apadgett.com",
    shortLabel: "apadgett.com",
    maxLines: 341,
    files: 44,
    maxFile: "Astro/TS",
    governed: true,
  },
  {
    label: "Ungoverned app (JS)",
    shortLabel: "Ungov. JS",
    maxLines: 980,
    files: 1,
    maxFile: "No CI cap",
    governed: false,
  },
  {
    label: "Ungoverned app (CSS)",
    shortLabel: "Ungov. CSS",
    maxLines: 880,
    files: 1,
    maxFile: "No CI cap",
    governed: false,
  },
];

const GOVERNED_BY_SCALE = REPO_CEILING_ROWS.filter((r) => r.governed).sort(
  (a, b) => b.files - a.files
);

export function mountGovernanceCeilingChart(figure: HTMLElement, svg: SVGSVGElement): void {
  let renderFn = (_w: number) => {};
  const getMode = bindModeTabs(figure, "ceiling", () => {
    renderFn(measureWidth(svg));
  });

  renderFn = (W: number) => {
    clearSvg(svg);
    const mode = getMode();
    const compact = W < 470;

    if (mode === "ceiling") {
      const padL = compact ? 92 : 152;
      const padR = compact ? 52 : 64;
      const padT = 50;
      const padB = 30;
      const rowH = 31;
      const gapAfterGoverned = 14;
      const H = padT + REPO_CEILING_ROWS.length * rowH + gapAfterGoverned + padB;
      const plotW = W - padL - padR;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

      const maxX = 1050;
      const xOf = (lines: number) => padL + (lines / maxX) * plotW;

      // Legend
      const lx = compact ? 6 : padL;
      svg.appendChild(svgEl("rect", { x: lx, y: 6, width: 11, height: 10, rx: 2, class: "ec-bar-sage" }));
      addText(svg, compact ? "CI-governed" : "CI-governed (0 over 500)", {
        x: lx + 16,
        y: 15,
        class: "ec-label",
      });
      const l2 = compact ? lx + 112 : padL + 178;
      svg.appendChild(svgEl("rect", { x: l2, y: 6, width: 11, height: 10, rx: 2, class: "ec-bar-warn" }));
      addText(svg, compact ? "Ungoverned" : "No CI ceiling", {
        x: l2 + 16,
        y: 15,
        class: "ec-label",
      });

      const ticks = compact ? [0, 500, 1000] : [0, 250, 500, 750, 1000];
      for (const t of ticks) {
        const x = xOf(t);
        svg.appendChild(
          svgEl("line", { x1: x.toFixed(1), y1: padT, x2: x.toFixed(1), y2: H - padB, class: "ec-grid" })
        );
        addText(svg, t === 0 ? "0" : `${t}`, {
          x: x.toFixed(1),
          y: H - 8,
          "text-anchor": "middle",
          class: "ec-num-muted",
        });
      }

      // 500-line CI ceiling reference line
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

      // Divider between governed and ungoverned rows
      const divY = padT + 7 * rowH + gapAfterGoverned * 0.5;
      svg.appendChild(
        svgEl("line", {
          x1: padL,
          y1: divY.toFixed(1),
          x2: (W - padR).toFixed(1),
          y2: divY.toFixed(1),
          class: "ec-grid",
        })
      );

      REPO_CEILING_ROWS.forEach((row, idx) => {
        const offset = idx >= 7 ? gapAfterGoverned : 0;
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
    } else {
      const padL = compact ? 92 : 152;
      const padR = compact ? 52 : 116;
      const padT = 26;
      const padB = 30;
      const rowH = 34;
      const H = padT + GOVERNED_BY_SCALE.length * rowH + padB;
      const plotW = W - padL - padR;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

      const maxFiles = 400;
      const xOf = (n: number) => padL + (n / maxFiles) * plotW;

      const ticks = compact ? [0, 200, 400] : [0, 100, 200, 300, 400];
      for (const t of ticks) {
        const x = xOf(t);
        svg.appendChild(
          svgEl("line", { x1: x.toFixed(1), y1: padT, x2: x.toFixed(1), y2: H - padB, class: "ec-grid" })
        );
        addText(svg, `${t}`, {
          x: x.toFixed(1),
          y: H - 8,
          "text-anchor": "middle",
          class: "ec-num-muted",
        });
      }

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
            y: (cy - 9).toFixed(1),
            width: Math.max(4, bw).toFixed(1),
            height: 18,
            rx: 3,
            class: isLargest ? "ec-bar-accent" : "ec-bar-sage",
          })
        );

        addText(svg, `${row.files}`, {
          x: (padL + bw + 7).toFixed(1),
          y: cy + 4,
          class: isLargest ? "ec-num-accent" : "ec-num-pos",
        });

        if (!compact) {
          addText(svg, row.maxFile, {
            x: W - 4,
            y: cy + 4,
            "text-anchor": "end",
            class: "ec-label",
          });
        }
      });
    }
  };

  observeChart(figure, svg, renderFn);
}
