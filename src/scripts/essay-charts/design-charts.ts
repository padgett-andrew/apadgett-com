import { addText, bindModeTabs, clearSvg, measureWidth, observeChart, svgEl } from "./svg";

interface ContrastRow {
  id: string;
  label: string;
  app: string;
  darkBase: number;
  darkBright: number;
  lightBase: number;
  lightBright: number;
}

// Exact WCAG 2.1 luminance ratios over blended *-soft pill backgrounds on --pd-color-surface
const CONTRAST_ROWS: ContrastRow[] = [
  { id: "blue", label: "Blue", app: "apadgett.com", darkBase: 6.46, darkBright: 8.35, lightBase: 5.59, lightBright: 7.78 },
  { id: "sage", label: "Sage", app: "personal-finance", darkBase: 4.9, darkBright: 7.35, lightBase: 5.27, lightBright: 7.13 },
  { id: "terracotta", label: "Terracotta", app: "macros", darkBase: 5.05, darkBright: 7.64, lightBase: 4.49, lightBright: 6.2 },
  { id: "cerulean", label: "Cerulean", app: "weather", darkBase: 5.06, darkBright: 7.31, lightBase: 4.68, lightBright: 6.56 },
  { id: "plum", label: "Plum", app: "padgett-home", darkBase: 4.43, darkBright: 6.23, lightBase: 7.12, lightBright: 9.36 },
];

export function mountDesignContrastChart(figure: HTMLElement, svg: SVGSVGElement): void {
  let renderFn = (_w: number) => {};
  const getMode = bindModeTabs(figure, "dark", () => {
    renderFn(measureWidth(svg));
  });

  renderFn = (W: number) => {
    clearSvg(svg);
    const isDark = getMode() === "dark";
    const compact = W < 470;
    const padL = compact ? 86 : 158;
    const padR = compact ? 48 : 54;
    const padT = 34;
    const padB = 30;
    const rowH = 42;
    const H = padT + CONTRAST_ROWS.length * rowH + padB;
    const plotW = W - padL - padR;

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const minX = 3;
    const maxX = 10;
    const xOf = (ratio: number) => padL + ((ratio - minX) / (maxX - minX)) * plotW;

    // Legend
    svg.appendChild(svgEl("circle", { cx: padL + 5, cy: 13, r: 4.5, class: "ec-dot-muted" }));
    addText(svg, "Base accent", { x: padL + 14, y: 17, class: "ec-label" });
    const l2 = padL + 104;
    svg.appendChild(svgEl("circle", { cx: l2 + 5, cy: 13, r: 4.5, class: "ec-dot-accent" }));
    addText(svg, "*-bright pill token", { x: l2 + 14, y: 17, class: "ec-label" });

    for (const t of [3, 4.5, 6, 8, 10]) {
      const x = xOf(t);
      const isAA = t === 4.5;
      svg.appendChild(
        svgEl("line", {
          x1: x.toFixed(1),
          y1: padT,
          x2: x.toFixed(1),
          y2: H - padB,
          class: isAA ? "ec-threshold-line" : "ec-grid",
        })
      );
      addText(svg, isAA ? "4.5 AA" : `${t}:1`, {
        x: x.toFixed(1),
        y: H - 8,
        "text-anchor": "middle",
        class: isAA ? "ec-num-warn" : "ec-num-muted",
      });
    }

    CONTRAST_ROWS.forEach((row, idx) => {
      const cy = padT + idx * rowH + rowH * 0.5;
      const base = isDark ? row.darkBase : row.lightBase;
      const bright = isDark ? row.darkBright : row.lightBright;
      const failedBase = base < 4.5;

      addText(svg, compact ? row.label : `${row.label} · ${row.app}`, {
        x: padL - 10,
        y: cy + 4,
        "text-anchor": "end",
        class: failedBase ? "ec-label-strong" : "ec-label",
      });

      const xBase = xOf(base);
      const xBright = xOf(bright);

      svg.appendChild(
        svgEl("line", {
          x1: xBase.toFixed(1),
          y1: cy.toFixed(1),
          x2: xBright.toFixed(1),
          y2: cy.toFixed(1),
          class: failedBase ? "ec-stem-accent" : "ec-stem",
        })
      );

      svg.appendChild(
        svgEl("circle", {
          cx: xBase.toFixed(1),
          cy: cy.toFixed(1),
          r: 5.5,
          class: failedBase ? "ec-dot-fail" : "ec-dot-muted",
        })
      );

      if (failedBase) {
        addText(svg, `${base.toFixed(2)}`, {
          x: (xBase - 9).toFixed(1),
          y: cy + 4,
          "text-anchor": "end",
          class: "ec-num-warn ec-halo",
        });
      }

      svg.appendChild(
        svgEl("circle", {
          cx: xBright.toFixed(1),
          cy: cy.toFixed(1),
          r: 6,
          class: `ec-fill-${row.id}`,
        })
      );

      addText(svg, `${bright.toFixed(2)}:1`, {
        x: (xBright + 10).toFixed(1),
        y: cy + 4,
        "text-anchor": "start",
        class: "ec-num",
      });
    });
  };

  observeChart(figure, svg, renderFn);
}

