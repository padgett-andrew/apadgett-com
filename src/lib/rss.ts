export interface RssPost {
  id: string;
  title: string;
  summary: string;
  publishedAt: Date;
  updatedAt?: Date;
  tags?: string[];
  draft?: boolean;
}

export interface RssChannel {
  title: string;
  description: string;
  siteUrl: string;
  feedPath?: string;
  writingPath?: string;
  language?: string;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildRssXml(posts: readonly RssPost[], channel: RssChannel): string {
  const siteBase = channel.siteUrl.replace(/\/+$/, "");
  const writingBase = (channel.writingPath ?? "/writing").replace(/\/+$/, "");
  const feedUrl = new URL(channel.feedPath ?? "/rss.xml", `${siteBase}/`).toString();
  const writingUrl = new URL(writingBase || "/", `${siteBase}/`).toString();
  const language = channel.language ?? "en-us";

  const published = posts
    .filter((post) => post.draft !== true)
    .slice()
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());

  let latestMs = 0;
  for (const post of published) {
    const pubMs = post.publishedAt.getTime();
    const updMs = post.updatedAt?.getTime() ?? pubMs;
    const effectiveMs = Math.max(pubMs, updMs);
    if (effectiveMs > latestMs) latestMs = effectiveMs;
  }
  const lastBuildDate = new Date(latestMs).toUTCString();

  const itemsXml = published
    .map((post) => {
      const itemPath = `${writingBase}/${post.id}`;
      const link = new URL(itemPath, `${siteBase}/`).toString();
      const categoriesXml = (post.tags ?? [])
        .map((tag) => `      <category>${escapeXml(tag)}</category>`)
        .join("\n");
      const lines = [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(post.publishedAt.toUTCString())}</pubDate>`,
        `      <description>${escapeXml(post.summary)}</description>`,
      ];
      if (categoriesXml) lines.push(categoriesXml);
      lines.push("    </item>");
      return lines.join("\n");
    })
    .join("\n");

  const body = itemsXml ? `\n${itemsXml}` : "";

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(channel.title)}</title>`,
    `    <link>${escapeXml(writingUrl)}</link>`,
    `    <description>${escapeXml(channel.description)}</description>`,
    `    <language>${escapeXml(language)}</language>`,
    `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />${body}`,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
