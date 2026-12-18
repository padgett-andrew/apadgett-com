import fs from "node:fs";
import { createRequire } from "node:module";
import { type AccentName, SANCTUARY_TOKENS } from "@apadgett/design/tokens";
import satori, { type Font } from "satori";
import sharp from "sharp";

export type OgAccent =
  "accent" | "blue" | "sage" | "plum" | "terracotta" | "cerulean" | "amber" | "teal";

export interface OgCardInput {
  title: string;
  description: string;
  eyebrow?: string;
  meta?: string;
  accent?: OgAccent;
}

interface ResolvedOgPalette {
  base: string;
  bright: string;
  soft: string;
  onAccent: string;
  glowPrimary: string;
  glowSecondary: string;
}

const DARK = SANCTUARY_TOKENS.dark;

function resolveOgPalette(accent: OgAccent = "blue"): ResolvedOgPalette {
  const key: AccentName = accent === "accent" ? "blue" : accent;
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

type SatoriNode = {
  type: string;
  props: {
    style: Record<string, string | number>;
    children?: string | SatoriNode | SatoriNode[];
  };
};

function box(
  style: Record<string, string | number>,
  children?: string | SatoriNode | SatoriNode[]
): SatoriNode {
  return {
    type: "div",
    props: children === undefined ? { style } : { style, children },
  };
}

let cachedFonts: Font[] | null = null;

function loadFonts(): Font[] {
  if (cachedFonts) return cachedFonts;
  const require = createRequire(import.meta.url);
  const readFont = (pkgPath: string) => fs.readFileSync(require.resolve(pkgPath));

  cachedFonts = [
    {
      name: "Newsreader",
      data: readFont("@fontsource/newsreader/files/newsreader-latin-500-normal.woff"),
      weight: 500,
      style: "normal",
    },
    {
      name: "Newsreader",
      data: readFont("@fontsource/newsreader/files/newsreader-latin-600-normal.woff"),
      weight: 600,
      style: "normal",
    },
    {
      name: "Plus Jakarta Sans",
      data: readFont("@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff"),
      weight: 400,
      style: "normal",
    },
    {
      name: "Plus Jakarta Sans",
      data: readFont("@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-600-normal.woff"),
      weight: 600,
      style: "normal",
    },
  ];
  return cachedFonts;
}

function clampText(text: string, maxChars: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxChars) return normalized;
  const slice = normalized.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const boundary = lastSpace > Math.floor(maxChars * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${boundary.replace(/[,;:\-—\s]+$/, "")}…`;
}

function titleFontSize(title: string): number {
  if (title.length <= 32) return 56;
  if (title.length <= 54) return 46;
  return 40;
}

function buildOgHeader(palette: ResolvedOgPalette, rawEyebrow: string | undefined): SatoriNode {
  const monogram = box(
    {
      width: "48px",
      height: "48px",
      borderRadius: "13px",
      backgroundColor: palette.base,
      color: palette.onAccent,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "Newsreader",
      fontWeight: 600,
      fontSize: "21px",
      letterSpacing: "-0.02em",
    },
    "AP"
  );

  const brand = box({ display: "flex", flexDirection: "row", alignItems: "center", gap: "16px" }, [
    monogram,
    box({ display: "flex", flexDirection: "column" }, [
      box(
        { fontSize: "20px", fontWeight: 600, color: DARK.text.text, letterSpacing: "-0.01em" },
        "Andrew Padgett"
      ),
      box({ fontSize: "14px", fontWeight: 400, color: DARK.text.muted }, "apadgett.com"),
    ]),
  ]);

  const eyebrow = rawEyebrow?.trim();
  const headerChildren: SatoriNode[] = [brand];
  if (eyebrow) {
    headerChildren.push(
      box(
        {
          display: "flex",
          alignItems: "center",
          padding: "8px 18px",
          borderRadius: "9999px",
          backgroundColor: palette.soft,
          color: palette.bright,
          fontSize: "16px",
          fontWeight: 600,
          letterSpacing: "0.02em",
        },
        clampText(eyebrow, 40)
      )
    );
  }

  return box(
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    headerChildren
  );
}

function buildOgBody(title: string, description: string): SatoriNode {
  return box(
    {
      display: "flex",
      flexDirection: "column",
      gap: "18px",
      marginTop: "12px",
      marginBottom: "12px",
    },
    [
      box(
        {
          fontFamily: "Newsreader",
          fontWeight: 500,
          fontSize: `${titleFontSize(title)}px`,
          lineHeight: 1.14,
          letterSpacing: "-0.025em",
          color: DARK.text.text,
        },
        title
      ),
      box(
        {
          fontSize: "22px",
          fontWeight: 400,
          lineHeight: 1.48,
          color: DARK.text.textSecondary,
          maxWidth: "960px",
        },
        description
      ),
    ]
  );
}

function buildOgFooter(palette: ResolvedOgPalette, meta: string): SatoriNode {
  const metaLeft = box(
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      gap: "12px",
      fontSize: "16px",
      color: DARK.text.muted,
    },
    [
      box({
        width: "10px",
        height: "10px",
        borderRadius: "9999px",
        backgroundColor: palette.base,
      }),
      box({ color: DARK.text.textSecondary, fontWeight: 600 }, meta),
    ]
  );

  return box(
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      paddingTop: "22px",
      borderTop: `1px solid ${DARK.borders.border}`,
    },
    [metaLeft]
  );
}

export async function renderOgSvg(input: OgCardInput): Promise<string> {
  const palette = resolveOgPalette(input.accent);
  const title = clampText(input.title, 96);
  const description = clampText(input.description, 235);
  const trimmedMeta = input.meta?.trim();
  const meta = trimmedMeta ? clampText(trimmedMeta, 68) : "Minneapolis, MN";

  const cardInner = box(
    {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      margin: "42px 48px",
    },
    [
      buildOgHeader(palette, input.eyebrow),
      buildOgBody(title, description),
      buildOgFooter(palette, meta),
    ]
  );

  const card = box(
    {
      width: "1128px",
      height: "558px",
      display: "flex",
      flexDirection: "column",
      borderRadius: "28px",
      backgroundColor: DARK.surfaces.surface,
      border: `1px solid ${DARK.borders.borderStrong}`,
      boxShadow: `0 24px 64px ${DARK.surfaces.surfaceGlass}`,
    },
    cardInner
  );

  const root = box(
    {
      width: "1200px",
      height: "630px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: DARK.surfaces.bg,
      backgroundImage: `radial-gradient(circle at 14% 10%, ${palette.glowPrimary} 0%, transparent 52%), radial-gradient(circle at 88% 92%, ${palette.glowSecondary} 0%, transparent 48%)`,
      fontFamily: "Plus Jakarta Sans",
      color: DARK.text.text,
    },
    card
  );

  return satori(root as unknown as Parameters<typeof satori>[0], {
    width: 1200,
    height: 630,
    fonts: loadFonts(),
  });
}

export async function renderOgPng(input: OgCardInput): Promise<Buffer> {
  const svg = await renderOgSvg(input);
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}
