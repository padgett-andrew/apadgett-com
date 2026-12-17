---
title: "Household Finance"
subtitle: "Two-partner budgeting and look-through portfolio analytics"
summary: "Built to solve two gaps in consumer finance apps: tracking joint and individual accounts in a two-partner household, and seeing true asset allocation across 401(k) plans and brokerage windows without double-counting."
category: "Finance"
timeframe: "2025 – Present"
accent: "sage"
featured: true
order: 1
liveUrl: "https://finance-demo.apadgett.com"
liveLabel: "Live demo"
demoCode: "DEMO"
demoNote: "Sample household, resets daily"
privacyNote: "Screenshots show sample household data."
---

## Why I Built It

Most consumer budgeting apps assume either one person or fully merged finances. They also stumble on employer retirement plans with self-directed brokerage windows, often counting the same dollars twice or treating index funds as opaque tickers.

I built this app around two priorities: a 10-second daily check-in inspired by modern health trackers, and fixed-precision accounting with strict per-household isolation.

## Key Decisions

### Separate login and financial ownership
In a two-partner household, the person who holds a bank login is not always the person who owns the account. The data model tracks credential ownership separately from financial ownership (Primary, Partner, or Joint), so re-authentication prompts reach the right person while spending and net worth stay accurate down to individual transaction overrides.

### Guarded daily sync
Accounts update through bank sync or CSV import on a step-by-step daily pipeline. A weekend circuit breaker blocks false `$0` balance drops during bank maintenance windows, tip reconciliation matches pending restaurant charges to posted totals, and internal transfers cancel out so spending stays honest. Raw sync payloads prune automatically after 30 days.

### Look-through portfolio X-Ray
Parent retirement accounts link directly to nested brokerage sub-accounts to eliminate double-counting. ETFs and collective investment trusts decompose into underlying US, international, and fixed-income weights, feeding a buy-only rebalancing calculator and Monte Carlo retirement planner.

### Deterministic-first categorization
Incoming transactions check explicit rules for recurring bills and transfers first, then merchant memory learned from prior edits. Only unfamiliar merchants fall back to validated AI categorization.

## Security
Sign-in supports Passkeys alongside email authentication, with row-level household isolation enforced across every account and transaction.
