# Architecture (`ARCHITECTURE.md`)

## 1. System Overview
- **Purpose:** Personal CV, engineering portfolio, long-form essays, and interactive Decision Lab web studies served at `apadgett.com`.
- **Runtime:** 100% static Astro 7 build (`output: "static"`) served as Cloudflare Workers Static Assets (`wrangler.jsonc`, `html_handling: "drop-trailing-slash"`, `not_found_handling: "404-page"`). Zero backend runtime, database, cookies, or third-party analytics.
- **Entrypoints:** Static routes in `src/pages/`, shared shell `src/layouts/BaseLayout.astro`, edge headers in `public/_headers`, redirects in `public/_redirects`.

## 2. Module Layers & Dependency Direction
Dependencies flow strictly downward with zero import cycles (enforced by Biome `noImportCycles` and `knip`):

```text
src/pages/ & src/layouts/  ──▶  src/components/  ──▶  src/data/ & src/content/
         │                            │
         ▼                            ▼
  src/lib/ (SSG build-time)    src/scripts/ (browser ESM, pure math + SVG)
                                      │
                                      ▼
                            @apadgett/design/charts
```

| Layer | Directory | Owns | Boundary Rules |
| :--- | :--- | :--- | :--- |
| Routes & Shell | `src/pages/`, `src/layouts/` | Static HTML routes, RSS/sitemap, build-time OG PNG route | No inline `<script>` / `style=` |
| UI Components | `src/components/` | Astro templates for showcase, essays, and Decision Lab panels | Semantic `@apadgett/design` tokens only |
| Client Modules | `src/scripts/` | Interactive simulators, SVG chart renderers, pure math | Browser-only ESM; zero Node imports |
| Build Helpers | `src/lib/` | Satori + Sharp OG PNG renderer (`og-image.ts` via `@apadgett/design/tokens`), RSS, reading time | SSG build-time Node execution only |
| Content & Data | `src/content/`, `src/data/` | Markdown essays/projects (`src/content.config.ts`), profile, Decision Lab JSON | Decision Lab JSON validated by `schemas/decision-lab/` |
| Edge Static | `public/` | `_headers`, `_redirects`, `theme-init.js`, `theme-toggle.js` | `theme-init.js` byte-synced with `@apadgett/design` |

## 3. Key Invariants
1. **Strict CSP & Privacy (`tests/security.test.ts`):** Zero `'unsafe-inline'`, zero inline scripts/styles in `dist/**/*.html`, zero draft leaks, and zero private LAN/homelab/PII strings.
2. **Design System Compliance (`tests/invariants/design.test.ts`):** Executes `describeDesignCompliance` from `@apadgett/design/testing` with zero exemptions (`theme-init.js` byte-sync, lockfile parity, zero raw hex/rgba/palette literals, a11y/mobile ergonomics, chart contracts, and max-1 containment).
3. **Cross-Repo Study Contracts (`tests/invariants/decision-lab-contract.test.ts`):** `decision-lab` exports `src/data/decision-lab-nfl.json`, `src/data/decision-lab-screening.json`, and `src/data/decision-lab-spia.json` with `meta.schema_version === "1.0.0"`, validated offline against vendored Draft 2020-12 schemas in `schemas/decision-lab/`.
4. **Editorial & Showcase Quality (`tests/anti-clutter-e2e.test.ts`, `tests/responsive-showcase.test.ts`, `tests/og.test.ts`, `tests/rss.test.ts`):** Verifies solo first-person voice, link reachability, 1200×630 OG PNG cards, RSS discovery, and responsive phone/desktop showcase frames.
5. **CI/CD Parity:** `.github/workflows/ci-cd.yml` runs `padgett-andrew/workflows@v2` (`cf-verify`, `cf-preview`, `cf-deploy`), invoking the exact local `npm run verify` command plus post-deploy smoke verification and automatic rollback.

## 4. Architecture Decision Records
- `docs/adr/0001-static-csp-and-study-contracts.md` — Pure static CSP architecture and versioned `decision-lab` JSON Schema contracts.
