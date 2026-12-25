import fs from "node:fs";
import { createRequire } from "node:module";
import satori, { type Font } from "satori";
import sharp from "sharp";
import { profile } from "../data/profile";
import {
  box,
  buildPreviewFrame,
  buildVisualPanel,
  DARK,
  type OgAccent,
  type OgVisualKind,
  PREVIEW_HEIGHT,
  PREVIEW_LEFT,
  PREVIEW_TOP,
  PREVIEW_WIDTH,
  type ResolvedOgPalette,
  resolveOgPalette,
  type SatoriNode,
} from "./og-visuals";

export type { OgAccent, OgVisualKind };

export interface OgCardInput {
  title: string;
  description: string;
  meta?: string;
  accent?: OgAccent;
  previewImagePath?: string;
  previewLabel?: string;
  visualKind?: OgVisualKind;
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

function titleFontSize(title: string, compact: boolean): number {
  if (compact) {
    if (title.length <= 24) return 46;
    if (title.length <= 44) return 40;
    return 34;
  }
  if (title.length <= 32) return 56;
  if (title.length <= 54) return 46;
  return 40;
}

function buildOgHeader(palette: ResolvedOgPalette): SatoriNode {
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
    profile.monogram
  );

  const brand = box({ display: "flex", flexDirection: "row", alignItems: "center", gap: "16px" }, [
    monogram,
    box({ display: "flex", flexDirection: "column" }, [
      box(
        { fontSize: "20px", fontWeight: 600, color: DARK.text.text, letterSpacing: "-0.01em" },
        profile.name
      ),
      box({ fontSize: "14px", fontWeight: 400, color: DARK.text.muted }, "apadgett.com"),
    ]),
  ]);

  return box(
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    [brand]
  );
}

function buildOgBody(title: string, description: string, compact: boolean): SatoriNode {
  return box(
    {
      display: "flex",
      flexDirection: "column",
      gap: compact ? "14px" : "18px",
      marginTop: "12px",
      marginBottom: "12px",
    },
    [
      box(
        {
          fontFamily: "Newsreader",
          fontWeight: 500,
          fontSize: `${titleFontSize(title, compact)}px`,
          lineHeight: 1.14,
          letterSpacing: "-0.025em",
          color: DARK.text.text,
        },
        title
      ),
      box(
        {
          fontSize: compact ? "18px" : "22px",
          fontWeight: 400,
          lineHeight: 1.48,
          color: DARK.text.textSecondary,
          maxWidth: compact ? "504px" : "960px",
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
  const hasPreviewImage = Boolean(input.previewImagePath && fs.existsSync(input.previewImagePath));
  const hasSplitVisual = hasPreviewImage || Boolean(input.visualKind);
  const title = clampText(input.title, hasSplitVisual ? 68 : 96);
  const description = clampText(input.description, hasSplitVisual ? 205 : 235);
  const trimmedMeta = input.meta?.trim();
  const meta = trimmedMeta ? clampText(trimmedMeta, 68) : profile.location;

  const leftColumn = box(
    {
      width: hasSplitVisual ? "512px" : "100%",
      flex: hasSplitVisual ? "0 0 512px" : 1,
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
    },
    [
      buildOgHeader(palette),
      buildOgBody(title, description, hasSplitVisual),
      buildOgFooter(palette, meta),
    ]
  );

  const rightColumn = hasPreviewImage
    ? buildPreviewFrame(palette, input.previewLabel ?? meta)
    : input.visualKind
      ? buildVisualPanel(input.visualKind, palette)
      : null;

  const cardInner = box(
    {
      flex: 1,
      display: "flex",
      flexDirection: hasSplitVisual ? "row" : "column",
      justifyContent: "space-between",
      gap: hasSplitVisual ? "36px" : "0px",
      margin: hasSplitVisual ? "36px 40px" : "42px 48px",
    },
    rightColumn ? [leftColumn, rightColumn] : [leftColumn]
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

async function buildRoundedPreviewThumbnail(imagePath: string): Promise<Buffer> {
  const maskSvg = Buffer.from(
    `<svg width="${PREVIEW_WIDTH}" height="${PREVIEW_HEIGHT}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${PREVIEW_WIDTH}" height="${PREVIEW_HEIGHT}" rx="12" ry="12" fill="white"/></svg>`
  );

  return sharp(imagePath)
    .resize(PREVIEW_WIDTH, PREVIEW_HEIGHT, { fit: "cover", position: "top" })
    .composite([{ input: maskSvg, blend: "dest-in" }])
    .png()
    .toBuffer();
}

export async function renderOgPng(input: OgCardInput): Promise<Buffer> {
  const svg = await renderOgSvg(input);
  const basePng = await sharp(Buffer.from(svg)).png().toBuffer();

  if (input.previewImagePath && fs.existsSync(input.previewImagePath)) {
    const thumb = await buildRoundedPreviewThumbnail(input.previewImagePath);
    return sharp(basePng)
      .composite([{ input: thumb, left: PREVIEW_LEFT, top: PREVIEW_TOP }])
      .png({ compressionLevel: 9 })
      .toBuffer();
  }

  return sharp(basePng).png({ compressionLevel: 9 }).toBuffer();
}
