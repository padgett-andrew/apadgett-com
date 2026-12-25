import { type AccentName, SANCTUARY_TOKENS } from "@apadgett/design/tokens";
import nflData from "../data/decision-lab-nfl.json";
import screeningData from "../data/decision-lab-screening.json";
import spiaData from "../data/decision-lab-spia.json";

export type OgAccent =
  "accent" | "indigo" | "blue" | "sage" | "plum" | "terracotta" | "cerulean" | "amber" | "teal";

export type OgVisualKind = "nfl" | "screening" | "spia" | "infra";

export interface ResolvedOgPalette {
  base: string;
  bright: string;
  soft: string;
  onAccent: string;
  glowPrimary: string;
  glowSecondary: string;
}

export type SatoriNode = {
  type: string;
  props: {
    style: Record<string, string | number>;
    children?: string | SatoriNode | SatoriNode[];
  };
};

export interface StudyOgMetrics {
  nfl: {
    tempF: number;
    pMakePct: number;
    breakevenPct: number;
    winImpactPct: number;
  };
  screening: {
    ppvPct: number;
    fp: number;
    tp: number;
  };
  spia: {
    observedPct: number;
    optimalPct: number;
    gainPct: number;
  };
}

export const DARK = SANCTUARY_TOKENS.dark;
export const PREVIEW_LEFT = 636;
export const PREVIEW_TOP = 185;
export const PREVIEW_WIDTH = 476;
export const PREVIEW_HEIGHT = 298;

export function getStudyOgMetrics(): StudyOgMetrics {
  const actual = nflData.flagship.actual_burn_to;
  const mriPreset =
    screeningData.presets.find((p) => p.id === "whole_body_mri") ?? screeningData.presets[0];
  if (!mriPreset) {
    throw new Error("Missing screening presets in decision-lab-screening.json");
  }
  const mriSingle = mriPreset.cohort_1000.single_test;

  const spiaPreset =
    spiaData.presets.find((p) => p.id === "healthy_retiree_65") ?? spiaData.presets[0];
  if (!spiaPreset) {
    throw new Error("Missing SPIA presets in decision-lab-spia.json");
  }
  const spiaObserved = spiaData.puzzle_waterfall.find(
    (s) => s.step_id === "observed_market_uptake"
  );

  return {
    nfl: {
      tempF: Math.round(nflData.flagship.metar_obs.temp_f),
      pMakePct: actual.p_make.mean * 100,
      breakevenPct: actual.ewpa.breakeven_burn_to_pct,
      winImpactPct: Math.abs(actual.ewpa.kick_vs_punt_pct),
    },
    screening: {
      ppvPct: mriSingle.ppv * 100,
      fp: Math.round(mriSingle.fp),
      tp: Math.round(mriSingle.tp),
    },
    spia: {
      observedPct: (spiaObserved?.optimal_annuity_share ?? 0.035) * 100,
      optimalPct: Math.round(spiaPreset.optimal.optimal_annuity_share * 100),
      gainPct: (spiaPreset.optimal.aew_optimal - 1) * 100,
    },
  };
}

export function resolveOgPalette(accent: OgAccent = "indigo"): ResolvedOgPalette {
  const key: AccentName = accent === "accent" ? "indigo" : accent;
  const mineral = DARK.minerals[key];
  const glow = DARK.glows[key];
  return {
    base: mineral.base,
    bright: mineral.bright,
    soft: mineral.soft,
    onAccent: mineral.on,
    glowPrimary: glow.primary,
    glowSecondary: glow.secondary,
  };
}

export function box(
  style: Record<string, string | number>,
  children?: string | SatoriNode | SatoriNode[]
): SatoriNode {
  return {
    type: "div",
    props: children === undefined ? { style } : { style, children },
  };
}

