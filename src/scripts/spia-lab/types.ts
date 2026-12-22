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

export interface AccountBalances {
  readonly traditional: number;
  readonly taxable: number;
  readonly roth: number;
}

export interface SpiaParams {
  purchaseAge: number;
  sex: Sex;
  traditionalBalance: number;
  taxableBalance: number;
  rothBalance: number;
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
  marginalTaxRate: number;
  embeddedGainShare: number;
}

export interface LiquidBucketProfile {
  readonly withdrawalNetFactor: number;
  readonly bequestNetFactor: number;
  readonly liquidCeRealReturn: number;
  readonly reserveRealReturn: number;
  readonly taxableAfterTaxWeight: number;
}

export interface AnnuityFundingSplit {
  readonly traditional: number;
  readonly taxable: number;
  readonly roth: number;
  readonly liquidTraditional: number;
  readonly liquidTaxable: number;
  readonly liquidRoth: number;
  readonly upfrontTaxDollars: number;
  readonly effectiveAfterTaxMwr: number;
}

export interface PortfolioTaxContext {
  readonly balances: AccountBalances;
  readonly totalWealth: number;
  readonly primaryAccountType: AccountType;
  readonly marginalTaxRate: number;
  readonly ltcgRate: number;
  readonly embeddedGainShare: number;
  readonly realRate: number;
  readonly riskAversion: number;
  readonly taxableUpfrontRate: number;
  readonly exclusionRatio: number;
  readonly basisRecoveryYears: number;
  readonly liquidEquityWeight: number;
  readonly tradSpiaNetFactors: readonly number[];
  readonly taxableSpiaNetFactors: readonly number[];
  readonly rothSpiaNetFactors: readonly number[];
  readonly mwrAfterTaxTrad: number;
  readonly mwrAfterTaxTaxable: number;
  readonly mwrAfterTaxRoth: number;
  readonly baseLiquid: LiquidBucketProfile;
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
  readonly taxableUpfrontRate: number;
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
  readonly annuityTraditionalDollars: number;
  readonly annuityTaxableDollars: number;
  readonly annuityRothDollars: number;
  readonly liquidTraditionalDollars: number;
  readonly liquidTaxableDollars: number;
  readonly liquidRothDollars: number;
  readonly effectiveAfterTaxMwr: number;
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

export interface SpiaEvaluation {
  readonly totalWealth: number;
  readonly pricing: SpiaPricing;
  readonly optimal: OptimalResult;
  readonly strategies: readonly StrategySummary[];
  readonly earlyBridge: EarlyRetirementBridge | null;
}

export type SparklineKey =
  "traditional" | "taxable" | "roth" | "age" | "spending" | "ss" | "health";

export interface SparklinePoint {
  readonly xFrac: number;
  readonly annuityDollars: number;
}

export interface SparklineSeries {
  readonly key: SparklineKey;
  readonly points: readonly SparklinePoint[];
  readonly currentXFrac: number;
  readonly currentDollars: number;
  readonly maxDollars: number;
  readonly refXFrac?: number;
  readonly refLabel?: string;
}
