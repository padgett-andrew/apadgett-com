# Repository Engineering & Design Standards (`AGENTS.md`)

This repository powers **apadgett.com** (Astro 5 static output + Tailwind CSS v4 + Cloudflare Workers Static Assets) using [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design) (`data-accent="blue"`).

## 1. Shared Design System & Mobile-First UI Standards
- **Canonical Spec:** Follow `node_modules/@apadgett/design/DESIGN.md` for all visual, mobile, and chart decisions. Never duplicate base tokens, fonts, or core primitives locally—update `@apadgett/design` and bump its tag in `package.json` (remembering to sync `public/theme-init.js`).
- **Minimal-Border Tonal Depth:** Never stack bordered boxes inside bordered cards (max 1 containment level). Prefer `.tonal-panel`, borderless `.tonal-tile` (`--color-surface-calm`), subtle dividers, and whitespace over wireframe borders.
- **Mobile Ergonomics:** Maintain `>=44px` mobile touch targets on interactive controls, `16px` (`text-base sm:text-sm`) on mobile form inputs to prevent iOS auto-zoom, `.scroll-strip` for horizontal pill/chip rows, and `.bleed-mobile` where dense charts/visuals need full width on `<640px`.
- **Open-Canvas, 1:1 Responsive SVG Charts:** Do not wrap `<svg>` charts in nested bordered boxes. Measure rendered container width with `ResizeObserver` so `viewBox` renders at 1:1 CSS pixels on mobile (`>=12px` axis labels, collision-free X ticks via `@apadgett/design/charts`, `touch-pan-y` scrubbing, fixed-height readouts).
- **Semantic Tokens Only:** Never hardcode Tailwind zinc/slate/sky colors for surfaces, borders, or text; use `@apadgett/design` tokens (`bg-bg`, `bg-surface`, `text-text`, `text-muted`, `border-border`, `text-accent`, etc.) and `.num` for tabular numbers.

## 2. Voice, Content & Privacy
- **Solo First-Person Voice:** This site is a solo effort—always write copy in first-person singular (**"I" / "my"**), never `"we"` or `"our"`.
- **Privacy & Draft Guardrails:** Never include private LAN IPs, homelab hostnames, personal contact PII, or unpublished `draft: true` posts in the static build output.

## 3. Strict CSP & Static Architecture
- Keep `output: "static"` and `inlineStylesheets: "never"`.
- **Zero inline scripts or inline `style="..."` attributes** in rendered HTML (enforced by `tests/security.test.ts` and `public/_headers` without `'unsafe-inline'`). Move interactive client logic to bundled TypeScript modules under `src/scripts/` or external same-origin scripts in `public/`.

## 4. Required Verification Before Completing Work
Run and pass all checks before committing or deploying (Node 24 per `.node-version`; automated via `.github/workflows/ci-cd.yml` calling `padgett-andrew/workflows@v1`):
1. `npm run lint` (`biome lint --diagnostic-level=error`)
2. `npm run typecheck` (`astro check`, aliased as `npm run check`)
3. `npm run check:sizes` (400-line target, 500-line hard ceiling)
4. `npm run build` (`astro build`)
5. `npm test` (`vitest run` — CSP, privacy, RSS, OG, and `theme-init.js` sync invariants)
6. `npm run cf:dry-run` (whenever `wrangler.jsonc`, `public/_headers`, or build output structure changes)
