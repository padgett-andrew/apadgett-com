export type ProjectAccent =
  | "accent"
  | "sage"
  | "plum"
  | "amber"
  | "teal"
  | "terracotta"
  | "cerulean";

const PILL_CLASS_MAP: Record<ProjectAccent, string> = {
  accent: "pill-accent",
  sage: "pill-sage",
  plum: "pill-plum",
  amber: "pill-amber",
  teal: "pill-teal",
  terracotta: "pill-terracotta",
  cerulean: "pill-cerulean",
};

export function accentPillClass(accent: string): string {
  return PILL_CLASS_MAP[accent as ProjectAccent] ?? "pill-accent";
}
