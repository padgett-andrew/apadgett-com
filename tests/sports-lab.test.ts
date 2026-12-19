import { describe, expect, it } from "vitest";
import labData from "../src/data/decision-lab-nfl.json";
import { LAMBEAU_SCENARIOS } from "../src/scripts/essay-charts/nfl-lambeau-chart";
import { formatClock } from "../src/scripts/sports-lab/chart";
import {
  buildKickFeatures,
  computeAirDensity,
  DOME_REFERENCE_ELEVATION_FT,
  domeEquivalentDistance,
  evaluateEwpaPoint,
  evaluateState,
  expectedExpitNormal,
  expit,
  GAUSS_HERMITE_11_NODES,
  GAUSS_HERMITE_11_WEIGHTS,
  ISOTROPIC_WIND_FACTOR,
  type KickerProfile,
  missedFgOppYardline100,
  predictKickPosterior,
  timeoutOptionValue,
} from "../src/scripts/sports-lab/model";
import {
  createDefaultState,
  createPresets,
  type ExplorerPlay,
  explorerPlayToState,
  parsePlayClockToGsr,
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
    const warmDome = computeAirDensity(70, DOME_REFERENCE_ELEVATION_FT, false);
    const denverOutdoor = computeAirDensity(55, 5280, true);

    expect(coldLambeau).toBeGreaterThan(warmDome);
    expect(warmDome).toBeGreaterThan(denverOutdoor);
    expect(coldLambeau).toBeGreaterThan(1.24);
    expect(denverOutdoor).toBeLessThan(1.06);
  });

  it("matches NFL rules and decision-lab missed_fg_opp_yardline_100 spot geometry", () => {
    expect(missedFgOppYardline100(10, 27)).toBe(80);
    expect(missedFgOppYardline100(25, 42)).toBe(68);
    expect(missedFgOppYardline100(35, 53)).toBe(57);
    expect(missedFgOppYardline100(41, 59)).toBe(51);
    expect(missedFgOppYardline100(48, 66)).toBe(44);
  });

  it("uses exact O(1) analytical inversion for domeEquivalentDistance and exact 2/pi isotropic wind", () => {
    for (const d of [42, 48, 50, 52, 59, 66]) {
      const post = predictKickPosterior(d, false, 70, 0, 0, DOME_REFERENCE_ELEVATION_FT, leagueAvg);
      expect(domeEquivalentDistance(post.etaMean)).toBeCloseTo(d, 6);
    }

    const iso = buildKickFeatures(55, true, 40, 12, -1, 640);
    expect(iso.crosswind).toBeCloseTo(12 * ISOTROPIC_WIND_FACTOR, 10);
    expect(iso.axial).toBeCloseTo(12 * ISOTROPIC_WIND_FACTOR, 10);

    const domePreset = { ...createDefaultState(smack.id), ...createPresets(smack.id).packers_dome };
    expect(domePreset.elevationFt).toBe(DOME_REFERENCE_ELEVATION_FT);
    expect(Math.abs(evaluateState(domePreset, smack).weatherPenalty)).toBeLessThan(1e-6);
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

  it("enforces monotonic kick probability across distance, wind components, and indoor vs. freezing conditions", () => {
    const p45 = predictKickPosterior(45, false, 70, 0, 0, 10, leagueAvg).mean;
    const p55 = predictKickPosterior(55, false, 70, 0, 0, 10, leagueAvg).mean;
    const p63 = predictKickPosterior(63, false, 70, 0, 0, 10, leagueAvg).mean;
    expect(p45).toBeGreaterThan(p55);
    expect(p55).toBeGreaterThan(p63);

    const calmOutdoor = predictKickPosterior(55, true, 45, 0, 0, 640, leagueAvg).mean;
    const axialWind = predictKickPosterior(55, true, 45, 14, 0, 640, leagueAvg).mean;
    const crossWind = predictKickPosterior(55, true, 45, 14, 90, 640, leagueAvg).mean;
    const strongCrossWind = predictKickPosterior(55, true, 45, 24, 90, 640, leagueAvg).mean;
    expect(calmOutdoor).toBeGreaterThan(axialWind);
    expect(calmOutdoor).toBeGreaterThan(crossWind);
    expect(crossWind).toBeGreaterThan(strongCrossWind);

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

  it("reproduces the flagship Week 14 Packers verdict and matches lightweight evaluateEwpaPoint", () => {
    const state = createDefaultState(smack.id);
    const res = evaluateState(state, smack);

    expect(res.recommended).toBe("Delay + Punt");
    expect(res.ewpaMean).toBeLessThan(-1.0);
    expect(res.breakevenActive).toBeGreaterThan(res.post.mean);
    expect(res.domeEquiv).toBeGreaterThan(state.kickDistance + 2);

    for (const d of [42, 43, 52, 59, 66]) {
      const s = { ...state, kickDistance: d };
      const full = evaluateState(s, smack);
      const fast = evaluateEwpaPoint(s, smack);
      expect(fast.ewpaMean).toBeCloseTo(full.ewpaMean, 10);
      expect(fast.ewpaP05).toBeCloseTo(full.ewpaP05, 10);
      expect(fast.ewpaP95).toBeCloseTo(full.ewpaP95, 10);
    }
  });

  it("parses quarter/clock accurately, resets timeoutsBefore, and uses valid wind angles across explorer plays", () => {
    expect(parsePlayClockToGsr(1, "11:16")).toBe(3376);
    expect(formatClock(3376)).toBe("Q1 11:16");
    expect(parsePlayClockToGsr(2, "02:49")).toBe(1969);
    expect(formatClock(1969)).toBe("Q2 2:49");
    expect(parsePlayClockToGsr(3, "03:20")).toBe(1100);
    expect(formatClock(1100)).toBe("Q3 3:20");
    expect(parsePlayClockToGsr(4, "06:01")).toBe(361);
    expect(formatClock(361)).toBe("Q4 6:01");
    expect(parsePlayClockToGsr(5, "04:35")).toBe(275);

    const base = { ...createDefaultState(smack.id), timeoutsBefore: 2 };
    const presets = createPresets(smack.id);
    const validAngles = new Set([-1, 0, 50, 90]);

    for (const [key, patch] of Object.entries(presets)) {
      const merged = { ...base, ...patch };
      expect(validAngles.has(merged.windAngleDeg), `preset ${key} windAngleDeg`).toBe(true);
      const kicker = kickers.find((k) => k.id === merged.kickerId) ?? leagueAvg;
      const res = evaluateState(merged, kicker);
      expect(Number.isFinite(res.ewpaMean), `preset ${key} ewpaMean`).toBe(true);
      expect(res.post.mean, `preset ${key} p_make`).toBeGreaterThan(0);
      expect(res.post.mean, `preset ${key} p_make`).toBeLessThan(1);
    }

    for (const play of labData.season_2026_explorer as ExplorerPlay[]) {
      const next = explorerPlayToState(play, kickers, base);
      expect(next.timeoutsBefore).toBe(3);
      expect(validAngles.has(next.windAngleDeg)).toBe(true);
      if (!play.is_outdoor) expect(next.elevationFt).toBe(DOME_REFERENCE_ELEVATION_FT);
      expect(next.spread).toBeGreaterThanOrEqual(-17);
      expect(next.spread).toBeLessThanOrEqual(17);

      const kicker = kickers.find((k) => k.id === next.kickerId) ?? leagueAvg;
      const res = evaluateState(next, kicker);
      expect(Number.isFinite(res.ewpaMean)).toBe(true);
      expect(res.post.mean).toBeGreaterThan(0);
      expect(res.post.mean).toBeLessThan(1);
    }
  });

  it("keeps nfl-lambeau-chart flagship figures synced with decision-lab-nfl.json", () => {
    const { dome_counterfactual, without_to_burn, actual_burn_to } = labData.flagship;
    const toPct1 = (p: number) => Math.round(p * 1000) / 10;
    const expected = [
      {
        makeMean: toPct1(dome_counterfactual.p_make.mean),
        makeLow: toPct1(dome_counterfactual.p_make.p05),
        makeHigh: toPct1(dome_counterfactual.p_make.p95),
        breakeven: dome_counterfactual.ewpa.breakeven_keep_to_pct,
        ewpa: `+${dome_counterfactual.ewpa.kick_vs_punt_pct.toFixed(2)}%`,
      },
      {
        makeMean: toPct1(without_to_burn.p_make.mean),
        makeLow: toPct1(without_to_burn.p_make.p05),
        makeHigh: toPct1(without_to_burn.p_make.p95),
        breakeven: without_to_burn.ewpa.breakeven_keep_to_pct,
        ewpa: `−${Math.abs(without_to_burn.ewpa.kick_vs_punt_pct).toFixed(2)}%`,
      },
      {
        makeMean: toPct1(actual_burn_to.p_make.mean),
        makeLow: toPct1(actual_burn_to.p_make.p05),
        makeHigh: toPct1(actual_burn_to.p_make.p95),
        breakeven: actual_burn_to.ewpa.breakeven_burn_to_pct,
        ewpa: `−${Math.abs(actual_burn_to.ewpa.kick_vs_punt_pct).toFixed(2)}%`,
      },
    ];

    expect(LAMBEAU_SCENARIOS).toHaveLength(expected.length);
    expected.forEach((exp, i) => {
      const row = LAMBEAU_SCENARIOS[i];
      expect(row?.makeMean).toBe(exp.makeMean);
      expect(row?.makeLow).toBe(exp.makeLow);
      expect(row?.makeHigh).toBe(exp.makeHigh);
      expect(row?.breakeven).toBe(exp.breakeven);
      expect(row?.ewpa).toBe(exp.ewpa);
    });
  });
});
