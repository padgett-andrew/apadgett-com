---
title: "Building One Design System Across Five Personal Apps"
summary: "How I unified five personal web apps under @apadgett/design using layered CSS tokens, strict Content Security Policy, automated WCAG AA contrast checks, and 1:1 responsive mobile SVG charts."
publishedAt: 2026-12-16
tags:
  - "Design Systems"
  - "CSS"
  - "Accessibility"
  - "Architecture"
draft: false
---

For the first few months of building side projects, I copied CSS variables from repository to repository and told myself that was pragmatic. By the time five personal apps were live (`apadgett.com`, `personal-finance`, `macros`, `weather`, and `padgett-home`), the copy-paste tax had become obvious. Fixing a subtle light-mode contrast bug in my finance tracker, refining chart tick spacing in my weather lab, or widening mobile touch targets in my nutrition app left the other four codebases stuck on last month's stylesheet.

I extracted [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design) to stop solving the same visual and ergonomic problems five times. You can test the live surfaces, dark and light themes, and chart primitives in the [interactive showcase](/projects/padgett-design); this post walks through the engineering trade-offs behind it.

## One Atmosphere, Five Recognizable Identities

I didn't want five apps that looked identical, nor did I want five unrelated visual languages. Every project shares the same atmospheric foundation, anchored by a deep blue-charcoal dark canvas (*Warm Midnight Sanctuary*, `#0d1016`), a warm paper-and-stone light palette (*Warm Alabaster Linen*, `#f6f4ef`), and self-hosted variable typography pairing `Newsreader Variable` for editorial headings with `Plus Jakarta Sans Variable` for UI copy and tabular monospace (`.num`) for metrics.

Each app gets its identity from a single `data-accent` attribute on `<html>`, swapping the mineral accent while leaving surfaces, radii, and elevation untouched.

| App | Accent | Dark Token | Light Token |
|---|---|---|---|
| `apadgett.com` | Mineral Blue (`blue`) | `#7bbbe3` | `#276084` |
| `personal-finance` | Botanical Sage (`sage`) | `#58a484` | `#376a54` |
| `macros` | Warm Terracotta (`terracotta`) | `#d88464` | `#a85134` |
| `weather` | Atmospheric Cerulean (`cerulean`) | `#6aa0cc` | `#2f6b99` |
| `padgett-home` | Mineral Plum (`plum`) | `#b87aa8` | `#6b3a5e` |

