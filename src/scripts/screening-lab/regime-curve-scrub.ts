import { classifyTouchScrubAxis, type TouchAxisLock } from "@apadgett/design/charts";
import { LOG_MAX_PREVALENCE, LOG_MIN_PREVALENCE, MAX_PREVALENCE, MIN_PREVALENCE } from "./math";
import type { RegimeCurveRenderState } from "./regime-curve-chart";

export function bindRegimeChartScrub(
  svg: SVGSVGElement,
  getGeometry: () => RegimeCurveRenderState | null,
  getCurrentPrevalence: () => number,
  onScrub: (prevalence: number | null) => void
): void {
  let pointerActive = false;
  let touchStart: { x: number; y: number } | null = null;
  let axisLock: TouchAxisLock = "pending";

  const clientXToPrevalence = (clientX: number): number | null => {
    const geom = getGeometry();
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
    onScrub(clientXToPrevalence(ev.clientX));
  });

  svg.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    if (ev.pointerType === "mouse" || pointerActive) {
      onScrub(clientXToPrevalence(ev.clientX));
    }
  });

  const endPointer = (ev: PointerEvent) => {
    if (ev.pointerType === "touch") return;
    pointerActive = false;
  };
  svg.addEventListener("pointerup", endPointer);
  svg.addEventListener("pointercancel", endPointer);

  svg.addEventListener("pointerleave", (ev) => {
    if (ev.pointerType !== "touch") {
      pointerActive = false;
      onScrub(null);
    }
  });

  svg.addEventListener(
    "touchstart",
    (ev) => {
      const t = ev.touches[0];
      if (!t) return;
      touchStart = { x: t.clientX, y: t.clientY };
      axisLock = "pending";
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
        onScrub(clientXToPrevalence(t.clientX));
      }
    },
    { passive: true }
  );

  const endTouch = () => {
    touchStart = null;
    axisLock = "pending";
    onScrub(null);
  };
  svg.addEventListener("touchend", endTouch, { passive: true });
  svg.addEventListener("touchcancel", endTouch, { passive: true });

  // Keyboard scrubbing support when #scr-curve-svg is focused
  svg.addEventListener("keydown", (ev) => {
    const step = ev.shiftKey ? 0.15 : 0.05;
    if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") {
      ev.preventDefault();
      const curLog = Math.log10(
        Math.max(MIN_PREVALENCE, Math.min(MAX_PREVALENCE, getCurrentPrevalence()))
      );
      const nextLog = Math.max(LOG_MIN_PREVALENCE, curLog - step);
      onScrub(10 ** nextLog);
    } else if (ev.key === "ArrowRight" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const curLog = Math.log10(
        Math.max(MIN_PREVALENCE, Math.min(MAX_PREVALENCE, getCurrentPrevalence()))
      );
      const nextLog = Math.min(LOG_MAX_PREVALENCE, curLog + step);
      onScrub(10 ** nextLog);
    } else if (ev.key === "Home") {
      ev.preventDefault();
      onScrub(MIN_PREVALENCE);
    } else if (ev.key === "End") {
      ev.preventDefault();
      onScrub(MAX_PREVALENCE);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      onScrub(null);
    }
  });

  svg.addEventListener("blur", () => {
    onScrub(null);
  });
}
