import { describe, expect, it } from "vitest";
import labData from "../src/data/decision-lab-nfl.json";
import {
  computeAirDensity,
  evaluateState,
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
const smack = kickers.find((k) => k.name.includes("Smack")) ?? kickers[0];
const leagueAvg = kickers.find((k) => k.id === "league_avg") ?? kickers[0];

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
