import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { projectGalleries } from "../src/data/project-screens";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");

const readDist = (rel: string) => fs.readFileSync(path.join(distDir, rel), "utf8");
const readRepo = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

function collectHtmlFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectHtmlFiles(full));
    else if (entry.name.endsWith(".html")) results.push(full);
  }
  return results;
}

function extractRuleRadiusPx(css: string, selector: string): number {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const ruleRe = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`, "m");
  const rule = css.match(ruleRe)?.[1] ?? "";
  const radiusMatch = rule.match(/border-radius:\s*(\d+)px\s*;/);
  expect(radiusMatch, `missing px border-radius for ${selector}`).not.toBeNull();
  return Number(radiusMatch![1]);
}

describe("Responsive showcase, phone framing, Desktop/Mobile toggle, LCP, and Decision Lab card", () => {
  it("keeps .phone-frame and .phone-screen corner radii gentle so corner touch targets are not clipped", () => {
    const appCss = readRepo("src/styles/app.css");
    const frameRadius = extractRuleRadiusPx(appCss, ".phone-frame");
    const screenRadius = extractRuleRadiusPx(appCss, ".phone-screen");

    expect(frameRadius).toBeLessThanOrEqual(16);
    expect(screenRadius).toBeLessThanOrEqual(10);
    expect(frameRadius).toBeGreaterThan(screenRadius);
  });

  it("renders responsive mobile phone frames, desktop screenshots, and Desktop/Mobile toggle across case studies", () => {
    for (const rel of ["index.html", "projects/index.html"]) {
      const html = readDist(rel);
      expect(html, `${rel} unlayered mobile wrapper`).toContain("preview-mobile-only");
      expect(html, `${rel} unlayered desktop wrapper`).toContain("preview-desktop-only");
      expect(html, `${rel} mobile container`).toContain("md:hidden");
      expect(html, `${rel} phone-frame`).toContain("phone-frame");
      expect(html, `${rel} phone-screen`).toContain("phone-screen");
      expect(html, `${rel} desktop container`).toMatch(/\bhidden\b[^"]*\bmd:(?:block|grid)\b/);
      expect(html, `${rel} screenshot-frame`).toContain("screenshot-frame");
    }

    const homeHtml = readDist("index.html");
    for (const [panelId, expectedMobileAsset] of [
      ["finance", "finance-mobile-today-"],
      ["weather", "weather-mobile-overview-"],
      ["macros", "macros-mobile-today-"],
    ] as const) {
      const panelMatch = homeHtml.match(
        new RegExp(
          `<div[^>]*id="studio-panel-${panelId}"[^>]*>([\\s\\S]*?)<div[^>]*border-t border-border\\/50`,
          "i"
        )
      );
      expect(panelMatch, `missing studio-panel-${panelId} in index.html`).not.toBeNull();
      const panelHtml = panelMatch![1] ?? "";
      expect(panelHtml, `studio-panel-${panelId} mobile wrapper`).toContain("preview-mobile-only");
      expect(panelHtml, `studio-panel-${panelId} phone frame`).toContain("phone-frame");
      expect(panelHtml, `studio-panel-${panelId} mobile asset`).toContain(expectedMobileAsset);
      expect(panelHtml, `studio-panel-${panelId} desktop wrapper`).toContain(
        "preview-desktop-only"
      );
    }

    const projectsHtml = readDist("projects/index.html");
    expect(projectsHtml, "projects/index.html mobile design specimen").toContain(
      "design-specimen-mobile-dark"
    );
    expect(projectsHtml, "projects/index.html mobile design specimen light").toContain(
      "design-specimen-mobile-light"
    );

    for (const slug of ["personal-finance", "kantorei", "macros", "weather"] as const) {
      const gallery = projectGalleries[slug];
      expect(gallery, `missing gallery for ${slug}`).toBeDefined();
      const html = readDist(`projects/${slug}/index.html`);
      expect(html, `${slug} gallery stage`).toContain("data-gallery-stage");
      expect(html, `${slug} desktop toggle`).toContain('data-gallery-toggle="desktop"');
      expect(html, `${slug} mobile toggle`).toContain('data-gallery-toggle="mobile"');
      expect(html, `${slug} lightbox mode toggle`).toContain('id="lightbox-mode-toggle"');
      expect(html, `${slug} desktop panel avoids conflicting Tailwind grid utility`).not.toMatch(
        /data-gallery-panel="desktop"[^>]*class="[^"]*(?:^|\s)grid(?:\s|")/
      );
      expect(html, `${slug} mobile-snap-row`).toContain('class="mobile-snap-row"');
      expect(html, `${slug} phone-frame`).toContain("phone-frame");
      expect(html, `${slug} phone-screen`).toContain("phone-screen");
      expect(html.match(/class="[^"]*\bmobile-snap-item\b/g)?.length, `${slug} mobile count`).toBe(
        gallery!.mobile.length
      );
      expect(html.match(/class="screenshot-frame"/g)?.length, `${slug} desktop count`).toBe(
        gallery!.desktop.length
      );
    }

    const appCss = readRepo("src/styles/app.css");
    const componentsIdx = appCss.indexOf("@layer components");
    const themeSwitchIdx = appCss.indexOf("/* Pure-CSS adaptive dark/light screenshot switching");
    const previewSwitchIdx = appCss.indexOf(".preview-mobile-only");
    const gallerySwitchIdx = appCss.indexOf('[data-gallery-stage][data-active-view="auto"]');
    expect(previewSwitchIdx).toBeGreaterThan(componentsIdx);
    expect(previewSwitchIdx).toBeLessThan(gallerySwitchIdx);
    expect(gallerySwitchIdx).toBeLessThan(themeSwitchIdx);
    expect(appCss.slice(componentsIdx, previewSwitchIdx)).toContain("\n}\n");
  });

  it("assigns fetchpriority=high to at most one primary visible image per HTML page (zero 4x LCP contention)", () => {
    const htmlFiles = collectHtmlFiles(distDir);
    expect(htmlFiles.length).toBeGreaterThanOrEqual(19);
    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, "utf8");
      const rel = path.relative(distDir, file);
      const highPriorityMatches = html.match(/fetchpriority="high"/gi) ?? [];
      expect(
        highPriorityMatches.length,
        `${rel} has ${highPriorityMatches.length} competing fetchpriority="high" images`
      ).toBeLessThanOrEqual(1);
    }

    expect((readDist("index.html").match(/fetchpriority="high"/gi) ?? []).length).toBe(1);
    expect((readDist("projects/index.html").match(/fetchpriority="high"/gi) ?? []).length).toBe(1);
    expect(
      (readDist("projects/personal-finance/index.html").match(/fetchpriority="high"/gi) ?? [])
        .length
    ).toBe(1);
  });

  it("routes DecisionLabCard Card #1 directly to /projects/decision-lab/nfl-fourth-down without inventory chrome", () => {
    const html = readDist("index.html");
    const cardMatch = html.match(
      /(<a\b[^>]*href="\/projects\/decision-lab\/nfl-fourth-down"[^>]*class="[^"]*tonal-panel[^"]*"[^>]*>)([\s\S]*?)<\/a>/i
    );
    expect(cardMatch, "missing direct NFL DecisionLabCard in index.html").not.toBeNull();
    expect(
      cardMatch![1],
      "index.html card anchor should not override visible text with aria-label"
    ).not.toContain("aria-label=");
    const cardHtml = cardMatch![2];

    expect(cardHtml).not.toContain("2 live studies");
    expect(cardHtml).not.toContain("NFL 4th downs & screening thresholds");
    expect(cardHtml).not.toContain("NFL 4th downs &amp; screening thresholds");
    expect(cardHtml).not.toContain("Also live:");
    expect(cardHtml).not.toContain("57.1% keeping timeout");
    expect(cardHtml).toContain("Needed to beat punt");
    expect(cardHtml).toContain("Make odds");
    expect(cardHtml).toContain("Win impact");
    expect(cardHtml).toMatch(/<svg\b[^>]*>/i);

    const screeningCardMatch = html.match(
      /(<a\b[^>]*href="\/projects\/decision-lab\/screening-thresholds"[^>]*class="[^"]*tonal-panel[^"]*"[^>]*>)([\s\S]*?)<\/a>/i
    );
    expect(screeningCardMatch, "missing screening card in index.html").not.toBeNull();
    expect(screeningCardMatch![1]).not.toContain("aria-label=");
  });
});
