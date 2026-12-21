import { classifyTouchScrubAxis } from "@apadgett/design/charts";
import { bindHorizontalTouchScrub } from "../lib/svg";

interface AxisScrubGeometry {
  readonly W: number;
  readonly padL: number;
  readonly plotW: number;
}

interface AxisScrubOptions<T> {
  getGeometry: () => AxisScrubGeometry | null;
  fracToValue: (frac: number) => T;
  getCurrentValue: () => T;
  getScrubValue: () => T | null;
  stepValue: (key: string, current: T, shiftKey: boolean) => T | null;
  isSameValue: (a: T, b: T) => boolean;
  onScrub: (value: T | null) => void;
  onApply?: (value: T) => void;
  keepOpenInside?: Element | null;
}

interface AxisScrubController {
  clearPin: () => void;
}

export function bindAxisScrub<T>(
  svg: SVGSVGElement,
  opts: AxisScrubOptions<T>
): AxisScrubController {
  let pointerActive = false;
  let touchPinned = false;

  const clientXToValue = (clientX: number): T | null => {
    const geom = opts.getGeometry();
    if (!geom || geom.plotW <= 0) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * geom.W;
    const frac = Math.max(0, Math.min(1, (svgX - geom.padL) / geom.plotW));
    return opts.fracToValue(frac);
  };

  svg.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType === "touch" || ev.button !== 0) return;
    pointerActive = true;
    touchPinned = false;
    opts.onScrub(clientXToValue(ev.clientX));
  });

  svg.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    if (ev.pointerType === "mouse" || pointerActive) {
      opts.onScrub(clientXToValue(ev.clientX));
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
    const nextVal = clientXToValue(ev.clientX);
    if (nextVal !== null) opts.onApply?.(nextVal);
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
      opts.onScrub(clientXToValue(clientX));
    },
    onTap: (clientX) => {
      const tapped = clientXToValue(clientX);
      if (tapped === null) return;
      const existing = opts.getScrubValue();
      if (touchPinned && existing !== null && opts.isSameValue(tapped, existing) && opts.onApply) {
        touchPinned = false;
        opts.onApply(tapped);
      } else {
        touchPinned = true;
        opts.onScrub(tapped);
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

  svg.addEventListener("keydown", (ev) => {
    const next = opts.stepValue(ev.key, opts.getCurrentValue(), ev.shiftKey);
    if (next !== null) {
      ev.preventDefault();
      opts.onScrub(next);
      return;
    }
    if ((ev.key === "Enter" || ev.key === " ") && opts.onApply) {
      const active = opts.getScrubValue();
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

  return {
    clearPin: () => {
      touchPinned = false;
      pointerActive = false;
    },
  };
}
