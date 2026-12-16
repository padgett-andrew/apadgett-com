---
title: "Macros — Fitness & Nutrition Tracker"
subtitle: "A calm, self-hosted nutrition, workout, and AI coaching platform built with Go, PostgreSQL, and SolidJS"
summary: "Built around a protein floor and flexible ±10% energy band rather than obsessive calorie counting—pairing daily meal logging, EWMA body-weight trends, Strava activity sync, and multimodal Gemini label scanning."
category: "Health & Fitness"
role: "Product & Engineering"
timeframe: "2025 – Present"
accent: "terracotta"
featured: false
order: 4
stack:
  - "Go + Huma v2"
  - "PostgreSQL 17 + sqlc"
  - "SolidJS 2.0"
  - "Tailwind CSS"
  - "Cloudflare Workers"
  - "Gemini AI"
highlights:
  - "Frames daily nutrition around a protein floor, ±10% energy band, and EWMA-smoothed weight and resting heart-rate trends."
  - "Contract-first Go backend (Chi + Huma v2) generates an OpenAPI 3.1 spec and TypeScript client checked for drift in CI."
  - "Hardened auth with Argon2id, WebAuthn Passkeys, and HttpOnly rotating refresh cookies with token-family reuse detection."
  - "Multimodal Gemini integration handles nutrition-label OCR and SSE streaming coaching with native recipe-suggestion tool calls."
liveUrl: "https://macros.apadgett.com"
liveLabel: "Try live demo"
repoUrl: "https://github.com/padgett-andrew/macros"
privacyNote: "Screenshots show the app's seeded 21-day Interactive Demo account and automatically follow your dark or light theme."
---

## Why I Built It

Most nutrition trackers treat daily eating like a pass/fail spreadsheet: cross an arbitrary calorie number by 20 kcal and the bar turns red. I wanted a personal tool that encouraged steady habits—hitting a daily **protein floor**, staying inside a **±10% flexible energy band**, and watching **EWMA-smoothed body weight** and training load rather than noisy day-to-day scale swings.

## Product & Architectural Decisions

### 1. Contract-First Go & PostgreSQL 17 Backend
After an earlier Python prototype grew difficult to keep aligned with the frontend, I rebuilt the API in **Go** using **Chi** and **Huma v2**. Typed Go handlers emit an **OpenAPI 3.1** specification that generates the frontend TypeScript types automatically (`openapi-typescript`), while **PostgreSQL 17** with `pgx/v5`, `sqlc`, and embedded `goose` migrations enforces relational integrity across foods, recipes, meals, workouts, and biometrics.

### 2. Modern Passkey & Rotating-Session Security
Authentication supports **WebAuthn Passkeys**, **Google OIDC**, and **Argon2id** passwords without requiring external email infrastructure. Access tokens stay short-lived in memory while opaque refresh tokens live in `HttpOnly` cookies stored only as SHA-256 hashes grouped by token family—so presenting an already-rotated token immediately revokes the entire session family.

### 3. Multimodal Gemini Vision OCR & SSE Coaching
Instead of maintaining a separate OCR pipeline and brittle regex parsers, a single Google GenAI Go SDK interface handles:
- **Nutrition-label scanning** via multimodal structured JSON schemas.
- **Natural-language meal and recipe parsing** with deterministic schema validation.
- **Streaming AI coaching** over Server-Sent Events (`text/event-stream`) with native function calling for one-click recipe saving.

### 4. Hybrid Self-Hosted Deployment & Public Demo
The **Solid 2.0 + Tailwind v4** frontend is served from **Cloudflare Workers**, talking to a ~20 MB non-root distroless Go container and PostgreSQL instance over a private Cloudflare Tunnel at `$0/month` recurring hosting cost. A seeded one-click **Interactive Demo** lets visitors explore 21 days of realistic meals, recipes, and workouts while locking destructive account actions.
