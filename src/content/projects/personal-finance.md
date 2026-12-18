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

## Where AI Fits vs. Deterministic Code

Accounting math, recurring bill rules, transfer matching, and merchant memory learned from prior edits run deterministically first. AI only steps in where rules run out: schema-validated categorization for unfamiliar merchants and optional on-demand financial briefings or metric explainers. Every AI briefing passes through a deterministic numeric-faithfulness verifier that checks dollar and percentage claims against source figures, backed by an offline evaluation suite that tests grounding and edge cases before changes ship. Whenever AI is disabled or unavailable, every view falls back cleanly to deterministic summaries rather than blocking the interface.

## Validation & Security

Sign-in pairs WebAuthn Passkeys with email authentication, alongside a one-click live demo seeded with multi-account household history and precomputed verified AI briefings so visitors can explore the workspace immediately without creating an account. Every query is scoped by household with PostgreSQL row-level security policies enabled across tables. Automated test suites verify accounting precision, numeric faithfulness, household isolation invariants, dark/light WCAG contrast compliance, and Cloudflare Workers compatibility before deployment.
