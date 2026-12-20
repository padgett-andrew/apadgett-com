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
  predictWp,
  timeoutOptionValue,
} from "../src/scripts/sports-lab/model";
import {
  createDefaultState,
  createPresets,
  type ExplorerPlay,
  explorerPlayToState,
  parsePlayClockToGsr,
} from "../src/scripts/sports-lab/presets";
import {
  isDefaultSportsState,
  parseSportsUrlState,
  serializeSportsUrlState,
} from "../src/scripts/sports-lab/url-state";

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

  it("reproduces the flagship Week 14 Packers verdict and matches Python flagship + lightweight evaluateEwpaPoint", () => {
    const base = createDefaultState(smack.id);
    const presets = createPresets(smack.id);
    const recMap: Record<string, string> = {
      punt: "Punt",
      punt_delay: "Delay + Punt",
      field_goal: "Field goal",
      go_for_it: "Go for it",
    };

    const flagshipPairs = [
      ["actual_burn_to", presets.packers_actual, labData.flagship.actual_burn_to],
      ["without_to_burn", presets.packers_no_to, labData.flagship.without_to_burn],
      ["dome_counterfactual", presets.packers_dome, labData.flagship.dome_counterfactual],
    ] as const;

    for (const [label, patch, py] of flagshipPairs) {
      const state = { ...base, ...patch };
      const res = evaluateState(state, smack);
      expect(res.recommended, `${label} recommended`).toBe(recMap[py.ewpa.recommended]);
      expect(Math.abs(res.post.mean - py.p_make.mean) * 100, `${label} p_make`).toBeLessThan(0.25);
      expect(Math.abs(res.ewpaMean - py.ewpa.kick_vs_punt_pct), `${label} ewpa`).toBeLessThan(0.1);
      const pyBe = state.burnedTimeout
        ? py.ewpa.breakeven_burn_to_pct
        : py.ewpa.breakeven_keep_to_pct;
      expect(Math.abs(res.breakevenActive * 100 - pyBe), `${label} breakeven`).toBeLessThan(0.2);
      expect(Math.abs(res.domeEquiv - py.dome_equiv_distance), `${label} dome_equiv`).toBeLessThan(
        0.2
      );
    }

    const state = createDefaultState(smack.id);
    for (const d of [42, 43, 52, 59, 66]) {
      const s = { ...state, kickDistance: d };
      const full = evaluateState(s, smack);
      const fast = evaluateEwpaPoint(s, smack);
      expect(fast.ewpaMean).toBeCloseTo(full.ewpaMean, 10);
      expect(fast.ewpaP05).toBeCloseTo(full.ewpaP05, 10);
      expect(fast.ewpaP95).toBeCloseTo(full.ewpaP95, 10);
    }
  });

  it("matches Python predictions and verdicts across every 2026 SeasonExplorer play with zero fallback kickers", () => {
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
    const validPresetAngles = new Set([-1, 0, 50, 90]);

    for (const [key, patch] of Object.entries(presets)) {
      const merged = { ...base, ...patch };
      expect(validPresetAngles.has(merged.windAngleDeg), `preset ${key} windAngleDeg`).toBe(true);
      const kicker = kickers.find((k) => k.id === merged.kickerId) ?? leagueAvg;
      const res = evaluateState(merged, kicker);
      expect(Number.isFinite(res.ewpaMean), `preset ${key} ewpaMean`).toBe(true);
      expect(res.post.mean, `preset ${key} p_make`).toBeGreaterThan(0);
      expect(res.post.mean, `preset ${key} p_make`).toBeLessThan(1);
    }

    const recMap: Record<string, string> = {
      punt: "Punt",
      punt_delay: "Delay + Punt",
      field_goal: "Field goal",
      go_for_it: "Go for it",
    };

    for (const play of labData.season_2026_explorer) {
      const next = explorerPlayToState(play as ExplorerPlay, kickers, base);
      expect(next.kickerId, `${play.game_id} ${play.kicker} should not fall back`).not.toBe(
        "league_avg"
      );
      expect(next.yardline100).toBe(play.yardline_100);
      expect(next.timeoutsBefore).toBe(play.timeouts_before);
      expect(next.defteamTimeouts).toBe(play.defteam_timeouts);
      expect(next.elevationFt).toBe(play.elevation_ft);
      expect(next.hasPrecip).toBe(play.is_outdoor && play.has_precip);
      expect(next.spread).toBeGreaterThanOrEqual(-17);
      expect(next.spread).toBeLessThanOrEqual(17);

      const kicker = kickers.find((k) => k.id === next.kickerId);
      expect(kicker, `${play.kicker} present in interactive.kickers`).toBeDefined();
      const res = evaluateState(next, kicker!);
      const label = `${play.game_id} W${play.week} ${play.kicker} ${play.kick_distance}yd`;

      expect(Math.abs(res.post.mean * 100 - play.p_make_pct), `${label} p_make`).toBeLessThan(0.35);
      expect(Math.abs(res.domeEquiv - play.dome_equiv_yd), `${label} dome_equiv`).toBeLessThan(0.3);
      expect(Math.abs(res.ewpaMean - play.ewpa_vs_punt_pct), `${label} ewpa`).toBeLessThan(0.15);
      const beTol = res.wpMake - res.wpMiss >= 0.02 ? 0.6 : 1.0;
      expect(
        Math.abs(res.breakevenActive * 100 - play.breakeven_pct),
        `${label} breakeven`
      ).toBeLessThan(beTol);
      expect(res.recommended, `${label} verdict`).toBe(recMap[play.recommended]);
      if (Math.abs(play.ewpa_vs_punt_pct) >= 0.05) {
        expect(Math.sign(res.ewpaMean), `${label} EWPA sign`).toBe(
          Math.sign(play.ewpa_vs_punt_pct)
        );
      }
    }
  });

  it("preserves exact Python halftime boundary (gsr=1800, hsr=0 vs hsr=1800) and hasPrecip feature", () => {
    const halftimeWp = predictWp(3, 1800, 41, 0, 3, 0, 1, 10, 45, 0);
    const q3StartWp = predictWp(3, 1800, 41, 0, 3, 0, 1, 10, 45, 1800);
    expect(q3StartWp).toBeGreaterThan(halftimeWp);
    expect(timeoutOptionValue(3, 1800, 0, 3, 0)).toBe(0);
    expect(timeoutOptionValue(3, 1800, 0, 3, 1800)).toBeGreaterThan(0);

    const dry = predictKickPosterior(55, true, 45, 8, 45, 640, leagueAvg, false).mean;
    const wet = predictKickPosterior(55, true, 45, 8, 45, 640, leagueAvg, true).mean;
    expect(dry).toBeGreaterThan(wet);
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

  it("round-trips and clamps shareable Sports Lab URL query parameters cleanly", () => {
    const def = createDefaultState(smack.id);
    const presets = createPresets(smack.id);

    expect(serializeSportsUrlState(def, "packers_actual", def)).toBe("");
    expect(serializeSportsUrlState({ ...def, ...presets.mile_high }, "mile_high", def)).toBe(
      "?preset=mile_high"
    );

    const custom = {
      ...def,
      kickDistance: 54,
      yardline100: undefined,
      tempF: 18,
      windMph: 15,
      ydstogo: 4,
      timeoutsBefore: 1,
      burnedTimeout: false,
      kickerId: "league_avg",
    };
    const qs = serializeSportsUrlState(custom, null, def);
    const parsed = parseSportsUrlState(qs, def, presets, kickers);
    expect(parsed.activePreset).toBeNull();
    expect(parsed.state.kickDistance).toBe(54);
    expect(parsed.state.tempF).toBe(18);
    expect(parsed.state.windMph).toBe(15);
    expect(parsed.state.ydstogo).toBe(4);
    expect(parsed.state.timeoutsBefore).toBe(1);
    expect(parsed.state.burnedTimeout).toBe(false);
    expect(parsed.state.kickerId).toBe("league_avg");

    // Dragging Distance 59 -> 60 -> 59 clears explicit yardline100 to undefined,
    // which must still compare equal to defaultState (yardline100 = 41 = 59 - 18)
    const draggedBack = { ...def, kickDistance: 59, yardline100: undefined };
    expect(isDefaultSportsState(draggedBack, def)).toBe(true);
    expect(serializeSportsUrlState(draggedBack, null, def)).toBe("");

    // Late-game clock gsr accepts values down to 1s and clamps 0s -> 1s; timeouts allow 0
    const lateGame = parseSportsUrlState("?gsr=12&to=0", def, presets, kickers);
    expect(lateGame.state.gsr).toBe(12);
    expect(lateGame.state.timeoutsBefore).toBe(0);
    expect(parseSportsUrlState("?gsr=0", def, presets, kickers).state.gsr).toBe(1);

    // Zero-timeout explorer play (2026_12_BAL_HOU) preserves timeoutsBefore === 0
    const balHou = labData.season_2026_explorer.find((p) => p.game_id === "2026_12_BAL_HOU");
    expect(balHou, "expected 2026_12_BAL_HOU play in explorer data").toBeDefined();
    expect(explorerPlayToState(balHou as ExplorerPlay, kickers, def).timeoutsBefore).toBe(0);

    // Out-of-bounds and unknown values clamp safely
    const hostile = parseSportsUrlState(
      "?dist=999&temp=-50&wind=200&ytg=0&to=9&kicker=unknown_id&gsr=99999",
      def,
      presets,
      kickers
    );
    expect(hostile.state.kickDistance).toBe(66);
    expect(hostile.state.tempF).toBe(0);
    expect(hostile.state.windMph).toBe(28);
    expect(hostile.state.ydstogo).toBe(1);
    expect(hostile.state.timeoutsBefore).toBe(3);
    expect(hostile.state.gsr).toBe(3600);
    expect(hostile.state.kickerId).toBe(smack.id);
  });
});
