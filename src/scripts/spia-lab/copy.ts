import type { SpiaEvaluation, SpiaParams } from "@apadgett/decision-engine/studies";

export const DEFAULT_SPIA_PRESET_ID = "healthy_retiree_65";

const PRESET_DISPLAY_NAMES: Record<string, string> = {
  healthy_retiree_65: "Healthy 65",
  early_retiree_50: "Early retiree (50)",
  social_security_bridge: "Delay SS first",
  adverse_selection_avg: "Average health",
  high_longevity_female: "Long-lived woman",
  inflation_shock: "High inflation",
  bequest_and_liquidity: "Heirs & care",
};

export function formatSpiaPresetName(id: string, fallback: string): string {
  return PRESET_DISPLAY_NAMES[id] ?? fallback;
}

export function formatDollars(amount: number): string {
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

export function formatCompactDollars(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (abs >= 100_000) return `${sign}$${Math.round(abs / 1_000)}k`;
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
}

export function formatSignedPct(fraction: number, decimals = 1): string {
  const pct = fraction * 100;
  if (Math.abs(pct) < 0.05) return "0.0%";
  const sign = pct > 0 ? "+" : "−";
  return `${sign}${Math.abs(pct).toFixed(decimals)}%`;
}

export function formatValuePerDollar(mwr: number): string {
  return `$${mwr.toFixed(2)}`;
}

export function isAnnuityRecommended(ev: SpiaEvaluation): boolean {
  if (ev.totalWealth < 10_000) return false;
  const sharePct = Math.round(ev.optimal.optimalAnnuityShare * 100);
  const gainPct = (ev.optimal.aewOptimal - 1) * 100;
  return sharePct >= 5 && gainPct >= 0.4;
}

export function recommendedAnnuityDollars(ev: SpiaEvaluation): number {
  if (!isAnnuityRecommended(ev)) return 0;
  return ev.optimal.optimalAnnuityShare * ev.totalWealth;
}

export function formatHealthSummary(
  purchaseAge: number,
  lifeExpBuyer: number,
  lifeExpPop: number,
  healthMultiplier: number
): string {
  const expAge = (purchaseAge + lifeExpBuyer).toFixed(0);
  const deltaYrs = lifeExpBuyer - lifeExpPop;
  if (Math.abs(healthMultiplier - 1) < 0.04) {
    return `Age ${expAge} (avg.)`;
  }
  const sign = deltaYrs >= 0 ? "+" : "−";
  return `Age ${expAge} (${sign}${Math.abs(deltaYrs).toFixed(0)} yrs)`;
}

export function formatBequestLabel(strength: number): string {
  if (strength <= 0.05) return "None";
  if (strength < 0.5) return "Low";
  if (strength < 1.3) return "Modest";
  if (strength < 2.6) return "Moderate";
  return "Strong";
}

export function formatSafetyLabel(gamma: number): string {
  if (gamma < 0.05) return "Risk-neutral";
  if (gamma <= 1) return "Growth-tilted";
  if (gamma <= 2) return "Balanced";
  if (gamma <= 2.5) return "Moderate";
  if (gamma <= 3.5) return "Cautious";
  if (gamma <= 4.5) return "High safety";
  return "Safety-first";
}

export interface GuaranteedPaycheckCopy {
  readonly value: string;
  readonly note: string;
}

export function formatGuaranteedPaycheck(
  params: SpiaParams,
  ev: SpiaEvaluation
): GuaranteedPaycheckCopy {
  const recommended = isAnnuityRecommended(ev);
  const spiaNet = recommended ? ev.optimal.initialAfterTaxSpiaIncome : 0;
  const ss = params.ssAnnualReal;
  const budget = params.targetAnnualSpending;
  const budgetShort = formatCompactDollars(budget);

  if (params.purchaseAge < params.ssStartAge && ss > 0) {
    const atSs = ss + spiaNet;
    const pct = Math.round((atSs / Math.max(budget, 1)) * 100);
    if (spiaNet < 100) {
      return {
        value: `${formatDollars(ss)}/yr`,
        note: `Social Security starting age ${params.ssStartAge} · ${pct}% of ${budgetShort}`,
      };
    }
    return {
      value: `${formatDollars(atSs)}/yr`,
      note: `${formatDollars(spiaNet)}/yr now · ${pct}% of ${budgetShort} from age ${params.ssStartAge}`,
    };
  }

  const total = ss + spiaNet;
  const monthly = formatDollars(total / 12);
  const pct = Math.round((total / Math.max(budget, 1)) * 100);
  if (total < 100) {
    return {
      value: "$0/yr",
      note: `0% of ${budgetShort} spending covered for life`,
    };
  }
  const source =
    spiaNet >= 100 && ss >= 100
      ? "Social Security + annuity"
      : spiaNet >= 100
        ? "annuity only"
        : "Social Security only";
  return {
    value: `${formatDollars(total)}/yr`,
    note: `${monthly}/mo · ${pct}% of spending (${source})`,
  };
}

export interface AccountActionRow {
  readonly id: "traditional" | "taxable" | "roth";
  readonly label: string;
  readonly actionText: string;
  readonly usesAnnuity: boolean;
}

export function buildAccountActionRows(params: SpiaParams, ev: SpiaEvaluation): AccountActionRow[] {
  const recommended = isAnnuityRecommended(ev);
  const annTrad = recommended ? ev.optimal.annuityTraditionalDollars : 0;
  const annTax = recommended ? ev.optimal.annuityTaxableDollars : 0;
  const annRoth = recommended ? ev.optimal.annuityRothDollars : 0;
  const upfrontTax = recommended ? ev.optimal.upfrontTaxCostDollars : 0;

  const formatRow = (
    total: number,
    ann: number,
    taxCost = 0
  ): { text: string; usesAnnuity: boolean } => {
    if (ann < 500) {
      return { text: `Keep all ${formatCompactDollars(total)} invested`, usesAnnuity: false };
    }
    const liq = Math.max(0, total - ann);
    const taxTag = taxCost >= 100 ? ` (${formatCompactDollars(taxCost)} tax)` : "";
    if (liq < 500) {
      return {
        text: `All ${formatCompactDollars(ann)} → annuity${taxTag}`,
        usesAnnuity: true,
      };
    }
    return {
      text: `${formatCompactDollars(ann)} annuity${taxTag} · ${formatCompactDollars(liq)} liquid`,
      usesAnnuity: true,
    };
  };

  const rows: AccountActionRow[] = [];
  if (params.traditionalBalance >= 500) {
    const res = formatRow(params.traditionalBalance, annTrad);
    rows.push({
      id: "traditional",
      label: "Traditional IRA / 401(k)",
      actionText: res.text,
      usesAnnuity: res.usesAnnuity,
    });
  }
  if (params.taxableBalance >= 500) {
    const res = formatRow(params.taxableBalance, annTax, upfrontTax);
    rows.push({
      id: "taxable",
      label: "Taxable brokerage",
      actionText: res.text,
      usesAnnuity: res.usesAnnuity,
    });
  }
  if (params.rothBalance >= 500) {
    const res = formatRow(params.rothBalance, annRoth);
    rows.push({
      id: "roth",
      label: "Roth IRA",
      actionText: res.text,
      usesAnnuity: res.usesAnnuity,
    });
  }
  return rows;
}

export function formatBreakevenDisplay(ev: SpiaEvaluation): { value: string; note: string } {
  const mwr = ev.optimal.effectiveAfterTaxMwr;
  const mwrText = `${formatValuePerDollar(mwr)} after-tax value per $1`;
  if (ev.pricing.afterTaxBreakevenPvAge === null) {
    return { value: "No break-even", note: mwrText };
  }
  return {
    value: `Age ${Math.round(ev.pricing.afterTaxBreakevenPvAge)}`,
    note: mwrText,
  };
}

export function formatLiquidKeptDisplay(ev: SpiaEvaluation): { value: string; note: string } {
  if (ev.totalWealth < 10_000) {
    return { value: formatCompactDollars(ev.totalWealth), note: "Add savings to compare" };
  }
  const ann = recommendedAnnuityDollars(ev);
  const liquid = Math.max(0, ev.totalWealth - ann);
  const pct = Math.round((liquid / ev.totalWealth) * 100);
  if (ann < 500) {
    return {
      value: formatCompactDollars(liquid),
      note: `100% of your ${formatCompactDollars(ev.totalWealth)} savings`,
    };
  }
  return {
    value: formatCompactDollars(liquid),
    note: `${pct}% of your ${formatCompactDollars(ev.totalWealth)} total`,
  };
}