export function buildPreviewFrame(
  palette: ResolvedOgPalette,
  label: string,
  content?: SatoriNode
): SatoriNode {
  const isImageFrame = content === undefined;
  const frame = box(
    {
      width: "500px",
      height: isImageFrame ? "360px" : "440px",
      display: "flex",
      flexDirection: "column",
      borderRadius: "18px",
      backgroundColor: DARK.surfaces.surfaceSunken,
      border: `1px solid ${DARK.borders.borderStrong}`,
      padding: "12px",
    },
    [
      box(
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: "10px",
          height: "28px",
          marginBottom: "10px",
          paddingLeft: "4px",
        },
        [
          box({
            width: "9px",
            height: "9px",
            borderRadius: "9999px",
            backgroundColor: palette.base,
          }),
          box({ fontSize: "14px", fontWeight: 600, color: DARK.text.textSecondary }, label),
        ]
      ),
      content ??
        box({
          width: `${PREVIEW_WIDTH}px`,
          height: `${PREVIEW_HEIGHT}px`,
          borderRadius: "12px",
          backgroundColor: DARK.surfaces.bg,
          border: `1px solid ${DARK.borders.border}`,
        }),
    ]
  );

  return box(
    {
      width: "500px",
      height: "486px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    },
    [frame]
  );
}

function buildMetricRow(label: string, value: string, valueColor: string): SatoriNode {
  return box(
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      paddingTop: "14px",
      borderTop: `1px solid ${DARK.borders.border}`,
    },
    [
      box({ fontSize: "15px", color: DARK.text.muted }, label),
      box({ fontSize: "21px", fontWeight: 600, color: valueColor }, value),
    ]
  );
}

function buildInfraTier(title: string, subtitle: string, subColor: string): SatoriNode {
  return box(
    {
      padding: "16px 18px",
      borderRadius: "10px",
      backgroundColor: DARK.surfaces.surface,
      border: `1px solid ${DARK.borders.borderStrong}`,
      display: "flex",
      flexDirection: "column",
      gap: "5px",
    },
    [
      box({ fontSize: "17px", fontWeight: 600, color: DARK.text.text }, title),
      box({ fontSize: "14px", color: subColor }, subtitle),
    ]
  );
}

