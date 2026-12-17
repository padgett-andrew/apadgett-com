import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderOgPng } from "../src/lib/og-image";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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
  it("renders a valid 1200x630 PNG buffer via Satori + Sharp", async () => {
    const png = await renderOgPng({
      title: "Applying Why Nations Fail to the AI Economy",
      description:
        "Reading Why Nations Fail alongside modern economics and finance clarifies what inclusive institutions demand as AI alters competition, capital, and work.",
      eyebrow: "Economics",
      meta: "Dec 16, 2026 · 7 min read",
      accent: "blue",
    });

    assertValidOgPng(png, "renderOgPng() unit output");
  });

  it("wires valid 1200x630 OG PNG cards and summary_large_image onto every built HTML page", () => {
    const htmlFiles = collectHtmlFiles(distDir);
    expect(htmlFiles.length).toBeGreaterThanOrEqual(10);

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

      const imgUrl = new URL(ogImgMatch![1]);
      expect(imgUrl.pathname.startsWith("/og/"), `unexpected og:image path in ${rel}`).toBe(true);
      expect(imgUrl.pathname.endsWith(".png"), `non-PNG og:image in ${rel}`).toBe(true);

      const assetPath = path.join(distDir, imgUrl.pathname.replace(/^\/+/, ""));
      expect(fs.existsSync(assetPath), `missing built OG asset ${imgUrl.pathname}`).toBe(true);

      if (!verifiedImages.has(assetPath)) {
        assertValidOgPng(fs.readFileSync(assetPath), imgUrl.pathname);
        verifiedImages.add(assetPath);
      }
    }

    expect(verifiedImages.size).toBeGreaterThanOrEqual(12);
  });
});
