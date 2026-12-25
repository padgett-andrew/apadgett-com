# Repository Engineering Standards (`AGENTS.md`)

**Stack:** Astro 7 (`output: "static"`) + Tailwind CSS v4 + Cloudflare Workers Static Assets · Design via [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design) (`data-accent="indigo"` default, per-project mineral accents) · Governance via [`@apadgett/standards`](https://github.com/padgett-andrew/workflows) (`v2`).

## 1. Hard Invariants
- **Strict Static CSP:** Keep `output: "static"` and `inlineStylesheets: "never"` in `astro.config.mjs`. Emit zero inline `<script>`, `<style>`, or `style="..."` attributes in rendered HTML (enforced by `tests/security.test.ts` and `public/_headers` without `'unsafe-inline'`). Place client logic in `src/scripts/` or external scripts in `public/`.
- **Solo First-Person Voice & Privacy:** Always write site copy in first-person singular (**"I" / "my"**), never `"we"` or `"our"`. Never leak private LAN IPs, homelab hostnames, personal contact PII, or `draft: true` posts into `dist/`.
- **Shared Design System & Copy Restraint:** Follow `node_modules/@apadgett/design/DESIGN.md` — semantic tokens only, max 1 containment level (`.tonal-panel` / `.tonal-tile`), `>=44px` mobile touch targets, `16px` mobile inputs, `prefers-reduced-motion` support, and open-canvas 1:1 `ResizeObserver` SVG charts (`>=12px` labels, `touch-pan-y`). Keep `public/theme-init.js` byte-synced with `@apadgett/design`. Apply the End-User Value Test (`copy-restraint` skill via `.agents/skills.json`) to every visible string before adding or editing UI copy.
- **Cross-Repo Study Contracts:** Static Decision Lab bundles (`src/data/decision-lab-nfl.json`, `src/data/decision-lab-screening.json`) must declare `meta.schema_version: "1.0.0"` and pass Draft 2020-12 validation against vendored schemas in `schemas/decision-lab/` (`tests/invariants/decision-lab-contract.test.ts`).
- **Modularity & Standards:** Keep `src/` files `<= 400` logical lines (`750` ceiling via `padgett-check --all` defaults). Extend `@apadgett/standards` presets (`biome.json`, `standards.json`, `renovate.json`) rather than duplicating configs locally. Note: `src/lib/og-image.ts` runs at SSG build time in Node (do not enable `noNodejsModules` on it).

## 2. Canonical Verification
Run and pass before committing or opening a PR (Node 24 per `.node-version`, exact CI parity with `.github/workflows/ci-cd.yml`):

```bash
npm run verify
```

Fast inner-loop check (format/lint, strict `astro check`, `padgett-check --all`, `knip`):

```bash
npm run verify:fast
```

## 3. On-Demand References
- Architecture & layer boundaries: `ARCHITECTURE.md`
- Architecture Decision Records: `docs/adr/0001-static-csp-and-study-contracts.md`
- Essay drafting & editorial voice: `.agents/skills/andrew-writing-voice/SKILL.md`
- Shared design skills (including `copy-restraint`): `.agents/skills.json`
