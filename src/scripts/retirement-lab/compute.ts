/**
 * Pure `@apadgett/decision-engine/planning` Rust/WASM computation orchestration for Study 04:
 * 1) All 51 U.S. jurisdictions 2026 retirement tax comparison
 * 2) Multi-year Roth conversion ladder + Medicare IRMAA 2-year lookback
 * 3) 4x4 Couples Social Security claiming matrix & survivor floor
 * 4) 1928-2025 Circular Block-Bootstrap Monte Carlo + Guyton-Klinger guardrails
 */

import {
  evaluateRothConversionLab,
  evaluateSocialSecurityLab,
  initDecisionEngine,
  listStateTaxSchedules,
  type MonteCarloInput,
  runMonteCarloRetirement,
  type StateCode,
  type StateTaxSummary,
  ssBenefitFactor,
} from "@apadgett/decision-engine/planning";
import type {
  FilingStatus,
  RetirementLabComputation,
  RetirementLabState,
  RothConversionLabResult,
  SocialSecurityLabResult,
  StateTaxComparisonRow,
  StateTaxSweepResult,
} from "./types";

export { initDecisionEngine };

const MONTE_CARLO_SEED = 20260401;
const MONTE_CARLO_PATHS = 500;
const BASE_YEAR = 2026;

let cachedSchedules: readonly StateTaxSummary[] | null = null;

export function getStateTaxSchedules(): readonly StateTaxSummary[] {
  if (!cachedSchedules) {
    cachedSchedules = listStateTaxSchedules();
  }
  return cachedSchedules;
}

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function evalSingleYearTotalTax(
  stateCode: StateCode,
  filingStatus: FilingStatus,
  retirementIncome: number,
  ssAnnual: number
): number {
  const res = evaluateRothConversionLab({
    currentAge: 65,
    retirementAge: 65,
    planningAge: 65,
    startAge: 65,
    endAge: 65,
    partnerAge: filingStatus === "mfj" ? 65 : null,
    balances: { traditional: 0, taxable: 0, roth: 0 },
    annualRetirementSpend: 0,
    annualPensionIncome: retirementIncome,
    primarySsAnnual: ssAnnual,
    primarySsStartAge: 65,
    targetBracketRatePct: 0,
    avoidIrmaaCliff: false,
    payTaxFromTaxable: false,
    taxConfig: {
      regimeMode: "progressive",
      filingStatus,
      stateCode,
      includeIrmaa: false,
      includeNiit: true,
      includeRmd: false,
    },
  });
  return res.baselineSchedule[0]?.totalTax ?? 0;
}

export function compute50StateTaxSweep(
  selectedCode: StateCode,
  filingStatus: FilingStatus,
  retirementIncome: number,
  ssAnnual: number
): StateTaxSweepResult {
  const schedules = getStateTaxSchedules();
  const gross = Math.max(1, retirementIncome + ssAnnual);
  // TX has 0% state income tax on ordinary, retirement, LTCG, and Social Security income,
  // isolating the exact 2026 Federal + SS-torpedo + NIIT tax baseline.
  const federalTaxBaseline = evalSingleYearTotalTax("TX", filingStatus, retirementIncome, ssAnnual);

  const rawRows = schedules.map((s) => {
    const totalTax =
      s.code === "TX"
        ? federalTaxBaseline
        : evalSingleYearTotalTax(s.code, filingStatus, retirementIncome, ssAnnual);
    const stateTax = Math.max(0, totalTax - federalTaxBaseline);
    return {
      code: s.code,
      name: s.name,
      regime: s.regime,
      topMarginalRate: s.topMarginalRate,
      federalTax: federalTaxBaseline,
      stateTax,
      totalTax,
      effectiveRatePct: (totalTax / gross) * 100,
      retirementIncomeNote: s.retirementIncomeNote,
      taxesSocialSecurityNote: s.taxesSocialSecurityNote,
    };
  });

  rawRows.sort((a, b) => b.stateTax - a.stateTax || a.name.localeCompare(b.name));

  const rows: StateTaxComparisonRow[] = rawRows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));

  const selected = rows.find((r) => r.code === selectedCode) ?? rows[0]!;
  const highest = rows[0]!;
  const lowest = rows[rows.length - 1]!;
  return { rows, selected, highest, lowest, federalTaxBaseline };
}

