import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");
const headersPath = path.join(rootDir, "public", "_headers");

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

describe("Cloudflare security headers", () => {
  it("enforces strict CSP and hardening headers without unsafe-inline", () => {
    const headers = fs.readFileSync(headersPath, "utf8");
    expect(headers).toContain("Content-Security-Policy:");
    expect(headers).toContain("default-src 'self'");
    expect(headers).toContain("script-src 'self'");
    expect(headers).toContain("style-src 'self'");
    expect(headers).toContain("object-src 'none'");
    expect(headers).toContain("frame-ancestors 'none'");
    expect(headers).not.toContain("unsafe-inline");
    expect(headers).not.toContain("unsafe-eval");
    expect(headers).toContain("Strict-Transport-Security:");
    expect(headers).toContain("X-Content-Type-Options: nosniff");
    expect(headers).toContain("X-Frame-Options: DENY");
    expect(headers).toContain("Referrer-Policy: strict-origin-when-cross-origin");
    expect(headers).toContain("Permissions-Policy:");
  });
});

describe("Static build CSP & privacy invariants", () => {
  const htmlFiles = collectFiles(distDir, ".html");

  it("produces expected static HTML pages and sitemap.xml", () => {
    expect(htmlFiles.length).toBeGreaterThanOrEqual(5);
    expect(fs.existsSync(path.join(distDir, "_headers"))).toBe(true);
    const sitemapPath = path.join(distDir, "sitemap.xml");
    expect(fs.existsSync(sitemapPath)).toBe(true);
    const sitemap = fs.readFileSync(sitemapPath, "utf8");
    expect(sitemap).toContain("https://apadgett.com/");
    expect(sitemap).toContain("https://apadgett.com/cv");
    expect(sitemap).not.toContain("welcome-draft");
  });

  it("emits zero executable inline <script> blocks or inline style attributes", () => {
    const inlineScriptRe =
      /<script\b(?![^>]*\bsrc=)(?![^>]*\btype=["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/gi;
    const inlineStyleAttrRe = /\sstyle\s*=/gi;
    const inlineStyleTagRe = /<style\b[^>]*>/gi;

    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, "utf8");
      const rel = path.relative(distDir, file);
      expect(html.match(inlineScriptRe), `inline <script> found in ${rel}`).toBeNull();
      expect(html.match(inlineStyleAttrRe), `inline style= found in ${rel}`).toBeNull();
      expect(html.match(inlineStyleTagRe), `inline <style> tag found in ${rel}`).toBeNull();
    }
  });

  it("does not leak private IPs, homelab hostnames, personal contact PII, or draft writing posts", () => {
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

    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, "utf8");
      const rel = path.relative(distDir, file);
      for (const pattern of forbiddenPatterns) {
        expect(pattern.test(html), `forbidden pattern ${pattern} matched in ${rel}`).toBe(false);
      }
    }

    // Draft blog post should not be emitted into dist/writing/
    expect(fs.existsSync(path.join(distDir, "writing", "welcome-draft", "index.html"))).toBe(false);
  });

  it("wraps Markdown tables in scrollable prose-table-wrap containers", () => {
    const postHtml = fs.readFileSync(
      path.join(distDir, "writing", "nfl-fourth-down-gray-zone", "index.html"),
      "utf8"
    );
    const tableCount = (postHtml.match(/<table\b/gi) ?? []).length;
    const wrappedCount = (postHtml.match(/class="prose-table-wrap"[^>]*>\s*<table\b/gi) ?? []).length;
    expect(tableCount).toBeGreaterThanOrEqual(5);
    expect(wrappedCount).toBe(tableCount);
  });

  it("keeps public/theme-init.js in sync with @apadgett/design", () => {
    const source = fs.readFileSync(
      path.join(rootDir, "node_modules", "@apadgett", "design", "src", "theme-init.js"),
      "utf8"
    );
    const publicCopy = fs.readFileSync(path.join(rootDir, "public", "theme-init.js"), "utf8");
    expect(publicCopy).toBe(source);
  });
});
