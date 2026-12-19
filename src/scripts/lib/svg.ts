export function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export function clearSvg(node: Element): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function addSvgText(
  parent: Element,
  text: string,
  attrs: Record<string, string | number>
): SVGElement {
  const el = svgEl("text", attrs);
  el.textContent = text;
  parent.appendChild(el);
  return el;
}

export function measureSvgWidth(svg: SVGSVGElement, min = 280, max = 960, fallback = 360): number {
  const w = Math.round(svg.getBoundingClientRect().width);
  if (w < 120) return fallback;
  return Math.max(min, Math.min(max, w));
}

export function observeElementWidth(
  target: Element,
  measure: () => number,
  onResize: (width: number) => void,
  thresholdPx = 2
): ResizeObserver | null {
  if (typeof ResizeObserver === "undefined") return null;
  let lastW = measure();
  const ro = new ResizeObserver(() => {
    const nextW = measure();
    if (nextW >= 120 && Math.abs(nextW - lastW) >= thresholdPx) {
      lastW = nextW;
      onResize(nextW);
    }
  });
  ro.observe(target);
  return ro;
}

export function observeChart(
  figure: HTMLElement,
  svg: SVGSVGElement,
  render: (width: number) => void,
  min = 280,
  max = 960
): void {
  const measure = () => measureSvgWidth(svg, min, max);
  render(measure());
  observeElementWidth(figure, measure, render, 2);
}

export interface VerticalAxisGridOptions {
  padT: number;
  plotBottom: number;
  labelY: number;
  formatTick?: (val: number) => string;
  gridClass?: string;
  labelClass?: string;
}

export function renderVerticalAxisGrid(
  svg: SVGSVGElement,
  ticks: readonly number[],
  xOf: (val: number) => number,
  opts: VerticalAxisGridOptions
): void {
  const formatTick = opts.formatTick ?? ((v: number) => String(v));
  const gridClass = opts.gridClass ?? "ec-grid";
  const labelClass = opts.labelClass ?? "ec-num-muted";
  for (const t of ticks) {
    const x = xOf(t);
    svg.appendChild(
      svgEl("line", {
        x1: x.toFixed(1),
        y1: opts.padT,
        x2: x.toFixed(1),
        y2: opts.plotBottom,
        class: gridClass,
      })
    );
    addSvgText(svg, formatTick(t), {
      x: x.toFixed(1),
      y: opts.labelY,
      "text-anchor": "middle",
      class: labelClass,
    });
  }
}

export function bindModeTabs(
  figure: HTMLElement,
  initialMode: string,
  onChange: (mode: string) => void
): () => string {
  let current = initialMode;
  const buttons = Array.from(figure.querySelectorAll<HTMLButtonElement>("[data-chart-mode]"));
  const sync = () => {
    for (const btn of buttons) {
      btn.setAttribute("aria-pressed", btn.dataset.chartMode === current ? "true" : "false");
    }
  };
  sync();
  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const next = btn.dataset.chartMode;
      if (!next || next === current) return;
      current = next;
      sync();
      onChange(current);
    });
  }
  return () => current;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function queryByIds<K extends string, T extends Element>(
  ids: readonly K[],
  ctor: abstract new (...args: never[]) => T
): Record<K, T> | null {
  const out = {} as Record<K, T>;
  for (const id of ids) {
    const node = document.getElementById(id);
    if (!(node instanceof ctor)) return null;
    out[id] = node;
  }
  return out;
}

export interface HorizontalTouchScrubCallbacks {
  onHorizontalMove: (clientX: number) => void;
  onTap: (clientX: number) => void;
}

export function bindHorizontalTouchScrub(
  svg: SVGSVGElement,
  classifyAxis: (
    startX: number,
    startY: number,
    curX: number,
    curY: number
  ) => "pending" | "horizontal" | "vertical",
  callbacks: HorizontalTouchScrubCallbacks
): void {
  let touchStart: { x: number; y: number } | null = null;
  let axisLock: "pending" | "horizontal" | "vertical" = "pending";
  let touchMoved = false;

  const reset = (): void => {
    touchStart = null;
    axisLock = "pending";
    touchMoved = false;
  };

  svg.addEventListener(
    "touchstart",
    (ev) => {
      const t = ev.touches[0];
      if (!t) return;
      touchStart = { x: t.clientX, y: t.clientY };
      axisLock = "pending";
      touchMoved = false;
    },
    { passive: true }
  );

  svg.addEventListener(
    "touchmove",
    (ev) => {
      const t = ev.touches[0];
      if (!t || !touchStart) return;
      if (axisLock === "pending") {
        axisLock = classifyAxis(touchStart.x, touchStart.y, t.clientX, t.clientY);
      }
      if (axisLock === "horizontal") {
        touchMoved = true;
        callbacks.onHorizontalMove(t.clientX);
      }
    },
    { passive: true }
  );

  svg.addEventListener(
    "touchend",
    (ev) => {
      const t = ev.changedTouches[0];
      if (!touchMoved && t && touchStart && axisLock !== "vertical") {
        callbacks.onTap(t.clientX);
      }
      reset();
    },
    { passive: true }
  );

  svg.addEventListener("touchcancel", reset, { passive: true });
}