To keep [Tailwind CSS v4 theme variables](https://tailwindcss.com/docs/theme) (`@theme inline`) and plain CSS stylesheets working smoothly without circular references, I split the token layer in two. Internal `--pd-color-*` properties define the Dark, Light, and `[data-accent="..."]` overrides, while public `--color-*` aliases and Tailwind utilities both resolve against `--pd-*`. A SolidJS card styled with `bg-surface text-accent` and a hand-authored SVG rule reading `stroke: var(--pd-color-accent)` stay locked in sync automatically.

## Designing Under Strict Content Security Policy

One non-negotiable constraint across this portfolio is a [strict Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) with zero `'unsafe-inline'` scripts or styles. That single rule closes off shortcuts that most off-the-shelf design systems take for granted.

Preventing a flash of the wrong theme before first paint normally means pasting a small inline `<script>` inside `<head>`. Instead, `@apadgett/design` ships a standalone `theme-init.js` script that reads `data-storage-key` from its own `<script>` element. Each app copies it into `public/theme-init.js`, and an automated test checks byte-for-byte parity on every build so copies never drift. Fonts follow the same discipline. Bundling `Newsreader Variable` and `Plus Jakarta Sans Variable` as self-hosted `.woff2` subsets keeps `font-src 'self'` airtight and removes third-party latency.

Interactive UI states are even cleaner under strict CSP. Rather than mutating `element.style` at runtime, theme previews, skeleton loaders, and SVG charts toggle CSS classes and `data-*` attributes. Building within that guardrail felt slightly rigid on day one, then paid off immediately because every visual state stays declarative in CSS instead of leaking into imperative JavaScript.

## Tonal Depth and Automated Contrast Math

Early versions of my apps suffered from box-in-box clutter, where bordered summary cards held four bordered stat tiles filled with bordered badges. On a 390 px phone screen, stacked 1 px strokes create visual noise and steal horizontal breathing room. In `@apadgett/design`, I cap containment depth at one. Outer groupings sit on borderless `.tonal-panel` surfaces, inner metrics rest on calm `.tonal-tile` blocks separated by whitespace, and loading skeletons run without borders while disabling shimmer automatically under reduced-motion preferences.

Contrast gets tested with the same rigor rather than eyeballed. When I first introduced `plum` and `terracotta` soft pills, both looked legible enough on my monitor. Writing a real CSS parser test that computes exact [WCAG luminance contrast ratios](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) over blended `*-soft` backgrounds caught two quiet failures immediately: Dark `plum` landed at **4.43:1** and Light `terracotta` landed at **4.49:1**—both just short of the `4.5:1` AA bar. Routing all soft pill foregrounds to dedicated `*-bright` tokens lifted every accent well past `6.2:1` in both themes, and the test suite now guards that invariant on every change.

<figure class="editorial-chart bleed-mobile" data-essay-chart="design-wcag-contrast">
  <div class="editorial-chart-head">
    <p class="editorial-chart-kicker">Automated Accessibility Audit</p>
    <p class="editorial-chart-title">Why Dedicated Bright Tokens Cleared Every Pill Past WCAG AA</p>
    <p class="editorial-chart-sub">Exact WCAG 2.1 contrast ratios over alpha-blended soft pill backgrounds on card surfaces, comparing base accents against dedicated bright pill tokens.</p>
  </div>
  <div class="editorial-chart-controls" role="group" aria-label="Theme mode for contrast chart">
    <button type="button" class="editorial-tab" data-chart-mode="dark" aria-pressed="true">Warm Midnight (Dark)</button>
    <button type="button" class="editorial-tab" data-chart-mode="light" aria-pressed="false">Alabaster Linen (Light)</button>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" role="img" aria-label="Dumbbell chart showing WCAG 2.1 contrast ratio gains from base accents to bright pill tokens across five mineral hues"></svg>
  </div>
  <figcaption class="editorial-chart-caption">Computed directly from <code>@apadgett/design</code> token definitions against alpha-blended <code>*-soft</code> fills on <code>--pd-color-surface</code>. Dashed amber line marks the 4.5:1 WCAG AA normal-text threshold.</figcaption>
</figure>

<aside class="editorial-pullquote">
  <p>Extracting a design system for solo projects looks like over-engineering until app number three. Past that threshold, solving typography, contrast math, and mobile ergonomics once makes every new idea faster to ship.</p>
</aside>

## Framework-Agnostic 1:1 Mobile SVG Charts

Because my apps span both SolidJS 2.0 (Finance, Macros, Weather) and Astro static sites (`apadgett.com`), coupling chart geometry to a single framework would have recreated the exact duplication problem I set out to eliminate. Instead, `@apadgett/design/charts` exports pure TypeScript helpers with zero framework dependencies for dynamic Y-axis padding, collision-free X-axis ticks, gap-aware SVG path generation, and touch-safe horizontal scrubbing (`touch-pan-y`) that never hijacks vertical page scrolling.

The single biggest mobile readability upgrade is pairing those helpers with [`ResizeObserver`](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver) so every SVG sets its `viewBox` to match the measured container width at exact 1:1 CSS pixels. Scaling a fixed `800×300` desktop `viewBox` down onto a 390 px screen shrinks 12 px axis labels to roughly 5.9 px of unreadable micro-text. Measuring the rendered width keeps every label crisp at a true 12 px on both phone and desktop.

<figure class="editorial-chart bleed-mobile" data-essay-chart="design-svg-scaling">
  <div class="editorial-chart-head">
    <p class="editorial-chart-kicker">Mobile Chart Ergonomics</p>
    <p class="editorial-chart-title">Fixed Desktop ViewBox vs. 1:1 ResizeObserver Scaling</p>
    <p class="editorial-chart-sub">Simulated label legibility when rendering the same 12 px axis typography inside a fixed 800 px coordinate space versus a live-measured 1:1 coordinate space.</p>
  </div>
  <div class="editorial-chart-controls" role="group" aria-label="Viewport simulation toggle">
    <button type="button" class="editorial-tab" data-chart-mode="mobile" aria-pressed="true">390 px Mobile</button>
    <button type="button" class="editorial-tab" data-chart-mode="desktop" aria-pressed="false">680 px Desktop</button>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" role="img" aria-label="Side-by-side comparison of fixed viewBox shrunk typography versus crisp 1:1 ResizeObserver SVG chart labels"></svg>
  </div>
  <figcaption class="editorial-chart-caption">Every chart in this post and across the portfolio renders with live <code>ResizeObserver</code> 1:1 coordinates and zero inline <code>style</code> attributes.</figcaption>
</figure>

## Versioning Without Breaking Production

Consuming `@apadgett/design` directly from annotated GitHub tags (`github:padgett-andrew/padgett-design#v1.4.0`) lets me evolve surfaces, tokens, and chart math without risking surprise regressions in production. Deployed apps stay pinned until I bump the tag on a dedicated branch and run full CI checks. Putting shared atmosphere, contrast guarantees, and chart ergonomics in one tested repository keeps the whole portfolio cohesive without flattening each app into a clone.
