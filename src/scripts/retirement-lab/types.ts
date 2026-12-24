import type {
  FilingStatus,
  MonteCarloResult,
  ReturnModelMode,
  RothConversionLabResult,
  SocialSecurityLabResult,
  StateCode,
  StateTaxSummary,
  WithdrawalStrategyMode,
} from "@apadgett/decision-engine/planning";

export type {
  FilingStatus,
  MonteCarloResult,
  ReturnModelMode,
  RothConversionLabResult,
  SocialSecurityLabResult,
  StateCode,
  StateTaxSummary,
  WithdrawalStrategyMode,
};

export interface RetirementLabState {
  // Panel 1: 50-State 2026 Tax Comparator
  stateCode: StateCode;
  filingStatus: FilingStatus;
  retirementIncome: number;
  taxSsAnnual: number;

  // Panel 2: Roth Conversion Ladder & IRMAA Cliffs
  targetBracketRatePct: number;
  rothStartAge: number;
  rothEndAge: number;
  traditionalBalance: number;
  taxableBalance: number;
  rothBalance: number;
  avoidIrmaaCliff: boolean;
  payTaxFromTaxable: boolean;

  // Panel 3: 4x4 Couples Social Security Matrix
  primaryClaimAge: number;
  partnerClaimAge: number;
  primaryPiaMonthly: number;
  partnerPiaMonthly: number;
  healthMultiplier: number;
  bridgeFundingMode: "treasury_ladder" | "portfolio";

  // Panel 4: 1928-2025 Block-Bootstrap Monte Carlo
  currentAge: number;
  targetRetirementAge: number;
  annualSpend: number;
  equityPct: number;
  withdrawalStrategy: WithdrawalStrategyMode;
  returnModel: ReturnModelMode;
  adoptRothAndSs: boolean;
}

export interface RetirementPreset {
  readonly id: string;
  readonly label: string;
  readonly state: RetirementLabState;
}

export interface StateTaxComparisonRow {
  readonly code: StateCode;
  readonly name: string;
  readonly regime: StateTaxSummary["regime"];
  readonly topMarginalRate: number;
  readonly federalTax: number;
  readonly stateTax: number;
  readonly totalTax: number;
  readonly effectiveRatePct: number;
  readonly rank: number;
  readonly retirementIncomeNote: string;
  readonly taxesSocialSecurityNote: string;
}

export interface StateTaxSweepResult {
  readonly rows: readonly StateTaxComparisonRow[];
  readonly selected: StateTaxComparisonRow;
  readonly highest: StateTaxComparisonRow;
  readonly lowest: StateTaxComparisonRow;
  readonly federalTaxBaseline: number;
}

export interface RetirementLabComputation {
  readonly stateTax: StateTaxSweepResult;
  readonly roth: RothConversionLabResult;
  readonly ss: SocialSecurityLabResult;
  readonly mc: MonteCarloResult;
  readonly solveMs: number;
}