export function computeRothLadder(state: RetirementLabState): RothConversionLabResult {
  const isCouple = state.filingStatus === "mfj";
  const primarySsAnnual = Math.round(
    state.primaryPiaMonthly * 12 * ssBenefitFactor(state.primaryClaimAge)
  );
  const partnerSsAnnual = isCouple
    ? Math.round(state.partnerPiaMonthly * 12 * ssBenefitFactor(state.partnerClaimAge))
    : 0;
  const startAge = Math.min(state.rothStartAge, state.rothEndAge);
  const endAge = Math.max(state.rothStartAge, state.rothEndAge);
  const simStartAge = Math.min(state.currentAge, state.targetRetirementAge, startAge);
  const birthYear = BASE_YEAR - simStartAge;

  return evaluateRothConversionLab({
    currentAge: simStartAge,
    retirementAge: Math.max(simStartAge, state.targetRetirementAge),
    planningAge: 95,
    startAge,
    endAge,
    partnerAge: isCouple ? Math.max(40, simStartAge - 2) : null,
    balances: {
      traditional: state.traditionalBalance,
      taxable: state.taxableBalance,
      roth: state.rothBalance,
    },
    annualRetirementSpend: state.annualSpend,
    preRetirementIncome: Math.round(state.annualSpend * 1.65),
    primarySsAnnual,
    primarySsStartAge: state.primaryClaimAge,
    partnerSsAnnual,
    partnerSsStartAge: state.partnerClaimAge,
    targetBracketRatePct: state.targetBracketRatePct,
    avoidIrmaaCliff: state.avoidIrmaaCliff,
    payTaxFromTaxable: state.payTaxFromTaxable,
    expectedRealReturnPct: 5.0,
    taxConfig: {
      regimeMode: "progressive",
      filingStatus: state.filingStatus,
      stateCode: state.stateCode,
      embeddedGainShare: 0.4,
      includeIrmaa: true,
      includeNiit: true,
      includeRmd: true,
      primaryBirthYear: birthYear,
      partnerBirthYear: isCouple ? birthYear + 2 : null,
    },
  });
}

export function computeCouplesSocialSecurity(state: RetirementLabState): SocialSecurityLabResult {
  const primaryAge = Math.min(state.currentAge, 62);
  return evaluateSocialSecurityLab({
    currentAge: primaryAge,
    targetRetirementAge: Math.max(primaryAge, Math.min(state.targetRetirementAge, 67)),
    primaryClaimAge: state.primaryClaimAge,
    primaryPiaMonthly: state.primaryPiaMonthly,
    primarySex: "male",
    primaryHealthMultiplier: state.healthMultiplier,
    partner: {
      currentAge: Math.max(40, primaryAge - 2),
      claimAge: state.partnerClaimAge,
      piaMonthly: state.partnerPiaMonthly,
      sex: "female",
      healthMultiplier: state.healthMultiplier,
    },
    filingStatus: "mfj",
    otherTaxableIncome: Math.round(state.annualSpend * 0.55),
    realRate: 0.02,
    portfolioRealReturn: 0.05,
    bridgeFundingMode: state.bridgeFundingMode,
    taxConfig: {
      regimeMode: "progressive",
      filingStatus: "mfj",
      stateCode: state.stateCode,
      includeIrmaa: true,
      includeNiit: true,
      includeRmd: true,
    },
  });
}

