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
A Postgres database and custom admin dashboard would add hosting bills, migration upkeep, and an unfamiliar back office for volunteers. Backing the site with an 8-tab Choir Google Sheet and a Google Shared Drive keeps rosters, concert listings, leadership bios, schedules, and repertoire inside tools the board already uses.

### Embedded ticketing and fundraising instead of custom payment math
All concert ticketing and season passes run through Ticket Tailor widgets, and standalone donations run through Little Green Light forms. Avoiding custom checkout logic eliminates PCI scope and lets volunteers manage pricing and donor records natively.

### Bespoke brand identity instead of my personal design system
Rather than forcing a 501(c)(3) chamber choir into my personal dark-slate design system, I built an editorial ivory-and-copper visual language suited to choral concertgoers while keeping the portal fast and legible on tablets.

### Zero AI in the production choir portal
Keeping LLMs out of the runtime portal was deliberate. Volunteer-operated nonprofit infrastructure should have zero extra API keys, token budgets, or probabilistic failure modes during Tuesday rehearsals.

## Where AI Fits vs. Deterministic Code

AI belonged in the build cycle, not the runtime. Using AI coding agents let me move from problem framing to a working prototype quickly enough to put real software in front of busy board members instead of running drawn-out requirements meetings (more on that workflow in [Rebuilding Kantorei](/writing/rebuilding-kantorei)).

In production, the Cloudflare Worker is completely deterministic: Google Workspace REST calls authenticate via Web Crypto JWTs, Zod row-level parsing prevents blank spacer rows or sheet typos from crashing the site, and edge caching with stale-on-error fallback keeps scores and schedules reachable if Google APIs hiccup.

## Outcomes & Operational Design

Singers sign in with 1-click Google OAuth or a stateless 6-digit email verification code checked live against the active roster, covering Gmail, iCloud, Outlook, and university addresses alike. Rehearsal audio and PDF scores stream in concert order at `$0` recurring hosting cost, paired with mobile riser roll call, self-service absence routing straight to section leaders, and a subscribable calendar feed.
