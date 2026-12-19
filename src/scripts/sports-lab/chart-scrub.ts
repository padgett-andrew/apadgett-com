import { classifyTouchScrubAxis, type TouchAxisLock } from "@apadgett/design/charts";
import type { CalibrationBin, CalibrationChartGeometry } from "./calibration-chart";
import type { EwpaChartRenderState } from "./chart";

export interface EwpaScrubOptions {
  getGeometry: () => EwpaChartRenderState | null;
  getCurrentDistance: () => number;
  getScrubDistance: () => number | null;
  onScrub: (distance: number | null) => void;
  onApply: (distance: number) => void;
  keepOpenInside?: Element | null;
}

export function bindEwpaChartScrub(svg: SVGSVGElement, opts: EwpaScrubOptions): void {
  let pointerActive = false;
  let touchStart: { x: number; y: number } | null = null;
  let axisLock: TouchAxisLock = "pending";
  let touchMoved = false;
  let touchPinned = false;

  const clientXToDist = (clientX: number): number | null => {
    const geom = opts.getGeometry();
    if (!geom) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * geom.W;
    const frac = Math.max(0, Math.min(1, (svgX - geom.padL) / geom.plotW));
    return Math.round(geom.minDist + frac * (geom.maxDist - geom.minDist));
  };

  svg.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType === "touch") return;
    pointerActive = true;
    touchPinned = false;
    opts.onScrub(clientXToDist(ev.clientX));
  });

  svg.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    if (ev.pointerType === "mouse" || pointerActive) {
      opts.onScrub(clientXToDist(ev.clientX));
    }
  });

  svg.addEventListener("pointerup", (ev) => {
    if (ev.pointerType === "touch") return;
    pointerActive = false;
    const dist = clientXToDist(ev.clientX);
    if (dist !== null) opts.onApply(dist);
  });

  svg.addEventListener("pointercancel", (ev) => {
    if (ev.pointerType === "touch") return;
    pointerActive = false;
  });

  svg.addEventListener("pointerleave", (ev) => {
    if (ev.pointerType !== "touch" && !touchPinned) {
      pointerActive = false;
      opts.onScrub(null);
    }
  });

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
        axisLock = classifyTouchScrubAxis(touchStart.x, touchStart.y, t.clientX, t.clientY);
      }
      if (axisLock === "horizontal") {
        touchMoved = true;
        touchPinned = true;
        opts.onScrub(clientXToDist(t.clientX));
      }
    },
    { passive: true }
  );

  svg.addEventListener(
    "touchend",
    (ev) => {
      const t = ev.changedTouches[0];
      if (!touchMoved && t && touchStart && axisLock !== "vertical") {
        const dist = clientXToDist(t.clientX);
        if (dist !== null) {
          if (touchPinned && opts.getScrubDistance() === dist) {
            touchPinned = false;
            opts.onApply(dist);
          } else {
            touchPinned = true;
            opts.onScrub(dist);
          }
        }
      }
      touchStart = null;
      axisLock = "pending";
      touchMoved = false;
    },
    { passive: true }
  );

  svg.addEventListener(
    "touchcancel",
    () => {
      touchStart = null;
      axisLock = "pending";
      touchMoved = false;
    },
    { passive: true }
  );

  document.addEventListener("pointerdown", (ev) => {
    if (!touchPinned) return;
    const target = ev.target;
    if (
      target instanceof Node &&
      (svg.contains(target) || (opts.keepOpenInside?.contains(target) ?? false))
    ) {
      return;
    }
    touchPinned = false;
    opts.onScrub(null);
  });

  svg.addEventListener("keydown", (ev) => {
    const geom = opts.getGeometry();
    if (!geom) return;
    const step = ev.shiftKey ? 5 : 1;
    const cur = opts.getScrubDistance() ?? opts.getCurrentDistance();
    const nextDist = resolveEwpaKeyDistance(ev.key, cur, step, geom.minDist, geom.maxDist);
    if (nextDist !== null) {
      ev.preventDefault();
      opts.onScrub(nextDist);
      return;
    }
    if (ev.key === "Enter" || ev.key === " ") {
      const active = opts.getScrubDistance();
      if (active !== null) {
        ev.preventDefault();
        touchPinned = false;
        opts.onApply(active);
      }
      return;
    }
    if (ev.key === "Escape") {
      ev.preventDefault();
      touchPinned = false;
      opts.onScrub(null);
    }
  });

  svg.addEventListener("blur", () => {
    if (!touchPinned) opts.onScrub(null);
  });
}

function resolveEwpaKeyDistance(
  key: string,
  cur: number,
  step: number,
  minDist: number,
  maxDist: number
): number | null {
  if (key === "ArrowLeft" || key === "ArrowDown") return Math.max(minDist, cur - step);
  if (key === "ArrowRight" || key === "ArrowUp") return Math.min(maxDist, cur + step);
  if (key === "Home") return minDist;
  if (key === "End") return maxDist;
  return null;
}

export function bindCalibrationChartScrub(
  svg: SVGSVGElement,
  bins: readonly CalibrationBin[],
  getGeometry: () => CalibrationChartGeometry | null,
  onFocusBin: (index: number | null) => void
): void {
  if (bins.length === 0) return;
  let activeIdx: number | null = null;
  let touchPinned = false;

  const nearestBinIndex = (clientX: number): number | null => {
    const geom = getGeometry();
    if (!geom) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * geom.W;
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < bins.length; i++) {
      const bin = bins[i];
      if (!bin) continue;
      const dx = Math.abs(geom.calX(bin.pred_mean) - svgX);
      if (dx < bestDist) {
        bestDist = dx;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const setIndex = (idx: number | null): void => {
    if (idx === activeIdx) return;
    activeIdx = idx;
    onFocusBin(idx);
  };

  svg.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    setIndex(nearestBinIndex(ev.clientX));
  });

  svg.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType === "touch") touchPinned = true;
    setIndex(nearestBinIndex(ev.clientX));
  });

  svg.addEventListener("pointerleave", (ev) => {
    if (ev.pointerType !== "touch" && !touchPinned) setIndex(null);
  });

  document.addEventListener("pointerdown", (ev) => {
    if (!touchPinned) return;
    if (ev.target instanceof Node && svg.contains(ev.target)) return;
    touchPinned = false;
    setIndex(null);
  });

  svg.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowRight" || ev.key === "ArrowUp") {
      ev.preventDefault();
      setIndex(activeIdx === null ? 0 : Math.min(bins.length - 1, activeIdx + 1));
    } else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") {
      ev.preventDefault();
      setIndex(activeIdx === null ? bins.length - 1 : Math.max(0, activeIdx - 1));
    } else if (ev.key === "Home") {
      ev.preventDefault();
      setIndex(0);
    } else if (ev.key === "End") {
      ev.preventDefault();
      setIndex(bins.length - 1);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      touchPinned = false;
      setIndex(null);
    }
  });

  svg.addEventListener("blur", () => {
    if (!touchPinned) setIndex(null);
  });
}
