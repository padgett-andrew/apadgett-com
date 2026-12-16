import {
  buildChartAreaPath,
  buildChartBandPath,
  buildChartLinePath,
  classifyTouchScrubAxis,
  computeChartLeftPad,
  computeXTickIndices,
  formatChartTick,
  type TouchAxisLock,
} from "@apadgett/design/charts";
import { ACCENT_SPECS, CHART_SERIES, type ShowcaseAccentId } from "./design-showcase-data";

export { ACCENT_SPECS, CHART_SERIES, type ShowcaseAccentId };

const CHART_HEIGHT = 224;
const PAD_TOP = 16;
const PAD_RIGHT = 14;
const PAD_BOTTOM = 30;

function createSvgElement(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

function initDesignShowcase(): void {
  const root = document.getElementById("design-showcase");
  if (!root || root.dataset.showcaseBound === "true") return;
  root.dataset.showcaseBound = "true";

  const accentButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-ds-accent]"));
  const activeAppEl = document.getElementById("ds-active-app");
  const activeDarkHexEl = document.getElementById("ds-active-hex-dark");
  const activeLightHexEl = document.getElementById("ds-active-hex-light");
  const activeContrastEl = document.getElementById("ds-active-contrast");
  const activeSummaryEl = document.getElementById("ds-active-summary");
  const darkPanelHexEl = document.getElementById("ds-dark-accent-hex");
  const lightPanelHexEl = document.getElementById("ds-light-accent-hex");

  function applyAccent(id: ShowcaseAccentId): void {
    const spec = ACCENT_SPECS[id];
    root?.setAttribute("data-accent", spec.id);

    for (const btn of accentButtons) {
      const isSelected = btn.dataset.dsAccent === spec.id;
      btn.setAttribute("aria-pressed", isSelected ? "true" : "false");
      btn.classList.toggle("ds-accent-btn-active", isSelected);
    }

    if (activeAppEl) activeAppEl.textContent = `${spec.name} · ${spec.app}`;
    if (activeDarkHexEl) activeDarkHexEl.textContent = spec.darkHex;
    if (activeLightHexEl) activeLightHexEl.textContent = spec.lightHex;
    if (activeContrastEl) activeContrastEl.textContent = spec.contrastNote;
    if (activeSummaryEl) activeSummaryEl.textContent = spec.summary;
    if (darkPanelHexEl) darkPanelHexEl.textContent = `${spec.darkHex} / ${spec.darkBrightHex}`;
    if (lightPanelHexEl) lightPanelHexEl.textContent = `${spec.lightHex} / ${spec.lightBrightHex}`;
  }

  for (const btn of accentButtons) {
    btn.addEventListener("click", () => {
      const next = btn.dataset.dsAccent as ShowcaseAccentId | undefined;
      if (next && next in ACCENT_SPECS) applyAccent(next);
    });
  }

  const compareGrid = document.getElementById("ds-compare-grid");
  const compareButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>("[data-ds-compare-set]")
  );

  for (const btn of compareButtons) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.dsCompareSet;
      if (!compareGrid || (mode !== "split" && mode !== "dark" && mode !== "light")) return;
      compareGrid.setAttribute("data-ds-compare", mode);
      for (const other of compareButtons) {
        const active = other === btn;
        other.setAttribute("aria-pressed", active ? "true" : "false");
        other.classList.toggle("ds-compare-btn-active", active);
      }
    });
  }

  const skeletonBtn = document.getElementById("ds-skeleton-toggle") as HTMLButtonElement | null;
  const liveCard = document.getElementById("ds-skeleton-live");
  const placeholderCard = document.getElementById("ds-skeleton-placeholder");

  if (skeletonBtn && liveCard && placeholderCard) {
    skeletonBtn.addEventListener("click", () => {
      const nextLoading = skeletonBtn.getAttribute("aria-pressed") !== "true";
      skeletonBtn.setAttribute("aria-pressed", nextLoading ? "true" : "false");
      liveCard.classList.toggle("hidden", nextLoading);
      placeholderCard.classList.toggle("hidden", !nextLoading);
      skeletonBtn.textContent = nextLoading ? "Show live metric" : "Preview loading skeleton";
    });
  }

  const chartWrap = document.getElementById("ds-chart-wrap");
  const svg = document.getElementById("ds-chart-svg") as SVGSVGElement | null;
  const readoutEl = document.getElementById("ds-chart-readout");
  const viewboxEl = document.getElementById("ds-chart-viewbox");
  const unpinBtn = document.getElementById("ds-chart-unpin") as HTMLButtonElement | null;

  if (!chartWrap || !svg) {
    applyAccent("blue");
    return;
  }

  const lows = CHART_SERIES.map((pt) => pt.p10);
  const meds = CHART_SERIES.map((pt) => pt.p50);
  const highs = CHART_SERIES.map((pt) => pt.p90);
  const yMin = 50;
  const yMax = 78;
  const yTickVals = [50, 57, 64, 71, 78];
  const yTickLabels = yTickVals.map((v) => formatChartTick(v, yMin, yMax, "%"));
  const padLeft = computeChartLeftPad(yTickLabels, 42);

  let chartWidth = 360;
  let activeIndex: number | null = null;
  let pinnedIndex: number | null = null;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchAxis: TouchAxisLock = "pending";

  function updateReadout(index: number | null): void {
    if (!readoutEl) return;
    if (index === null) {
      readoutEl.textContent =
        "Hover or drag horizontally across the curve to scrub P10–P90 spread (tap to pin).";
    } else {
      const pt = CHART_SERIES[index];
      if (!pt) return;
      readoutEl.textContent = `${pt.label} · Median ${pt.p50.toFixed(1)}% · P10–P90 ${pt.p10.toFixed(1)}%–${pt.p90.toFixed(1)}%`;
    }
    unpinBtn?.classList.toggle("hidden", pinnedIndex === null);
  }

  function renderChart(): void {
    if (!svg) return;
    const width = Math.max(260, Math.min(920, Math.round(chartWidth)));
    const plotW = Math.max(140, width - padLeft - PAD_RIGHT);
    const plotH = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

    svg.setAttribute("viewBox", `0 0 ${width} ${CHART_HEIGHT}`);
    if (viewboxEl) viewboxEl.textContent = `viewBox ${width}×${CHART_HEIGHT} @ 1:1`;

    const xAt = (i: number) => padLeft + (i / (CHART_SERIES.length - 1)) * plotW;
    const yAt = (v: number) => PAD_TOP + ((yMax - v) / (yMax - yMin)) * plotH;

    while (svg.firstChild) svg.removeChild(svg.firstChild);

    const defs = createSvgElement("defs", {});
    const grad = createSvgElement("linearGradient", {
      id: "ds-chart-grad",
      x1: "0",
      y1: "0",
      x2: "0",
      y2: "1",
    });
    grad.appendChild(createSvgElement("stop", { offset: "0%", class: "ds-chart-stop-top" }));
    grad.appendChild(createSvgElement("stop", { offset: "100%", class: "ds-chart-stop-bottom" }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    for (let i = 0; i < yTickVals.length; i++) {
      const y = yAt(yTickVals[i]);
      svg.appendChild(
        createSvgElement("line", {
          x1: padLeft,
          y1: y.toFixed(1),
          x2: width - PAD_RIGHT,
          y2: y.toFixed(1),
          class: "ds-chart-grid",
        })
      );
      const label = createSvgElement("text", {
        x: padLeft - 8,
        y: (y + 4).toFixed(1),
        "text-anchor": "end",
        class: "ds-chart-axis",
      });
      label.textContent = yTickLabels[i];
      svg.appendChild(label);
    }

    const xIndices = computeXTickIndices(CHART_SERIES.length, plotW, 74);
    for (const idx of xIndices) {
      const anchor = idx === 0 ? "start" : idx === CHART_SERIES.length - 1 ? "end" : "middle";
      const label = createSvgElement("text", {
        x: xAt(idx).toFixed(1),
        y: CHART_HEIGHT - 8,
        "text-anchor": anchor,
        class: "ds-chart-axis",
      });
      label.textContent = CHART_SERIES[idx].label;
      svg.appendChild(label);
    }

    const bandPath = buildChartBandPath(CHART_SERIES.length, lows, highs, xAt, yAt);
    if (bandPath) svg.appendChild(createSvgElement("path", { d: bandPath, class: "ds-chart-band" }));

    const areaPath = buildChartAreaPath(meds, xAt, yAt, PAD_TOP + plotH);
    if (areaPath) svg.appendChild(createSvgElement("path", { d: areaPath, class: "ds-chart-area" }));

    const linePath = buildChartLinePath(meds, xAt, yAt);
    if (linePath) svg.appendChild(createSvgElement("path", { d: linePath, class: "ds-chart-line" }));

    const focusIdx = activeIndex ?? pinnedIndex;
    if (focusIdx !== null && CHART_SERIES[focusIdx]) {
      const cx = xAt(focusIdx);
      const cy = yAt(CHART_SERIES[focusIdx].p50);
      svg.appendChild(
        createSvgElement("line", {
          x1: cx.toFixed(1),
          y1: PAD_TOP,
          x2: cx.toFixed(1),
          y2: PAD_TOP + plotH,
          class: "ds-chart-crosshair",
        })
      );
      svg.appendChild(
        createSvgElement("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: 5, class: "ds-chart-dot" })
      );
    }

    updateReadout(focusIdx);
  }

  function indexFromClientX(clientX: number): number {
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const plotW = Math.max(1, rect.width - padLeft - PAD_RIGHT);
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - padLeft) / plotW));
    return Math.round(ratio * (CHART_SERIES.length - 1));
  }

  svg.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    activeIndex = indexFromClientX(event.clientX);
    renderChart();
  });

  svg.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "touch") return;
    activeIndex = null;
    renderChart();
  });

  svg.addEventListener("click", (event) => {
    const idx = indexFromClientX(event.clientX);
    pinnedIndex = pinnedIndex === idx ? null : idx;
    activeIndex = null;
    renderChart();
  });

  svg.addEventListener(
    "touchstart",
    (event) => {
      const touch = event.touches[0];
      if (!touch) return;
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchAxis = "pending";
    },
    { passive: true }
  );

  svg.addEventListener(
    "touchmove",
    (event) => {
      const touch = event.touches[0];
      if (!touch) return;
      if (touchAxis === "pending") {
        touchAxis = classifyTouchScrubAxis(touchStartX, touchStartY, touch.clientX, touch.clientY);
      }
      if (touchAxis === "horizontal") {
        event.preventDefault();
        activeIndex = indexFromClientX(touch.clientX);
        renderChart();
      }
    },
    { passive: false }
  );

  svg.addEventListener(
    "touchend",
    () => {
      if (touchAxis === "horizontal" && activeIndex !== null) pinnedIndex = activeIndex;
      activeIndex = null;
      touchAxis = "pending";
      renderChart();
    },
    { passive: true }
  );

  unpinBtn?.addEventListener("click", () => {
    pinnedIndex = null;
    activeIndex = null;
    renderChart();
  });

  const initialWidth = Math.round(chartWrap.getBoundingClientRect().width);
  if (initialWidth >= 240) chartWidth = initialWidth;

  applyAccent("blue");
  renderChart();

  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver((entries) => {
      const measured = Math.round(
        entries[0]?.contentRect.width ?? chartWrap.getBoundingClientRect().width
      );
      if (measured >= 240 && Math.abs(measured - chartWidth) >= 4) {
        chartWidth = measured;
        renderChart();
      }
    });
    observer.observe(chartWrap);
  }
}

initDesignShowcase();
