import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");

const readDist = (rel: string) => fs.readFileSync(path.join(distDir, rel), "utf8");
const readRepo = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

function extractRuleRadiusPx(css: string, selector: string): number {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const ruleRe = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`, "m");
  const rule = css.match(ruleRe)?.[1] ?? "";
  const radiusMatch = rule.match(/border-radius:\s*(\d+)px\s*;/);
  expect(radiusMatch, `missing px border-radius for ${selector}`).not.toBeNull();
  return Number(radiusMatch![1]);
}

describe("Responsive showcase, phone framing, and Decision Lab card", () => {
  it("keeps .phone-frame and .phone-screen corner radii gentle so corner touch targets are not clipped", () => {
    const appCss = readRepo("src/styles/app.css");
    const frameRadius = extractRuleRadiusPx(appCss, ".phone-frame");
    const screenRadius = extractRuleRadiusPx(appCss, ".phone-screen");

    expect(frameRadius).toBeLessThanOrEqual(16);
    expect(screenRadius).toBeLessThanOrEqual(10);
    expect(frameRadius).toBeGreaterThan(screenRadius);
  });

  it("renders responsive mobile phone frames and desktop screenshots across index, projects, and all 4 app case studies", () => {
    const appPages = [
      ["personal-finance", 6],
      ["kantorei", 2],
      ["macros", 2],
      ["weather", 2],
    ] as const;

    for (const rel of ["index.html", "projects/index.html"]) {
      const html = readDist(rel);
      expect(html, `${rel} mobile container`).toContain("md:hidden");
      expect(html, `${rel} phone-frame`).toContain("phone-frame");
      expect(html, `${rel} phone-screen`).toContain("phone-screen");
      expect(html, `${rel} desktop container`).toMatch(/\bhidden\b[^"]*\bmd:(?:block|grid)\b/);
      expect(html, `${rel} screenshot-frame`).toContain("screenshot-frame");
    }

    for (const [slug, expectedCount] of appPages) {
      const html = readDist(`projects/${slug}/index.html`);
      expect(html, `${slug} mobile container`).toContain("md:hidden");
      expect(html, `${slug} mobile-snap-row`).toContain('class="mobile-snap-row"');
      expect(html, `${slug} phone-frame`).toContain("phone-frame");
      expect(html, `${slug} phone-screen`).toContain("phone-screen");
      expect(html.match(/class="[^"]*\bmobile-snap-item\b/g)?.length, `${slug} mobile count`).toBe(
        expectedCount
      );

      expect(html, `${slug} desktop grid`).toMatch(/\bhidden\b[^"]*\bmd:grid\b/);
      expect(html.match(/class="screenshot-frame"/g)?.length, `${slug} desktop count`).toBe(
        expectedCount
      );
    }
  });

  it("keeps Decision Lab showcase cards focused on make-vs-breakeven metrics without inventory chrome", () => {
    for (const rel of ["index.html", "projects/index.html"]) {
      const html = readDist(rel);
      const cardMatch = html.match(
        /(<a\b[^>]*href="\/projects\/decision-lab"[^>]*class="[^"]*tonal-panel[^"]*"[^>]*>)([\s\S]*?)<\/a>/i
      );
      expect(cardMatch, `missing DecisionLabCard in ${rel}`).not.toBeNull();
      expect(
        cardMatch![1],
        `${rel} card anchor should not override visible text with aria-label`
      ).not.toContain("aria-label=");
      const cardHtml = cardMatch![2];

      expect(cardHtml, `${rel} omitted study eyebrow`).not.toContain("2 live studies");
      expect(cardHtml, `${rel} omitted study scope eyebrow`).not.toContain(
        "NFL 4th downs & screening thresholds"
      );
      expect(cardHtml, `${rel} omitted encoded study scope eyebrow`).not.toContain(
        "NFL 4th downs &amp; screening thresholds"
      );
      expect(cardHtml, `${rel} omitted multi-study footer`).not.toContain("Also live:");
      expect(cardHtml, `${rel} omitted timeout sublabel`).not.toContain("57.1% keeping timeout");
      expect(cardHtml, `${rel} breakeven label`).toContain("Needed to beat punt");
      expect(cardHtml, `${rel} make odds label`).toContain("Make odds");
      expect(cardHtml, `${rel} win impact label`).toContain("Win impact");
      expect(cardHtml, `${rel} visual gap bar svg`).toMatch(/<svg\b[^>]*>/i);

      const screeningCardMatch = html.match(
        /(<a\b[^>]*href="\/projects\/decision-lab\/screening-thresholds"[^>]*class="[^"]*tonal-panel[^"]*"[^>]*>)([\s\S]*?)<\/a>/i
      );
      expect(screeningCardMatch, `missing screening card in ${rel}`).not.toBeNull();
      expect(
        screeningCardMatch![1],
        `${rel} screening card anchor should not override visible text with aria-label`
      ).not.toContain("aria-label=");
    }
  });
});
