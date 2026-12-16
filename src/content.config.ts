import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const projects = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/projects" }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string(),
    summary: z.string(),
    category: z.string(),
    role: z.string(),
    timeframe: z.string(),
    accent: z
      .enum(["accent", "sage", "plum", "amber", "teal", "terracotta", "cerulean"])
      .default("accent"),
    featured: z.boolean().default(true),
    order: z.number().int().default(10),
    stack: z.array(z.string()),
    highlights: z.array(z.string()),
    liveUrl: z.string().url().optional(),
    liveLabel: z.string().optional(),
    demoCode: z.string().optional(),
    demoNote: z.string().optional(),
    repoUrl: z.string().url().optional(),
    privacyNote: z.string().optional(),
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
