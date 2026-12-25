import fs from "node:fs";
import path from "node:path";
import { SANCTUARY_TOKENS } from "@apadgett/design/tokens";
import { describe, expect, it } from "vitest";
import nflBundle from "../src/data/decision-lab-nfl.json";
import screeningBundle from "../src/data/decision-lab-screening.json";
import spiaBundle from "../src/data/decision-lab-spia.json";
import { type OgAccent, renderOgPng, renderOgSvg } from "../src/lib/og-image";
import { getStudyOgMetrics } from "../src/lib/og-visuals";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const LEGACY_DOTS = ["#d88464", "#6aa0cc", "#b87aa8", "#58a484"] as const;

function collectHtmlFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectHtmlFiles(fullPath));
    } else if (entry.name.endsWith(".html")) {
      results.push(fullPath);
    }
  }
  return results;
}

function assertValidOgPng(buf: Buffer, label: string): void {
  expect(buf.length, `${label} should exceed 10 KB`).toBeGreaterThan(10_000);
  expect(buf.subarray(0, 8).equals(PNG_SIGNATURE), `${label} invalid PNG signature`).toBe(true);
  const ihdrType = buf.subarray(12, 16).toString("ascii");
  expect(ihdrType, `${label} missing IHDR`).toBe("IHDR");
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  expect(width, `${label} width`).toBe(1200);
  expect(height, `${label} height`).toBe(630);
  const tail = buf.subarray(buf.length - 12);
  expect(tail.subarray(4, 8).toString("ascii"), `${label} missing IEND`).toBe("IEND");
}

