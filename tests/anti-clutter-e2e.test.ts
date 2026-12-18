import fs from "node:fs";
import path from "node:path";
import { SANCTUARY_TOKENS } from "@apadgett/design/tokens";
import { describe, expect, it } from "vitest";
import { type OgAccent, renderOgPng, renderOgSvg } from "../src/lib/og-image";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PILL_RE = /class="[^"]*\bpill(?:-[a-z0-9-]+)?\b/;
const TW_PILL_RE =
  /<(span|div|p)\b[^>]*\bclass="([^"]*\brounded-full\b[^"]*)"[^>]*>([\s\S]*?)<\/\1>/gi;
const LEGACY_DOTS = ["#d88464", "#6aa0cc", "#b87aa8", "#58a484"] as const;
const DEMO_PAGES = ["index.html", "projects/index.html", "projects/personal-finance/index.html"];
const INDEX_PAGES = ["index.html", "projects/index.html", "cv/index.html"];
const PROJECTS = [
  ["personal-finance", "Household Finance"],
  ["kantorei", "Kantorei"],
  ["decision-lab", "Decision Lab"],
  ["macros", "Macros"],
  ["weather", "Minneapolis Weather"],
] as const;
const ESSAYS = [
  "building-production-software-with-ai-agents",
  "creative-destruction-and-ai",
  "invert-the-burden-of-proof",
  "rebuilding-kantorei",
] as const;
const DECISION_LAB_STUDIES = ["nfl-fourth-down", "screening-thresholds"] as const;
const ALL_HTML_PAGES = [
  "index.html",
  "404.html",
  "cv/index.html",
  "projects/index.html",
  "writing/index.html",
  ...PROJECTS.map(([s]) => `projects/${s}/index.html`),
  ...DECISION_LAB_STUDIES.map((s) => `projects/decision-lab/${s}/index.html`),
  ...ESSAYS.map((s) => `writing/${s}/index.html`),
];
const OG_PNG_PATHS = [
  "og/home.png",
  "og/projects.png",
  "og/writing.png",
  "og/cv.png",
  ...PROJECTS.map(([s]) => `og/projects/${s}.png`),
  ...DECISION_LAB_STUDIES.map((s) => `og/projects/decision-lab/${s}.png`),
  ...ESSAYS.map((s) => `og/writing/${s}.png`),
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

function assertValidOgPng(buf: Buffer, label: string): void {
  expect(buf.length, `${label} size`).toBeGreaterThan(10_000);
  expect(buf.subarray(0, 8).equals(PNG_SIG), `${label} PNG magic`).toBe(true);
  expect(buf.subarray(12, 16).toString("ascii"), `${label} IHDR`).toBe("IHDR");
  expect([buf.readUInt32BE(16), buf.readUInt32BE(20)], `${label} dims`).toEqual([1200, 630]);
  expect(
    buf
      .subarray(buf.length - 12)
      .subarray(4, 8)
      .toString("ascii"),
    `${label} IEND`
  ).toBe("IEND");
}

describe("Tier 1 — Feature Coverage (AC-T1-1..20)", () => {
  it("F3 (AC-T1-1..5): removes category .pill/Tailwind badges, pre-heading card tags, og:image:alt labels, project-ui.ts & category schema", () => {
    for (const rel of ["index.html", "projects/index.html"]) {
      const main = mainOf(rel);
      expect(main, rel).not.toMatch(PILL_RE);
      expect(findTailwindPills(main), rel).toEqual([]);
      const articles = Array.from(
        main.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi),
        (m) => m[1] ?? ""
      );
      expect(articles, rel).toHaveLength(PROJECTS.length);
      for (const art of articles) {
        const h3Idx = art.search(/<h3\b/i);
        expect(h3Idx, rel).toBeGreaterThanOrEqual(0);
        const beforeH3 = art.slice(0, h3Idx);
        expect(visibleText(beforeH3), rel).toBe("");
        expect(beforeH3, rel).not.toMatch(/<(?:span|p)\b/i);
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
        /^category\s*:/m
      );
    }
    expect(fs.existsSync(path.join(rootDir, "src", "lib", "project-ui.ts"))).toBe(false);
    expect(readRepo("src/content.config.ts")).not.toMatch(/\bcategory\s*:/);
  });

  it("F4 (AC-T1-6..10): removes resets-daily/sample-data disclaimers & schema fields while keeping Demo code: DEMO", () => {
    const banned = [
      /sample\s+household/i,
      /resets\s+daily/i,
      /Screenshots show sample household data/i,
      /Portal screenshot uses sample choir data/i,
      /Screenshots show sample demo data/i,
    ];
    for (const rel of ALL_HTML_PAGES) {
      const text = visibleText(extractBody(readDist(rel)));
      for (const re of banned) expect(text, `${rel} ${re}`).not.toMatch(re);
    }
    const dlMain = mainOf("projects/decision-lab/index.html");
    expect(visibleText(dlMain)).not.toMatch(/Data:\s*public\s+nflverse/i);
    const afterLab = dlMain.slice(dlMain.indexOf('id="decision-lab"'));
    expect(
      afterLab.slice(afterLab.indexOf("</section>"), afterLab.indexOf("prose-editorial"))
    ).not.toMatch(/<p\b/i);
    expect(readRepo("src/content.config.ts")).not.toMatch(/\b(?:demoNote|privacyNote)\b/);
    for (const [slug] of PROJECTS) {
      expect(frontmatter(readRepo(`src/content/projects/${slug}.md`)), slug).not.toMatch(
        /^(?:demoNote|privacyNote)\s*:/m
      );
    }
    for (const rel of DEMO_PAGES) {
      const main = mainOf(rel);
      expect(main, rel).toMatch(/Demo code:\s*<code\b[^>]*>\s*DEMO\s*<\/code>/);
      expect(visibleText(main), rel).toMatch(/Demo code:\s*DEMO\b/);
    }
  });

  it("F5 (AC-T1-11..15): strips Swipe hint, duplicate RSS, filler subtitles, CV/404/lab/timeframe eyebrows & chart kickers", () => {
    const pfMain = mainOf("projects/personal-finance/index.html");
    expect(pfMain).not.toContain("Swipe &rarr;");
    expect(visibleText(pfMain)).not.toContain("Swipe →");
    expect(pfMain).toContain('class="mobile-snap-row"');
    expect(pfMain.match(/<figure\b[^>]*class="[^"]*\bmobile-snap-item\b/g)?.length).toBe(6);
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
    expect(readRepo("src/styles/editorial-visuals.css")).not.toContain(".editorial-chart-kicker");
    const projectsMain = mainOf("projects/index.html");
    expect(
      projectsMain.slice(projectsMain.indexOf("</h1>"), projectsMain.indexOf("<article"))
    ).not.toMatch(/<p\b/i);
    expect(
      writingMain.slice(writingMain.indexOf("</h1>"), writingMain.indexOf('href="/writing/'))
    ).not.toMatch(/<p\b/i);
    const cvMain = mainOf("cv/index.html");
    expect(visibleText(cvMain.slice(0, cvMain.indexOf("<h1")))).toBe("");
    expect(visibleText(cvMain)).not.toMatch(/Curriculum Vitae/i);
    expect(cvMain.slice(cvMain.indexOf(">Skills<"))).not.toMatch(/\buppercase\b/);
    for (const rel of INDEX_PAGES)
      expect(visibleText(mainOf(rel)), rel).not.toMatch(/Smaller Apps/i);
    for (const [slug] of PROJECTS) {
      const hdr = extractTag(
        mainOf(`projects/${slug}/index.html`),
        /<header\b[^>]*>([\s\S]*?)<\/header>/i,
        slug
      );
      expect(visibleText(hdr.slice(0, hdr.indexOf("<h1"))), slug).toBe("");
    }
    expect(visibleText(mainOf("projects/macros/index.html"))).not.toContain(
      "with destructive account actions locked"
    );
    const notFoundMain = mainOf("404.html");
    expect(visibleText(notFoundMain.slice(0, notFoundMain.indexOf("<h1")))).toBe("");
    expect(visibleText(notFoundMain)).not.toMatch(/\b404\b/);
    for (const rel of ["index.html", "projects/index.html"]) {
      expect(visibleText(mainOf(rel)), rel).not.toContain("Packers vs. Bills");
    }
  });

  it("F6 (AC-T1-16..20): omits OG pill & SIGNATURE_DOTS when eyebrow omitted, checks route config & all 12 built PNGs", async () => {
    const [sageSvg, blueSvg, bluePng] = await Promise.all([
      renderOgSvg({
        title: "Household Finance",
        description: "Two-partner budgeting.",
        accent: "sage",
      }),
      renderOgSvg({
        title: "Projects",
        description: "Apps and tools by Andrew Padgett.",
        accent: "blue",
      }),
      renderOgPng({
        title: "Projects",
        description: "Apps and tools by Andrew Padgett.",
        accent: "blue",
      }),
    ]);
    expect(sageSvg).not.toContain(SANCTUARY_TOKENS.dark.minerals.sage.bright);
    expect(sageSvg).not.toContain(`fill="${SANCTUARY_TOKENS.dark.minerals.sage.soft}"`);
    assertValidOgPng(bluePng, "renderOgPng(Projects)");
    for (const hex of LEGACY_DOTS) expect(blueSvg, `legacy dot ${hex}`).not.toContain(hex);

    const ogRouteSrc = readRepo("src/pages/og/[...slug].png.ts");
    expect(ogRouteSrc).not.toMatch(/\beyebrow\s*:/);
    for (const banned of ['"Overview"', '"Curriculum Vitae"', "project.data.category"])
      expect(ogRouteSrc).not.toContain(banned);

    expect(OG_PNG_PATHS.length).toBe(15);
    for (const rel of OG_PNG_PATHS) {
      const full = path.join(distDir, rel);
      expect(fs.existsSync(full), `missing ${rel}`).toBe(true);
      assertValidOgPng(fs.readFileSync(full), rel);
    }
  });
});

