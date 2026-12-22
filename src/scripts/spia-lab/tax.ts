import type { AccountType, SurvivalCurve, TaxProfile } from "./types";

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

export interface TaxAccountSpec {
  readonly accountType: AccountType;
  readonly marginalTaxRate: number;
  readonly embeddedGainShare: number;
}

export interface SpiaContractTaxInput {
  readonly realRate: number;
  readonly riskAversion: number;
  readonly marketPayoutRate: number;
  readonly lifeExpectancyAnnuitant: number;
  readonly periodCertainYears: number;
  readonly curveBuyer: SurvivalCurve;
  readonly unitSpia: readonly number[];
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

function formatTaxSummaryNote(
  account: TaxAccountSpec,
  ltcgRate: number,
  exclusionRatio: number,
  basisRecoveryYears: number
): string {
  const ordPct = Math.round(account.marginalTaxRate * 100);
  if (account.accountType === "traditional_ira") {
    return `Pre-tax IRA/401(k): $0 upfront tax; payouts & withdrawals taxed at ${ordPct}%; satisfies age-${RMD_START_AGE} RMDs.`;
  }
  if (account.accountType === "roth_ira") {
    return "Roth IRA: 0% tax on payouts, withdrawals & heirs with no RMDs; usually better saved for equities.";
  }
  const cgPct = Math.round(ltcgRate * 100);
  const gainPct = Math.round(account.embeddedGainShare * 100);
  const exclPct = Math.round(exclusionRatio * 100);
  const upfrontPct = (account.embeddedGainShare * ltcgRate * 100).toFixed(1);
  return `Taxable (${gainPct}% gain, ${cgPct}% LTCG): ${upfrontPct}% upfront tax, ${exclPct}% excluded for ${basisRecoveryYears}y (§72(b)), ${ordPct}% tax on gains, no §1014 step-up.`;
}

export function evaluateSpiaTaxProfile(
  account: TaxAccountSpec,
  contract: SpiaContractTaxInput,
  allowLiquidEquities = true
): TaxProfile {
  const tCg = ltcgTaxRate(account.marginalTaxRate);
  const wEq = allowLiquidEquities ? optimalLiquidEquityWeight(contract.riskAversion) : 0;
  const liqDrag = portfolioTaxDrag(
    account.accountType,
    wEq,
    contract.realRate,
    account.marginalTaxRate
  );
  const rLiqNet = mertonAfterTaxCeReturn(
    contract.realRate,
    contract.riskAversion,
    wEq * EQUITY_100_PREMIUM,
    wEq * EQUITY_100_VOL,
    liqDrag
  );
  const rResNet =
    contract.realRate -
    portfolioTaxDrag(account.accountType, 0, contract.realRate, account.marginalTaxRate);

  const n = contract.unitSpia.length;
  let upfrontTaxRate = 0;
  let wNet = 1;
  let beqNet = 1;
  let excl = 0;
  let recYrs = 0;
  let payoutFactors: number[];

  if (account.accountType === "taxable") {
    upfrontTaxRate = account.embeddedGainShare * tCg;
    wNet = 1 - upfrontTaxRate;
    beqNet = 1;
    const ratio = computeExclusionRatio(
      contract.marketPayoutRate,
      contract.lifeExpectancyAnnuitant
    );
    excl = ratio.exclusionRatio;
    recYrs = ratio.basisRecoveryYears;
    payoutFactors = Array.from(
      { length: n },
      (_, t) => wNet * (1 - account.marginalTaxRate * (1 - (t < recYrs ? excl : 0)))
    );
  } else if (account.accountType === "traditional_ira") {
    wNet = 1 - account.marginalTaxRate;
    beqNet = wNet;
    payoutFactors = new Array<number>(n).fill(wNet);
  } else {
    payoutFactors = new Array<number>(n).fill(1);
  }

  const discReal = 1 + contract.realRate;
  let pvAfterTax = 0;
  for (let t = 0; t < n; t++) {
    const payProb =
      t < contract.periodCertainYears ? 1 : (contract.curveBuyer.midYearSurvival[t] ?? 0);
    pvAfterTax +=
      payProb *
      (contract.unitSpia[t] ?? 0) *
      (payoutFactors[t] ?? 0) *
      discReal ** -(t + HALF_YEAR);
  }
  const afterTaxMwr =
    account.accountType === "traditional_ira"
      ? pvAfterTax / Math.max(1 - account.marginalTaxRate, 1e-9)
      : pvAfterTax;

  return {
    accountType: account.accountType,
    marginalTaxRate: account.marginalTaxRate,
    ltcgRate: tCg,
    embeddedGainShare: account.embeddedGainShare,
    liquidEquityWeight: wEq,
    liquidCeRealReturn: rLiqNet,
    reserveRealReturn: rResNet,
    withdrawalNetFactor: wNet,
    bequestNetFactor: beqNet,
    upfrontTaxRate,
    exclusionRatio: excl,
    basisRecoveryYears: recYrs,
    spiaPayoutNetFactors: payoutFactors,
    afterTaxMwrBuyer: afterTaxMwr,
    taxSummaryNote: formatTaxSummaryNote(account, tCg, excl, recYrs),
  };
}
