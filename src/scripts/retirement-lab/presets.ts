import type {
  FilingStatus,
  RetirementLabState,
  RetirementPreset,
  ReturnModelMode,
  StateCode,
  WithdrawalStrategyMode,
} from "./types";

export const VALID_ROTH_BRACKETS: readonly number[] = [0, 12, 22, 24, 32];
export const SS_MATRIX_AGES: readonly number[] = [62, 65, 67, 70];

export const RETIREMENT_PRESETS: readonly RetirementPreset[] = [
  {
    id: "minnesota_couple",
    label: "Minnesota Couple (60)",
    state: {
      stateCode: "MN",
      filingStatus: "mfj",
      retirementIncome: 110_000,
      taxSsAnnual: 40_000,
      targetBracketRatePct: 22,
      rothStartAge: 62,
      rothEndAge: 74,
      traditionalBalance: 1_100_000,
      taxableBalance: 350_000,
      rothBalance: 150_000,
      avoidIrmaaCliff: true,
      payTaxFromTaxable: true,
      primaryClaimAge: 70,
      partnerClaimAge: 67,
      primaryPiaMonthly: 3_200,
      partnerPiaMonthly: 2_200,
      healthMultiplier: 0.9,
      bridgeFundingMode: "treasury_ladder",
      currentAge: 58,
      targetRetirementAge: 62,
      annualSpend: 105_000,
      equityPct: 70,
      withdrawalStrategy: "guardrails",
      returnModel: "block_bootstrap",
      adoptRothAndSs: true,
    },
  },
  {
    id: "california_early",
    label: "California Solo (55)",
    state: {
      stateCode: "CA",
      filingStatus: "single",
      retirementIncome: 120_000,
      taxSsAnnual: 36_000,
      targetBracketRatePct: 24,
      rothStartAge: 58,
      rothEndAge: 72,
      traditionalBalance: 900_000,
      taxableBalance: 500_000,
      rothBalance: 200_000,
      avoidIrmaaCliff: true,
      payTaxFromTaxable: true,
      primaryClaimAge: 70,
      partnerClaimAge: 67,
      primaryPiaMonthly: 3_400,
      partnerPiaMonthly: 1_800,
      healthMultiplier: 0.85,
      bridgeFundingMode: "treasury_ladder",
      currentAge: 55,
      targetRetirementAge: 58,
      annualSpend: 92_000,
      equityPct: 75,
      withdrawalStrategy: "guardrails",
      returnModel: "block_bootstrap",
      adoptRothAndSs: true,
    },
  },
  {
    id: "texas_high_saver",
    label: "Texas Couple (62)",
    state: {
      stateCode: "TX",
      filingStatus: "mfj",
      retirementIncome: 150_000,
      taxSsAnnual: 52_000,
      targetBracketRatePct: 24,
      rothStartAge: 62,
      rothEndAge: 74,
      traditionalBalance: 1_600_000,
      taxableBalance: 400_000,
      rothBalance: 250_000,
      avoidIrmaaCliff: true,
      payTaxFromTaxable: true,
      primaryClaimAge: 70,
      partnerClaimAge: 62,
      primaryPiaMonthly: 3_600,
      partnerPiaMonthly: 2_400,
      healthMultiplier: 0.9,
      bridgeFundingMode: "treasury_ladder",
      currentAge: 60,
      targetRetirementAge: 62,
      annualSpend: 120_000,
      equityPct: 65,
      withdrawalStrategy: "guardrails",
      returnModel: "block_bootstrap",
      adoptRothAndSs: true,
    },
  },
  {
    id: "pennsylvania_exempt",
    label: "Pennsylvania Exempt (64)",
    state: {
      stateCode: "PA",
      filingStatus: "mfj",
      retirementIncome: 115_000,
      taxSsAnnual: 44_000,
      targetBracketRatePct: 22,
      rothStartAge: 64,
      rothEndAge: 74,
      traditionalBalance: 950_000,
      taxableBalance: 280_000,
      rothBalance: 170_000,
      avoidIrmaaCliff: true,
      payTaxFromTaxable: true,
      primaryClaimAge: 70,
      partnerClaimAge: 67,
      primaryPiaMonthly: 3_000,
      partnerPiaMonthly: 2_100,
      healthMultiplier: 1.0,
      bridgeFundingMode: "portfolio",
      currentAge: 62,
      targetRetirementAge: 64,
      annualSpend: 96_000,
      equityPct: 60,
      withdrawalStrategy: "guardrails",
      returnModel: "block_bootstrap",
      adoptRothAndSs: true,
    },
  },
];

