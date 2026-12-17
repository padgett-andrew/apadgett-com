---
title: "Household Finance & Investment Platform"
subtitle: "A calm, mobile-first web app for two-partner budgeting and look-through portfolio analytics"
summary: "Built to solve two frustrations with consumer finance apps: managing shared and individual accounts in a two-partner household, and seeing true asset allocation across employer 401(k) plans and nested brokerage windows without double-counting."
category: "Personal Product"
timeframe: "2025 – Present"
accent: "sage"
featured: true
order: 1
liveUrl: "https://finance-demo.apadgett.com"
liveLabel: "Try interactive demo"
demoCode: "DEMO"
demoNote: "Seeded sample household (resets daily)"
privacyNote: "Screenshots show a seeded demo household with fictional balances and accounts."
---

## Why I Built It

Most consumer budgeting apps assume either one person or completely merged finances. They also struggle with employer retirement plans that include self-directed brokerage windows, often counting the same dollars twice or treating index funds as opaque tickers.

I designed this app around two ideas: **a calm 10-second daily check-in** inspired by modern health trackers, and **strict financial accuracy** backed by fixed-precision accounting math and per-household access controls.

## Product Decisions

### 1. Decoupled Credential and Financial Ownership
In a two-partner household, who owns a bank login is not always who owns the money. The data model tracks bank-login ownership (so re-authentication prompts go to the right person) independently from financial ownership (Primary, Partner, or Joint), with per-transaction overrides and strict household isolation across every account and transaction.

### 2. Resilient Daily Sync Pipeline
Daily account updates run as a durable, step-by-step sync workflow:
- **Flexible ingestion:** Supports both automatic bank-aggregator sync and CSV imports.
- **Data quality guards:** A weekend circuit breaker prevents false `$0` balance drops during bank maintenance windows, while pending-to-posted tip reconciliation and internal transfer neutralization keep spending totals honest.
- **Retention hygiene:** Raw sync payloads are archived and pruned automatically after 30 days.

### 3. Look-Through Portfolio X-Ray
The Wealth view links parent retirement accounts to nested brokerage sub-accounts to prevent double-counting, breaks ETFs and collective investment trusts down into underlying US, international, and fixed-income weights, and supports buy-only rebalancing and Monte Carlo planning.

### 4. Hybrid 3-Tier Categorization
Incoming transactions pass through a deterministic-first pipeline:
1. **Explicit rules** for recurring bills and internal transfers.
2. **Merchant memory** learned from prior edits.
3. **Validated AI fallback** only for unfamiliar merchants.

## Security Posture
Sign-in supports Passkeys alongside email authentication, with strict per-household data isolation enforced across every account and transaction.
