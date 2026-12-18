import { getCollection } from "astro:content";
import type { APIRoute } from "astro";

const SITE = "https://apadgett.com";

export const GET: APIRoute = async () => {
  const projects = await getCollection("projects");
  const posts = await getCollection("writing", ({ data }) => !data.draft);

  const staticRoutes = [
    "/",
    "/projects",
    "/projects/decision-lab/nfl-fourth-down",
    "/projects/decision-lab/screening-thresholds",
    "/writing",
    "/cv",
  ];
  const projectRoutes = projects.map((p) => `/projects/${p.id}`);
  const writingRoutes = posts.map((p) => `/writing/${p.id}`);

  const allRoutes = [...staticRoutes, ...projectRoutes, ...writingRoutes];

  const urls = allRoutes
    .map(
      (route) => `  <url>\n    <loc>${new URL(route, SITE).toString()}</loc>\n  </url>`,
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
};
