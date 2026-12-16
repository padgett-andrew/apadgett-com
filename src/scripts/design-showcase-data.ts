export type ShowcaseAccentId = "blue" | "sage" | "terracotta" | "cerulean" | "plum";

export interface AccentSpec {
  id: ShowcaseAccentId;
  name: string;
  app: string;
  darkHex: string;
  lightHex: string;
  darkBrightHex: string;
  lightBrightHex: string;
  contrastNote: string;
  summary: string;
}

export const ACCENT_SPECS: Record<ShowcaseAccentId, AccentSpec> = {
  blue: {
    id: "blue",
    name: "Mineral Blue",
    app: "apadgett.com",
    darkHex: "#7bbbe3",
    lightHex: "#276084",
    darkBrightHex: "#a3d2ee",
    lightBrightHex: "#1d4a66",
    contrastNote: "AA >= 6.4:1",
    summary: "Editorial slate-blue anchor for portfolio reading, case studies, and writing.",
  },
  sage: {
    id: "sage",
    name: "Botanical Sage",
    app: "personal-finance",
    darkHex: "#58a484",
    lightHex: "#376a54",
    darkBrightHex: "#83c6a7",
    lightBrightHex: "#2a5543",
    contrastNote: "AA >= 5.5:1",
    summary: "Calm botanical green for household cash flow, savings cushion, and net worth.",
  },
  terracotta: {
    id: "terracotta",
    name: "Warm Terracotta",
    app: "macros",
    darkHex: "#d88464",
    lightHex: "#a85134",
    darkBrightHex: "#ebb098",
    lightBrightHex: "#8a3f26",
    contrastNote: "AA >= 5.1:1",
    summary: "Grounded clay warmth for protein targets, nutrition cadence, and training load.",
  },
  cerulean: {
    id: "cerulean",
    name: "Atmospheric Cerulean",
    app: "weather",
    darkHex: "#6aa0cc",
    lightHex: "#2f6b99",
    darkBrightHex: "#8cc0ea",
    lightBrightHex: "#22547c",
    contrastNote: "AA >= 5.3:1",
    summary: "Crisp atmospheric sky tone for 122-member ensemble fans and multi-model forecasts.",
  },
  plum: {
    id: "plum",
    name: "Mineral Plum",
    app: "padgett-home",
    darkHex: "#b87aa8",
    lightHex: "#6b3a5e",
    darkBrightHex: "#cf99c1",
    lightBrightHex: "#542b49",
    contrastNote: "AA >= 5.2:1",
    summary: "Quiet mineral violet-plum for household utilities and ambient dashboard surfaces.",
  },
};

export interface ChartSample {
  label: string;
  p10: number;
  p50: number;
  p90: number;
}

export const CHART_SERIES: readonly ChartSample[] = [
  { label: "Day 1", p10: 54.2, p50: 58.6, p90: 63.1 },
  { label: "Day 3", p10: 55.0, p50: 59.8, p90: 64.5 },
  { label: "Day 5", p10: 56.4, p50: 61.2, p90: 66.0 },
  { label: "Day 7", p10: 55.8, p50: 60.5, p90: 65.4 },
  { label: "Day 9", p10: 57.5, p50: 62.4, p90: 67.6 },
  { label: "Day 11", p10: 59.1, p50: 64.0, p90: 69.2 },
  { label: "Day 13", p10: 58.6, p50: 63.6, p90: 68.8 },
  { label: "Day 15", p10: 60.2, p50: 65.5, p90: 71.0 },
  { label: "Day 17", p10: 61.8, p50: 67.2, p90: 72.5 },
  { label: "Day 19", p10: 61.1, p50: 66.8, p90: 72.1 },
  { label: "Day 21", p10: 63.0, p50: 68.9, p90: 74.4 },
];
