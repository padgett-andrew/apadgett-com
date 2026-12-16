---
title: "@apadgett/design — Shared Design System"
subtitle: "Warm Midnight Sanctuary and Warm Alabaster Linen tokens, self-hosted variable typography, tonal primitives, and 1:1 SVG chart utilities powering five personal apps"
summary: "A shared CSS, typography, and SolidJS 2.0 design system I built to unify apadgett.com, personal-finance, macros, weather, and padgett-home under strict CSP, WCAG AA contrast, and consistent mobile ergonomics."
category: "Design System"
role: "Design & Engineering"
timeframe: "2026"
accent: "accent"
featured: false
order: 6
stack:
  - "CSS Custom Properties"
  - "Tailwind CSS v4"
  - "SolidJS 2.0"
  - "TypeScript"
  - "Self-Hosted Fonts"
  - "Vitest"
highlights:
  - "Powers five distinct apps from one versioned package using five WCAG AA calibrated signature accents across Dark and Light themes."
  - "Enforces strict Content Security Policy without 'unsafe-inline' via self-hosted variable fonts and a byte-synced theme-init.js script."
  - "Replaces stacked wireframe card borders with a four-step tonal surface ladder, borderless .skeleton shimmers, and prefers-reduced-motion guardrails."
  - "Ships framework-agnostic 1:1 ResizeObserver SVG chart utilities for collision-free ticks and touch-pan-y scrubbing on mobile."
repoUrl: "https://github.com/padgett-andrew/padgett-design"
privacyNote: "Every interactive control above runs locally in your browser under strict CSP with zero inline styles, zero inline scripts, and zero third-party network requests."
---

## Why I Built a Shared System

Once I was maintaining five personal web apps across Astro 5 and SolidJS 2.0—`apadgett.com`, `personal-finance`, `macros`, `weather`, and `padgett-home`—copy-pasting CSS tokens stopped working. Fixing a contrast issue in light mode or tightening mobile touch targets in one repo immediately left four other repos drifting behind.

I extracted [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design) as a single git-tagged package (`#v1.4.0`) so every app shares the exact same atmospheric surfaces, typography, motion discipline, and chart math while keeping its own recognizable mineral accent.

## Architectural Decisions

### 1. Layered `--pd-*` Tokens + Tailwind v4 `@theme inline`
Every color, radius, shadow, and font starts as an internal `--pd-*` custom property defined for **Warm Midnight Sanctuary** (`:root, html.dark`) and **Warm Alabaster & Stone Linen** (`html.light`). The Tailwind CSS v4 adapter binds utility tokens with `@theme inline`, while plain-CSS `--color-*` aliases stay directly available for non-Tailwind stylesheets and SVG chart rules.

Switching an app's entire personality takes a single attribute on `<html>` (or on any scoped preview container): `data-accent="blue"`, `sage`, `terracotta`, `cerulean`, or `plum`.

### 2. Real-CSS WCAG AA Contrast Testing
Instead of eyeballing hex swatches, `tests/tokens.test.ts` parses the actual shipped `tokens.css`, `accents.css`, and `primitives.css` files and computes WCAG 2.1 contrast ratios across every surface and soft pill in both Dark and Light themes. Soft mineral pills use `*-bright` foreground tokens over `*-soft` backgrounds so every accent clears `>= 4.5:1` AA contrast in both modes—even historically tricky tones like dark `plum` and light `terracotta`.

### 3. Strict CSP Without `'unsafe-inline'`
Every consumer runs without `'unsafe-inline'` in `script-src` or `style-src`:
- **Self-hosted variable typography:** `Newsreader Variable` for editorial display headings and `Plus Jakarta Sans Variable` for UI copy ship as local `.woff2` subsets inside the package—zero external Google Fonts requests.
- **Zero-FOUC external theme boot:** `src/theme-init.js` is copied verbatim into each app's `public/` directory and verified byte-for-byte in automated tests so dark/light preference resolves before first paint without an inline `<script>`.
- **Class- and attribute-driven state:** Interactive toggles, chart highlights, and skeleton loading states never mutate `element.style`.

### 4. Tonal Depth, Reduced Motion & 1:1 Responsive Charts
Rather than drawing borders inside bordered cards, interfaces rely on a four-step tonal ladder (`bg` → `surface` → `surface-calm` → `surface-elevated`), borderless `.skeleton` shimmers with automatic `@media (prefers-reduced-motion: reduce)` fallbacks, and `>= 44px` mobile touch targets.

For data visualization, `@apadgett/design/charts` exports framework-agnostic pure TypeScript helpers (`computeXTickIndices`, `computeChartLeftPad`, `formatChartTick`, `classifyTouchScrubAxis`, and SVG path builders) so Astro static sites and SolidJS apps alike render crisp 1:1 CSS-pixel SVG charts that never trap vertical scrolling on mobile.
