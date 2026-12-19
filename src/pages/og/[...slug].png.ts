import { getCollection } from "astro:content";
import type { APIRoute, GetStaticPaths } from "astro";
import { DECISION_LAB_STUDIES } from "../../data/decision-lab-studies";
import { profile } from "../../data/profile";
import { formatUtcDate } from "../../lib/dates";
import { type OgAccent, type OgCardInput, renderOgPng } from "../../lib/og-image";
import { estimateReadingMinutes } from "../../lib/reading-time";

type OgRouteProps = {
  card: OgCardInput;
};

export const getStaticPaths: GetStaticPaths = async () => {
  const projects = (await getCollection("projects")).sort((a, b) => a.data.order - b.data.order);
  const posts = (await getCollection("writing", ({ data }) => !data.draft)).sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()
  );

  const paths: Array<{ params: { slug: string }; props: OgRouteProps }> = [
    {
      params: { slug: "home" },
      props: {
        card: {
          title: `${profile.name} — ${profile.headline}`,
          description: profile.homeBio,
          meta: profile.location,
          accent: "blue",
        },
      },
    },
    {
      params: { slug: "projects" },
      props: {
        card: {
          title: "Projects",
          description: "Apps, interactive models, and tools built by Andrew Padgett.",
          accent: "blue",
        },
      },
    },
    {
      params: { slug: "writing" },
      props: {
        card: {
          title: "Writing",
          description: "Essays on economics, product strategy, and software by Andrew Padgett.",
          accent: "blue",
        },
      },
    },
    {
      params: { slug: "cv" },
      props: {
        card: {
          title: `${profile.name} — CV`,
          description: profile.cvSummary,
          meta: `${profile.headline} · ${profile.location}`,
          accent: "blue",
        },
      },
    },
  ];

  for (const project of projects) {
    paths.push({
      params: { slug: `projects/${project.id}` },
      props: {
        card: {
          title: project.data.title,
          description: project.data.summary,
          accent: project.data.accent as OgAccent,
        },
      },
    });
  }

  for (const study of DECISION_LAB_STUDIES) {
    paths.push({
      params: { slug: study.ogSlug },
      props: {
        card: {
          title: study.title,
          description: study.ogDescription,
          meta: study.meta,
          accent: study.accent,
        },
      },
    });
  }

  for (const post of posts) {
    const minutes = estimateReadingMinutes(post.body);
    const dateStr = formatUtcDate(post.data.publishedAt, "short");
    paths.push({
      params: { slug: `writing/${post.id}` },
      props: {
        card: {
          title: post.data.title,
          description: post.data.summary,
          meta: `${dateStr} · ${minutes} min`,
          accent: "blue",
        },
      },
    });
  }

  return paths;
};

export const GET: APIRoute = async ({ props }) => {
  const { card } = props as OgRouteProps;
  const png = await renderOgPng(card);
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
    },
  });
};
