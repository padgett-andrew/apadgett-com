import { classifyTouchScrubAxis, type TouchAxisLock } from "@apadgett/design/charts";
import { LOG_MAX_PREVALENCE, LOG_MIN_PREVALENCE, MAX_PREVALENCE, MIN_PREVALENCE } from "./math";
import type { RegimeCurveRenderState } from "./regime-curve-chart";

export interface RegimeScrubOptions {
  getGeometry: () => RegimeCurveRenderState | null;
  getCurrentPrevalence: () => number;
  getScrubPrevalence: () => number | null;
  onScrub: (prevalence: number | null) => void;
  onApply?: (prevalence: number) => void;
  keepOpenInside?: Element | null;
}

export function bindRegimeChartScrub(svg: SVGSVGElement, opts: RegimeScrubOptions): void {
  let pointerActive = false;
  let touchStart: { x: number; y: number } | null = null;
  let axisLock: TouchAxisLock = "pending";
  let touchMoved = false;
  let touchPinned = false;

  const clientXToPrevalence = (clientX: number): number | null => {
    const geom = opts.getGeometry();
    if (!geom) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * geom.W;
    const frac = Math.max(0, Math.min(1, (svgX - geom.padL) / geom.plotW));
    return 10 ** (LOG_MIN_PREVALENCE + frac * (LOG_MAX_PREVALENCE - LOG_MIN_PREVALENCE));
  };

  svg.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType === "touch") return;
    pointerActive = true;
    touchPinned = false;
    opts.onScrub(clientXToPrevalence(ev.clientX));
  });

  svg.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    if (ev.pointerType === "mouse" || pointerActive) {
      opts.onScrub(clientXToPrevalence(ev.clientX));
    }
  });

  svg.addEventListener("pointerup", (ev) => {
    if (ev.pointerType === "touch") return;
    pointerActive = false;
    const nextPrev = clientXToPrevalence(ev.clientX);
    if (nextPrev !== null) opts.onApply?.(nextPrev);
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
        opts.onScrub(clientXToPrevalence(t.clientX));
      }
    },
    { passive: true }
  );

  svg.addEventListener(
    "touchend",
    (ev) => {
      const t = ev.changedTouches[0];
      if (!touchMoved && t && touchStart && axisLock !== "vertical") {
        const tappedPrev = clientXToPrevalence(t.clientX);
        if (tappedPrev !== null) {
          const existing = opts.getScrubPrevalence();
          if (
            touchPinned &&
            existing !== null &&
            Math.abs(Math.log10(tappedPrev) - Math.log10(existing)) < 0.08
          ) {
            touchPinned = false;
            opts.onApply?.(tappedPrev);
          } else {
            touchPinned = true;
            opts.onScrub(tappedPrev);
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

  // Keyboard scrubbing & Enter/Space apply support when #scr-curve-svg is focused
  svg.addEventListener("keydown", (ev) => {
    const step = ev.shiftKey ? 0.15 : 0.05;
    if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") {
      ev.preventDefault();
      const curLog = Math.log10(
        Math.max(MIN_PREVALENCE, Math.min(MAX_PREVALENCE, opts.getCurrentPrevalence()))
      );
      opts.onScrub(10 ** Math.max(LOG_MIN_PREVALENCE, curLog - step));
    } else if (ev.key === "ArrowRight" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const curLog = Math.log10(
        Math.max(MIN_PREVALENCE, Math.min(MAX_PREVALENCE, opts.getCurrentPrevalence()))
      );
      opts.onScrub(10 ** Math.min(LOG_MAX_PREVALENCE, curLog + step));
    } else if (ev.key === "Home") {
      ev.preventDefault();
      opts.onScrub(MIN_PREVALENCE);
    } else if (ev.key === "End") {
      ev.preventDefault();
      opts.onScrub(MAX_PREVALENCE);
    } else if (ev.key === "Enter" || ev.key === " ") {
      const activePrev = opts.getScrubPrevalence();
      if (activePrev !== null) {
        ev.preventDefault();
        touchPinned = false;
        opts.onApply?.(activePrev);
      }
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      touchPinned = false;
      opts.onScrub(null);
    }
  });

  svg.addEventListener("blur", () => {
    if (!touchPinned) opts.onScrub(null);
  });
}
