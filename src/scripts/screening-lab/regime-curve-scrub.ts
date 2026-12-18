import { classifyTouchScrubAxis, type TouchAxisLock } from "@apadgett/design/charts";
import type { RegimeCurveRenderState } from "./regime-curve-chart";

const MIN_PREV = 0.0005;
const MAX_PREV = 0.5;
const LOG_MIN = Math.log10(MIN_PREV);
const LOG_MAX = Math.log10(MAX_PREV);

export function bindRegimeChartScrub(
  svg: SVGSVGElement,
  getGeometry: () => RegimeCurveRenderState | null,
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
    return 10 ** (LOG_MIN + frac * (LOG_MAX - LOG_MIN));
  };

  svg.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    if (ev.pointerType === "mouse" || pointerActive) {
      onScrub(clientXToPrevalence(ev.clientX));
    }
  });

  svg.addEventListener("pointerleave", (ev) => {
    if (ev.pointerType !== "touch") onScrub(null);
  });

  svg.addEventListener(
    "touchstart",
    (ev) => {
      const t = ev.touches[0];
      if (!t) return;
      touchStart = { x: t.clientX, y: t.clientY };
      axisLock = "pending";
      pointerActive = true;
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
    pointerActive = false;
    touchStart = null;
    axisLock = "pending";
    onScrub(null);
  };
  svg.addEventListener("touchend", endTouch, { passive: true });
  svg.addEventListener("touchcancel", endTouch, { passive: true });
}
