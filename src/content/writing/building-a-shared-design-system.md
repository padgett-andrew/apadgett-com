---
title: "Building One Design System Across Five Personal Apps"
summary: "How I unified apadgett.com, personal-finance, macros, weather, and padgett-home with @apadgett/design—covering layered CSS tokens, strict CSP without unsafe-inline, tonal surface depth, and 1:1 mobile SVG charts."
publishedAt: 2026-12-16
tags:
  - "Design Systems"
  - "CSS"
  - "Accessibility"
  - "Architecture"
draft: false
---

For the first few months of building side projects, I copied my CSS variables from repo to repo and told myself that was pragmatic. By the time I had five live personal apps—`apadgett.com`, `personal-finance`, `macros`, `weather`, and `padgett-home`—the copy-paste tax had become obvious. I would fix a subtle light-mode contrast bug in my finance tracker, improve a chart tick calculation in my weather lab, or refine mobile touch targets in my nutrition app, and the other four repositories stayed stuck on last month's stylesheet.

I built [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design) to stop solving the same visual and ergonomic problems five times. You can test the live tokens, dark/light surfaces, and chart primitives in [the interactive @apadgett/design showcase](/projects/padgett-design); this post walks through the engineering trade-offs behind it.

## One Atmosphere, Five Recognizable Identities

I did not want five apps that looked identical, nor did I want five unrelated visual languages. Every app shares the same atmospheric foundation:

- **Warm Midnight Sanctuary** as the default dark canvas (`#0d1016` background, `#151922` card surface, `#181e2a` calm tile, `#1d2330` elevated surface).
- **Warm Alabaster & Stone Linen** as the light palette (`#f6f4ef` background, `#fcfbf9` surface, `#f2efe8` calm tile, `#efece5` elevated surface).
- **Self-hosted variable typography**: `Newsreader Variable` for editorial display headings, `Plus Jakarta Sans Variable` for crisp UI copy, and tabular monospace (`.num`) for financial balances, weather spreads, and metrics.

Identity comes from a single `data-accent` attribute on `<html>` that swaps the signature mineral accent while keeping surfaces, radii, shadows, and hierarchy untouched:

| App | Accent | Dark Token | Light Token |
|---|---|---|---|
| `apadgett.com` | Mineral Blue (`blue`) | `#7bbbe3` | `#276084` |
| `personal-finance` | Botanical Sage (`sage`) | `#58a484` | `#376a54` |
| `macros` | Warm Terracotta (`terracotta`) | `#d88464` | `#a85134` |
| `weather` | Atmospheric Cerulean (`cerulean`) | `#6aa0cc` | `#2f6b99` |
| `padgett-home` | Mineral Plum (`plum`) | `#b87aa8` | `#6b3a5e` |

To make this work smoothly across both **Tailwind CSS v4** (`@theme inline`) and plain CSS stylesheets without circular variable references, I split the token layer in two. Internal `--pd-color-*` properties carry the raw Dark and Light definitions and `[data-accent="..."]` overrides; public `--color-*` aliases and Tailwind's `@theme inline` block both point at `--pd-*`. That way, a SolidJS component using `bg-surface text-accent` and a hand-written SVG chart rule using `stroke: var(--pd-color-accent)` stay locked in sync automatically.

## Designing Under Strict Content Security Policy

One non-negotiable rule I set for `apadgett.com` and carried across the stack is **strict CSP without `'unsafe-inline'`** for scripts or styles. That constraint eliminates several shortcuts that common design systems assume:

1. **No inline FOUC script.** Applying a user's stored Light/Dark theme before first paint normally means sticking an inline `<script>` inside `<head>`. Instead, `@apadgett/design` ships a tiny external `src/theme-init.js` script that reads `data-storage-key` from its own `<script>` tag. Each consumer copies it to `public/theme-init.js`, and a Vitest check verifies byte-for-byte parity on every build so it never drifts.
2. **No external font CDNs.** Shipping `Newsreader Variable` and `Plus Jakarta Sans Variable` as self-hosted `.woff2` subsets inside `@apadgett/design/fonts.css` keeps `font-src 'self'` completely airtight and eliminates third-party latency or tracking.
3. **No runtime `element.style` mutations.** Interactive accent switchers, preview toggles, skeleton states, and chart highlights toggle `data-*` attributes and CSS classes rather than writing inline style strings. Even SVG `<linearGradient>` stops take CSS classes (`stop-color`, `stop-opacity`) instead of inline `style` attributes.

