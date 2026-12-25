---
title: "Macros"
subtitle: "Habit-focused nutrition, workout, and body-trend tracking"
summary: "Tracks a daily protein floor, a flexible ±10% calorie band, smoothed 21-day body trends, Strava workouts, and nutrition-label scanning—with a zero-login edge demo that opens straight onto Today in under 200ms."
accent: "terracotta"
featured: true
order: 4
proofSignal: "Instant edge demo"
liveUrl: "https://macros.apadgett.com/?demo=1"
liveLabel: "Try live"
---

## Why I Built It

Most nutrition trackers turn daily eating into a pass-fail spreadsheet, where missing a rigid calorie line by 20 kcal turns the bar red. I wanted a calmer tool built around steady habits rather than noisy day-to-day scale swings.

## Key Decisions

### Protein floor, flexible calorie band, and fast logging
Daily tracking centers on clearing a protein floor and landing inside a ±10% calorie band. The quick-log sheet keeps everyday entry under five seconds, pairing reusable kitchen items, direct macro entry, barcode lookup, and workout logging with a review-before-commit flow for estimated meals so nothing lands in the log unchecked.

### Zero-backend edge demo with interactive AI walkthroughs
Portfolio demos shouldn't depend on a login wall or a residential tunnel. Opening the live demo boots directly onto the Today view in under 200 milliseconds from Cloudflare Workers static assets, backed by a client-side local-timezone seed and session storage. Visitors can log meals and hydration, test sample nutrition-label scans that populate editable food items, and watch simulated coaching recipes save straight into the kitchen without hitting rate limits or colliding with other visitors. On personal accounts, live camera scanning and on-demand coaching run against recent nutrition and training history.

### Smoothed body and training trends
Daily scale noise smooths into a 21-day trend beside resting heart rate, Strava workouts, and a seven-day movement strip, making real multi-week progress obvious without reacting to normal water-weight swings.

## Architecture & Delivery

Macros pairs a layered Go and PostgreSQL API with a SolidJS frontend hosted on Cloudflare Workers. Strict module boundaries keep HTTP handlers separated from database queries, every authenticated route derives user identity solely from the session (with discoverable passkey support), and automated checks keep backend API contracts and generated frontend types locked in sync.

Backend releases build immutable multi-architecture container images published to GitHub Container Registry and deploy through a private zero-port runner using health-checked, rollback-ready scripts (detailed in [Zero-Port Self-Hosting & Mechanical Disaster Recovery](/writing/zero-port-self-hosting-and-mechanical-dr)).
