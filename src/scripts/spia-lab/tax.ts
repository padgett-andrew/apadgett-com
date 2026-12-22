import type {
  AccountBalances,
  AccountType,
  AnnuityFundingSplit,
  LiquidBucketProfile,
  PortfolioTaxContext,
  SpiaParams,
  SurvivalCurve,
} from "./types";

export const MIN_MARGINAL_TAX_RATE = 0.1;
export const MAX_MARGINAL_TAX_RATE = 0.37;
export const MIN_EMBEDDED_GAIN_SHARE = 0;
export const MAX_EMBEDDED_GAIN_SHARE = 0.8;

const LTCG_ZERO_MAX_ORD_RATE = 0.12;
const LTCG_MID_MAX_ORD_RATE = 0.32;
const LTCG_RATE_ZERO = 0;
const LTCG_RATE_MID = 0.15;
const LTCG_RATE_HIGH = 0.2;

export const EQUITY_100_PREMIUM = 0.045;
export const EQUITY_100_VOL = 0.16;
export const PORTFOLIO_60_40_EQUITY_PREMIUM = 0.027;
export const PORTFOLIO_60_40_VOL = 0.1;
const TAXABLE_EQUITY_DIVIDEND_YIELD = 0.015;
export const RISK_NEUTRAL_EPS = 0.05;
const HALF_YEAR = 0.5;
const RMD_START_AGE = 73;
const ZERO_BAL_EPS = 1e-9;

export interface SpiaContractTaxInput {
  readonly realRate: number;
  readonly riskAversion: number;
  readonly marketPayoutRate: number;
  readonly lifeExpectancyAnnuitant: number;
  readonly periodCertainYears: number;
  readonly curveBuyer: SurvivalCurve;
  readonly unitSpia: readonly number[];
}

export function totalWealth(
  params: Pick<SpiaParams, "traditionalBalance" | "taxableBalance" | "rothBalance">
): number {
  return (
    Math.max(0, params.traditionalBalance) +
    Math.max(0, params.taxableBalance) +
    Math.max(0, params.rothBalance)
  );
}

export function paramsToBalances(
  params: Pick<SpiaParams, "traditionalBalance" | "taxableBalance" | "rothBalance">
): AccountBalances {
  return {
    traditional: Math.max(0, params.traditionalBalance),
    taxable: Math.max(0, params.taxableBalance),
    roth: Math.max(0, params.rothBalance),
  };
}

function primaryAccountForBalances(balances: AccountBalances): AccountType {
  if (balances.traditional > ZERO_BAL_EPS) return "traditional_ira";
  if (balances.taxable > ZERO_BAL_EPS) return "taxable";
  return "roth_ira";
}

function ltcgTaxRate(marginalTaxRate: number): number {
  if (marginalTaxRate <= LTCG_ZERO_MAX_ORD_RATE) return LTCG_RATE_ZERO;
  if (marginalTaxRate <= LTCG_MID_MAX_ORD_RATE) return LTCG_RATE_MID;
  return LTCG_RATE_HIGH;
}

function optimalLiquidEquityWeight(riskAversion: number): number {
  if (riskAversion < RISK_NEUTRAL_EPS) return 1;
  return Math.min(1, EQUITY_100_PREMIUM / (riskAversion * EQUITY_100_VOL ** 2));
}

export function portfolioTaxDrag(
  accountType: AccountType,
  equityWeight: number,
  realRate: number,
  marginalTaxRate: number
): number {
  if (accountType !== "taxable") return 0;
  const tCg = ltcgTaxRate(marginalTaxRate);
  return (
    equityWeight * TAXABLE_EQUITY_DIVIDEND_YIELD * tCg +
    (1 - equityWeight) * Math.max(0, realRate) * marginalTaxRate
  );
}

export function mertonAfterTaxCeReturn(
  realRate: number,
  riskAversion: number,
  equityPremium: number,
  volatility: number,
  taxDrag = 0
): number {
  return realRate + equityPremium - 0.5 * riskAversion * volatility ** 2 - taxDrag;
}

function computeExclusionRatio(
  marketPayoutRate: number,
  lifeExpectancyAnnuitant: number
): { exclusionRatio: number; basisRecoveryYears: number } {
  const expectedReturnMult = Math.max(marketPayoutRate * lifeExpectancyAnnuitant, 1);
  const exclusionRatio = Math.min(1, 1 / expectedReturnMult);
  const basisRecoveryYears = Math.max(1, Math.round(lifeExpectancyAnnuitant));
  return { exclusionRatio, basisRecoveryYears };
}

