import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const projects = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/projects" }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string(),
    summary: z.string(),
    accent: z
      .enum(["indigo", "blue", "sage", "plum", "amber", "teal", "terracotta", "cerulean", "violet"])
      .default("indigo"),
    featured: z.boolean().default(true),
    order: z.number().int().default(10),
    proofSignal: z.string().optional(),
    liveUrl: z.url().optional(),
    liveLabel: z.string().optional(),
    portalDemoUrl: z.url().optional(),
    portalDemoLabel: z.string().optional(),
    repoUrl: z.url().optional(),
  }),
});

const writing = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/writing" }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(true),
  }),
});

export const collections = { projects, writing };
