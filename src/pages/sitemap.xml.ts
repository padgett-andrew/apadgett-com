import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { DECISION_LAB_STUDIES } from "../data/decision-lab-studies";
import { buildSitemapXml, type SitemapEntry } from "../lib/sitemap";

const SITE = "https://apadgett.com";

export const GET: APIRoute = async () => {
  const projects = await getCollection("projects");
  const posts = await getCollection("writing", ({ data }) => !data.draft);

  const staticEntries: SitemapEntry[] = [
    { path: "/" },
    { path: "/projects" },
    ...DECISION_LAB_STUDIES.map((study) => ({ path: study.path })),
    { path: "/writing" },
    { path: "/cv" },
  ];
  const projectEntries: SitemapEntry[] = projects.map((p) => ({ path: `/projects/${p.id}` }));
  const writingEntries: SitemapEntry[] = posts.map((p) => ({
    path: `/writing/${p.id}`,
    lastmod:
      p.data.updatedAt && p.data.updatedAt.getTime() > p.data.publishedAt.getTime()
        ? p.data.updatedAt
        : p.data.publishedAt,
  }));

  const xml = buildSitemapXml([...staticEntries, ...projectEntries, ...writingEntries], SITE);

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
};
