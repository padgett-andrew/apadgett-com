export type Sex = "male" | "female" | "unisex";

export type MortalityBasis = "general_pop" | "annuitant";

export type ColaMode = "real_cpi" | "nominal" | "fixed_3pct";

export type AccountType = "traditional_ira" | "taxable" | "roth_ira";

export type StrategyId =
  | "equities_100"
  | "self_insure_60_40"
  | "pre_ss_bridge"
  | "tips_ladder"
  | "optimal_partial_spia"
  | "full_spia";

export interface MortalityAnchors {
  readonly source_label: string;
  readonly terminal_age: number;
  readonly anchor_ages: readonly number[];
  readonly male_qx: readonly number[];
  readonly female_qx: readonly number[];
  readonly annuitant_male_qx: readonly number[];
  readonly annuitant_female_qx: readonly number[];
}

export interface SpiaParams {
  purchaseAge: number;
  sex: Sex;
  wealth: number;
  targetAnnualSpending: number;
  ssAnnualReal: number;
  ssStartAge: number;
  realRate: number;
  inflationRate: number;
  insurerLoad: number;
  colaMode: ColaMode;
  periodCertainYears: number;
  healthMultiplier: number;
  riskAversion: number;
  bequestStrength: number;
  ltcShockProb: number;
  ltcShockCost: number;
  planningAge: number;
  accountType: AccountType;
  marginalTaxRate: number;
  embeddedGainShare: number;
}

export interface TaxProfile {
  readonly accountType: AccountType;
  readonly marginalTaxRate: number;
  readonly ltcgRate: number;
  readonly embeddedGainShare: number;
  readonly liquidEquityWeight: number;
  readonly liquidCeRealReturn: number;
  readonly reserveRealReturn: number;
  readonly withdrawalNetFactor: number;
  readonly bequestNetFactor: number;
  readonly upfrontTaxRate: number;
  readonly exclusionRatio: number;
  readonly basisRecoveryYears: number;
  readonly spiaPayoutNetFactors: readonly number[];
  readonly afterTaxMwrBuyer: number;
  readonly taxSummaryNote: string;
}

export interface SurvivalCurve {
  readonly purchaseAge: number;
  readonly sex: Sex;
  readonly basis: MortalityBasis;
  readonly healthMultiplier: number;
  readonly ages: readonly number[];
  readonly qx: readonly number[];
  readonly survival: readonly number[];
  readonly midYearSurvival: readonly number[];
  readonly deathProbs: readonly number[];
  readonly lifeExpectancy: number;
  readonly probSurvive85: number;
  readonly probSurvive90: number;
  readonly probSurvive95: number;
}

export interface SpiaPricing {
  readonly fairPayoutRateGeneralPop: number;
  readonly fairPayoutRateAnnuitant: number;
  readonly marketPayoutRate: number;
  readonly annualInitialIncomePer100k: number;
  readonly tipsLadderPayoutRate: number;
  readonly mortalityCreditRateBoost: number;
  readonly mortalityCreditAnnualDollars: number;
  readonly mwrActuariallyFair: number;
  readonly mwrAnnuitant: number;
  readonly mwrGeneralPop: number;
  readonly mwrBuyer: number;
  readonly loadWedge: number;
  readonly adverseSelectionWedge: number;
  readonly healthSelectionEdge: number;
  readonly breakevenRealAge: number;
  readonly breakevenPvAge: number;
  readonly probBeatBreakevenPv: number;
  readonly lifeExpectancyBuyer: number;
  readonly lifeExpectancyGeneralPop: number;
  readonly lifeExpectancyAnnuitant: number;
  readonly probSurvive85: number;
  readonly probSurvive90: number;
  readonly probSurvive95: number;
  readonly afterTaxMwrBuyer: number;
  readonly afterTaxMwrGeneralPop: number;
  readonly afterTaxBreakevenPvAge: number | null;
  readonly exclusionRatio: number;
  readonly basisRecoveryYears: number;
  readonly upfrontTaxRate: number;
  readonly ltcgRate: number;
  readonly taxSummaryNote: string;
}

export interface EarlyRetirementBridge {
  readonly purchaseAge: number;
  readonly ssStartAge: number;
  readonly bridgeYears: number;
  readonly bridgeAnnualReal: number;
  readonly tipsBridgeCost: number;
  readonly tipsBridgePayoutRate: number;
  readonly periodCertainSpiaCost: number;
  readonly periodCertainPayoutRate: number;
  readonly periodCertainCostDiff: number;
  readonly periodCertainMortalityCreditBps: number;
  readonly tempLifeGrossPayoutRate: number;
  readonly tempLifeNetPayoutRate: number;
  readonly tempLifeMortalityCreditBps: number;
  readonly tempLifeCumMortalityProb: number;
  readonly remainingInvestableWealth: number;
  readonly bridgeShareOfWealth: number;
}

export interface OptimalResult {
  readonly optimalAnnuityShare: number;
  readonly optimalReserveShare: number;
  readonly optimalDrawdownShare: number;
  readonly baseReserveShare: number;
  readonly liquidEquityWeight: number;
  readonly liquidCeRealReturn: number;
  readonly upfrontTaxCostDollars: number;
  readonly initialAfterTaxSpiaIncome: number;
  readonly initialAfterTaxGuaranteedIncome: number;
  readonly aewOptimal: number;
  readonly aewFullSpia: number;
  readonly welfareGainDollars: number;
  readonly guaranteedFloorShareAt85: number;
}

export interface StrategySummary {
  readonly strategyId: StrategyId;
  readonly label: string;
  readonly annuityShare: number;
  readonly initialAnnualRealIncome: number;
  readonly incomeAt85Real: number;
  readonly incomeAt95Real: number;
  readonly expectedRealBequest: number;
  readonly liquidityAtAge80: number;
  readonly aew: number;
  readonly shortfallAge: number | null;
}

export interface TrajectoryPoint {
  readonly age: number;
  readonly survivalBuyer: number;
  readonly survivalGeneralPop: number;
  readonly incomeTipsLadder: number;
  readonly incomePreSsBridge: number | null;
  readonly incomeBaseNoAnnuity: number;
  readonly incomeOptimalSpia: number;
  readonly incomeFullSpia: number;
  readonly incomeSsFloor: number;
}

export interface HealthSweepPoint {
  readonly healthMultiplier: number;
  readonly expectedAge: number;
  readonly mwrBuyer: number;
  readonly afterTaxMwrBuyer: number;
  readonly optimalAnnuityShare: number;
  readonly aewOptimal: number;
  readonly lifeExpectancy: number;
  readonly breakevenPvAge: number;
}

export interface SpiaEvaluation {
  readonly pricing: SpiaPricing;
  readonly optimal: OptimalResult;
  readonly baseStrategy: StrategySummary;
  readonly strategies: readonly StrategySummary[];
  readonly trajectory: readonly TrajectoryPoint[];
  readonly earlyBridge: EarlyRetirementBridge | null;
}

export interface PayoffCurveData {
  readonly sp500_total_return: readonly number[];
  readonly index_fund: readonly number[];
  readonly rila_10_buffer: readonly number[];
  readonly fia_0_floor: readonly number[];
  readonly fixed_treasury: readonly number[];
}

export interface PayoffPoint {
  readonly sp500TotalReturn: number;
  readonly indexFund: number;
  readonly rilaBuffer: number;
  readonly fiaFloor: number;
  readonly fixedTreasury: number;
}