export function computeRetirementMonteCarlo(state: RetirementLabState) {
  const isCouple = state.filingStatus === "mfj";
  const eq = Math.max(0.3, Math.min(1, state.equityPct / 100));
  const cash = eq >= 0.95 ? 1 - eq : 0.05;
  const bond = Math.max(0, 1 - eq - cash);
  const totalAssets = state.traditionalBalance + state.taxableBalance + state.rothBalance;
  const birthYear = BASE_YEAR - state.currentAge;
  const startAge = Math.min(state.rothStartAge, state.rothEndAge);
  const endAge = Math.max(state.rothStartAge, state.rothEndAge);

  const input: MonteCarloInput = {
    currentAge: state.currentAge,
    targetRetirementAge: Math.max(state.currentAge + 1, state.targetRetirementAge),
    lifeExpectancyAge: 95,
    currentInvestedAssets: totalAssets,
    retirementPreTaxAssets: state.traditionalBalance,
    taxableInvestedAssets: state.taxableBalance,
    retirementRothAssets: state.rothBalance,
    monthlySavingsContribution: 3_000,
    annualRetirementSpend: state.annualSpend,
    expectedRealReturnPct: Number((2.4 + eq * 4.2).toFixed(2)),
    returnVolatilityPct: Number((5.5 + eq * 10.5).toFixed(2)),
    safeWithdrawalRatePct: 4.0,
    socialSecurityMonthlyEst: state.primaryPiaMonthly,
    socialSecurityStartAge: state.primaryClaimAge,
    partnerAge: isCouple ? Math.max(38, state.currentAge - 2) : null,
    partnerSocialSecurityMonthlyEst: isCouple ? state.partnerPiaMonthly : null,
    partnerSocialSecurityStartAge: isCouple ? state.partnerClaimAge : null,
    returnModel: state.returnModel,
    blockSizeYears: 3,
    withdrawalStrategy: state.withdrawalStrategy,
    simulations: MONTE_CARLO_PATHS,
    seed: MONTE_CARLO_SEED,
    currentYear: BASE_YEAR,
    skipSensitivity: true,
    portfolioWeights: {
      equityWeight: eq,
      bondWeight: bond,
      cashWeight: cash,
    },
    taxConfig: {
      regimeMode: "progressive",
      filingStatus: state.filingStatus,
      stateCode: state.stateCode,
      embeddedGainShare: 0.4,
      includeIrmaa: true,
      includeNiit: true,
      includeRmd: true,
      primaryBirthYear: birthYear,
      partnerBirthYear: isCouple ? birthYear + 2 : null,
    },
    adoptedStrategies: state.adoptRothAndSs
      ? {
          socialSecurity: {
            enabled: true,
            primaryClaimAge: state.primaryClaimAge,
            primaryPiaMonthly: state.primaryPiaMonthly,
            partnerClaimAge: isCouple ? state.partnerClaimAge : null,
            partnerPiaMonthly: isCouple ? state.partnerPiaMonthly : 0,
          },
          rothConversion:
            state.targetBracketRatePct > 0
              ? {
                  enabled: true,
                  startAge,
                  endAge,
                  targetBracketRatePct: state.targetBracketRatePct,
                  avoidIrmaaCliff: state.avoidIrmaaCliff,
                  payTaxFromTaxable: state.payTaxFromTaxable,
                }
              : null,
        }
      : null,
  };

  return runMonteCarloRetirement(input);
}

export function computeAllPanels(state: RetirementLabState): RetirementLabComputation {
  const t0 = nowMs();
  const stateTax = compute50StateTaxSweep(
    state.stateCode,
    state.filingStatus,
    state.retirementIncome,
    state.taxSsAnnual
  );
  const roth = computeRothLadder(state);
  const ss = computeCouplesSocialSecurity(state);
  const mc = computeRetirementMonteCarlo(state);
  const solveMs = Math.max(0.1, nowMs() - t0);
  return { stateTax, roth, ss, mc, solveMs };
}
