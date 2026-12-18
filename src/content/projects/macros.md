---
title: "Macros"
subtitle: "Habit-focused nutrition, workout, and body-trend tracking"
summary: "Tracks a daily protein floor, a flexible ±10% calorie band, smoothed body-weight trends, Strava workouts, and photo-scanned nutrition labels without obsessive calorie counting."
timeframe: "2025 – Present"
accent: "terracotta"
featured: false
order: 4
liveUrl: "https://macros.apadgett.com"
liveLabel: "Live demo"
---

## Why I Built It

Most nutrition trackers turn daily eating into a pass-fail spreadsheet: miss a rigid calorie line by 20 kcal and the bar turns red. I wanted a calmer tool built around steady habits rather than noisy day-to-day scale swings.

## Key Decisions

### Protein floor and flexible energy band
Daily logging targets two forgiving guardrails: clearing a protein floor and landing inside a ±10% calorie band. Quick satiety tags and reusable personal recipes keep everyday logging to a few seconds.

### Photo label scanning and AI coaching
Snapping a package label extracts serving sizes and macros straight into the kitchen library. An on-demand AI coach reads recent nutrition and training patterns to answer questions and save recipe suggestions in one tap.

### Smoothed body and training trends
Daily scale noise smooths into a 21-day trend beside resting heart rate and Strava workouts, making real multi-week progress obvious without reacting to normal water-weight swings.

### One-click interactive demo
Visitors can explore three weeks of realistic meals, recipes, biometrics, and workouts without creating an account.

## Architecture & Delivery

### Three-layer Go API and typed contract lockstep
The backend is a Go 1.26 and PostgreSQL API separated into three strict layers (`httpapi`, `service`, and `db`) and paired with a SolidJS 2.0 frontend on Cloudflare Workers Static Assets. Rather than relying on convention, `golangci-lint` `depguard` rules keep HTTP adapters out of raw SQL queries and keep domain services free of transport dependencies. Reflection-based security tests walk every registered OpenAPI operation and router path to verify zero `{user_id}` route parameters and fail-closed authentication across protected endpoints.

API contracts stay locked in CI through zero-drift code generation. The Go Huma backend emits an OpenAPI 3.1 specification directly into generated TypeScript client types, failing builds if backend handlers and frontend types ever diverge.

### Design governance and immutable GitOps deploys
On the frontend, `@apadgett/design`'s terracotta theme runs the full automated Vitest compliance suite alongside `@apadgett/standards` file-size and Goose migration checks. Backend releases publish multi-arch immutable `sha-*` Docker images with signed SLSA build provenance, then roll out through a private, zero-inbound-port GitOps workflow that records the prior running digest, verifies `/readyz`, and automatically rolls back if health checks fail.