function allocateFundingWaterfall(
  balances: AccountBalances,
  annuityDollars: number
): { traditional: number; taxable: number; roth: number } {
  const total = balances.traditional + balances.taxable + balances.roth;
  let rem = Math.max(0, Math.min(annuityDollars, total));
  const traditional = Math.min(rem, balances.traditional);
  rem = Math.max(0, rem - traditional);
  const taxable = Math.min(rem, balances.taxable);
  rem = Math.max(0, rem - taxable);
  const roth = Math.min(rem, balances.roth);
  return { traditional, taxable, roth };
}

function pvAfterTaxFactors(
  contract: SpiaContractTaxInput,
  payoutFactors: readonly number[]
): number {
  const discReal = 1 + contract.realRate;
  let total = 0;
  for (let t = 0; t < contract.unitSpia.length; t++) {
    const payProb =
      t < contract.periodCertainYears ? 1 : (contract.curveBuyer.midYearSurvival[t] ?? 0);
    total +=
      payProb *
      (contract.unitSpia[t] ?? 0) *
      (payoutFactors[t] ?? 0) *
      discReal ** -(t + HALF_YEAR);
  }
  return total;
}

export function liquidProfileForBalances(
  ctx: Pick<
    PortfolioTaxContext,
    | "marginalTaxRate"
    | "taxableUpfrontRate"
    | "liquidEquityWeight"
    | "realRate"
    | "riskAversion"
    | "baseLiquid"
  >,
  remaining: AccountBalances
): LiquidBucketProfile {
  const total = remaining.traditional + remaining.taxable + remaining.roth;
  if (total <= ZERO_BAL_EPS) return ctx.baseLiquid;
  const wTr = 1 - ctx.marginalTaxRate;
  const wTx = 1 - ctx.taxableUpfrontRate;
  const afterTaxSpend = remaining.traditional * wTr + remaining.taxable * wTx + remaining.roth;
  const withdrawalNetFactor = afterTaxSpend / total;
  const bequestNetFactor =
    (remaining.traditional * wTr + remaining.taxable + remaining.roth) / total;
  const taxableAfterTaxWeight = (remaining.taxable * wTx) / Math.max(afterTaxSpend, ZERO_BAL_EPS);
  const liqDrag =
    taxableAfterTaxWeight *
    portfolioTaxDrag("taxable", ctx.liquidEquityWeight, ctx.realRate, ctx.marginalTaxRate);
  const resDrag =
    taxableAfterTaxWeight * portfolioTaxDrag("taxable", 0, ctx.realRate, ctx.marginalTaxRate);
  const liquidCeRealReturn = mertonAfterTaxCeReturn(
    ctx.realRate,
    ctx.riskAversion,
    ctx.liquidEquityWeight * EQUITY_100_PREMIUM,
    ctx.liquidEquityWeight * EQUITY_100_VOL,
    liqDrag
  );
  return {
    withdrawalNetFactor,
    bequestNetFactor,
    liquidCeRealReturn,
    reserveRealReturn: ctx.realRate - resDrag,
    taxableAfterTaxWeight,
  };
}

export function buildFundingSplit(
  ctx: PortfolioTaxContext,
  annuityDollars: number
): AnnuityFundingSplit {
  const { traditional, taxable, roth } = allocateFundingWaterfall(ctx.balances, annuityDollars);
  const totalAnn = traditional + taxable + roth;
  const wTr = Math.max(1 - ctx.marginalTaxRate, ZERO_BAL_EPS);
  let effectiveAfterTaxMwr: number;
  if (totalAnn > ZERO_BAL_EPS) {
    const denom = traditional * wTr + taxable + roth;
    effectiveAfterTaxMwr =
      (traditional * wTr * ctx.mwrAfterTaxTrad +
        taxable * ctx.mwrAfterTaxTaxable +
        roth * ctx.mwrAfterTaxRoth) /
      Math.max(denom, ZERO_BAL_EPS);
  } else {
    const p = ctx.primaryAccountType;
    effectiveAfterTaxMwr =
      p === "traditional_ira"
        ? ctx.mwrAfterTaxTrad
        : p === "taxable"
          ? ctx.mwrAfterTaxTaxable
          : ctx.mwrAfterTaxRoth;
  }
  return {
    traditional,
    taxable,
    roth,
    liquidTraditional: Math.max(0, ctx.balances.traditional - traditional),
    liquidTaxable: Math.max(0, ctx.balances.taxable - taxable),
    liquidRoth: Math.max(0, ctx.balances.roth - roth),
    upfrontTaxDollars: taxable * ctx.taxableUpfrontRate,
    effectiveAfterTaxMwr,
  };
}

