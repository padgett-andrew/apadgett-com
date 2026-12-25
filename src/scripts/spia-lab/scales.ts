import { MAX_HEALTH_MULT, MIN_HEALTH_MULT } from "@apadgett/decision-engine/studies";

/** Stepped account-balance scale ($0 to $5M) so every preset and everyday milestone dials smoothly. */
const ACCOUNT_STEPS: readonly number[] = [
  0, 10_000, 20_000, 30_000, 40_000, 50_000, 60_000, 75_000, 80_000, 90_000, 100_000, 120_000,
  140_000, 150_000, 175_000, 200_000, 225_000, 250_000, 275_000, 300_000, 320_000, 350_000, 380_000,
  400_000, 450_000, 500_000, 550_000, 600_000, 700_000, 800_000, 900_000, 1_000_000, 1_100_000,
  1_250_000, 1_500_000, 1_750_000, 2_000_000, 2_500_000, 3_000_000, 4_000_000, 5_000_000,
];

export const ACCOUNT_SLIDER_MAX = ACCOUNT_STEPS.length - 1;

export function sliderIndexToAccountBalance(index: number): number {
  const clamped = Math.max(0, Math.min(ACCOUNT_SLIDER_MAX, Math.round(index)));
  return ACCOUNT_STEPS[clamped] ?? 0;
}

export function accountBalanceToSliderIndex(balance: number): number {
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < ACCOUNT_STEPS.length; i++) {
    const dist = Math.abs((ACCOUNT_STEPS[i] ?? 0) - balance);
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
