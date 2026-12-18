import { describe, expect, it } from "vitest";
import labData from "../src/data/decision-lab-nfl.json";
import {
  buildKickFeatures,
  computeAirDensity,
  evaluateState,
  expectedExpitNormal,
  expit,
  GAUSS_HERMITE_11_NODES,
  GAUSS_HERMITE_11_WEIGHTS,
  type KickerProfile,
  predictKickPosterior,
  timeoutOptionValue,
} from "../src/scripts/sports-lab/model";
import {
  createDefaultState,
  createPresets,
  type ExplorerPlay,
  explorerPlayToState,
} from "../src/scripts/sports-lab/presets";

const kickers = labData.interactive.kickers as KickerProfile[];
const firstKicker = kickers[0];
if (!firstKicker) {
  throw new Error("Missing kickers in decision-lab-nfl.json");
}
const smack = kickers.find((k) => k.name.includes("Smack")) ?? firstKicker;
const leagueAvg = kickers.find((k) => k.id === "league_avg") ?? firstKicker;

describe("Decision Lab (NFL 4th-Down Study) statistical & physics model", () => {
  it("computes realistic moist air density across cold, dome, and Denver altitude", () => {
    const coldLambeau = computeAirDensity(30, 640, true);
    const warmDome = computeAirDensity(70, 10, false);
    const denverOutdoor = computeAirDensity(55, 5280, true);

    expect(coldLambeau).toBeGreaterThan(warmDome);
    expect(warmDome).toBeGreaterThan(denverOutdoor);
    expect(coldLambeau).toBeGreaterThan(1.24);
    expect(denverOutdoor).toBeLessThan(1.06);
  });

  it("uses exact 11-point Gauss-Hermite quadrature for normal expectations of expit(eta)", () => {
    const weightSum = GAUSS_HERMITE_11_WEIGHTS.reduce((a, b) => a + b, 0);
    expect(weightSum).toBeCloseTo(1, 12);

    const m2 = GAUSS_HERMITE_11_NODES.reduce(
      (acc, z, i) => acc + (GAUSS_HERMITE_11_WEIGHTS[i] ?? 0) * z ** 2,
      0
    );
    const m4 = GAUSS_HERMITE_11_NODES.reduce(
      (acc, z, i) => acc + (GAUSS_HERMITE_11_WEIGHTS[i] ?? 0) * z ** 4,
      0
    );
    expect(m2).toBeCloseTo(1, 12);
    expect(m4).toBeCloseTo(3, 12);
    expect(expectedExpitNormal(0, 0.8)).toBeCloseTo(0.5, 12);
    expect(expectedExpitNormal(0.7, 0)).toBeCloseTo(expit(0.7), 12);

    // Compare against dense midpoint numerical integration over [-8, 8]
    const referenceExpectedExpit = (mean: number, sd: number) => {
      const n = 2000;
      const lo = -8;
      const hi = 8;
      const dz = (hi - lo) / n;
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const z = lo + (i + 0.5) * dz;
        const pdf = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
        sum += pdf * expit(mean + z * sd) * dz;
      }
      return sum;
    };

    const cases: ReadonlyArray<readonly [number, number]> = [
      [-0.8, 0.35],
      [0.4, 0.5],
      [1.7, 0.25],
    ];
    for (const [mu, sd] of cases) {
      expect(expectedExpitNormal(mu, sd)).toBeCloseTo(referenceExpectedExpit(mu, sd), 6);
    }
  });

  it("incorporates optional cov_beta_theta cross-covariance into posterior intervals", () => {
    const base = predictKickPosterior(59, true, 30, 9.2, 50, 640, smack);
    const { x } = buildKickFeatures(59, true, 30, 9.2, 50, 640);
    // Construct a small valid cross-covariance aligned with x (positive and negative)
    const positiveCov = x.map((v) => (v !== 0 ? 0.0004 * Math.sign(v) : 0));
    const negativeCov = x.map((v) => (v !== 0 ? -0.0004 * Math.sign(v) : 0));

    const wider = predictKickPosterior(59, true, 30, 9.2, 50, 640, {
      ...smack,
      cov_beta_theta: positiveCov,
    });
    const narrower = predictKickPosterior(59, true, 30, 9.2, 50, 640, {
      ...smack,
      cov_beta_theta: negativeCov,
    });

    expect(wider.p95 - wider.p05).toBeGreaterThan(base.p95 - base.p05);
    expect(narrower.p95 - narrower.p05).toBeLessThan(base.p95 - base.p05);
  });

  it("enforces monotonic kick probability across distance, wind angle, and indoor vs. freezing conditions", () => {
    const p45 = predictKickPosterior(45, false, 70, 0, 0, 10, leagueAvg).mean;
    const p55 = predictKickPosterior(55, false, 70, 0, 0, 10, leagueAvg).mean;
    const p63 = predictKickPosterior(63, false, 70, 0, 0, 10, leagueAvg).mean;
    expect(p45).toBeGreaterThan(p55);
    expect(p55).toBeGreaterThan(p63);

    const axialWind = predictKickPosterior(55, true, 45, 14, 0, 640, leagueAvg).mean;
    const crossWind = predictKickPosterior(55, true, 45, 14, 90, 640, leagueAvg).mean;
    expect(axialWind).toBeGreaterThan(crossWind);

    const dome59 = predictKickPosterior(59, false, 70, 0, 0, 10, smack).mean;
    const coldWindy59 = predictKickPosterior(59, true, 30, 12, 50, 640, smack).mean;
    expect(dome59).toBeGreaterThan(coldWindy59);
  });

  it("prices timeout option value accurately and raises breakeven when burning a timeout", () => {
    expect(timeoutOptionValue(3, 600, 0, 0)).toBe(0);
    expect(timeoutOptionValue(3, 2400, 0, 3)).toBe(0);
    expect(timeoutOptionValue(3, 600, 0, 1)).toBeGreaterThan(timeoutOptionValue(3, 600, 0, 3));

    const base = createDefaultState(smack.id);
    const burnRes = evaluateState({ ...base, burnedTimeout: true }, smack);
    const keepRes = evaluateState({ ...base, burnedTimeout: false }, smack);
    expect(burnRes.breakevenActive).toBeGreaterThan(keepRes.breakevenActive);
    expect(burnRes.ewpaMean).toBeLessThan(keepRes.ewpaMean);
  });

  it("reproduces the flagship Week 14 Packers verdict", () => {
    const state = createDefaultState(smack.id);
    const res = evaluateState(state, smack);

    expect(res.recommended).toBe("Delay + Punt");
    expect(res.ewpaMean).toBeLessThan(-1.0);
    expect(res.breakevenActive).toBeGreaterThan(res.post.mean);
    expect(res.domeEquiv).toBeGreaterThan(state.kickDistance + 2);
  });

  it("produces finite, valid probabilities across all presets and 2026 explorer plays", () => {
    const base = createDefaultState(smack.id);
    const presets = createPresets(smack.id);

    for (const [key, patch] of Object.entries(presets)) {
      const merged = { ...base, ...patch };
      const kicker = kickers.find((k) => k.id === merged.kickerId) ?? leagueAvg;
      const res = evaluateState(merged, kicker);
      expect(Number.isFinite(res.ewpaMean), `preset ${key} ewpaMean`).toBe(true);
      expect(res.post.mean, `preset ${key} p_make`).toBeGreaterThan(0);
      expect(res.post.mean, `preset ${key} p_make`).toBeLessThan(1);
      expect(res.breakevenActive, `preset ${key} breakeven`).toBeGreaterThanOrEqual(0);
      expect(res.breakevenActive, `preset ${key} breakeven`).toBeLessThanOrEqual(1);
    }

    for (const play of labData.season_2026_explorer as ExplorerPlay[]) {
      const next = explorerPlayToState(play, kickers, base);
      const kicker = kickers.find((k) => k.id === next.kickerId) ?? leagueAvg;
      const res = evaluateState(next, kicker);
      expect(Number.isFinite(res.ewpaMean)).toBe(true);
      expect(res.post.mean).toBeGreaterThan(0);
      expect(res.post.mean).toBeLessThan(1);
    }
  });
});
