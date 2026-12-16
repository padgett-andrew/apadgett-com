import { getCollection } from "astro:content";
import type { APIRoute, GetStaticPaths } from "astro";
import { profile } from "../../data/profile";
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
          eyebrow: "Portfolio & Writing",
          meta: `${profile.location} · Financial Products & Software`,
          accent: "blue",
        },
      },
    },
    {
      params: { slug: "projects" },
      props: {
        card: {
          title: "Built From Scratch",
          description:
            "Side projects, interactive models, a shared design system, and full-stack platforms built by Andrew Padgett.",
          eyebrow: "Selected Projects",
          meta: `${projects.length} Case Studies · Live Demos & Architecture`,
          accent: "blue",
        },
      },
    },
    {
      params: { slug: "writing" },
      props: {
        card: {
          title: "Writing — Notes & Essays",
          description:
            "Essays on product strategy, financial systems, design systems, and data science by Andrew Padgett.",
          eyebrow: "Notes & Essays",
          meta: `${posts.length} Published Essays · RSS Available`,
          accent: "blue",
        },
      },
    },
    {
      params: { slug: "cv" },
      props: {
        card: {
          title: `Curriculum Vitae · ${profile.name}`,
          description: profile.cvSummary,
          eyebrow: "Experience & CV",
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
          eyebrow: project.data.category,
          meta: `${project.data.timeframe} · ${project.data.stack.slice(0, 3).join(" · ")}`,
          accent: project.data.accent as OgAccent,
        },
      },
    });
  }

  for (const post of posts) {
    const minutes = estimateReadingMinutes(post.body);
    const dateStr = post.data.publishedAt.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    paths.push({
      params: { slug: `writing/${post.id}` },
      props: {
        card: {
          title: post.data.title,
          description: post.data.summary,
          eyebrow: post.data.tags[0] ?? "Essay",
          meta: `${dateStr} · ${minutes} min read`,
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
