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
A Postgres database and custom admin dashboard would add hosting bills, migration upkeep, and an unfamiliar back office for volunteers. Backing the site with a structured Google Sheet and Shared Drive keeps rosters, concert listings, leadership bios, schedules, and repertoire inside tools the board already uses.

### Embedded ticketing and fundraising instead of custom payment math
All concert ticketing and season passes run through Ticket Tailor widgets, and standalone donations run through Little Green Light forms. Avoiding custom checkout logic eliminates PCI scope and lets volunteers manage pricing and donor records natively.

### A choir-first visual identity
Rather than forcing a chamber choir into my personal dark-slate aesthetic, I designed a light Navy, Copper, and Ivory palette suited to concertgoers, backed by automated checks for color contrast, reduced motion, and tablet-friendly touch targets.

### Zero AI in the production choir portal
Keeping LLMs out of the runtime portal was deliberate. Volunteer-operated nonprofit infrastructure should have zero extra API keys, token budgets, or probabilistic failure modes during Tuesday rehearsals.

## Where AI Fits vs. Deterministic Code

AI belonged in the build cycle, not the runtime. Using AI coding agents let me move from problem framing to a working prototype quickly enough to put real software in front of busy board members instead of running drawn-out requirements meetings (more on that workflow in [Rebuilding Kantorei](/writing/rebuilding-kantorei)).

In production, the open-source Astro and React site runs deterministically on Cloudflare Workers. Strict row-level validation keeps blank spacer rows or volunteer sheet typos from crashing the site, and edge caching with stale-on-error fallback keeps scores and schedules reachable even if Google APIs hiccup.

## Singer Portal & Security

Inside the portal, rehearsal audio and PDF scores stream in concert order at $0 recurring hosting cost, alongside mobile riser roll call, self-service absence notices routed straight to section leaders, and a subscribable rehearsal calendar.

Every portal and API route checks the singer's session against the live choir roster, so removing someone from the sheet revokes access immediately. Media endpoints verify that requested Drive files belong to the choir's repertoire before streaming them, and singers can sign in with Google or a rate-limited email code.
