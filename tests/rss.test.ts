import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildRssXml, escapeXml } from "../src/lib/rss";
import { findDenylistedPrivacyViolations } from "./helpers/privacy-denylist";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");

describe("RSS builder unit tests", () => {
  it("escapes XML special characters cleanly", () => {
    expect(escapeXml(`AT&T <"quoted"> 'tag'`)).toBe(
      "AT&amp;T &lt;&quot;quoted&quot;&gt; &apos;tag&apos;"
    );
  });

  it("excludes drafts, sorts newest-first, respects writingPath, and uses updatedAt for lastBuildDate", () => {
    const xml = buildRssXml(
      [
        {
          id: "older-post",
          title: "Older & Wiser",
          summary: "First <summary>",
          publishedAt: new Date("2026-12-01T00:00:00Z"),
          updatedAt: new Date("2026-12-19T00:00:00Z"),
          tags: ["CSS", "Architecture"],
          draft: false,
        },
        {
          id: "secret-draft",
          title: "Do Not Publish",
          summary: "Draft body",
          publishedAt: new Date("2026-12-20T00:00:00Z"),
          draft: true,
        },
        {
          id: "newer-post",
          title: "Newer Post",
          summary: "Second summary",
          publishedAt: new Date("2026-12-16T00:00:00Z"),
          tags: ["Design Systems"],
          draft: false,
        },
      ],
      {
        title: "Andrew Padgett — Writing",
        description: "Essays & notes",
        siteUrl: "https://apadgett.com",
        writingPath: "/essays",
      }
    );

    expect(xml).toContain('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">');
    expect(xml).toContain(
      '<atom:link href="https://apadgett.com/rss.xml" rel="self" type="application/rss+xml" />'
    );
    expect(xml).toContain("<link>https://apadgett.com/essays</link>");
    expect(xml).toContain("<link>https://apadgett.com/essays/newer-post</link>");
    expect(xml).toContain("<link>https://apadgett.com/essays/older-post</link>");
    expect(xml).toContain("<lastBuildDate>Sat, 19 Dec 2026 00:00:00 GMT</lastBuildDate>");
    expect(xml).toContain("<title>Older &amp; Wiser</title>");
    expect(xml).toContain("<description>First &lt;summary&gt;</description>");
    expect(xml).toContain("<category>Design Systems</category>");
    expect(xml).toContain("<pubDate>Wed, 16 Dec 2026 00:00:00 GMT</pubDate>");
    expect(xml).not.toContain("secret-draft");
    expect(xml.indexOf("newer-post")).toBeLessThan(xml.indexOf("older-post"));
  });
});

describe("Built dist/rss.xml feed & HTML discovery", () => {
  it("emits valid dist/rss.xml containing all published writing entries and categories", () => {
    const rssPath = path.join(distDir, "rss.xml");
    expect(fs.existsSync(rssPath)).toBe(true);
    const xml = fs.readFileSync(rssPath, "utf8");

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">');
    expect(xml).toContain(
      "https://apadgett.com/writing/building-production-software-with-ai-agents"
    );
    expect(xml).toContain("https://apadgett.com/writing/creative-destruction-and-ai");
    expect(xml).toContain("https://apadgett.com/writing/rebuilding-kantorei");
    expect(xml).toContain("https://apadgett.com/writing/invert-the-burden-of-proof");
    expect(xml).toContain("https://apadgett.com/writing/zero-port-self-hosting-and-mechanical-dr");
    expect(xml).not.toContain("building-a-shared-design-system");
    expect(xml).not.toContain("nfl-fourth-down-gray-zone");
    expect(xml).not.toContain("welcome-draft");
    expect(findDenylistedPrivacyViolations(xml)).toEqual([]);

    const items = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g), (m) => m[1] ?? "");
    expect(items).toHaveLength(5);
    for (const item of items) {
      expect(item, "every published essay item should carry <category> tags").toContain(
        "<category>"
      );
    }
  });

  it("exposes RSS auto-discovery link in home and writing HTML heads", () => {
    const homeHtml = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
    const writingHtml = fs.readFileSync(path.join(distDir, "writing", "index.html"), "utf8");

    const discoveryRe =
      /<link\b[^>]*rel="alternate"[^>]*type="application\/rss\+xml"[^>]*href="\/rss\.xml"/i;
    expect(discoveryRe.test(homeHtml)).toBe(true);
    expect(discoveryRe.test(writingHtml)).toBe(true);
  });
});
