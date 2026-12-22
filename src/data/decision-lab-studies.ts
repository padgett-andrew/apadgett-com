import type { OgAccent } from "../lib/og-image";

export interface DecisionLabStudy {
  readonly slug: string;
  readonly path: string;
  readonly ogSlug: string;
  readonly title: string;
  readonly ogDescription: string;
  readonly hubDescription: string;
  readonly accent: OgAccent;
  readonly meta: string;
}

export const DECISION_LAB_STUDIES: readonly DecisionLabStudy[] = [
  {
    slug: "nfl-fourth-down",
    path: "/projects/decision-lab/nfl-fourth-down",
    ogSlug: "projects/decision-lab/nfl-fourth-down",
    title: "NFL 4th Downs",
    ogDescription:
      "Weather-adjusted hierarchical kicking model across 11 NFL seasons, timeout option value, and walk-forward validation.",
    hubDescription:
      "Should Green Bay have attempted a 59-yard field goal or punted? A weather-adjusted kicking model that accounts for freezing air, wind, and the cost of burning a late timeout.",
    accent: "plum",
    meta: "Decision Lab",
  },
  {
    slug: "screening-thresholds",
    path: "/projects/decision-lab/screening-thresholds",
    ogSlug: "projects/decision-lab/screening-thresholds",
    title: "Why More Tests Is Bad, Actually",
    ogDescription:
      "How low base rates, asymmetric error costs, and correlated tests determine when screening helps and when it causes net harm.",
    hubDescription:
      "Why do elective full-body MRIs hurt more healthy adults than they help? Base-rate math and error costs across medical screening, payment fraud, and AI monitors.",
    accent: "plum",
    meta: "Decision Lab",
  },
  {
    slug: "spia-annuities",
    path: "/projects/decision-lab/spia-annuities",
    ogSlug: "projects/decision-lab/spia-annuities",
    title: "Should I Buy an Annuity?",
    ogDescription:
      "Interactive retirement guide weighing immediate annuities against stock-and-bond portfolios, tax accounts (Traditional IRA, taxable, Roth), delaying Social Security, and bundled insurance.",
    hubDescription:
      "Should you trade part of your savings for a guaranteed lifetime paycheck? Compare immediate annuities against stock-and-bond portfolios, test Traditional IRA vs. taxable and Roth accounts, and weigh delaying Social Security.",
    accent: "plum",
    meta: "Decision Lab",
  },
] as const;
