import fs from "node:fs";
import { createRequire } from "node:module";
import satori, { type Font } from "satori";
import sharp from "sharp";

export type OgAccent =
  | "accent"
  | "blue"
  | "sage"
  | "plum"
  | "terracotta"
  | "cerulean"
  | "amber"
  | "teal";

export interface OgCardInput {
  title: string;
  description: string;
  eyebrow: string;
  meta?: string;
  accent?: OgAccent;
  showPaletteDots?: boolean;
}

interface AccentPalette {
  base: string;
  bright: string;
  soft: string;
  onAccent: string;
  glow: string;
}

const ACCENT_PALETTES: Record<OgAccent, AccentPalette> = {
  accent: {
    base: "#7bbbe3",
    bright: "#a3d2ee",
    soft: "rgba(123, 187, 227, 0.16)",
    onAccent: "#071520",
    glow: "rgba(123, 187, 227, 0.16)",
  },
  blue: {
    base: "#7bbbe3",
    bright: "#a3d2ee",
    soft: "rgba(123, 187, 227, 0.16)",
    onAccent: "#071520",
    glow: "rgba(123, 187, 227, 0.16)",
  },
  sage: {
    base: "#58a484",
    bright: "#83c6a7",
    soft: "rgba(88, 164, 132, 0.16)",
    onAccent: "#071a12",
    glow: "rgba(88, 164, 132, 0.16)",
  },
  terracotta: {
    base: "#d88464",
    bright: "#ebb098",
    soft: "rgba(216, 132, 100, 0.16)",
    onAccent: "#1c0c06",
    glow: "rgba(216, 132, 100, 0.16)",
  },
  cerulean: {
    base: "#6aa0cc",
    bright: "#8cc0ea",
    soft: "rgba(106, 160, 204, 0.16)",
    onAccent: "#09131d",
    glow: "rgba(106, 160, 204, 0.17)",
  },
  plum: {
    base: "#b87aa8",
    bright: "#cf99c1",
    soft: "rgba(184, 122, 168, 0.16)",
    onAccent: "#1a0d17",
    glow: "rgba(184, 122, 168, 0.16)",
  },
  amber: {
    base: "#dfb267",
    bright: "#ecc98e",
    soft: "rgba(223, 178, 103, 0.16)",
    onAccent: "#1c1205",
    glow: "rgba(223, 178, 103, 0.16)",
  },
  teal: {
    base: "#6ec2b9",
    bright: "#95d5ce",
    soft: "rgba(110, 194, 185, 0.16)",
    onAccent: "#061816",
    glow: "rgba(110, 194, 185, 0.16)",
  },
};

const SIGNATURE_DOTS = ["#7bbbe3", "#58a484", "#d88464", "#6aa0cc", "#b87aa8"] as const;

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

export async function renderOgSvg(input: OgCardInput): Promise<string> {
  const palette = ACCENT_PALETTES[input.accent ?? "blue"] ?? ACCENT_PALETTES.blue;
  const title = clampText(input.title, 96);
  const description = clampText(input.description, 235);
  const meta = input.meta ? clampText(input.meta, 68) : "Minneapolis, MN";
  const showDots = input.showPaletteDots !== false;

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
        { fontSize: "20px", fontWeight: 600, color: "#edf0f5", letterSpacing: "-0.01em" },
        "Andrew Padgett"
      ),
      box({ fontSize: "14px", fontWeight: 400, color: "#8e99ad" }, "apadgett.com"),
    ]),
  ]);

  const eyebrowPill = box(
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
    input.eyebrow
  );

  const headerRow = box(
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    [brand, eyebrowPill]
  );

  const bodyBlock = box(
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
          color: "#edf0f5",
        },
        title
      ),
      box(
        {
          fontSize: "22px",
          fontWeight: 400,
          lineHeight: 1.48,
          color: "#b6bfce",
          maxWidth: "960px",
        },
        description
      ),
    ]
  );

  const metaLeft = box(
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      gap: "12px",
      fontSize: "16px",
      color: "#8e99ad",
    },
    [
      box({
        width: "10px",
        height: "10px",
        borderRadius: "9999px",
        backgroundColor: palette.base,
      }),
      box({ color: "#b6bfce", fontWeight: 600 }, meta),
    ]
  );

  const dotsRight = showDots
    ? box(
        { display: "flex", flexDirection: "row", alignItems: "center", gap: "10px" },
        SIGNATURE_DOTS.map((hex) =>
          box({ width: "11px", height: "11px", borderRadius: "9999px", backgroundColor: hex })
        )
      )
    : box({ display: "flex" });

  const footerRow = box(
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingTop: "22px",
      borderTop: "1px solid rgba(235, 240, 250, 0.08)",
    },
    [metaLeft, dotsRight]
  );

  const cardInner = box(
    {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      margin: "42px 48px",
    },
    [headerRow, bodyBlock, footerRow]
  );

  const card = box(
    {
      width: "1128px",
      height: "558px",
      display: "flex",
      flexDirection: "column",
      borderRadius: "28px",
      backgroundColor: "#151922",
      border: "1px solid rgba(235, 240, 250, 0.1)",
      boxShadow: "0 24px 64px rgba(4, 7, 14, 0.55)",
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
      backgroundColor: "#0d1016",
      backgroundImage: `radial-gradient(circle at 14% 10%, ${palette.glow} 0%, transparent 52%), radial-gradient(circle at 88% 92%, rgba(88, 164, 132, 0.08) 0%, transparent 48%)`,
      fontFamily: "Plus Jakarta Sans",
      color: "#edf0f5",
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
