import { type AccentName, SANCTUARY_TOKENS } from "@apadgett/design/tokens";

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

export const DARK = SANCTUARY_TOKENS.dark;
export const PREVIEW_LEFT = 636;
export const PREVIEW_TOP = 185;
export const PREVIEW_WIDTH = 476;
export const PREVIEW_HEIGHT = 298;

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
    return buildPreviewFrame(
      palette,
      "Lambeau · 59-yd kick at 30°F",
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
              box({ width: "47%", height: "24px", backgroundColor: palette.base }),
              box({ width: "13%", height: "24px", backgroundColor: DARK.minerals.amber.base }),
            ]
          ),
        ]),
        box({ display: "flex", flexDirection: "column", gap: "14px" }, [
          buildMetricRow("Estimated make odds", "47.4%", DARK.text.text),
          buildMetricRow("Needed to beat punt", "60.4%", DARK.minerals.amber.base),
          buildMetricRow("Win probability impact", "−2.9%", DARK.minerals.amber.base),
        ]),
      ])
    );
  }

  if (kind === "screening") {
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
              box({ width: "95%", height: "22px", backgroundColor: DARK.minerals.amber.base }),
              box({ width: "5%", height: "22px", backgroundColor: DARK.minerals.sage.base }),
            ]
          ),
        ]),
        box({ display: "flex", flexDirection: "column", gap: "14px" }, [
          buildMetricRow("Chance a flag is real", "4.5%", DARK.minerals.amber.base),
          buildMetricRow("False alarms per 1,000", "297", DARK.text.text),
          buildMetricRow("True catches per 1,000", "14", DARK.minerals.sage.base),
        ]),
      ])
    );
  }

  if (kind === "spia") {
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
              box({ width: "36%", height: "24px", backgroundColor: palette.base }),
              box({ width: "34%", height: "24px", backgroundColor: DARK.minerals.teal.base }),
              box({ width: "16%", height: "24px", backgroundColor: DARK.minerals.amber.base }),
              box({ width: "14%", height: "24px", backgroundColor: DARK.minerals.sage.base }),
            ]
          ),
        ]),
        box({ display: "flex", flexDirection: "column", gap: "14px" }, [
          buildMetricRow("Observed U.S. uptake", "3.5%", DARK.minerals.amber.base),
          buildMetricRow("Suggested annuity slice", "36%", DARK.text.text),
          buildMetricRow("Lifetime utility gain", "+1.8%", DARK.minerals.sage.base),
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
