# apadgett.com

Personal CV, engineering portfolio, long-form writing, and interactive Decision Lab studies for `apadgett.com`.

Built with **Astro 7 (100% static output) + Tailwind CSS v4** and powered by the shared [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design) system (`data-accent="blue"`), governed by [`@apadgett/standards`](https://github.com/padgett-andrew/workflows).

## Local Development

```bash
git config core.hooksPath .githooks   # enable staged secret & file guardrails
npm install
npm run dev          # Astro dev server on http://localhost:4321
npm run verify:fast  # Biome check + strict Astro check + padgett-check + knip
npm run verify       # Full local = CI gate (verify:fast + build + tests + Wrangler dry-run)
npm run preview      # Local Cloudflare Workers Static Assets preview
```

## Updating Content

- **CV, Bio, Skills & Links:** Edit `src/data/profile.ts` (public alias `hello@apadgett.com` is configured under `profile.links.email`).
- **Projects:** Add or edit Markdown files in `src/content/projects/`.
- **Writing:** Add Markdown files in `src/content/writing/` and set `draft: false` when ready to publish. Published posts automatically appear on `/writing`, the homepage recent-writing strip, `/rss.xml`, `/sitemap.xml`, and build-time OG cards.
- **Decision Lab Studies:** Register new study metadata once in `src/data/decision-lab-studies.ts` and sync exported JSON bundles and Draft 2020-12 schemas from `padgett-andrew/decision-lab`.
- **Shared Design System (`@apadgett/design`):** Tokens, self-hosted fonts (`DESIGN.md`), base resets, chart helpers, and bundled agent skills (`.agents/skills.json`) come from `@apadgett/design`. When bumping `@apadgett/design` in `package.json`, update `package-lock.json` and sync `node_modules/@apadgett/design/src/theme-init.js` to `public/theme-init.js`.

## Security & Privacy Architecture

- **Zero backend attack surface:** Pure static files served from Cloudflare's global edge (`output: "static"`). No database, no runtime secrets, no cookies, no third-party analytics or external font CDNs.
- **Strict CSP without `'unsafe-inline'`:** All CSS and theme scripts are served as same-origin external assets (`inlineStylesheets: "never"`, `/theme-init.js`, `/theme-toggle.js`).
- **Hardened HTTP headers (`public/_headers`):** Enforces strict CSP, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, and `CORP` (with explicit detach under `/og/*` for cross-origin social previews).
- **Automated guardrails (`tests/`):** Verifies compiled HTML for zero inline scripts/styles, zero private IP/homelab/PII leaks, Cloudflare merged header semantics, `@apadgett/design` compliance, and Draft 2020-12 Decision Lab study contracts.

## Deploying to Cloudflare

### Automated (GitHub Actions)
Pushes to `main` and pull requests run `.github/workflows/ci-cd.yml` via `padgett-andrew/workflows@v2` (`npm run verify`, PR previews, `wrangler deploy`, and post-deploy smoke verification against `https://apadgett.com/` with auto-rollback). Configure these GitHub repository/environment settings:
- Secret: `CLOUDFLARE_API_TOKEN`
- Variable (or secret): `CLOUDFLARE_ACCOUNT_ID`

### Manual (Wrangler CLI)
1. Authenticate Wrangler once: `npx wrangler login`
2. Deploy: `npm run deploy`
3. In the Cloudflare Dashboard, attach the custom domain `apadgett.com` (and optionally redirect `www.apadgett.com` → `apadgett.com`) to the `apadgett-com` Worker.
4. Recommended Cloudflare zone settings:
   - **SSL/TLS:** Full (strict), Always Use HTTPS, Minimum TLS 1.2
   - **Security:** Bot Fight Mode enabled, Managed Ruleset enabled
   - **DNS:** Proxied (orange cloud) for `apadgett.com`; never expose homelab origin IPs on this zone.
