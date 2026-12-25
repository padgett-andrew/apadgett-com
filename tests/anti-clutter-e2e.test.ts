import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DECISION_LAB_STUDIES } from "../src/data/decision-lab-studies";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");
const PILL_RE = /class="[^"]*\bpill(?:-[a-z0-9-]+)?\b/;
const TW_PILL_RE =
  /<(span|div|p)\b[^>]*\bclass="([^"]*\brounded-full\b[^"]*)"[^>]*>([\s\S]*?)<\/\1>/gi;
const DEMO_PAGES = ["index.html", "projects/index.html", "projects/personal-finance/index.html"];
const INDEX_PAGES = ["index.html", "projects/index.html", "cv/index.html"];
const PROJECTS = [
  ["personal-finance", "Household Finance"],
  ["decision-lab", "Decision Lab"],
  ["weather", "Weather"],
  ["macros", "Macros"],
  ["kantorei", "Kantorei"],
] as const;
const ESSAYS = [
  "building-production-software-with-ai-agents",
  "creative-destruction-and-ai",
  "invert-the-burden-of-proof",
  "rebuilding-kantorei",
  "zero-port-self-hosting-and-mechanical-dr",
] as const;
const STUDY_SLUGS = DECISION_LAB_STUDIES.map((s) => s.slug);
const ALL_HTML_PAGES = [
  "index.html",
  "404.html",
  "cv/index.html",
  "projects/index.html",
  "writing/index.html",
  ...PROJECTS.map(([s]) => `projects/${s}/index.html`),
  ...STUDY_SLUGS.map((s) => `projects/decision-lab/${s}/index.html`),
  ...ESSAYS.map((s) => `writing/${s}/index.html`),
];
const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&#38;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&rsquo;": "’",
  "&lsquo;": "‘",
  "&ndash;": "–",
  "&mdash;": "—",
  "&middot;": "·",
  "&rarr;": "→",
  "&larr;": "←",
  "&nearr;": "↗",
  "&minus;": "−",
  "&deg;": "°",
  "&copy;": "©",
  "&le;": "≤",
  "&ge;": "≥",
  "&nbsp;": " ",
};

const readDist = (rel: string) => fs.readFileSync(path.join(distDir, rel), "utf8");
const readRepo = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");
const frontmatter = (raw: string) => raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";

function collectFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...collectFiles(full, exts));
    else if (exts.some((ext) => e.name.endsWith(ext))) out.push(full);
  }
  return out;
}

function extractTag(html: string, re: RegExp, label: string): string {
  const m = html.match(re);
  expect(m, `missing ${label}`).not.toBeNull();
  return m?.[1] ?? "";
}
const extractHead = (html: string) =>
  extractTag(html, /<head\b[^>]*>([\s\S]*?)<\/head>/i, "<head>");
const extractBody = (html: string) =>
  extractTag(html, /<body\b[^>]*>([\s\S]*?)<\/body>/i, "<body>");
const extractMain = (html: string) =>
  extractTag(html, /<main\b(?=[^>]*\bid="main-content")[^>]*>([\s\S]*?)<\/main>/i, "<main>");
const extractSiteFooter = (html: string) =>
  extractTag(html, /<\/main>\s*(<footer\b[^>]*>[\s\S]*?<\/footer>)/i, "site <footer>");
const mainOf = (rel: string) => extractMain(readDist(rel));
const ogAltOf = (rel: string) =>
  extractTag(readDist(rel), /property="og:image:alt"\s+content="([^"]+)"/i, `${rel} alt`);