export function buildVisualPanel(kind: OgVisualKind, palette: ResolvedOgPalette): SatoriNode {
  const metrics = getStudyOgMetrics();
  const innerStyle: Record<string, string | number> = {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    borderRadius: "12px",
    backgroundColor: DARK.surfaces.bg,
    border: `1px solid ${DARK.borders.border}`,
    padding: "24px",
  };

  if (kind === "nfl") {
    const { tempF, pMakePct, breakevenPct, winImpactPct } = metrics.nfl;
    const makeBar = Math.round(pMakePct);
    const gapBar = Math.max(0, Math.round(breakevenPct - pMakePct));
    return buildPreviewFrame(
      palette,
      `Lambeau · 59-yd kick at ${tempF}°F`,
      box(innerStyle, [
        box({ display: "flex", flexDirection: "column", gap: "10px" }, [
          box({ fontSize: "15px", color: DARK.text.muted }, "Make odds vs. breakeven threshold"),
          box(
            {
              width: "100%",
              height: "24px",
              borderRadius: "12px",
              backgroundColor: DARK.ui.track,
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              overflow: "hidden",
              marginTop: "6px",
            },
            [
              box({ width: `${makeBar}%`, height: "24px", backgroundColor: palette.base }),
              box({
                width: `${gapBar}%`,
                height: "24px",
                backgroundColor: DARK.minerals.amber.base,
              }),
            ]
          ),
        ]),
        box({ display: "flex", flexDirection: "column", gap: "14px" }, [
          buildMetricRow("Estimated make odds", `${pMakePct.toFixed(1)}%`, DARK.text.text),
          buildMetricRow(
            "Needed to beat punt",
            `${breakevenPct.toFixed(1)}%`,
            DARK.minerals.amber.base
          ),
          buildMetricRow(
            "Win probability impact",
            `−${winImpactPct.toFixed(1)}%`,
            DARK.minerals.amber.base
          ),
        ]),
      ])
    );
  }

  if (kind === "screening") {
    const { ppvPct, fp, tp } = metrics.screening;
    const fpShare = Math.round((fp / Math.max(1, fp + tp)) * 100);
    const tpShare = Math.max(1, 100 - fpShare);
    return buildPreviewFrame(
      palette,
      "1,000 Preventive Full-Body MRIs",
      box(innerStyle, [
        box({ display: "flex", flexDirection: "column", gap: "10px" }, [
          box({ fontSize: "15px", color: DARK.text.muted }, "False alarms vs. real findings"),
          box(
            {
              width: "100%",
              height: "22px",
              borderRadius: "11px",
              backgroundColor: DARK.ui.track,
              display: "flex",
              flexDirection: "row",
              overflow: "hidden",
            },
            [
              box({
                width: `${fpShare}%`,
                height: "22px",
                backgroundColor: DARK.minerals.amber.base,
              }),
              box({
                width: `${tpShare}%`,
                height: "22px",
                backgroundColor: DARK.minerals.sage.base,
              }),
            ]
          ),
        ]),
        box({ display: "flex", flexDirection: "column", gap: "14px" }, [
          buildMetricRow(
            "Chance a flag is real",
            `${ppvPct.toFixed(1)}%`,
            DARK.minerals.amber.base
          ),
          buildMetricRow("False alarms per 1,000", String(fp), DARK.text.text),
          buildMetricRow("True catches per 1,000", String(tp), DARK.minerals.sage.base),
        ]),
      ])
    );
  }

  if (kind === "spia") {
    const { observedPct, optimalPct, gainPct } = metrics.spia;
    const remPct = Math.max(0, 100 - optimalPct);
    const investedPct = Math.round(remPct * 0.56);
    const bridgePct = Math.round(remPct * 0.24);
    const reservePct = Math.max(0, remPct - investedPct - bridgePct);
    return buildPreviewFrame(
      palette,
      "After-Tax Retirement Allocation",
      box(innerStyle, [
        box({ display: "flex", flexDirection: "column", gap: "10px" }, [
          box({ fontSize: "15px", color: DARK.text.muted }, "Healthy 65-year-old optimal split"),
          box(
            {
              width: "100%",
              height: "24px",
              borderRadius: "12px",
              display: "flex",
              flexDirection: "row",
              overflow: "hidden",
              gap: "3px",
            },
            [
              box({ width: `${optimalPct}%`, height: "24px", backgroundColor: palette.base }),
              box({
                width: `${investedPct}%`,
                height: "24px",
                backgroundColor: DARK.minerals.teal.base,
              }),
              box({
                width: `${bridgePct}%`,
                height: "24px",
                backgroundColor: DARK.minerals.amber.base,
              }),
              box({
                width: `${reservePct}%`,
                height: "24px",
                backgroundColor: DARK.minerals.sage.base,
              }),
            ]
          ),
        ]),
        box({ display: "flex", flexDirection: "column", gap: "14px" }, [
          buildMetricRow(
            "Observed U.S. uptake",
            `${observedPct.toFixed(1)}%`,
            DARK.minerals.amber.base
          ),
          buildMetricRow("Suggested annuity slice", `${optimalPct}%`, DARK.text.text),
          buildMetricRow(
            "Lifetime utility gain",
            `+${gainPct.toFixed(1)}%`,
            DARK.minerals.sage.base
          ),
        ]),
      ])
    );
  }

  return buildPreviewFrame(
    palette,
    "Zero-Port Single-Host Architecture",
    box(innerStyle, [
      buildInfraTier(
        "1. Outbound Tunnel",
        "0 open inbound ports · Caddy + Sablier",
        DARK.text.muted
      ),
      buildInfraTier(
        "2. Canonical Host Locks",
        "Shared flock order · digest rollbacks",
        DARK.text.muted
      ),
      buildInfraTier(
        "3. Mechanical DR Parity",
        "CI fails via padgett-check --compose-dr",
        DARK.minerals.sage.base
      ),
    ])
  );
}
