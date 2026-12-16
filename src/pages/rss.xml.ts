import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { buildRssXml } from "../lib/rss";

const SITE = "https://apadgett.com";

export const GET: APIRoute = async () => {
  const posts = await getCollection("writing", ({ data }) => !data.draft);

  const xml = buildRssXml(
    posts.map((post) => ({
      id: post.id,
      title: post.data.title,
      summary: post.data.summary,
      publishedAt: post.data.publishedAt,
      tags: post.data.tags,
      draft: post.data.draft,
    })),
    {
      title: "Andrew Padgett — Writing",
      description:
        "Notes and essays on product strategy, financial systems, design systems, and software architecture by Andrew Padgett.",
      siteUrl: SITE,
      feedPath: "/rss.xml",
      writingPath: "/writing",
      language: "en-us",
    }
  );

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
    },
  });
};