Building for strict CSP up front felt slightly stricter on day one, then immediately paid off: every stateful UI transition lives cleanly in CSS rather than scattered across imperative DOM setters.

## Minimal-Border Tonal Depth and Automated WCAG AA

Early versions of my apps suffered from "box-in-box syndrome": a bordered summary card containing four bordered stat tiles containing bordered pill badges. On a 390 px mobile screen, all those 1 px strokes create visual noise and waste horizontal breathing room.

In `@apadgett/design`, I enforce a **maximum containment depth of one**:

- Outer groupings use `.tonal-panel` (soft elevation gradient and subtle shadow, zero wireframe clutter).
- Inner metrics sit on borderless `.tonal-tile` blocks (`--pd-color-surface-calm`) separated by whitespace.
- Loading states use borderless `.skeleton`, `.skeleton-text`, and `.skeleton-circle` shimmers backed by calibrated `--pd-color-skeleton` and `--pd-color-skeleton-shine` tokens, automatically disabled under `@media (prefers-reduced-motion: reduce)`.

Contrast gets the same automated discipline. When I first added `plum` and `terracotta` soft pills, I assumed they looked legible enough on my monitor—until I wrote a real CSS parser test in `padgett-design/tests/tokens.test.ts`. Computing exact WCAG 2.1 luminance ratios against the actual blended `*-soft` backgrounds over `--pd-color-surface` caught borderline pairs immediately. Switching all `.pill-*` foregrounds to dedicated `*-bright` tokens brought every accent above the `4.5:1` AA threshold in both Dark and Light modes, and the test suite now guards that invariant on every change.

## Framework-Agnostic 1:1 Mobile SVG Charts

Because my apps span both **SolidJS 2.0** (Finance, Macros, Weather) and **Astro 5 static islands** (`apadgett.com`), tying chart helpers to a single UI framework would have forced me to maintain two copies of the geometry logic.

Instead, `@apadgett/design/charts` exports pure TypeScript functions with zero framework dependencies:

- `computeChartLeftPad()` measures formatted Y-axis labels so mobile numbers like `$10.4k` never clip at the left edge.
- `computeXTickIndices()` spaces X-axis dates proportionally to the measured container width so the final right-aligned tick never collides with its neighbor.
- `classifyTouchScrubAxis()` uses an 8 px deadzone (`touch-pan-y`) to distinguish vertical page scrolling from horizontal chart scrubbing, preventing the classic mobile bug where touching a graph hijacks scroll.
- `buildChartLinePath()`, `buildChartAreaPath()`, and `buildChartBandPath()` generate gap-aware SVG path strings (`null` values break lines cleanly rather than dropping to zero).

Paired with a `ResizeObserver` that sets `viewBox="0 0 ${width} ${height}"` at exact 1:1 CSS pixels, every 12 px chart label stays genuinely 12 px tall on an iPhone instead of shrinking to unreadable micro-text.

## Versioning Without Breaking Production

Because `@apadgett/design` is consumed directly from GitHub tags (`github:padgett-andrew/padgett-design#v1.4.0`), I can ship breaking or additive improvements to the design system, cut an annotated tag, and upgrade each consumer on its own branch with full CI checks before merging. Production deployments pinned to `#v1.3.0` never break unexpectedly, yet every app stays a one-line dependency bump away from shared typography, motion, and accessibility upgrades.

Extracting a design system for solo projects sounds like over-engineering until you hit app number three. Past that threshold, putting surfaces, typography, contrast math, and mobile ergonomics in one tested repository makes every new idea dramatically faster to build—and keeps the whole portfolio cohesive without flattening each app into a clone.
