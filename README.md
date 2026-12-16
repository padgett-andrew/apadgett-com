# apadgett.com

Personal CV, engineering portfolio, and future writing platform for `apadgett.com`.

Built with **Astro 5 (100% static output) + Tailwind CSS v4** and powered by the shared [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design) system (Warm Midnight Sanctuary dark / Warm Alabaster & Stone Linen light, shared across `apadgett-com`, `padgett-home`, `personal-finance`, `macros`, and `weather`), using **Mineral Blue** (`data-accent="blue"`, `#7bbbe3` / `#276084`) as its signature accent.

## Local Development

```bash
npm install
npm run dev          # Astro dev server on http://localhost:4321
npm run lint         # Biome lint check
npm run check        # Strict Astro + TypeScript check
npm run check:sizes  # 500-line source file size ceiling check
npm run build        # Static build into ./dist (includes OG PNG cards & /rss.xml)
npm run test         # Security, CSP, privacy, RSS, OG & Sports Lab tests
npm run preview      # Local Cloudflare Workers Static Assets preview
npm run cf:dry-run   # Build + Wrangler dry-run check
```

## Updating Content

- **CV, Bio, Skills & Links:** Edit `src/data/profile.ts`.
  - When you set up an `@apadgett.com` inbox (e.g. via Cloudflare Email Routing), set `profile.links.email` to that alias.
- **Projects:** Add or edit Markdown files in `src/content/projects/`.
- **Blog / Writing:** Add Markdown files in `src/content/writing/` and set `draft: false` when ready to publish. The **Writing** nav link and homepage section appear automatically once at least one post has `draft: false`.
- **Shared Design System (`@apadgett/design`):** Tokens, self-hosted fonts (see `@apadgett/design`'s `DESIGN.md`), base resets, and core primitives come from `@apadgett/design` (`src/styles/app.css` keeps only portfolio-specific showcase/prose styles). When bumping `@apadgett/design` in `package.json`, run `npm install` and copy `node_modules/@apadgett/design/src/theme-init.js` to `public/theme-init.js` if the theme initializer changed.

## Security & Privacy Architecture

- **Zero backend attack surface:** Pure static files served from Cloudflare's global edge (`output: "static"`). No database, no runtime secrets, no cookies, no third-party analytics or external font CDNs.
- **Strict CSP without `'unsafe-inline'`:** All CSS and theme scripts are served as same-origin external assets (`inlineStylesheets: "never"`, `/theme-init.js`, `/theme-toggle.js`).
- **Hardened HTTP headers (`public/_headers`):** Enforces strict CSP, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, and `CORP`.
- **Automated privacy & CSP guardrails (`tests/security.test.ts`):** Verifies the compiled `dist/` bundle has zero inline scripts/styles and zero accidental private IP, homelab, or internal hostname leaks.

## Deploying to Cloudflare

### Automated (GitHub Actions)
Pushes to `main` automatically run `.github/workflows/deploy.yml` (`check`, `build`, `test`, `wrangler deploy`, and a post-deploy smoke check against `https://apadgett.com/`). Configure these GitHub repository/environment settings:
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
