import { classifyTouchScrubAxis } from "@apadgett/design/charts";
import { bindHorizontalTouchScrub } from "../lib/svg";
import { LOG_MAX_PREVALENCE, LOG_MIN_PREVALENCE, MAX_PREVALENCE, MIN_PREVALENCE } from "./format";
import type { RegimeCurveRenderState } from "./regime-curve-chart";

export interface RegimeScrubOptions {
  getGeometry: () => RegimeCurveRenderState | null;
  getCurrentPrevalence: () => number;
  getScrubPrevalence: () => number | null;
  onScrub: (prevalence: number | null) => void;
  onApply?: (prevalence: number) => void;
  keepOpenInside?: Element | null;
}

export interface RegimeScrubController {
  clearPin: () => void;
}

export function bindRegimeChartScrub(
  svg: SVGSVGElement,
  opts: RegimeScrubOptions
): RegimeScrubController {
  let pointerActive = false;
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
    if (ev.pointerType === "touch" || ev.button !== 0) return;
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
    if (!pointerActive || ev.button !== 0) {
      pointerActive = false;
      return;
    }
    pointerActive = false;
    touchPinned = false;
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

  bindHorizontalTouchScrub(svg, classifyTouchScrubAxis, {
    onHorizontalMove: (clientX) => {
      touchPinned = true;
      opts.onScrub(clientXToPrevalence(clientX));
    },
    onTap: (clientX) => {
      const tappedPrev = clientXToPrevalence(clientX);
      if (tappedPrev === null) return;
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
    },
  });

  opts.keepOpenInside?.addEventListener("click", () => {
    touchPinned = false;
  });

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
    const nextPrev = resolveRegimeKeyPrevalence(
      ev.key,
      opts.getCurrentPrevalence(),
      ev.shiftKey ? 0.15 : 0.05
    );
    if (nextPrev !== null) {
      ev.preventDefault();
      opts.onScrub(nextPrev);
      return;
    }
    if (ev.key === "Enter" || ev.key === " ") {
      const activePrev = opts.getScrubPrevalence();
      if (activePrev !== null) {
        ev.preventDefault();
        touchPinned = false;
        opts.onApply?.(activePrev);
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

  return {
    clearPin: () => {
      touchPinned = false;
      pointerActive = false;
    },
  };
}

function resolveRegimeKeyPrevalence(key: string, current: number, step: number): number | null {
  const curLog = Math.log10(Math.max(MIN_PREVALENCE, Math.min(MAX_PREVALENCE, current)));
  if (key === "ArrowLeft" || key === "ArrowDown")
    return 10 ** Math.max(LOG_MIN_PREVALENCE, curLog - step);
  if (key === "ArrowRight" || key === "ArrowUp")
    return 10 ** Math.min(LOG_MAX_PREVALENCE, curLog + step);
  if (key === "Home") return MIN_PREVALENCE;
  if (key === "End") return MAX_PREVALENCE;
  return null;
}