function formatTaxSummaryNote(
  primary: AccountType,
  marginalTaxRate: number,
  embeddedGainShare: number,
  ltcgRate: number,
  exclusionRatio: number,
  basisRecoveryYears: number
): string {
  const ordPct = Math.round(marginalTaxRate * 100);
  if (primary === "traditional_ira") {
    return `Pre-tax IRA/401(k): $0 upfront tax; payouts & withdrawals taxed at ${ordPct}%; satisfies age-${RMD_START_AGE} RMDs.`;
  }
  if (primary === "roth_ira") {
    return "Roth IRA: 0% tax on payouts, withdrawals & heirs with no RMDs; usually better saved for equities.";
  }
  const cgPct = Math.round(ltcgRate * 100);
  const gainPct = Math.round(embeddedGainShare * 100);
  const exclPct = Math.round(exclusionRatio * 100);
  const upfrontPct = (embeddedGainShare * ltcgRate * 100).toFixed(1);
  return `Taxable (${gainPct}% gain, ${cgPct}% LTCG): ${upfrontPct}% upfront tax, ${exclPct}% excluded for ${basisRecoveryYears}y (§72(b)), ${ordPct}% tax on gains, no §1014 step-up.`;
}

export function buildPortfolioTaxContext(
  balances: AccountBalances,
  marginalTaxRate: number,
  embeddedGainShare: number,
  contract: SpiaContractTaxInput,
  allowLiquidEquities = true
): PortfolioTaxContext {
  const tCg = ltcgTaxRate(marginalTaxRate);
  const wEq = allowLiquidEquities ? optimalLiquidEquityWeight(contract.riskAversion) : 0;
  const taxableUpfrontRate = embeddedGainShare * tCg;
  const { exclusionRatio, basisRecoveryYears } = computeExclusionRatio(
    contract.marketPayoutRate,
    contract.lifeExpectancyAnnuitant
  );
  const n = contract.unitSpia.length;
  const wTr = 1 - marginalTaxRate;
  const wTx = 1 - taxableUpfrontRate;
  const tradSpiaNetFactors = new Array<number>(n).fill(wTr);
  const taxableSpiaNetFactors = Array.from(
    { length: n },
    (_, t) => wTx * (1 - marginalTaxRate * (1 - (t < basisRecoveryYears ? exclusionRatio : 0)))
  );
  const rothSpiaNetFactors = new Array<number>(n).fill(1);

  const mwrAfterTaxTrad =
    pvAfterTaxFactors(contract, tradSpiaNetFactors) / Math.max(wTr, ZERO_BAL_EPS);
  const mwrAfterTaxTaxable = pvAfterTaxFactors(contract, taxableSpiaNetFactors);
  const mwrAfterTaxRoth = pvAfterTaxFactors(contract, rothSpiaNetFactors);
  const primaryAccountType = primaryAccountForBalances(balances);
  const placeholder: LiquidBucketProfile = {
    withdrawalNetFactor: 1,
    bequestNetFactor: 1,
    liquidCeRealReturn: contract.realRate,
    reserveRealReturn: contract.realRate,
    taxableAfterTaxWeight: 0,
  };
  const shell: PortfolioTaxContext = {
    balances,
    totalWealth: balances.traditional + balances.taxable + balances.roth,
    primaryAccountType,
    marginalTaxRate,
    ltcgRate: tCg,
    embeddedGainShare,
    realRate: contract.realRate,
    riskAversion: contract.riskAversion,
    taxableUpfrontRate,
    exclusionRatio,
    basisRecoveryYears,
    liquidEquityWeight: wEq,
    tradSpiaNetFactors,
    taxableSpiaNetFactors,
    rothSpiaNetFactors,
    mwrAfterTaxTrad,
    mwrAfterTaxTaxable,
    mwrAfterTaxRoth,
    baseLiquid: placeholder,
    taxSummaryNote: formatTaxSummaryNote(
      primaryAccountType,
      marginalTaxRate,
      embeddedGainShare,
      tCg,
      exclusionRatio,
      basisRecoveryYears
    ),
  };
  return { ...shell, baseLiquid: liquidProfileForBalances(shell, balances) };
}
