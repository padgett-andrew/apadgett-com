---
title: "Kantorei"
subtitle: "Public concert site and singer portal for a 501(c)(3) chamber choir"
summary: "A public concert website and tablet-friendly singer portal powered by the choir's existing Google Sheet and Shared Drive at $0 recurring hosting cost."
timeframe: "2025 – Present"
accent: "accent"
featured: true
order: 2
liveUrl: "https://kantorei.apadgett.com"
liveLabel: "Live preview"
repoUrl: "https://github.com/padgett-andrew/kantorei"
---

## The Problem & Constraint

Volunteer-run arts organizations rarely have DevOps staff or budget for per-seat portal software. Kantorei needed a modern public site for concertgoers alongside an authenticated portal where singers open rehearsal tracks, PDF scores, seating charts, and call sheets on a phone or iPad.

The primary product constraint was bus-factor longevity: any future artistic director, board member, or music librarian must be able to run the site day to day without touching code, GitHub, or database dashboards. If someone edits a concert row in Google Sheets or drops a PDF into Drive, the site and portal should update on their own.

## Trade-offs & What I Chose Not to Build

### Google Workspace instead of a traditional database
A Postgres database and custom admin dashboard would add hosting bills, migration upkeep, and an unfamiliar back office for volunteers. Backing the site with an 11-tab Choir Google Sheet (5 operational portal tabs and 6 public CMS tabs, plus an optional volunteer signup tab) and a Google Shared Drive keeps rosters, concert listings, leadership bios, schedules, and repertoire inside tools the board already uses.

### Embedded ticketing and fundraising instead of custom payment math
All concert ticketing and season passes run through Ticket Tailor widgets, and standalone donations run through Little Green Light forms. Avoiding custom checkout logic eliminates PCI scope and lets volunteers manage pricing and donor records natively.

### Bespoke brand identity backed by shared UI hygiene
Rather than forcing a 501(c)(3) chamber choir into my personal dark-slate design system, I built a bespoke light-only Navy, Copper, and Ivory visual language suited to choral concertgoers. Even with its own brand palette, the repo imports `@apadgett/design`'s brand-agnostic `describeUiHygiene` Vitest suite in CI to enforce WCAG 2.1 AA contrast across color pairs, zero inline style attributes, reduced-motion defaults, and tablet-friendly touch targets.

### Zero AI in the production choir portal
Keeping LLMs out of the runtime portal was deliberate. Volunteer-operated nonprofit infrastructure should have zero extra API keys, token budgets, or probabilistic failure modes during Tuesday rehearsals.

## Where AI Fits vs. Deterministic Code

AI belonged in the build cycle, not the runtime. Using AI coding agents let me move from problem framing to a working prototype quickly enough to put real software in front of busy board members instead of running drawn-out requirements meetings (more on that workflow in [Rebuilding Kantorei](/writing/rebuilding-kantorei)).

In production, the Astro 5 and React 19 Cloudflare Worker is completely deterministic and released publicly as open-source software. Google Workspace REST calls authenticate via Web Crypto JWTs, Zod row-level parsing prevents blank spacer rows or sheet typos from crashing the site, and edge caching with stale-on-error fallback keeps scores and schedules reachable if Google APIs hiccup.

## Security, Architecture & Operational Design

Layered boundaries are enforced mechanically with `dependency-cruiser` so domain logic stays pure, types stay leaf-only, and UI components never reach straight into upstream Google providers. Static architecture tests verify defense-in-depth authentication across every non-allowlisted `/api/*` and `/portal/*` route, re-verifying sessions against the live choir roster.

Portal media endpoints check Google Drive file ancestry against the choir's repertoire index to prevent insecure direct object reference (IDOR) access, webhooks fail closed whenever secrets are unconfigured, and stateless 6-digit email OTP sign-in enforces rate-limit lockout and replay protection alongside 1-click Google OAuth. Rehearsal audio and PDF scores stream in concert order at `$0` recurring hosting cost, paired with mobile riser roll call, self-service absence routing straight to section leaders, and a subscribable calendar feed. Reusable `@v2` GitHub Actions handle CI verification, pull-request previews, smoke-checked production deploys, and weekly automated health monitoring.
