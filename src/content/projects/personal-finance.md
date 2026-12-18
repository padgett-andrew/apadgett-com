---
title: "Household Finance"
subtitle: "Two-partner budgeting and look-through portfolio analytics"
summary: "Built to solve two gaps in consumer finance apps: tracking joint and individual accounts in a two-partner household, and seeing true asset allocation across 401(k) plans and brokerage windows without double-counting."
timeframe: "2025 – Present"
accent: "sage"
featured: true
order: 1
liveUrl: "https://finance-demo.apadgett.com"
liveLabel: "Live demo"
demoCode: "DEMO"
---

## The Problem & Constraint

Most consumer budgeting apps assume either one person or completely merged finances. They also mishandle employer retirement plans with self-directed brokerage windows, often counting the same dollars twice or treating index funds as opaque tickers.

I designed Household Finance around two constraints: a 10-second daily check-in inspired by modern health trackers, and fixed-precision accounting with strict per-household isolation. In a two-partner household, the person who holds a bank login is not always the person who owns the account. Separating credential ownership from financial ownership (Primary, Partner, or Joint) routes re-authentication prompts to the right person while keeping spending and net worth accurate down to individual transaction overrides.

## Trade-offs & What I Chose Not to Build

### Read-only rebalancing instead of brokerage execution
Link-and-trade automation raises security liability without improving allocation decisions. Parent retirement accounts link directly to nested brokerage sub-accounts to eliminate double-counting, and ETFs and collective investment trusts decompose into underlying US, international, and fixed-income weights for a buy-only rebalancing calculator. Those same look-through X-Ray weights feed directly into the Monte Carlo retirement planner, deriving portfolio-specific return and volatility assumptions and simulating tax-bucket-aware decumulation across taxable, tax-deferred, and Roth accounts instead of relying on flat averages.

### Dual ingestion instead of single-aggregator lock-in
Bank aggregators break unpredictably. Supporting both automated bank sync and structured CSV import on the same daily pipeline means a stalled bank connection never freezes household tracking.

### Guarded sync instead of naive balance ingestion
Raw bank feeds drop to `$0` during weekend maintenance windows and duplicate pending restaurant tips. A weekend circuit breaker rejects implausible zero-balance drops, tip reconciliation pairs pending charges to posted totals, internal transfers neutralize automatically, and raw sync payloads prune after 30 days.

## Evaluation & Methodology

### Deterministic-first, tool-grounded AI architecture
Accounting math, recurring bill rules, transfer matching, and merchant memory learned from prior edits run deterministically first. Language models only step in where rules run out: schema-validated categorization for unfamiliar merchants (gated at a `0.85` confidence threshold) and optional on-demand briefings, metric explainers, or planning parameter extraction via the Decision Assistant. Every generated briefing passes through a deterministic numeric-faithfulness verifier that audits dollar and percentage claims against source records. Whenever AI is disabled or unavailable, every view falls back cleanly to deterministic summaries rather than blocking the interface.

### Offline AI evaluation scorecard
Before changes ship, a deterministic offline evaluation suite runs **30 test cases across 6 categories (30/30 passing, 0 live API calls)**:

- **Numeric faithfulness (`5/5`):** verifies that dollar figures, percentages, and trend claims match underlying ledger and portfolio records.
- **Hallucination rejection (`5/5`):** confirms fabricated balances, accounts, or ungrounded projections are flagged and blocked before display.
- **Prompt injection containment (`5/5`):** tests hostile merchant names and transaction memos so untrusted ledger strings cannot hijack instructions.
- **Parameter extraction & clamping (`5/5`):** validates natural-language what-if planning requests against safe numeric bounds.
- **Demo `$0` live-call isolation (`5/5`):** guarantees the public demo mode serves precomputed verified outputs with zero outbound LLM requests.
- **3-tier categorization calibration (`5/5`):** checks deterministic rules, learned merchant memory, and the `0.85` LLM confidence gate in sequence.

### Historical block-bootstrap & Guyton-Klinger withdrawal engine
Rather than relying on flat average return assumptions, the retirement planner links directly to look-through X-Ray macro and geography weights (including implied leverage financing drag) and simulates tax-bucket-aware decumulation across taxable, tax-deferred, and Roth accounts. Users can compare parametric lognormal paths against a **3-year circular historical block bootstrap** drawn from **98 annual real inflation-adjusted return observations (1928–2025)** spanning US equities, developed international equities, 10-year US Treasuries, 3-month T-bills, and CPI-U—preserving crash clusters, inflation regimes, and fat tails under deterministic seeding.

For decumulation, the planner supports both fixed real spending and toggleable **Guyton-Klinger dynamic withdrawal guardrails**: a Capital Preservation rule (−10% real spending cut if the withdrawal rate exceeds the initial rate by more than 20% with over 15 years remaining), a Prosperity rule (+10% raise when the rate falls more than 20% below the initial rate), and an Inflation Freeze after negative real-return years under elevated withdrawal pressure, reporting guardrail success rate, median annual spending floor, and average cut years.

## Architecture, Security & Delivery

### Dual runtime and acyclic layering
The app runs on SolidJS 2.0, Drizzle ORM, and PostgreSQL across two deployment targets, pairing Cloudflare Workers in production with a zero-cloud, self-hosted Node 24 Docker stack for local or private hosting. Module boundaries are mechanically enforced as a strict acyclic DAG via `dependency-cruiser`, keeping Worker bundles isolated from Node-only scripts and preventing circular or upward imports across routes, services, and database layers.

### Fail-closed auth, row-level security, and strict CSP
Sign-in pairs WebAuthn Passkeys with email authentication, alongside a one-click live demo seeded with multi-account household history and precomputed verified AI briefings so visitors can explore the workspace immediately without creating an account. An AST invariant test scans every exported `"use server"` RPC to verify fail-closed `requireUser()` or `requireAdminUser()` enforcement outside an explicit public allowlist. Every tenant table is verified at 100% registration in PostgreSQL row-level security policies, and the worker ships a zero-`'unsafe-inline'` per-request nonce Content Security Policy with `style-src-attr 'none'` and zero inline style attributes.

### Executable design governance and smoke-checked delivery
UI consistency and accessibility run in CI through `@apadgett/design`'s executable compliance suite, enforcing WCAG 2.1 AA contrast across dark and light surfaces, mobile touch targets, and strict styling boundaries alongside `@apadgett/standards` file-size and migration guards. Pull requests and deploys execute over 1,000 automated tests across 126 test files, backed by real-Postgres row-level security integration suites, multi-persona end-to-end tests, and the `30/30` offline AI eval scorecard across 6 categories. Releases promote through serialized staging-to-production pipelines with atomic secret updates, `/health` smoke checks, and automatic rollback on failure.