describe("Tier 2 — Boundary & Corner Cases (AC-T2-1..20)", () => {
  it("F3 (AC-T2-1..5): preserves project links, Decision Lab chips & TO badge, zero stale imports, og:image:alt & adaptive images", () => {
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
      /title="Burned a timeout before attempting this kick"[^>]*>\s*TO\s*<\/span>/
    );

    const scrMain = mainOf("projects/decision-lab/screening-thresholds/index.html");
    expect(
      scrMain.match(/data-screening-preset="[^"]+"[^>]*class="[^"]*\blab-chip\b/g)?.length
    ).toBe(7);
    expect(scrMain).toContain('data-screening-preset="whole_body_mri"');
    expect(visibleText(scrMain)).not.toContain("[object Object]");

    for (const file of collectFiles(path.join(rootDir, "src"), [".ts", ".astro", ".js", ".css"])) {
      expect(fs.readFileSync(file, "utf8"), path.relative(rootDir, file)).not.toMatch(
        /project-ui|accentPillClass/
      );
    }
    for (const [slug, title] of PROJECTS) {
      const alt = ogAltOf(`projects/${slug}/index.html`);
      expect(alt).toContain(title);
      expect(alt).toContain("Andrew Padgett");
    }
    for (const rel of [
      ...DEMO_PAGES,
      "projects/macros/index.html",
      "projects/weather/index.html",
    ]) {
      const main = mainOf(rel);
      expect(main, rel).toContain("theme-img-dark");
      expect(main, rel).toContain("theme-img-light");
    }
  });

  it("F4 (AC-T2-6..10): clean Demo code with no trailing middot, non-demo pages omit it, natural prose & demo URL intact", () => {
    const demoPRe = /(<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?Demo code:(?:(?!<\/p>)[\s\S])*?<\/p>)/i;
    for (const rel of DEMO_PAGES) {
      const main = mainOf(rel);
      const demoP = extractTag(main, demoPRe, `${rel} demo <p>`);
      expect(demoP, rel).not.toContain("&middot;");
      expect(visibleText(demoP), rel).toBe("Demo code: DEMO");
      expect(main, rel).toContain('href="https://finance-demo.apadgett.com"');
    }
    for (const slug of ["kantorei", "decision-lab", "macros", "weather"]) {
      expect(visibleText(mainOf(`projects/${slug}/index.html`)), slug).not.toContain("Demo code:");
    }
    const dlProse = visibleText(
      mainOf("projects/decision-lab/index.html").split('class="prose-editorial"')[1] ?? ""
    );
    expect(dlProse).toContain("nflverse");
    expect(dlProse).toContain("Iowa Environmental Mesonet");
    const macrosProse = visibleText(
      mainOf("projects/macros/index.html").split('class="prose-editorial"')[1] ?? ""
    );
    expect(macrosProse).toMatch(/without creating an account/i);
  });

  it("F5 (AC-T2-11..15): /cv keeps timeframes & SEO meta, writing keeps head+single footer RSS, essays keep charts & pullquotes", () => {
    const cvHtml = readDist("cv/index.html");
    const cvProjects = extractTag(
      extractMain(cvHtml),
      /<section\b(?=[^>]*\baria-labelledby="cv-projects")[^>]*>([\s\S]*?)<\/section>/i,
      "#cv-projects"
    );
    const cvProjectArticles = Array.from(
      cvProjects.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi),
      (m) => visibleText(m[1] ?? "")
    );
    expect(cvProjectArticles).toHaveLength(PROJECTS.length);
    expect(cvProjectArticles.filter((t) => t.includes("2025 – Present"))).toHaveLength(3);
    expect(cvProjectArticles.filter((t) => t.includes("2026"))).toHaveLength(2);
    expect(
      cvProjectArticles.every((t) => t.includes("2025 – Present") !== t.includes("2026"))
    ).toBe(true);
    expect(extractHead(cvHtml)).toMatch(
      /<meta\s+name="description"\s+content="Curriculum Vitae for Andrew Padgett[^"]*"/i
    );

    for (const rel of ["writing/index.html", ...ESSAYS.map((s) => `writing/${s}/index.html`)]) {
      const html = readDist(rel);
      expect(extractHead(html), rel).toMatch(
        /<link\s+rel="alternate"\s+type="application\/rss\+xml"[^>]*href="\/rss\.xml"/i
      );
      expect(extractBody(html).match(/href="\/rss\.xml"/g)?.length, rel).toBe(1);
      expect(extractSiteFooter(html), rel).toContain('href="/rss.xml"');
    }

    const nflMain = mainOf("writing/invert-the-burden-of-proof/index.html");
    const econMain = mainOf("writing/creative-destruction-and-ai/index.html");
    const agentsMain = mainOf("writing/building-production-software-with-ai-agents/index.html");
    for (const id of ["nfl-lambeau-gap", "nfl-distance-gap", "nfl-coach-leaderboard"])
      expect(nflMain).toContain(`data-essay-chart="${id}"`);
    expect(econMain).toContain('data-essay-chart="econ-tax-asymmetry"');
    expect(agentsMain).toContain('data-essay-chart="agent-governance-ceiling"');
    expect(nflMain).toContain('class="editorial-chart-title"');
    expect(nflMain).toContain('class="editorial-pullquote"');
    expect(econMain).toContain('class="editorial-pullquote"');
    expect(econMain).toContain('class="editorial-stat-strip"');
    expect(agentsMain).toContain('class="editorial-pullquote"');
    expect(agentsMain).toContain('class="editorial-stat-strip"');
    for (const rel of INDEX_PAGES) {
      const text = visibleText(mainOf(rel));
      expect(text, rel).toContain("Macros");
      expect(text, rel).toContain("Minneapolis Weather");
    }
  });

  it("F6 (AC-T2-16..20): handles blank/explicit eyebrows, ellipsis clamping, all 8 OgAccents & 404 OG image", async () => {
    const base = {
      title: "Household Finance",
      description: "Calm personal finance.",
      accent: "blue" as const,
    };
    const [svgUndef, svgEmpty, svgSpaces, svgExplicit] = await Promise.all([
      renderOgSvg(base),
      renderOgSvg({ ...base, eyebrow: "" }),
      renderOgSvg({ ...base, eyebrow: "   " }),
      renderOgSvg({ ...base, eyebrow: "Economics" }),
    ]);
    expect(svgEmpty).toBe(svgUndef);
    expect(svgSpaces).toBe(svgUndef);
    expect(svgUndef).not.toContain(SANCTUARY_TOKENS.dark.minerals.blue.bright);
    expect(svgExplicit).toContain(SANCTUARY_TOKENS.dark.minerals.blue.bright);
    expect(svgExplicit).toContain(`fill="${SANCTUARY_TOKENS.dark.minerals.blue.soft}"`);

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

    const accents: ReadonlyArray<[OgAccent, string, string]> = [
      ["accent", "#a3d2ee", "#7bbbe3"],
      ["blue", "#a3d2ee", "#7bbbe3"],
      ["sage", "#83c6a7", "#58a484"],
      ["plum", "#cf99c1", "#b87aa8"],
      ["terracotta", "#ebb098", "#d88464"],
      ["cerulean", "#8cc0ea", "#6aa0cc"],
      ["amber", "#ecc98e", "#dfb267"],
      ["teal", "#95d5ce", "#6ec2b9"],
    ];
    const svgs = await Promise.all(
      accents.map(([accent]) =>
        renderOgSvg({ title: "Decision Lab", description: "Models.", accent })
      )
    );
    accents.forEach(([accent, bright, baseHex], i) => {
      const svg = svgs[i] ?? "";
      expect(svg.startsWith("<svg") && svg.endsWith("</svg>"), accent).toBe(true);
      expect(svg, `${accent} bright`).not.toContain(bright);
      for (const hex of LEGACY_DOTS.filter((h) => h !== baseHex)) {
        expect(svg, `${accent} ${hex}`).not.toContain(hex);
      }
    });
    expect(extractHead(readDist("404.html"))).toContain(
      '<meta property="og:image" content="https://apadgett.com/og/home.png">'
    );
    assertValidOgPng(fs.readFileSync(path.join(distDir, "og/home.png")), "404 /og/home.png");
  });
});

