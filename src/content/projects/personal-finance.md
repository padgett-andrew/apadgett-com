---
title: "Household Finance"
subtitle: "Two-partner budgeting and look-through portfolio analytics"
summary: "Built to solve two gaps in consumer finance apps: tracking joint and individual accounts in a two-partner household, and seeing true asset allocation across 401(k) plans and brokerage windows without double-counting."
accent: "sage"
featured: true
order: 1
liveUrl: "https://finance-demo.apadgett.com"
liveLabel: "Live demo"
---

## Why I Built It

Most consumer budgeting apps assume either one person or completely merged finances. They also mishandle employer retirement plans with self-directed brokerage windows, often counting the same dollars twice or treating index funds as opaque tickers.

I designed Household Finance around a 10-second daily check-in inspired by modern health trackers, backed by fixed-precision accounting and strict per-household isolation. In a two-partner household, the person who holds a bank login is not always the person who owns the account. Separating credential ownership from financial ownership (Primary, Partner, or Joint) routes re-authentication prompts to the right person while keeping spending and net worth accurate down to individual transaction overrides.

## Key Decisions

### Read-only rebalancing instead of brokerage execution
Link-and-trade automation raises security liability without improving allocation decisions. Parent retirement accounts link directly to nested brokerage sub-accounts to eliminate double-counting, and ETFs and collective investment trusts decompose into underlying US, international, and fixed-income weights for a buy-only rebalancing calculator. Those same look-through weights feed straight into the retirement planner.

### Dual ingestion instead of single-aggregator lock-in
Bank aggregators break unpredictably. Supporting both automated bank sync and structured CSV import on the same daily pipeline means a stalled bank connection never freezes household tracking.

### Guarded sync instead of naive balance ingestion
Raw bank feeds drop to $0 during weekend maintenance windows and duplicate pending restaurant tips. A weekend circuit breaker rejects implausible zero-balance drops, tip reconciliation pairs pending charges to posted totals, internal transfers neutralize automatically, and raw sync payloads prune after 30 days.

## Evaluation & Methodology

### Deterministic-first, tool-grounded AI
Accounting math, recurring bill rules, transfer matching, and merchant memory learned from prior edits run deterministically first. Language models only step in where rules run out, handling confidence-gated categorization for unfamiliar merchants, optional briefings, metric explainers, and natural-language what-if planning. Each AI path is tested offline for numeric accuracy and prompt-injection defense, and generated briefings verify dollar figures and percentages against source records before display. When AI is off or unavailable, every view falls back cleanly to deterministic summaries.

### Historical block-bootstrap & Guyton-Klinger withdrawals
Rather than assuming flat average returns, the retirement planner pulls look-through portfolio weights across US equities, international equities, and bonds, simulating tax-bucket-aware decumulation across taxable, tax-deferred, and Roth accounts. Users can compare parametric projections against historical real-return blocks from 1928–2025, preserving crash clusters, inflation regimes, and fat tails.

For decumulation, the planner supports fixed real spending or toggleable Guyton-Klinger dynamic withdrawal guardrails. When enabled, those rules trim spending temporarily if withdrawal rates spike during downturns, raise it when portfolios outperform, and pause inflation adjustments after down years.

## Architecture & Security

Built with SolidJS, Drizzle ORM, and PostgreSQL, the app runs on Cloudflare Workers in production with a self-hosted Docker option for private hosting. Sign-in pairs Passkeys with email authentication, alongside a one-click hosted live demo preloaded with multi-account household history.

Application-layer household scoping isolates every query and write by household, paired with PostgreSQL row-level security policy definitions and automated checks that verify every protected endpoint requires authentication before each release.