describe("Build-time OpenGraph PNG generator", () => {
  it("renders a valid 1200x630 PNG buffer via Satori + Sharp without legacy signature dots or eyebrow pills", async () => {
    const [png, sageSvg] = await Promise.all([
      renderOgPng({
        title: "Applying Why Nations Fail to the AI Economy",
        description:
          "Reading Why Nations Fail alongside modern economics and finance clarifies what inclusive institutions demand as AI alters competition, capital, and work.",
        meta: "Dec 16, 2026 · 7 min",
        accent: "blue",
      }),
      renderOgSvg({
        title: "Household Finance",
        description: "Two-partner budgeting and look-through portfolio analytics.",
        accent: "sage",
      }),
    ]);

    assertValidOgPng(png, "renderOgPng() unit output");
    expect(sageSvg).not.toContain(SANCTUARY_TOKENS.dark.minerals.sage.bright);
    expect(sageSvg).not.toContain(`fill="${SANCTUARY_TOKENS.dark.minerals.sage.soft}"`);
    for (const hex of LEGACY_DOTS.filter((h) => h !== SANCTUARY_TOKENS.dark.minerals.sage.base)) {
      expect(sageSvg, `legacy dot ${hex}`).not.toContain(hex);
    }
  });

  it("handles clamping and all 8 OgAccents cleanly", async () => {
    const rep = (word: string, n: number) => Array.from({ length: n }, () => word).join(" ");
    const clampedTitle = `${rep("alpha", 15)}…`;
    const clampedDesc = `${rep("beta", 46)}…`;
    const [svgLong, svgClamped, svgNoEllipsis] = await Promise.all([
      renderOgSvg({ title: rep("alpha", 22), description: rep("beta", 56), accent: "blue" }),
      renderOgSvg({ title: clampedTitle, description: clampedDesc, accent: "blue" }),
      renderOgSvg({ title: clampedTitle.slice(0, -1), description: clampedDesc, accent: "blue" }),
    ]);
    expect(svgLong).toBe(svgClamped);
    expect(svgLong).not.toBe(svgNoEllipsis);

    const accents: ReadonlyArray<OgAccent> = [
      "accent",
      "indigo",
      "blue",
      "sage",
      "plum",
      "terracotta",
      "cerulean",
      "amber",
      "teal",
    ];
    const svgs = await Promise.all(
      accents.map((accent) =>
        renderOgSvg({ title: "Decision Lab", description: "Models.", accent })
      )
    );
    accents.forEach((accent, i) => {
      const svg = svgs[i] ?? "";
      expect(svg.startsWith("<svg") && svg.endsWith("</svg>"), accent).toBe(true);
    });
  });

  it("composites a real product UI thumbnail onto 1200x630 OG PNG cards via Sharp", async () => {
    const assetsDir = path.join(rootDir, "src", "assets", "projects");
    const sampleAsset = fs
      .readdirSync(assetsDir)
      .find((f) => f.endsWith(".webp") || f.endsWith(".png"));
    expect(sampleAsset, "expected at least one project screenshot asset").toBeTruthy();
    const previewImagePath = path.join(assetsDir, sampleAsset!);

    const [plainPng, visualPng] = await Promise.all([
      renderOgPng({
        title: "Household Finance",
        description: "Two-partner budgeting and look-through portfolio analytics.",
        accent: "sage",
      }),
      renderOgPng({
        title: "Household Finance",
        description: "Two-partner budgeting and look-through portfolio analytics.",
        accent: "sage",
        previewImagePath,
        previewLabel: "finance-demo.apadgett.com",
      }),
    ]);

    assertValidOgPng(plainPng, "plain OG PNG");
    assertValidOgPng(visualPng, "visual thumbnail OG PNG");
    expect(visualPng.equals(plainPng)).toBe(false);
  });

  it("derives Study 01-03 OG visual metrics directly from live Decision Lab JSON bundles", async () => {
    const metrics = getStudyOgMetrics();
    const nflActual = nflBundle.flagship.actual_burn_to;
    const mriSingle = screeningBundle.presets.find((p) => p.id === "whole_body_mri")!.cohort_1000
      .single_test;
    const spiaPreset = spiaBundle.presets.find((p) => p.id === "healthy_retiree_65")!;
    const spiaObserved = spiaBundle.puzzle_waterfall.find(
      (s) => s.step_id === "observed_market_uptake"
    )!;

    expect(metrics.nfl.pMakePct).toBeCloseTo(nflActual.p_make.mean * 100, 6);
    expect(metrics.nfl.breakevenPct).toBeCloseTo(nflActual.ewpa.breakeven_burn_to_pct, 6);
    expect(metrics.nfl.winImpactPct).toBeCloseTo(Math.abs(nflActual.ewpa.kick_vs_punt_pct), 6);
    expect(metrics.screening.ppvPct).toBeCloseTo(mriSingle.ppv * 100, 6);
    expect(metrics.screening.fp).toBe(Math.round(mriSingle.fp));
    expect(metrics.screening.tp).toBe(Math.round(mriSingle.tp));
    expect(metrics.spia.observedPct).toBeCloseTo(spiaObserved.optimal_annuity_share * 100, 6);
    expect(metrics.spia.optimalPct).toBe(
      Math.round(spiaPreset.optimal.optimal_annuity_share * 100)
    );
    expect(metrics.spia.gainPct).toBeCloseTo((spiaPreset.optimal.aew_optimal - 1) * 100, 6);

    for (const visualKind of ["nfl", "screening", "spia", "infra"] as const) {
      const svg = await renderOgSvg({
        title: "Decision Lab",
        description: "Models.",
        accent: "plum",
        visualKind,
      });
      expect(svg.startsWith("<svg") && svg.endsWith("</svg>"), visualKind).toBe(true);
    }
  });

  it("falls back to profile.location for whitespace-only meta and trims/clamps padded custom meta", async () => {
    const baseInput = {
      title: "Household Finance",
      description: "Two-partner budgeting and look-through portfolio analytics.",
      accent: "indigo" as const,
    };
    const longPaddedMeta = `  ${Array.from({ length: 14 }, () => "minneapolis").join(" ")}  `;
    const expectedClampedMeta = `${Array.from({ length: 5 }, () => "minneapolis").join(" ")}…`;

    const [
      svgDefault,
      svgOmitted,
      svgEmpty,
      svgSpaces,
      svgTabNewline,
      svgCustom,
      svgCustomPadded,
      svgLongPadded,
      svgLongExpected,
      svgNoDescSpaces,
      svgNoDescDefault,
    ] = await Promise.all([
      renderOgSvg({ ...baseInput, meta: "Minneapolis, MN" }),
      renderOgSvg(baseInput),
      renderOgSvg({ ...baseInput, meta: "" }),
      renderOgSvg({ ...baseInput, meta: "   " }),
      renderOgSvg({ ...baseInput, meta: "\t\n  " }),
      renderOgSvg({ ...baseInput, meta: "Custom Meta" }),
      renderOgSvg({ ...baseInput, meta: "  Custom Meta  " }),
      renderOgSvg({ ...baseInput, meta: longPaddedMeta }),
      renderOgSvg({ ...baseInput, meta: expectedClampedMeta }),
      renderOgSvg({ title: "Test", description: "", meta: "   ", accent: "indigo" }),
      renderOgSvg({ title: "Test", description: "", meta: "Minneapolis, MN", accent: "indigo" }),
    ]);

    expect(svgOmitted).toBe(svgDefault);
    expect(svgEmpty).toBe(svgDefault);
    expect(svgSpaces).toBe(svgDefault);
    expect(svgTabNewline).toBe(svgDefault);

    expect(svgSpaces).not.toMatch(/<text\b[^>]*>\s*<\/text>/i);
    expect(svgTabNewline).not.toMatch(/<text\b[^>]*>\s*<\/text>/i);
    expect(svgNoDescSpaces).toBe(svgNoDescDefault);
    expect(svgNoDescSpaces.toLowerCase()).toContain(
      `fill="${SANCTUARY_TOKENS.dark.text.textSecondary.toLowerCase()}"`
    );

    expect(svgCustomPadded).toBe(svgCustom);
    expect(svgCustomPadded).not.toBe(svgDefault);
    expect(svgLongPadded).toBe(svgLongExpected);
    expect(svgLongPadded).not.toBe(svgDefault);
  });

  it("wires valid 1200x630 OG PNG cards and summary_large_image onto every built HTML page", () => {
    const htmlFiles = collectHtmlFiles(distDir);
    expect(htmlFiles.length).toBeGreaterThanOrEqual(19);

    const verifiedImages = new Set<string>();

    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, "utf8");
      const rel = path.relative(distDir, file);

      const ogImgMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i);
      expect(ogImgMatch, `missing og:image in ${rel}`).not.toBeNull();
      expect(html, `missing og:image:width in ${rel}`).toContain(
        '<meta property="og:image:width" content="1200">'
      );
      expect(html, `missing og:image:height in ${rel}`).toContain(
        '<meta property="og:image:height" content="630">'
      );
      expect(html, `missing twitter:card summary_large_image in ${rel}`).toContain(
        '<meta name="twitter:card" content="summary_large_image">'
      );

      const imgUrl = new URL(ogImgMatch?.[1] ?? "");
      expect(imgUrl.pathname.startsWith("/og/"), `unexpected og:image path in ${rel}`).toBe(true);
      expect(imgUrl.pathname.endsWith(".png"), `non-PNG og:image in ${rel}`).toBe(true);

      const assetPath = path.join(distDir, imgUrl.pathname.replace(/^\/+/, ""));
      expect(fs.existsSync(assetPath), `missing built OG asset ${imgUrl.pathname}`).toBe(true);

      if (!verifiedImages.has(assetPath)) {
        assertValidOgPng(fs.readFileSync(assetPath), imgUrl.pathname);
        verifiedImages.add(assetPath);
      }
    }

    expect(verifiedImages.size).toBe(18);
  });
});
