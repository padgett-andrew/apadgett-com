import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DECISION_LAB_STUDIES } from "../src/data/decision-lab-studies";
import { formatUtcDate } from "../src/lib/dates";
import { estimateReadingMinutes } from "../src/lib/reading-time";
import { buildSitemapXml } from "../src/lib/sitemap";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");
const readDist = (rel: string) => fs.readFileSync(path.join(distDir, rel), "utf8");

describe("Reading time, UTC dates, and sitemap utilities", () => {
  it("estimates reading minutes while ignoring markdown code blocks, HTML, comments, and images", () => {
    expect(estimateReadingMinutes(undefined)).toBe(1);
    expect(estimateReadingMinutes("   ")).toBe(1);
    expect(estimateReadingMinutes("Short intro paragraph.")).toBe(1);

    const words440 = Array.from({ length: 440 }, () => "word").join(" ");
    const markdown = [
      "<!-- hidden comment with many extra words words words -->",
      "```ts\nconst ignored = 'code block words'.repeat(200);\n```",
      "![chart alt text ignored](https://example.com/img.png)",
      "<figure><svg><text>ignored</text></svg></figure>",
      `[linked words](https://example.com) ${words440}`,
    ].join("\n\n");
    expect(estimateReadingMinutes(markdown)).toBe(2);
  });

  it("formats YAML UTC midnight dates identically in UTC regardless of host timezone", () => {
    const d = new Date("2026-12-18T00:00:00.000Z");
    expect(formatUtcDate(d, "short")).toBe("Dec 18, 2026");
    expect(formatUtcDate(d, "long")).toBe("December 18, 2026");
  });

  it("builds valid sitemap XML with optional YYYY-MM-DD lastmod entries", () => {
    const xml = buildSitemapXml(
      [{ path: "/" }, { path: "/writing/example", lastmod: new Date("2026-12-18T00:00:00Z") }],
      "https://apadgett.com/"
    );
    expect(xml).toContain("<loc>https://apadgett.com/</loc>");
    expect(xml).toContain("<loc>https://apadgett.com/writing/example</loc>");
    expect(xml).toContain("<lastmod>2026-12-18</lastmod>");
  });
});

describe("Built SEO, structured data, and accessibility invariants", () => {
  it("emits lastmod for essays and all centralized Decision Lab study URLs in dist/sitemap.xml", () => {
    const xml = readDist("sitemap.xml");
    for (const study of DECISION_LAB_STUDIES) {
      expect(xml).toContain(`<loc>https://apadgett.com${study.path}</loc>`);
    }
    const lastmods = xml.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) ?? [];
    expect(lastmods.length).toBeGreaterThanOrEqual(4);
  });

  it("emits noindex without canonical on 404.html and BlogPosting JSON-LD on essays", () => {
    const notFound = readDist("404.html");
    expect(notFound).toContain('<meta name="robots" content="noindex">');
    expect(notFound).not.toContain('rel="canonical"');

    const essay = readDist("writing/invert-the-burden-of-proof/index.html");
    const ldMatch = essay.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
    expect(ldMatch).not.toBeNull();
    const jsonLd = JSON.parse(ldMatch?.[1] ?? "{}") as {
      "@graph"?: Array<Record<string, unknown>>;
    };
    const postNode = jsonLd["@graph"]?.find((n) => n["@type"] === "BlogPosting");
    expect(postNode).toBeDefined();
    expect(postNode?.datePublished).toBe("2026-12-16T00:00:00.000Z");
    expect(postNode?.headline).toContain("Invert the Burden of Proof");
    expect(postNode?.image).toBe("https://apadgett.com/og/writing/invert-the-burden-of-proof.png");
  });

  it("enforces valid heading order, single Decision Lab landmark, and interactive lab ARIA semantics", () => {
    const checkNoSkippedHeading = (rel: string) => {
      const html = readDist(rel);
      const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? "";
      const levels = Array.from(main.matchAll(/<h([1-6])\b/gi), (m) => Number(m[1]));
      expect(levels[0], `${rel} starts with h1`).toBe(1);
      for (let i = 1; i < levels.length; i++) {
        const prev = levels[i - 1] ?? 1;
        const cur = levels[i] ?? 1;
        expect(cur - prev, `${rel} skipped heading h${prev} -> h${cur}`).toBeLessThanOrEqual(1);
      }
    };

    checkNoSkippedHeading("projects/index.html");
    checkNoSkippedHeading("projects/decision-lab/nfl-fourth-down/index.html");
    checkNoSkippedHeading("projects/decision-lab/screening-thresholds/index.html");
    checkNoSkippedHeading("projects/decision-lab/spia-annuities/index.html");
    checkNoSkippedHeading("projects/decision-lab/retirement-tax/index.html");

    const hub = readDist("projects/decision-lab/index.html");
    expect(hub.match(/aria-label="Decision Lab studies"/g)?.length).toBe(1);

    const nfl = readDist("projects/decision-lab/nfl-fourth-down/index.html");
    expect(nfl.match(/data-preset="[^"]+"[^>]*aria-pressed="(?:true|false)"/g)?.length).toBe(5);
    expect(
      nfl.match(/data-explorer-filter="[^"]+"[^>]*aria-pressed="(?:true|false)"/g)?.length
    ).toBe(4);
    expect(nfl).toContain('id="lab-calibration-svg"');
    expect(nfl).toContain('role="region" aria-label="2026 NFL 50-plus yard field goal attempts"');
    const loadLabels = Array.from(
      nfl.matchAll(/data-load-play="\d+"[^>]*aria-label="([^"]+)"/g),
      (m) => m[1]
    );
    expect(loadLabels).toHaveLength(34);
    expect(new Set(loadLabels).size).toBe(34);

    const scr = readDist("projects/decision-lab/screening-thresholds/index.html");
    expect(scr).toMatch(/id="scr-curve-svg"[^>]*tabindex="0"/);
    expect(scr).toMatch(/id="scr-sp2"[^>]*max="99\.9"[^>]*step="0\.1"/);
  });

  it("keeps Study 02 JS bundle decoupled from Study 01 NFL JSON and code-splits essay chart modules", () => {
    const astroDir = path.join(distDir, "_astro");
    const jsFiles = fs.readdirSync(astroDir).filter((f) => f.endsWith(".js"));
    const scrBundle = jsFiles.find((f) => f.startsWith("ScreeningLab."));
    expect(scrBundle, "missing ScreeningLab JS bundle").toBeDefined();
    if (scrBundle) {
      const content = fs.readFileSync(path.join(astroDir, scrBundle), "utf8");
      expect(content).toContain("whole_body_mri");
      expect(content).not.toContain("2026_14_BUF_GB");
    }

    expect(jsFiles.some((f) => f.startsWith("econ-charts."))).toBe(true);
    expect(jsFiles.some((f) => f.startsWith("governance-chart."))).toBe(true);
    expect(jsFiles.some((f) => f.startsWith("nfl-lambeau-chart."))).toBe(true);
    expect(jsFiles.some((f) => f.startsWith("nfl-season-charts."))).toBe(true);
  });
});
