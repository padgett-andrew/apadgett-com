---
title: "Kantorei"
subtitle: "Public concert site and singer portal for a 501(c)(3) chamber choir"
summary: "A public concert website and tablet-friendly singer portal powered by the choir's existing Google Sheet and Shared Drive at $0 recurring hosting cost, paired with a fail-closed public portal demo."
accent: "indigo"
featured: false
order: 5
proofSignal: "Live nonprofit & demo portal"
liveUrl: "https://kantoreimn.org"
liveLabel: "Live site"
portalDemoUrl: "https://demo.kantorei.apadgett.com/portal"
portalDemoLabel: "Try portal demo"
repoUrl: "https://github.com/padgett-andrew/kantorei"
---

## Why I Built It

Volunteer-run arts organizations rarely have engineering staff or budget for per-seat portal software. Kantorei needed a modern public site for concertgoers alongside an authenticated portal where singers open rehearsal tracks, PDF scores, seating charts, and call sheets on a phone or iPad.

The primary product constraint was volunteer handoff, so any future artistic director, board member, or music librarian can run the site day to day without touching code, GitHub, or database dashboards. If someone edits a concert row in Google Sheets or drops a PDF into Drive, the site and portal update on their own.

## Key Decisions

### Google Workspace instead of a traditional database
A Postgres database and custom admin dashboard would add hosting bills, migration upkeep, and an unfamiliar back office for volunteers. Backing the site with a structured Google Sheet and Shared Drive keeps rosters, concert listings, leadership bios, schedules, and repertoire inside tools the board already uses.

### Embedded ticketing and fundraising instead of custom payment math
All concert ticketing and season passes run through Ticket Tailor widgets, and standalone donations run through Little Green Light forms. Skipping custom checkout logic avoids handling payment cards directly and lets volunteers manage pricing and donor records natively.

### A unified concert-program visual identity
Rather than forcing a chamber choir into my personal dark-slate aesthetic, I built a light Navy, Copper, and Ivory visual identity centered on formal concert photography and engraved editorial typography across both the public site and the Singer Portal, backed by automated checks for contrast, reduced motion, and tablet touch targets.

### Fail-closed zero-PII portal demo
Most of the product depth lives behind choir authentication, where real singer names and contact details must stay strictly private. To let prospective collaborators inspect the Singer Portal safely, I deployed a separate public demo worker backed exclusively by fictional sample data, synthetic audio and score files, and a three-role persona switcher (Artistic Director, Section Leader, and Soprano 1). The demo worker fails closed at startup if any live Google Workspace or email secret is present in its environment.

## Architecture & Security

I used AI coding agents to move from problem framing to a working prototype quickly enough to show busy board members real software instead of running drawn-out requirements meetings (more on that workflow in [Rebuilding Kantorei](/writing/rebuilding-kantorei)). In production, keeping language models out of the portal was deliberate so volunteer-run nonprofit software needs no extra API keys, token budgets, or unpredictable behavior during Tuesday rehearsals.

The open-source Astro and React site runs deterministically on Cloudflare Workers with zero runtime coupling to my personal packages. Strict row-level validation keeps blank spacer rows or volunteer sheet typos from breaking a page, edge caching with stale-on-error fallback keeps scores reachable if Google APIs hiccup, and every portal and API route verifies the singer's session against the live roster with per-singer revocable calendar tokens so removing someone from the sheet revokes access immediately.
