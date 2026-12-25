---
title: "Household Finance"
subtitle: "Two-partner budgeting, look-through portfolio analytics, and WebAssembly retirement planning"
summary: "Built to solve two gaps in consumer finance apps: tracking joint and individual accounts in a two-partner household, and running look-through allocation and retirement tax strategy across 401(k) plans and brokerage windows."
accent: "sage"
featured: true
order: 1
proofSignal: "Instant sandbox"
liveUrl: "https://finance-demo.apadgett.com/"
liveLabel: "Try live"
---

## Why I Built It

Most consumer budgeting apps assume either one person or completely merged finances. They also mishandle employer retirement plans with self-directed brokerage windows, often counting the same dollars twice or treating index funds as opaque tickers.

I designed Household Finance around a 10-second daily check-in inspired by modern health trackers, backed by fixed-precision accounting and strict per-household isolation. In a two-partner household, the person who holds a bank login is not always the person who owns the account. Separating credential ownership from financial ownership (Primary, Partner, or Joint) routes re-authentication prompts to the right person while keeping spending and net worth accurate down to individual transaction overrides.

## Key Decisions

### Read-only rebalancing instead of brokerage execution
Link-and-trade automation raises security liability without improving allocation decisions. Parent retirement accounts link directly to nested brokerage sub-accounts to eliminate double-counting, and ETFs and collective investment trusts decompose into underlying US, international, and fixed-income weights for a buy-only rebalancing calculator. Those same look-through weights feed straight into the retirement planner.

### Copy-on-write multi-persona sandbox instead of a static tour
Financial tools are hard to evaluate from screenshots alone, yet cloning dozens of relational tables on every anonymous page load collapses under traffic spikes. The live demo serves three complete household personas—a young two-partner family, a pre-retiree couple near Medicare and Social Security decisions, and a solo optimizer—directly from read-only templates, cloning an isolated sandbox lazily only when a visitor makes an edit.

### Dual ingestion and guarded bank sync
Bank aggregators break unpredictably, and raw feeds drop to $0 during weekend maintenance windows or duplicate pending restaurant tips. Supporting automated bank sync alongside structured CSV imports on the same daily pipeline means a stalled bank connection never freezes tracking. A weekend circuit breaker rejects implausible zero-balance drops, tip reconciliation pairs pending charges to posted totals, internal transfers neutralize automatically, and raw sync payloads prune after 30 days.

## Evaluation & Quantitative Modeling

### Deterministic-first, tool-grounded AI
Accounting math, recurring bill rules, transfer matching, and merchant memory learned from prior edits run deterministically first. Language models step in only where rules run out, handling confidence-gated categorization for unfamiliar merchants, optional briefings, and natural-language what-if checks. Each AI path is tested offline for numeric accuracy and prompt-injection defense, and generated briefings verify dollar figures and percentages against source records before display. When AI is off or unavailable, every view falls back cleanly to deterministic summaries.

### Local WebAssembly retirement studio
Rather than assuming flat average returns or blocking the browser thread, the retirement studio runs the shared Rust and WebAssembly engine from [Decision Lab](/projects/decision-lab) inside a dedicated Web Worker. It pulls live look-through portfolio weights across US equities, international equities, and bonds, then models tax-bucket decumulation across taxable, tax-deferred, and Roth accounts using progressive 50-state tax schedules, Medicare IRMAA thresholds, couples Social Security claiming grids, and 1928–2025 historical block-bootstrap returns.

For decumulation, the planner compares fixed real spending against toggleable Guyton-Klinger dynamic withdrawal guardrails that trim spending temporarily if withdrawal rates spike during downturns, raise it when portfolios outperform, and pause inflation adjustments after down years.

## Architecture & Security

Built with SolidJS, Drizzle ORM, and PostgreSQL, the app runs natively on Cloudflare Workers. Sign-in pairs Passkeys with email authentication, alongside the zero-login multi-persona sandbox.

All 110 tenant server endpoints route through household-scoped PostgreSQL transactions that stamp session context for every read and write, verified mechanically before release alongside auth-coverage tests and PostgreSQL row-level security policies prepared for a non-owner enforced cutover.
