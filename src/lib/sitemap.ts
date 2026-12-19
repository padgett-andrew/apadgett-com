import { escapeXml } from "./rss";

export interface SitemapEntry {
  readonly path: string;
  readonly lastmod?: Date;
}

export function buildSitemapXml(entries: readonly SitemapEntry[], siteUrl: string): string {
  const siteBase = siteUrl.replace(/\/+$/, "");
  const urls = entries
    .map((entry) => {
      const loc = new URL(entry.path, `${siteBase}/`).toString();
      const lines = ["  <url>", `    <loc>${escapeXml(loc)}</loc>`];
      if (entry.lastmod) {
        lines.push(`    <lastmod>${entry.lastmod.toISOString().slice(0, 10)}</lastmod>`);
      }
      lines.push("  </url>");
      return lines.join("\n");
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