export function mountDesignSvgScalingChart(figure: HTMLElement, svg: SVGSVGElement): void {
  let renderFn = (_w: number) => {};
  const getMode = bindModeTabs(figure, "mobile", () => {
    renderFn(measureWidth(svg));
  });

  renderFn = (W: number) => {
    clearSvg(svg);
    const isMobileSim = getMode() === "mobile";
    const stack = W < 520;
    const gap = 16;
    const cardW = stack ? W : Math.floor((W - gap) / 2);
    const cardH = 168;
    const H = stack ? cardH * 2 + gap : cardH;

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const panels = [
      {
        title: "Fixed viewBox (800×300)",
        badge: isMobileSim ? "Label renders at 5.9 px" : "Label renders at 10.2 px",
        labelCls: isMobileSim ? "ec-shrunk-label" : "ec-shrunk-desktop",
        badgeCls: isMobileSim ? "ec-num-warn" : "ec-num-muted",
        curveCls: "ec-mini-curve-muted",
        leftPad: isMobileSim ? 28 : 40,
        yOffset: isMobileSim ? 2.5 : 3.5,
        x: 0,
        y: 0,
      },
      {
        title: "1:1 ResizeObserver viewBox",
        badge: "Label stays true 12.0 px",
        labelCls: "ec-num-muted",
        badgeCls: "ec-num-pos",
        curveCls: "ec-mini-curve",
        leftPad: 44,
        yOffset: 4,
        x: stack ? 0 : cardW + gap,
        y: stack ? cardH + gap : 0,
      },
    ];

    const series = [0.22, 0.36, 0.31, 0.58, 0.64, 0.78, 0.72, 0.9];

    for (const p of panels) {
      svg.appendChild(
        svgEl("rect", {
          x: p.x,
          y: p.y,
          width: cardW,
          height: cardH,
          rx: 12,
          class: "ec-card-surface",
        })
      );

      addText(svg, p.title, {
        x: p.x + 14,
        y: p.y + 24,
        class: "ec-label-strong",
      });

      addText(svg, p.badge, {
        x: p.x + 14,
        y: p.y + 42,
        class: p.badgeCls,
      });

      const plotL = p.x + p.leftPad;
      const plotR = p.x + cardW - 14;
      const plotT = p.y + 58;
      const plotB = p.y + cardH - 28;
      const plotW = plotR - plotL;
      const plotH = plotB - plotT;

      for (const frac of [0, 0.5, 1]) {
        const y = plotB - frac * plotH;
        svg.appendChild(
          svgEl("line", { x1: plotL, y1: y.toFixed(1), x2: plotR, y2: y.toFixed(1), class: "ec-grid" })
        );
        addText(svg, `$${Math.round(frac * 12)}k`, {
          x: plotL - 6,
          y: (y + p.yOffset).toFixed(1),
          "text-anchor": "end",
          class: p.labelCls,
        });
      }

      const pathD = series
        .map((val, i) => {
          const x = plotL + (i / (series.length - 1)) * plotW;
          const y = plotB - val * plotH;
          return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");

      svg.appendChild(
        svgEl("path", {
          d: pathD,
          class: p.curveCls,
        })
      );

      const xLabels = ["Jan", "Apr", "Jul", "Oct"];
      xLabels.forEach((lbl, idx) => {
        const x = plotL + (idx / (xLabels.length - 1)) * plotW;
        addText(svg, lbl, {
          x: x.toFixed(1),
          y: p.y + cardH - 10,
          "text-anchor": idx === 0 ? "start" : idx === xLabels.length - 1 ? "end" : "middle",
          class: p.labelCls,
        });
      });
    }
  };

  observeChart(figure, svg, renderFn);
}
