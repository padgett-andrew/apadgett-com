import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");
const headersPath = path.join(rootDir, "public", "_headers");
const projectsDir = path.join(rootDir, "src", "content", "projects");
const writingDir = path.join(rootDir, "src", "content", "writing");

function collectFiles(dir: string, ext: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, ext));
    } else if (entry.name.endsWith(ext)) {
      results.push(fullPath);
    }
  }
  return results;
}

function parseHeaderBlocks(raw: string): Map<string, Map<string, string>> {
  const blocks = new Map<string, Map<string, string>>();
  let currentPath: string | null = null;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      currentPath = line.trim();
      blocks.set(currentPath, new Map());
    } else if (currentPath) {
      const colon = line.indexOf(":");
      if (colon > 0) {
        const key = line.slice(0, colon).trim().toLowerCase();
        const val = line.slice(colon + 1).trim();
        blocks.get(currentPath)?.set(key, val);
      }
    }
  }
  return blocks;
}

function extractFrontmatter(raw: string): string {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return match?.[1] ?? "";
}

describe("Cloudflare security headers", () => {
  it("enforces strict CSP and hardening headers without unsafe-inline, plus /og/* cross-origin CORP", () => {
    const headers = fs.readFileSync(headersPath, "utf8");
    const blocks = parseHeaderBlocks(headers);
    const rootHeaders = blocks.get("/*");
    const ogHeaders = blocks.get("/og/*");

    expect(rootHeaders).toBeDefined();
    const csp = rootHeaders?.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(headers).not.toContain("unsafe-inline");
    expect(headers).not.toContain("unsafe-eval");
    expect(rootHeaders?.get("strict-transport-security")).toContain("max-age=31536000");
    expect(rootHeaders?.get("x-content-type-options")).toBe("nosniff");
    expect(rootHeaders?.get("x-frame-options")).toBe("DENY");
    expect(rootHeaders?.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(rootHeaders?.get("permissions-policy")).toBeTruthy();
    expect(rootHeaders?.get("cross-origin-resource-policy")).toBe("same-origin");

    expect(ogHeaders).toBeDefined();
    expect(ogHeaders?.get("cross-origin-resource-policy")).toBe("cross-origin");
    expect(ogHeaders?.get("cache-control")).toContain("public");
  });
});

describe("Content & voice invariants", () => {
  it("assigns unique integer order values across all projects", () => {
    const files = fs.readdirSync(projectsDir).filter((f) => f.endsWith(".md"));
    expect(files.length).toBeGreaterThanOrEqual(5);

    const orders: number[] = [];
    for (const file of files) {
      const fm = extractFrontmatter(fs.readFileSync(path.join(projectsDir, file), "utf8"));
      const match = fm.match(/^order:\s*(\d+)/m);
      expect(match, `missing order in ${file}`).not.toBeNull();
      orders.push(Number(match![1]));
    }

    expect(new Set(orders).size).toBe(orders.length);
  });

  it("uses solo first-person voice (no first-person plural we/our) across content and profile", () => {
    const pluralRe = /\b(we|our|ours|ourselves)\b/i;
    const files = [
      ...collectFiles(projectsDir, ".md"),
      ...collectFiles(writingDir, ".md"),
      path.join(rootDir, "src", "data", "profile.ts"),
    ];

    for (const file of files) {
      const raw = fs.readFileSync(file, "utf8");
      const rel = path.relative(rootDir, file);
      expect(pluralRe.test(raw), `first-person plural word found in ${rel}`).toBe(false);
    }
  });
});

describe("Static build CSP & privacy invariants", () => {
  const htmlFiles = collectFiles(distDir, ".html");

  it("produces expected static HTML pages, sitemap.xml, and rss.xml with zero draft leaks", () => {
    expect(htmlFiles.length).toBeGreaterThanOrEqual(10);
    expect(fs.existsSync(path.join(distDir, "_headers"))).toBe(true);
    expect(fs.existsSync(path.join(distDir, "_redirects"))).toBe(true);
    const redirects = fs.readFileSync(path.join(distDir, "_redirects"), "utf8");
    expect(redirects).toContain("/projects/sports-decision-lab /projects/decision-lab 301");
    expect(redirects).toContain(
      "/writing/nfl-fourth-down-gray-zone /writing/invert-the-burden-of-proof 301"
    );
    const wranglerConfig = fs.readFileSync(path.join(rootDir, "wrangler.jsonc"), "utf8");
    expect(wranglerConfig).toContain('"html_handling": "drop-trailing-slash"');
    const sitemap = fs.readFileSync(path.join(distDir, "sitemap.xml"), "utf8");
    const rss = fs.readFileSync(path.join(distDir, "rss.xml"), "utf8");

    expect(sitemap).toContain("https://apadgett.com/");
    expect(sitemap).toContain("https://apadgett.com/cv");
    expect(sitemap).toContain("https://apadgett.com/projects/personal-finance");
    expect(sitemap).toContain("https://apadgett.com/projects/decision-lab");
    expect(sitemap).not.toContain("padgett-design");
    expect(fs.existsSync(path.join(distDir, "projects", "padgett-design", "index.html"))).toBe(
      false
    );
    expect(fs.existsSync(path.join(distDir, "og", "projects", "padgett-design.png"))).toBe(false);
    expect(sitemap).not.toContain("welcome-draft");
    expect(rss).not.toContain("welcome-draft");

    const writingFiles = fs.readdirSync(writingDir).filter((f) => f.endsWith(".md"));
    const publishedIds: string[] = [];
    for (const file of writingFiles) {
      const id = file.replace(/\.md$/, "");
      const fm = extractFrontmatter(fs.readFileSync(path.join(writingDir, file), "utf8"));
      const isPublished = /^draft:\s*false\b/m.test(fm);
      const htmlPath = path.join(distDir, "writing", id, "index.html");
      if (isPublished) {
        publishedIds.push(id);
        expect(fs.existsSync(htmlPath), `missing built post ${id}`).toBe(true);
        expect(sitemap).toContain(`https://apadgett.com/writing/${id}`);
        expect(rss).toContain(`https://apadgett.com/writing/${id}`);
      } else {
        expect(fs.existsSync(htmlPath), `draft post leaked to dist: ${id}`).toBe(false);
        expect(sitemap).not.toContain(`/writing/${id}`);
        expect(rss).not.toContain(`/writing/${id}`);
      }
    }

    expect(publishedIds).toContain("building-production-software-with-ai-agents");
    expect(publishedIds).toContain("creative-destruction-and-ai");
    expect(publishedIds).toContain("invert-the-burden-of-proof");
    expect(publishedIds).toContain("rebuilding-kantorei");
    expect(publishedIds).not.toContain("building-a-shared-design-system");
    expect(publishedIds).not.toContain("nfl-fourth-down-gray-zone");
    expect(
      fs.existsSync(path.join(distDir, "writing", "building-a-shared-design-system", "index.html"))
    ).toBe(false);
    expect(
      fs.existsSync(path.join(distDir, "og", "writing", "building-a-shared-design-system.png"))
    ).toBe(false);
  });

  it("emits zero inline <script>, inline style=, <style>, javascript: URLs, or srcdoc attributes", () => {
    const inlineScriptRe =
      /<script\b(?![^>]*\bsrc=)(?![^>]*\btype=["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/gi;
    const inlineStyleAttrRe = /\sstyle\s*=/gi;
    const inlineStyleTagRe = /<style\b[^>]*>/gi;
    const jsUrlRe = /\b(?:href|src|action)\s*=\s*["']\s*javascript:/gi;
    const srcdocRe = /\bsrcdoc\s*=/gi;

    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, "utf8");
      const rel = path.relative(distDir, file);
      expect(html.match(inlineScriptRe), `inline <script> found in ${rel}`).toBeNull();
      expect(html.match(inlineStyleAttrRe), `inline style= found in ${rel}`).toBeNull();
      expect(html.match(inlineStyleTagRe), `inline <style> tag found in ${rel}`).toBeNull();
      expect(html.match(jsUrlRe), `javascript: URL found in ${rel}`).toBeNull();
      expect(html.match(srcdocRe), `srcdoc attribute found in ${rel}`).toBeNull();
    }
  });

  it("does not leak private IPs, homelab hostnames, personal contact PII, or draft posts", () => {
    const forbiddenPatterns = [
      /\b192\.168\.\d{1,3}\.\d{1,3}\b/,
      /\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/,
      /\b172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}\b/,
      /padgett-server/i,
      /apadgettski/i,
      /\.local\b/i,
      /\.internal\b/i,
      /@gmail\.com/i,
      /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/,
    ];

    const targets = [
      ...htmlFiles,
      path.join(distDir, "sitemap.xml"),
      path.join(distDir, "rss.xml"),
    ];

    for (const file of targets) {
      const content = fs.readFileSync(file, "utf8");
      const rel = path.relative(distDir, file);
      for (const pattern of forbiddenPatterns) {
        expect(pattern.test(content), `forbidden pattern ${pattern} matched in ${rel}`).toBe(false);
      }
    }

    expect(fs.existsSync(path.join(distDir, "writing", "welcome-draft", "index.html"))).toBe(false);
  });

  it("wraps Markdown tables in scrollable prose-table-wrap containers", () => {
    const astroConfig = fs.readFileSync(path.join(rootDir, "astro.config.mjs"), "utf8");
    expect(astroConfig).toContain("rehypeWrapTables");
    expect(astroConfig).toContain('"prose-table-wrap"');

    const writingHtmlFiles = collectFiles(path.join(distDir, "writing"), ".html");
    expect(writingHtmlFiles.length).toBeGreaterThanOrEqual(3);
    for (const file of writingHtmlFiles) {
      const postHtml = fs.readFileSync(file, "utf8");
      const tableCount = (postHtml.match(/<table\b/gi) ?? []).length;
      const wrappedCount = (postHtml.match(/class="prose-table-wrap"[^>]*>\s*<table\b/gi) ?? [])
        .length;
      expect(wrappedCount, `unwrapped <table> in ${path.relative(distDir, file)}`).toBe(tableCount);
    }
  });

  it("renders editorial charts and pull-quotes with external scripts on visual essays", () => {
    const nflHtml = fs.readFileSync(
      path.join(distDir, "writing", "invert-the-burden-of-proof", "index.html"),
      "utf8"
    );
    const econHtml = fs.readFileSync(
      path.join(distDir, "writing", "creative-destruction-and-ai", "index.html"),
      "utf8"
    );

    const agentsHtml = fs.readFileSync(
      path.join(distDir, "writing", "building-production-software-with-ai-agents", "index.html"),
      "utf8"
    );

    expect(nflHtml).toContain('data-essay-chart="nfl-lambeau-gap"');
    expect(nflHtml).toContain('data-essay-chart="nfl-distance-gap"');
    expect(nflHtml).toContain('data-essay-chart="nfl-coach-leaderboard"');
    expect(nflHtml).toContain('class="editorial-pullquote"');
    expect(econHtml).toContain('data-essay-chart="econ-tax-asymmetry"');
    expect(econHtml).toContain('class="editorial-pullquote"');
    expect(econHtml).toContain('class="editorial-stat-strip"');
    expect(agentsHtml).toContain('data-essay-chart="agent-governance-ceiling"');
    expect(agentsHtml).toContain('class="editorial-pullquote"');
    expect(agentsHtml).toContain('class="editorial-stat-strip"');
  });

  it("switches screenshots via the site-wide theme without per-screenshot toggle controls", () => {
    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, "utf8");
      const rel = path.relative(distDir, file);
      expect(html, `per-screenshot toggle found in ${rel}`).not.toContain("preview-theme-bar");
      expect(html, `per-screenshot stage found in ${rel}`).not.toContain("data-preview-stage");
      expect(html, `per-screenshot button found in ${rel}`).not.toContain("data-preview-set");
    }

    const adaptivePages = [
      "index.html",
      path.join("projects", "index.html"),
      path.join("projects", "personal-finance", "index.html"),
      path.join("projects", "macros", "index.html"),
      path.join("projects", "weather", "index.html"),
    ];
    for (const rel of adaptivePages) {
      const html = fs.readFileSync(path.join(distDir, rel), "utf8");
      expect(html, `missing dark screenshot class in ${rel}`).toContain("theme-img-dark");
      expect(html, `missing light screenshot class in ${rel}`).toContain("theme-img-light");
    }
  });

  it("omits removed project pills, boilerplate disclaimers, swipe hints, and redundant eyebrows while keeping the finance demo code", () => {
    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, "utf8");
      const rel = path.relative(distDir, file);
      const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;

      expect(html, `legacy project pill found in ${rel}`).not.toMatch(/class="[^"]*\bpill\b/);
      expect(html, `demo resets-daily boilerplate found in ${rel}`).not.toMatch(/resets daily/i);
      expect(html, `sample-data disclaimer found in ${rel}`).not.toMatch(
        /(?:Screenshots show sample|Portal screenshot uses sample)/i
      );
      expect(html, `mobile Swipe hint found in ${rel}`).not.toContain("Swipe &rarr;");
      expect(html, `mobile Swipe hint found in ${rel}`).not.toContain("Swipe →");
      expect(html, `editorial-chart-kicker found in ${rel}`).not.toContain(
        "editorial-chart-kicker"
      );
      expect(html, `Smaller Apps heading found in ${rel}`).not.toContain("Smaller Apps");
      expect(body, `visible Curriculum Vitae eyebrow found in ${rel}`).not.toMatch(
        /Curriculum Vitae/i
      );
    }

    for (const rel of [
      "index.html",
      path.join("projects", "index.html"),
      path.join("projects", "personal-finance", "index.html"),
    ]) {
      const html = fs.readFileSync(path.join(distDir, rel), "utf8");
      expect(html, `missing Demo code in ${rel}`).toContain("Demo code:");
      expect(html, `missing DEMO access code in ${rel}`).toMatch(/<code\b[^>]*>\s*DEMO\s*<\/code>/);
    }
  });

  it("keeps public/theme-init.js byte-for-byte in sync with @apadgett/design", () => {
    const source = fs.readFileSync(
      path.join(rootDir, "node_modules", "@apadgett", "design", "src", "theme-init.js"),
      "utf8"
    );
    const publicCopy = fs.readFileSync(path.join(rootDir, "public", "theme-init.js"), "utf8");
    expect(publicCopy).toBe(source);
  });
});
