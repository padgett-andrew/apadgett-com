export function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export function clearSvg(svg: SVGSVGElement): void {
  while (svg.firstChild) svg.removeChild(svg.firstChild);
}

export function measureWidth(svg: SVGSVGElement, min = 280, max = 960): number {
  const rect = svg.getBoundingClientRect();
  const w = Math.round(rect.width);
  if (w < 120) return 360;
  return Math.max(min, Math.min(max, w));
}

export function addText(
  svg: SVGSVGElement,
  text: string,
  attrs: Record<string, string | number>
): SVGElement {
  const el = svgEl("text", attrs);
  el.textContent = text;
  svg.appendChild(el);
  return el;
}

export function observeChart(
  figure: HTMLElement,
  svg: SVGSVGElement,
  render: (width: number) => void
): void {
  const draw = () => render(measureWidth(svg));
  draw();

  if (typeof ResizeObserver !== "undefined") {
    let lastW = 0;
    const ro = new ResizeObserver(() => {
      const nextW = measureWidth(svg);
      if (Math.abs(nextW - lastW) >= 2) {
        lastW = nextW;
        render(nextW);
      }
    });
    ro.observe(figure);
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