export function getDefaultRetirementPreset(): RetirementPreset {
  const first = RETIREMENT_PRESETS[0];
  if (!first) throw new Error("Missing retirement presets");
  return first;
}

export function clonePresetState(preset: RetirementPreset): RetirementLabState {
  return { ...preset.state };
}

export function formatCurrency(value: number): string {
  const rounded = Math.round(value);
  if (rounded < 0) return `−$${Math.abs(rounded).toLocaleString("en-US")}`;
  return `$${rounded.toLocaleString("en-US")}`;
}

export function formatSignedCurrency(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+$${rounded.toLocaleString("en-US")}`;
  if (rounded < 0) return `−$${Math.abs(rounded).toLocaleString("en-US")}`;
  return "$0";
}

export function formatCompactCurrency(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${Math.round(abs / 1_000)}k`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`;
  return `${sign}$${Math.round(abs)}`;
}

export function formatSignedCompact(value: number): string {
  if (Math.abs(value) < 1) return "$0";
  return value > 0 ? `+${formatCompactCurrency(value)}` : formatCompactCurrency(value);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function readNum(params: URLSearchParams, key: string, lo: number, hi: number): number | null {
  const raw = params.get(key);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? clamp(n, lo, hi) : null;
}

export function isRetirementStateEqual(a: RetirementLabState, b: RetirementLabState): boolean {
  return (
    a.stateCode === b.stateCode &&
    a.filingStatus === b.filingStatus &&
    a.retirementIncome === b.retirementIncome &&
    a.taxSsAnnual === b.taxSsAnnual &&
    a.targetBracketRatePct === b.targetBracketRatePct &&
    a.rothStartAge === b.rothStartAge &&
    a.rothEndAge === b.rothEndAge &&
    a.traditionalBalance === b.traditionalBalance &&
    a.taxableBalance === b.taxableBalance &&
    a.rothBalance === b.rothBalance &&
    a.avoidIrmaaCliff === b.avoidIrmaaCliff &&
    a.payTaxFromTaxable === b.payTaxFromTaxable &&
    a.primaryClaimAge === b.primaryClaimAge &&
    a.partnerClaimAge === b.partnerClaimAge &&
    a.primaryPiaMonthly === b.primaryPiaMonthly &&
    a.partnerPiaMonthly === b.partnerPiaMonthly &&
    Math.abs(a.healthMultiplier - b.healthMultiplier) < 1e-4 &&
    a.bridgeFundingMode === b.bridgeFundingMode &&
    a.currentAge === b.currentAge &&
    a.targetRetirementAge === b.targetRetirementAge &&
    a.annualSpend === b.annualSpend &&
    a.equityPct === b.equityPct &&
    a.withdrawalStrategy === b.withdrawalStrategy &&
    a.returnModel === b.returnModel &&
    a.adoptRothAndSs === b.adoptRothAndSs
  );
}

function applyNumericQueryOverrides(params: URLSearchParams, state: RetirementLabState): boolean {
  let changed = false;
  const apply = (key: string, lo: number, hi: number, assign: (v: number) => void): void => {
    const val = readNum(params, key, lo, hi);
    if (val === null) return;
    assign(val);
    changed = true;
  };
  apply("inc", 40_000, 300_000, (v) => {
    state.retirementIncome = Math.round(v / 5_000) * 5_000;
  });
  apply("tss", 0, 80_000, (v) => {
    state.taxSsAnnual = Math.round(v / 2_000) * 2_000;
  });
  apply("br", 0, 32, (v) => {
    if (VALID_ROTH_BRACKETS.includes(v)) state.targetBracketRatePct = v;
  });
  apply("p1", 62, 70, (v) => {
    state.primaryClaimAge = Math.round(v);
  });
  apply("p2", 62, 70, (v) => {
    state.partnerClaimAge = Math.round(v);
  });
  apply("ret", 50, 72, (v) => {
    state.targetRetirementAge = Math.round(v);
    if (state.currentAge >= state.targetRetirementAge) {
      state.currentAge = Math.max(40, state.targetRetirementAge - 2);
    }
  });
  apply("spend", 40_000, 220_000, (v) => {
    state.annualSpend = Math.round(v / 5_000) * 5_000;
  });
  apply("eq", 30, 100, (v) => {
    state.equityPct = Math.round(v / 5) * 5;
  });
  return changed;
}

function applyEnumQueryOverrides(
  params: URLSearchParams,
  state: RetirementLabState,
  validStateCodes: ReadonlySet<string>
): boolean {
  let changed = false;
  const st = params.get("state")?.toUpperCase();
  if (st && validStateCodes.has(st)) {
    state.stateCode = st as StateCode;
    changed = true;
  }
  const filing = params.get("filing");
  if (filing === "single" || filing === "mfj") {
    state.filingStatus = filing as FilingStatus;
    changed = true;
  }
  const irmaa = params.get("irmaa");
  if (irmaa === "0" || irmaa === "1") {
    state.avoidIrmaaCliff = irmaa === "1";
    changed = true;
  }
  const ws = params.get("ws");
  if (ws === "guardrails" || ws === "fixed_real") {
    state.withdrawalStrategy = ws as WithdrawalStrategyMode;
    changed = true;
  }
  const rm = params.get("rm");
  if (rm === "block_bootstrap" || rm === "parametric") {
    state.returnModel = rm as ReturnModelMode;
    changed = true;
  }
  return changed;
}

export function parseRetirementUrlState(
  search: string,
  validStateCodes: ReadonlySet<string>
): { state: RetirementLabState; activePresetId: string | null } {
  const params = new URLSearchParams(search);
  const presetId = params.get("preset");
  const basePreset =
    RETIREMENT_PRESETS.find((p) => p.id === presetId) ?? getDefaultRetirementPreset();
  const state = clonePresetState(basePreset);

  const numChanged = applyNumericQueryOverrides(params, state);
  const enumChanged = applyEnumQueryOverrides(params, state, validStateCodes);
  const customized = numChanged || enumChanged;

  const activePresetId = !customized
    ? basePreset.id
    : (RETIREMENT_PRESETS.find((p) => isRetirementStateEqual(state, p.state))?.id ?? null);
  return { state, activePresetId };
}

export function serializeRetirementUrlState(
  state: RetirementLabState,
  activePresetId: string | null
): string {
  const def = getDefaultRetirementPreset();
  if (isRetirementStateEqual(state, def.state)) return "";
  if (activePresetId && activePresetId !== def.id) {
    return `?preset=${encodeURIComponent(activePresetId)}`;
  }

  const qs = new URLSearchParams();
  const base = def.state;
  if (state.stateCode !== base.stateCode) qs.set("state", state.stateCode);
  if (state.filingStatus !== base.filingStatus) qs.set("filing", state.filingStatus);
  if (state.retirementIncome !== base.retirementIncome)
    qs.set("inc", String(state.retirementIncome));
  if (state.taxSsAnnual !== base.taxSsAnnual) qs.set("tss", String(state.taxSsAnnual));
  if (state.targetBracketRatePct !== base.targetBracketRatePct)
    qs.set("br", String(state.targetBracketRatePct));
  if (state.avoidIrmaaCliff !== base.avoidIrmaaCliff)
    qs.set("irmaa", state.avoidIrmaaCliff ? "1" : "0");
  if (state.primaryClaimAge !== base.primaryClaimAge) qs.set("p1", String(state.primaryClaimAge));
  if (state.partnerClaimAge !== base.partnerClaimAge) qs.set("p2", String(state.partnerClaimAge));
  if (state.targetRetirementAge !== base.targetRetirementAge)
    qs.set("ret", String(state.targetRetirementAge));
  if (state.annualSpend !== base.annualSpend) qs.set("spend", String(state.annualSpend));
  if (state.equityPct !== base.equityPct) qs.set("eq", String(state.equityPct));
  if (state.withdrawalStrategy !== base.withdrawalStrategy) qs.set("ws", state.withdrawalStrategy);
  if (state.returnModel !== base.returnModel) qs.set("rm", state.returnModel);
  const out = qs.toString();
  return out ? `?${out}` : "";
}
