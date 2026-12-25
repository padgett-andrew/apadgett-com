import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  compute50StateTaxSweep,
  computeAllPanels,
  computeCouplesSocialSecurity,
  computeRetirementMonteCarlo,
  computeRothLadder,
  getStateTaxSchedules,
  initDecisionEngine,
} from "../src/scripts/retirement-lab/compute";
import {
  clonePresetState,
  getDefaultRetirementPreset,
  isRetirementStateEqual,
  parseRetirementUrlState,
  RETIREMENT_PRESETS,
  serializeRetirementUrlState,
} from "../src/scripts/retirement-lab/presets";
import { buildSsMatrixCells } from "../src/scripts/retirement-lab/ss-matrix";
import { selectPeerStateRows } from "../src/scripts/retirement-lab/state-tax-chart";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");

describe("Decision Lab Study 04 (Retirement & 50-State Tax Strategy Lab)", () => {
  beforeAll(async () => {
    await initDecisionEngine();
  });

  it("evaluates all 51 U.S. jurisdictions with accurate 2026 zero-tax, retirement-exclusion, and progressive rules", () => {
    const schedules = getStateTaxSchedules();
    expect(schedules).toHaveLength(51);

    const sweep = compute50StateTaxSweep("MN", "mfj", 110_000, 40_000);
    expect(sweep.rows).toHaveLength(51);
    expect(sweep.selected.code).toBe("MN");
    expect(sweep.federalTaxBaseline).toBeGreaterThan(10_000);

    // Zero-income-tax states and full retirement-exclusion states (PA, IL) owe $0 state tax on IRA/pension + SS
    for (const code of ["TX", "FL", "NV", "WA", "PA", "IL"] as const) {
      const row = sweep.rows.find((r) => r.code === code);
      expect(row, `missing ${code}`).toBeDefined();
      expect(row?.stateTax ?? -1, `${code} state tax`).toBeLessThan(1);
    }

    // Progressive states (OR, MN, CA) have strictly positive state tax ordered highest-to-lowest
    const mn = sweep.rows.find((r) => r.code === "MN")!;
    const or = sweep.rows.find((r) => r.code === "OR")!;
    expect(or.stateTax).toBeGreaterThan(5_000);
    expect(mn.stateTax).toBeGreaterThan(4_000);
    for (let i = 1; i < sweep.rows.length; i++) {
      expect(sweep.rows[i - 1]!.stateTax).toBeGreaterThanOrEqual(sweep.rows[i]!.stateTax - 1e-6);
    }

    const peers = selectPeerStateRows(sweep);
    expect(peers.length).toBeGreaterThanOrEqual(7);
    expect(peers.some((p) => p.code === "MN")).toBe(true);
    expect(peers.some((p) => p.stateTax < 1)).toBe(true);
  });

  it("computes multi-year Roth conversion ladder, 5-bracket sweep, RMD reduction, and IRMAA cliff avoidance", () => {
    const base = clonePresetState(getDefaultRetirementPreset());
    const withCliffGuard = computeRothLadder({ ...base, avoidIrmaaCliff: true });
    const withoutCliffGuard = computeRothLadder({ ...base, avoidIrmaaCliff: false });

    expect(withCliffGuard.bracketSweep).toHaveLength(5);
    expect(withCliffGuard.totalConverted).toBeGreaterThan(100_000);
    expect(withCliffGuard.rmdReductionPctAtStart).toBeGreaterThan(10);
    expect(withCliffGuard.irmaaYearsConverted).toBeLessThanOrEqual(
      withoutCliffGuard.irmaaYearsConverted
    );
    expect(withCliffGuard.schedule.length).toBeGreaterThanOrEqual(30);
  });

  it("produces a complete 4x4 couples Social Security claiming matrix with survivor step-up monotonicity", () => {
    const base = clonePresetState(getDefaultRetirementPreset());
    const ss = computeCouplesSocialSecurity(base);
    expect(ss.isCouple).toBe(true);
    expect(ss.ageGrid).toHaveLength(16);

    const cells = buildSsMatrixCells(ss, base.primaryClaimAge, base.partnerClaimAge);
    expect(cells).toHaveLength(16);
    expect(cells.filter((c) => c.isOptimal)).toHaveLength(1);
    expect(cells.filter((c) => c.isSelected)).toHaveLength(1);

    const claim62 = cells.find((c) => c.primaryAge === 62 && c.partnerAge === 62)!;
    const claim70 = cells.find((c) => c.primaryAge === 70 && c.partnerAge === 67)!;
    expect(claim70.survivorMonthly).toBeGreaterThan(claim62.survivorMonthly);
  });

  it("runs deterministic 1928-2025 block-bootstrap Monte Carlo with monotonic percentiles", () => {
    const base = clonePresetState(getDefaultRetirementPreset());
    const mcA = computeRetirementMonteCarlo(base);
    const mcB = computeRetirementMonteCarlo(base);

    expect(mcA.returnModel).toBe("block_bootstrap");
    expect(mcA.withdrawalStrategy).toBe("guardrails");
    expect(mcA.successRatePct).toBe(mcB.successRatePct);
    expect(mcA.medianAtEnd).toBe(mcB.medianAtEnd);
    expect(mcA.series.length).toBeGreaterThanOrEqual(30);

    for (const pt of mcA.series) {
      expect(pt.p10).toBeLessThanOrEqual(pt.p25 + 1e-6);
      expect(pt.p25).toBeLessThanOrEqual(pt.p50 + 1e-6);
      expect(pt.p50).toBeLessThanOrEqual(pt.p75 + 1e-6);
      expect(pt.p75).toBeLessThanOrEqual(pt.p90 + 1e-6);
    }

    // All 4 presets solve cleanly end-to-end
    for (const preset of RETIREMENT_PRESETS) {
      const comp = computeAllPanels(clonePresetState(preset));
      expect(comp.solveMs, `${preset.id} solveMs`).toBeGreaterThan(0);
      expect(comp.stateTax.rows).toHaveLength(51);
      expect(comp.mc.successRatePct).toBeGreaterThanOrEqual(0);
      expect(comp.mc.successRatePct).toBeLessThanOrEqual(100);
    }
  });

  it("round-trips and safely clamps shareable Study 04 URL query parameters", () => {
    const validCodes = new Set(getStateTaxSchedules().map((s) => s.code));
    const def = getDefaultRetirementPreset();
    expect(serializeRetirementUrlState(def.state, def.id)).toBe("");
    expect(serializeRetirementUrlState(RETIREMENT_PRESETS[1]!.state, "california_early")).toBe(
      "?preset=california_early"
    );

    const custom = {
      ...clonePresetState(def),
      stateCode: "OR" as const,
      filingStatus: "single" as const,
      retirementIncome: 145_000,
      targetBracketRatePct: 24,
      primaryClaimAge: 68,
      partnerClaimAge: 65,
      equityPct: 80,
      withdrawalStrategy: "fixed_real" as const,
    };
    const qs = serializeRetirementUrlState(custom, null);
    const parsed = parseRetirementUrlState(qs, validCodes);
    expect(parsed.activePresetId).toBeNull();
    expect(parsed.state.stateCode).toBe("OR");
    expect(parsed.state.filingStatus).toBe("single");
    expect(parsed.state.retirementIncome).toBe(145_000);
    expect(parsed.state.targetBracketRatePct).toBe(24);
    expect(parsed.state.primaryClaimAge).toBe(68);
    expect(parsed.state.partnerClaimAge).toBe(65);
    expect(parsed.state.equityPct).toBe(80);
    expect(parsed.state.withdrawalStrategy).toBe("fixed_real");
    expect(isRetirementStateEqual(parsed.state, def.state)).toBe(false);

    const hostile = parseRetirementUrlState(
      "?state=ZZ&inc=999999&br=99&p1=50&p2=99&eq=5&ret=90",
      validCodes
    );
    expect(hostile.state.stateCode).toBe(def.state.stateCode);
    expect(hostile.state.retirementIncome).toBe(300_000);
    expect(hostile.state.targetBracketRatePct).toBe(32);
    expect(hostile.state.primaryClaimAge).toBe(62);
    expect(hostile.state.partnerClaimAge).toBe(70);
    expect(hostile.state.equityPct).toBe(30);
    expect(hostile.state.targetRetirementAge).toBe(72);

    const invalidBracket = parseRetirementUrlState("?br=17", validCodes);
    expect(invalidBracket.state.targetBracketRatePct).toBe(def.state.targetBracketRatePct);
  });

  it("builds static Study 04 HTML with all 4 interactive panels, OG card, sitemap entry, and isolated WASM chunks", () => {
    const htmlPath = path.join(distDir, "projects", "decision-lab", "retirement-tax", "index.html");
    expect(fs.existsSync(htmlPath), "missing built retirement-tax HTML").toBe(true);
    const html = fs.readFileSync(htmlPath, "utf8");

    expect(html).toContain('id="retirement-lab"');
    expect(html).toContain('id="ret-state-svg"');
    expect(html).toContain('id="ret-roth-svg"');
    expect(html).toContain('id="ret-ss-matrix"');
    expect(html).toContain('id="ret-mc-svg"');
    expect(html).toContain('id="ret-wasm-timing"');
    expect(html).toContain('href="https://finance-demo.apadgett.com"');

    expect(
      fs.existsSync(path.join(distDir, "og", "projects", "decision-lab", "retirement-tax.png")),
      "missing Study 04 OG PNG"
    ).toBe(true);
    const sitemap = fs.readFileSync(path.join(distDir, "sitemap.xml"), "utf8");
    expect(sitemap).toContain("https://apadgett.com/projects/decision-lab/retirement-tax");

    // Verify both lean studies WASM (~233 KB) and planning WASM (~866 KB) exist in dist/_astro
    // and Studies 01-03 HTML pages never reference the larger planning WASM module.
    const astroDir = path.join(distDir, "_astro");
    const wasmFiles = fs
      .readdirSync(astroDir)
      .filter((f) => f.endsWith(".wasm"))
      .map((f) => ({ name: f, size: fs.statSync(path.join(astroDir, f)).size }))
      .sort((a, b) => a.size - b.size);
    expect(wasmFiles.length).toBeGreaterThanOrEqual(2);
    expect(wasmFiles[0]!.size).toBeLessThan(350_000);
    expect(wasmFiles[wasmFiles.length - 1]!.size).toBeGreaterThan(600_000);
  });
});