const visibleText = (fragment: string) =>
  fragment
    .replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>/gi, " ")
    .replace(/&(?:#\d+|[a-z]+);/gi, (ent) => ENTITIES[ent.toLowerCase()] ?? ent)
    .replace(/\s+/g, " ")
    .trim();
const findTailwindPills = (fragment: string) =>
  Array.from(fragment.matchAll(TW_PILL_RE))
    .filter(
      (m) => /\b(?:px-|p-|bg-[a-z-]+-soft\b)/.test(m[2] ?? "") || visibleText(m[3] ?? "").length > 0
    )
    .map((m) => m[0]);

describe("Anti-clutter & editorial hygiene", () => {
  it("omits category pills, pre-heading tags, dead frontmatter fields, and stale project-ui module", () => {
    for (const [rel, headingTag, expectedArticles] of [
      ["index.html", /<h3\b/i, 5],
      ["projects/index.html", /<h3\b/i, 4],
    ] as const) {
      const main = mainOf(rel);
      expect(main, rel).not.toMatch(PILL_RE);
      expect(findTailwindPills(main), rel).toEqual([]);
      const articles = Array.from(
        main.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi),
        (m) => m[1] ?? ""
      );
      expect(articles, rel).toHaveLength(expectedArticles);
      for (const art of articles) {
        const headingIdx = art.search(headingTag);
        expect(headingIdx, rel).toBeGreaterThanOrEqual(0);
        const beforeHeading = art.slice(0, headingIdx);
        expect(visibleText(beforeHeading), rel).toBe("");
        expect(beforeHeading, rel).not.toMatch(/<(?:span|p)\b/i);
      }
    }

    for (const [slug] of PROJECTS) {
      const main = mainOf(`projects/${slug}/index.html`);
      expect(main, slug).not.toMatch(PILL_RE);
      expect(findTailwindPills(main), slug).toEqual([]);
      expect(ogAltOf(`projects/${slug}/index.html`), slug).not.toMatch(
        /—\s*(?:Finance|Weather|Fitness|Nonprofit|Decision Science)\b/i
      );
      expect(frontmatter(readRepo(`src/content/projects/${slug}.md`)), slug).not.toMatch(
        /^(?:category|timeframe|demoNote|privacyNote|demoCode|proofSignal)\s*:/m
      );
    }

    expect(fs.existsSync(path.join(rootDir, "src", "lib", "project-ui.ts"))).toBe(false);
    expect(readRepo("src/content.config.ts")).not.toMatch(
      /\b(?:category|timeframe|demoNote|privacyNote|demoCode|proofSignal)\b/
    );
  });

  it("strips boilerplate disclaimers, proof-signal pills, swipe hints, duplicate RSS, filler eyebrows, dead Demo code, and codenames", () => {
    const banned = [
      /sample\s+household/i,
      /resets\s+daily/i,
      /Screenshots show sample household data/i,
      /Portal screenshot uses sample choir data/i,
      /Screenshots show sample demo data/i,
      /Warm Midnight Sanctuary|Alabaster Linen/i,
      /\bInstant sandbox\b/i,
      /\bZero-login live app\b/i,
      /\bInstant edge demo\b/i,
      /\bInteractive WASM lab\b/i,
      /\bLive nonprofit & demo portal\b/i,
      /\bflagship\b/i,
      /\bstudio\b/i,
      /\b(?:10-repo|ten-repository)\b/i,
      /\bReal-World Community\b/i,
    ];
    for (const rel of ALL_HTML_PAGES) {
      const html = readDist(rel);
      const head = extractHead(html);
      const text = visibleText(extractBody(html));
      const main = extractMain(html);
      for (const re of banned) expect(text, `${rel} ${re}`).not.toMatch(re);
      expect(head, `${rel} meta flagship/studio`).not.toMatch(/\b(?:flagship|studio)\b/i);
      expect(main, rel).not.toMatch(PILL_RE);
      expect(findTailwindPills(main), rel).toEqual([]);
      expect(/\b(we|our|ours|ourselves)\b/i.test(visibleText(main)), `plural voice in ${rel}`).toBe(
        false
      );
    }

    for (const rel of DEMO_PAGES) {
      const main = mainOf(rel);
      expect(main, rel).toContain('href="https://finance-demo.apadgett.com/"');
      expect(visibleText(main), rel).not.toContain("Demo code:");
    }
    for (const slug of ["kantorei", "decision-lab", "macros", "weather"]) {
      expect(visibleText(mainOf(`projects/${slug}/index.html`)), slug).not.toContain("Demo code:");
    }

    const writingMain = mainOf("writing/index.html");
    expect(writingMain).not.toContain('href="/rss.xml"');
    expect(visibleText(writingMain)).not.toMatch(/\bRSS\b/);
    for (const slug of ESSAYS) {
      const main = mainOf(`writing/${slug}/index.html`);
      const article = extractTag(main, /<article\b[^>]*>([\s\S]*?)<\/article>/i, `${slug} article`);
      const header = extractTag(main, /<header\b[^>]*>([\s\S]*?)<\/header>/i, `${slug} header`);
      expect(article, slug).not.toContain('href="/rss.xml"');
      expect(visibleText(article), slug).not.toMatch(/\bRSS\b/);
      expect(header, slug).not.toMatch(/\buppercase\b|tracking-\[0\.12em\]/);
      expect(main, slug).not.toContain("editorial-chart-kicker");
    }

    const cvMain = mainOf("cv/index.html");
    expect(visibleText(cvMain.slice(0, cvMain.indexOf("<h1")))).toBe("");
    expect(visibleText(cvMain)).not.toMatch(/Curriculum Vitae/i);
    expect(cvMain.slice(cvMain.indexOf(">Skills<"))).not.toMatch(/\buppercase\b/);
    expect(visibleText(mainOf("404.html"))).not.toMatch(/\b404\b/);
    for (const rel of INDEX_PAGES) {
      expect(visibleText(mainOf(rel)), rel).not.toMatch(/Smaller Apps/i);
    }
    for (const [slug] of PROJECTS) {
      const hdr = extractTag(
        mainOf(`projects/${slug}/index.html`),
        /<header\b[^>]*>([\s\S]*?)<\/header>/i,
        slug
      );
      expect(visibleText(hdr.slice(0, hdr.indexOf("<h1"))), slug).toBe("");
    }
    expect(readRepo("src/pages/og/[...slug].png.ts")).not.toMatch(/\beyebrow\s*:/);
  });

  it("preserves Decision Lab chips, Timeout badge, CV section order, and project links", () => {
    for (const rel of INDEX_PAGES) {
      const main = mainOf(rel);
      const text = visibleText(main);
      for (const [slug, title] of PROJECTS) {
        expect(text, `${rel} ${title}`).toContain(title);
        expect(main, `${rel} ${slug}`).toContain(`href="/projects/${slug}"`);
      }
    }

    const nflMain = mainOf("projects/decision-lab/nfl-fourth-down/index.html");
    expect(nflMain.match(/data-preset="[^"]+"[^>]*class="[^"]*\blab-chip\b/g)?.length).toBe(5);
    expect(
      nflMain.match(/data-explorer-filter="[^"]+"[^>]*class="[^"]*\blab-chip\b/g)?.length
    ).toBe(4);
    expect(nflMain).toMatch(
      /title="Burned a timeout before attempting this kick"[^>]*>\s*Timeout\s*<\/span>/
    );

    const scrMain = mainOf("projects/decision-lab/screening-thresholds/index.html");
    expect(
      scrMain.match(/data-screening-preset="[^"]+"[^>]*class="[^"]*\blab-chip\b/g)?.length
    ).toBe(7);
    expect(scrMain).toContain('data-screening-preset="whole_body_mri"');
    expect(visibleText(scrMain)).not.toContain("[object Object]");

    const spiaMain = mainOf("projects/decision-lab/spia-annuities/index.html");
    expect(spiaMain.match(/data-spia-preset="[^"]+"[^>]*class="[^"]*\blab-chip\b/g)?.length).toBe(
      7
    );
    expect(spiaMain).toContain('data-spia-preset="healthy_retiree_65"');
    expect(spiaMain).toContain('data-spia-preset="early_retiree_50"');
    expect(visibleText(spiaMain)).not.toContain("[object Object]");

    const retMain = mainOf("projects/decision-lab/retirement-tax/index.html");
    expect(retMain.match(/data-ret-preset="[^"]+"[^>]*class="[^"]*\blab-chip\b/g)?.length).toBe(4);
    expect(retMain).toContain('data-ret-preset="minnesota_couple"');
    expect(visibleText(retMain)).not.toContain("[object Object]");

    const cvHtml = readDist("cv/index.html");
    expect(extractHead(cvHtml)).toMatch(
      /<meta\s+name="description"\s+content="Curriculum Vitae for Andrew Padgett[^"]*"/i
    );
    expect(visibleText(extractMain(cvHtml))).toMatch(
      /Experience[\s\S]*Projects[\s\S]*Education[\s\S]*Skills/
    );
    expect(visibleText(extractMain(cvHtml))).toContain("Rust & WebAssembly");
  });

  it("navigates all 19 built pages, checks route landmarks, and verifies every internal link resolves in dist/", () => {
    expect(
      collectFiles(distDir, [".html"])
        .map((f) => path.relative(distDir, f))
        .sort()
    ).toEqual([...ALL_HTML_PAGES].sort());

    const visited = new Set<string>();
    for (const rel of ALL_HTML_PAGES) {
      const html = readDist(rel);
      const body = extractBody(html);
      const main = extractMain(html);
      for (const nav of ["/", "/projects", "/projects/decision-lab", "/writing", "/cv"]) {
        expect(body, `${rel} nav ${nav}`).toContain(`href="${nav}"`);
      }
      expect(main.match(/<h1\b/gi)?.length, `${rel} single <h1>`).toBe(1);
      expect(body.match(/href="\/rss\.xml"/g)?.length, `${rel} single body RSS`).toBe(1);
      expect(extractSiteFooter(html), `${rel} footer RSS`).toContain('href="/rss.xml"');
      expect(body, `${rel} zero uppercase eyebrows`).not.toMatch(/\buppercase\b|tracking-\[/);

      for (const m of body.matchAll(/<a\b[^>]*\bhref="(\/[^"]*)"/gi)) {
        const clean = (m[1] ?? "").split(/[?#]/)[0] ?? "";
        visited.add(clean);
        const targets =
          clean === "/"
            ? [path.join(distDir, "index.html")]
            : [
                path.join(distDir, clean.slice(1)),
                path.join(distDir, clean.slice(1), "index.html"),
              ];
        expect(
          targets.some((p) => fs.existsSync(p) && fs.statSync(p).isFile()),
          `${rel} -> ${clean}`
        ).toBe(true);
      }
    }

    for (const route of [
      "/",
      "/projects",
      "/writing",
      "/cv",
      "/rss.xml",
      ...PROJECTS.map(([s]) => `/projects/${s}`),
      ...DECISION_LAB_STUDIES.map((s) => s.path),
      ...ESSAYS.map((s) => `/writing/${s}`),
    ]) {
      expect(visited.has(route), `unreachable ${route}`).toBe(true);
    }

    expect(visibleText(mainOf("index.html"))).toContain("Andrew Padgett");
    expect(mainOf("index.html")).toContain("data-studio-window");
    expect(mainOf("projects/index.html")).toContain("@apadgett/design");
    expect(mainOf("projects/index.html")).toContain("@apadgett/decision-engine");
    expect(mainOf("projects/index.html")).toContain("@apadgett/standards");
    expect(mainOf("projects/index.html")).toContain('id="infrastructure"');
    expect(mainOf("projects/decision-lab/index.html")).toContain('id="decision-lab"');
    expect(mainOf("projects/decision-lab/nfl-fourth-down/index.html")).toContain(
      'id="decision-lab"'
    );
    expect(mainOf("projects/decision-lab/screening-thresholds/index.html")).toContain(
      'id="screening-lab"'
    );
    expect(mainOf("projects/decision-lab/spia-annuities/index.html")).toContain('id="spia-lab"');
    expect(mainOf("projects/decision-lab/retirement-tax/index.html")).toContain(
      'id="retirement-lab"'
    );
    expect(visibleText(mainOf("404.html"))).toContain("Page not found");
  });
});
