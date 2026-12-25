import { getCollection } from "astro:content";
import fs from "node:fs";
import path from "node:path";
import type { APIRoute, GetStaticPaths } from "astro";
import { DECISION_LAB_STUDIES } from "../../data/decision-lab-studies";
import { profile } from "../../data/profile";
import { formatUtcDate } from "../../lib/dates";
import {
  type OgAccent,
  type OgCardInput,
  type OgVisualKind,
  renderOgPng,
} from "../../lib/og-image";
import { estimateReadingMinutes } from "../../lib/reading-time";

type OgRouteProps = {
  card: OgCardInput;
};

const ASSETS_DIR = path.resolve(process.cwd(), "src", "assets", "projects");

function resolveAsset(candidates: readonly string[]): string | undefined {
  for (const name of candidates) {
    const full = path.join(ASSETS_DIR, name);
    if (fs.existsSync(full)) return full;
  }
  return undefined;
}

function projectPreviewFor(id: string): { path?: string; label: string; visual?: OgVisualKind } {
  switch (id) {
    case "personal-finance":
      return {
        path: resolveAsset(["finance-desktop-today-dark.webp"]),
        label: "finance-demo.apadgett.com",
      };
    case "weather":
      return {
        path: resolveAsset(["weather-overview-dark.webp"]),
        label: "weather.apadgett.com",
      };
    case "macros":
      return {
        path: resolveAsset(["macros-today-dark.webp"]),
        label: "macros.apadgett.com/?demo=1",
      };
    case "kantorei":
      return {
        path: resolveAsset(["kantorei-portal.webp", "kantorei-concerts.webp"]),
        label: "kantoreimn.org · Singer Portal",
      };
    case "decision-lab":
      return {
        path: resolveAsset(["decision-lab-retirement-dark.webp"]),
        label: "apadgett.com/projects/decision-lab",
        visual: "spia",
      };
    default:
      return { label: "apadgett.com/projects" };
  }
}

function studyVisualFor(slug: string): { path?: string; label?: string; visual?: OgVisualKind } {
  switch (slug) {
    case "nfl-fourth-down":
      return { visual: "nfl" };
    case "screening-thresholds":
      return { visual: "screening" };
    case "spia-annuities":
      return { visual: "spia" };
    case "retirement-tax":
      return {
        path: resolveAsset(["decision-lab-retirement-dark.webp"]),
        label: "50-State 2026 Tax & Monte Carlo WASM",
        visual: "spia",
      };
    default:
      return {};
  }
}

export const getStaticPaths: GetStaticPaths = async () => {
  const projects = (await getCollection("projects")).sort((a, b) => a.data.order - b.data.order);
  const posts = (await getCollection("writing", ({ data }) => !data.draft)).sort(
    (a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime()
  );

  const homePreview = resolveAsset(["finance-desktop-today-dark.webp"]);
  const projectsPreview = resolveAsset(["design-specimen-dark.webp"]);

  const paths: Array<{ params: { slug: string }; props: OgRouteProps }> = [
    {
      params: { slug: "home" },
      props: {
        card: {
          title: profile.headline,
          description:
            "Bill Pay product strategy at Optum Financial, paired with live consumer apps and WebAssembly decision models built around clear information and honest uncertainty.",
          meta: profile.location,
          accent: "indigo",
          previewImagePath: homePreview,
          previewLabel: "apadgett.com · Studio Front Door",
        },
      },
    },
    {
      params: { slug: "projects" },
      props: {
        card: {
          title: "Projects & Studio Catalog",
          description:
            "Live web applications, interactive WebAssembly studies, shared open-source platforms, and self-hosted architecture.",
          meta: "10-repo portfolio",
          accent: "indigo",
          previewImagePath: projectsPreview,
          previewLabel: "apadgett.com/projects",
        },
      },
    },
    {
      params: { slug: "writing" },
      props: {
        card: {
          title: "Writing",
          description: "Essays on economics, product strategy, and software by Andrew Padgett.",
          accent: "indigo",
        },
      },
    },
    {
      params: { slug: "cv" },
      props: {
        card: {
          title: "Experience & CV",
          description: profile.cvSummary,
          meta: `${profile.headline} · ${profile.location}`,
          accent: "indigo",
        },
      },
    },
  ];

  for (const project of projects) {
    const preview = projectPreviewFor(project.id);
    paths.push({
      params: { slug: `projects/${project.id}` },
      props: {
        card: {
          title: project.data.title,
          description: project.data.summary,
          meta: project.data.proofSignal ?? profile.location,
          accent: project.data.accent as OgAccent,
          previewImagePath: preview.path,
          previewLabel: preview.label,
          visualKind: preview.path ? undefined : preview.visual,
        },
      },
    });
  }

  for (const study of DECISION_LAB_STUDIES) {
    const visual = studyVisualFor(study.slug);
    paths.push({
      params: { slug: study.ogSlug },
      props: {
        card: {
          title: study.title,
          description: study.ogDescription,
          meta: study.meta,
          accent: study.accent,
          previewImagePath: visual.path,
          previewLabel: visual.label,
          visualKind: visual.path ? undefined : visual.visual,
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
          accent: "indigo",
          visualKind: post.id === "zero-port-self-hosting-and-mechanical-dr" ? "infra" : undefined,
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
