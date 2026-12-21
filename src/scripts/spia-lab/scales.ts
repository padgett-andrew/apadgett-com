import { MAX_HEALTH_MULT, MIN_HEALTH_MULT } from "./mortality";

/** Stepped net-worth scale ($100k to $10M) so common milestones dial smoothly. */
const WEALTH_STEPS: readonly number[] = [
  100_000, 125_000, 150_000, 175_000, 200_000, 225_000, 250_000, 275_000, 300_000, 325_000, 350_000,
  375_000, 400_000, 425_000, 450_000, 475_000, 500_000, 550_000, 600_000, 650_000, 700_000, 750_000,
  800_000, 850_000, 900_000, 950_000, 1_000_000, 1_100_000, 1_200_000, 1_300_000, 1_400_000,
  1_500_000, 1_600_000, 1_700_000, 1_800_000, 1_900_000, 2_000_000, 2_100_000, 2_200_000, 2_300_000,
  2_400_000, 2_500_000, 2_600_000, 2_700_000, 2_800_000, 2_900_000, 3_000_000, 3_250_000, 3_500_000,
  3_750_000, 4_000_000, 4_250_000, 4_500_000, 4_750_000, 5_000_000, 5_500_000, 6_000_000, 6_500_000,
  7_000_000, 7_500_000, 8_000_000, 8_500_000, 9_000_000, 9_500_000, 10_000_000,
];

export const WEALTH_SLIDER_MAX = WEALTH_STEPS.length - 1;

export function sliderIndexToWealth(index: number): number {
  const clamped = Math.max(0, Math.min(WEALTH_SLIDER_MAX, Math.round(index)));
  return WEALTH_STEPS[clamped] ?? 500_000;
}

export function wealthToSliderIndex(wealth: number): number {
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < WEALTH_STEPS.length; i++) {
    const dist = Math.abs((WEALTH_STEPS[i] ?? 0) - wealth);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export const HEALTH_SLIDER_MAX = 200;
const LOG_MIN_HEALTH = Math.log(MIN_HEALTH_MULT);
const LOG_MAX_HEALTH = Math.log(MAX_HEALTH_MULT);
const LOG_HEALTH_SPAN = LOG_MAX_HEALTH - LOG_MIN_HEALTH;

/** Map [0, 1] left-to-right fraction (0 = shortest life 3.50x, 1 = longest life 0.25x) to health multiplier. */
export function chartFracToHealth(frac: number): number {
  const clamped = Math.max(0, Math.min(1, frac));
  const raw = Math.exp(LOG_MAX_HEALTH - clamped * LOG_HEALTH_SPAN);
  return Math.max(MIN_HEALTH_MULT, Math.min(MAX_HEALTH_MULT, Math.round(raw * 100) / 100));
}

/** Map health multiplier in [0.25, 3.50] to [0, 1] left-to-right fraction (shorter left, longer right). */
export function healthToChartFrac(healthMultiplier: number): number {
  const clamped = Math.max(MIN_HEALTH_MULT, Math.min(MAX_HEALTH_MULT, healthMultiplier));
  return (LOG_MAX_HEALTH - Math.log(clamped)) / LOG_HEALTH_SPAN;
}

export function healthToSliderPos(healthMultiplier: number): number {
  return Math.round(healthToChartFrac(healthMultiplier) * HEALTH_SLIDER_MAX);
}

export function sliderPosToHealth(pos: number): number {
  return chartFracToHealth(pos / HEALTH_SLIDER_MAX);
}