describe("Tier 3 — Cross-Feature & Cross-App Consistency", () => {
  it("enforces solo first-person voice, DEMO contract, zero pills/codenames, strict CSP & theme-init sync", () => {
    const pluralRe = /\b(we|our|ours|ourselves)\b/i;
    for (const file of [
      ...collectFiles(path.join(rootDir, "src", "content"), [".md"]),
      path.join(rootDir, "src", "data", "profile.ts"),
    ]) {
      expect(pluralRe.test(fs.readFileSync(file, "utf8")), path.relative(rootDir, file)).toBe(
        false
      );
    }
    const pfFm = frontmatter(readRepo("src/content/projects/personal-finance.md"));
    expect(pfFm).toContain('liveUrl: "https://finance-demo.apadgett.com"');
    expect(pfFm).toContain('demoCode: "DEMO"');

    const inlineScriptRe =
      /<script\b(?![^>]*\bsrc=)(?![^>]*\btype=["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/gi;
    for (const rel of ALL_HTML_PAGES) {
      const html = readDist(rel);
      const main = extractMain(html);
      expect(main, rel).not.toMatch(PILL_RE);
      expect(findTailwindPills(main), rel).toEqual([]);
      expect(pluralRe.test(visibleText(main)), `plural voice in ${rel}`).toBe(false);
      expect(html, `codename in ${rel}`).not.toMatch(/Warm Midnight Sanctuary|Alabaster Linen/i);
      expect(html.match(inlineScriptRe), `inline <script> in ${rel}`).toBeNull();
      expect(html, `inline style= in ${rel}`).not.toMatch(/\sstyle\s*=/i);
      expect(html, `inline <style> in ${rel}`).not.toMatch(/<style\b/i);
    }
  });
});

describe("Tier 4 — Built-Site End-User Walkthrough (W2)", () => {
  it("navigates all 13 built pages, checks route landmarks & verifies every internal link resolves in dist/", () => {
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
      for (const nav of ["/", "/projects", "/writing", "/cv"])
        expect(body, `${rel} nav ${nav}`).toContain(`href="${nav}"`);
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
      ...DECISION_LAB_STUDIES.map((s) => `/projects/decision-lab/${s}`),
      ...ESSAYS.map((s) => `/writing/${s}`),
    ]) {
      expect(visited.has(route), `unreachable ${route}`).toBe(true);
    }
    expect(visibleText(mainOf("index.html"))).toContain("Andrew Padgett");
    expect(mainOf("projects/personal-finance/index.html")).toContain('class="mobile-snap-row"');
    expect(mainOf("projects/decision-lab/index.html")).toContain('id="decision-lab"');
    expect(mainOf("projects/decision-lab/nfl-fourth-down/index.html")).toContain(
      'id="decision-lab"'
    );
    expect(mainOf("projects/decision-lab/screening-thresholds/index.html")).toContain(
      'id="screening-lab"'
    );
    expect(visibleText(mainOf("cv/index.html"))).toMatch(
      /Experience[\s\S]*Projects[\s\S]*Education[\s\S]*Skills/
    );
    expect(visibleText(mainOf("404.html"))).toContain("Page not found");
  });
});
