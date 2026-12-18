---
title: "How I Govern AI Coding Agents Across Ten Repositories"
summary: "Generating code with AI agents is easy; keeping ten repositories from drifting into architectural sprawl is the hard part. What building shared mechanical guardrails taught me about architecture, verification, and knowing where to leave AI out."
publishedAt: 2026-12-18
updatedAt: 2026-12-18
tags:
  - "AI"
  - "Software Engineering"
  - "DevOps"
  - "Product Strategy"
draft: false
---

Over the past year, I built and operated ten repositories solo across TypeScript, Go, and Python using AI coding agents, spanning five applications, shared platform packages, this personal site, and home-server operations. The throughput jump is unmistakable. One product manager can now ship a multi-account household finance app, a nonprofit choir portal, a multi-model weather dashboard, a nutrition tracker, and a Bayesian modeling pipeline in months rather than years.

Speed only exposes the deeper institutional problem sooner. Left without structural constraints, coding agents respond rationally to short-horizon prompt incentives. They optimize for closing the immediate request in the fewest round trips, appending logic to whichever file is already open, inventing ad-hoc tokens, and blurring layer boundaries. Industry telemetry points in the same direction. [DORA's 2025 State of AI-assisted Software Development report](https://dora.dev/dora-report-2025/) concluded that AI acts primarily as an amplifier of existing engineering discipline, while [GitClear's analysis of 211 million lines of code](https://www.gitclear.com/ai_assistant_code_quality_2025_research) found copy-pasted blocks overtaking refactored code for the first time.

Shipping durable software with AI agents depends far more on the institutional rules wired around a repository than on clever prompt phrasing. Over the past several months, I consolidated those rules across all ten repositories into automated checks covering code structure, design consistency, safe deployment, and where AI belongs in production.

## Short Contracts and the Two-Act File-Size Experiment

Early on, I wrote long instruction files to codify every convention in prose. Agents routinely skipped paragraphs buried halfway down the manual or followed stale rules contradicted by a newer refactor. Short contracts hold up far better. Every repository opens with a terse `AGENTS.md` covering layer boundaries, security invariants, and the exact verification command required before merge, paired with an `ARCHITECTURE.md` map and concise decision records. Recurring procedures, such as adding a PostgreSQL table with row-level security or wiring an API endpoint, live in narrow skills loaded on demand.

Written norms still erode unless continuous integration prices every shortcut. Across my nine application and library codebases, CI enforces a 400-line soft warning and a 500-line hard ceiling on hand-written source files. Whenever a feature would push a module past the ceiling, the build fails until the agent extracts pure helpers, schemas, or sub-components into focused files.

A two-act natural experiment inside my own workspace settled any doubt about whether those gates work. When I first built an internal home portal without a size ceiling, the exact same coding agents stretched its client script to **980 lines** and its stylesheet to **880 lines**. Once I brought that portal under [`@apadgett/standards`](https://github.com/padgett-andrew/workflows) and [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design), the failing gate forced a clean split into focused JavaScript and CSS modules, dropping its largest file to **299 lines**.

Across all nine size-gated codebases today, **0 of 985** governed source files exceed 500 lines, and seven codebases sit below even the 400-line target. When legacy code needs temporary breathing room, CI requires a time-boxed expiring exception rather than a silent permanent opt-out.

<aside class="editorial-stat-strip" aria-label="Empirical file-size governance contrast across ten repositories">
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">CI-Enforced Suite</p>
    <p class="editorial-stat-value editorial-stat-value-accent">0 / 985</p>
    <p class="editorial-stat-note">Governed source files exceeding the 500-line ceiling across nine codebases.</p>
  </div>
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">Before vs. After Gate</p>
    <p class="editorial-stat-value editorial-stat-value-warn">980 → 299</p>
    <p class="editorial-stat-note">Peak file length in my home portal before adding a size gate versus after modularization.</p>
  </div>
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">Control Plane</p>
    <p class="editorial-stat-value">10 repos</p>
    <p class="editorial-stat-note">TypeScript, Go, Python, and infrastructure repositories governed under one automated rule set.</p>
  </div>
</aside>

<figure class="editorial-chart bleed-mobile" data-essay-chart="agent-governance-ceiling">
  <div class="editorial-chart-head">
    <p class="editorial-chart-title">Mechanical CI Ceilings Hold Where Prose Guidelines Drift</p>
    <p class="editorial-chart-sub">Largest source file in each size-gated codebase compared with the home portal before adding the 500-line cap.</p>
  </div>
  <div class="editorial-chart-controls" role="group" aria-label="Repository governance chart view">
    <button type="button" class="editorial-tab" data-chart-mode="ceiling" aria-pressed="true">Largest Source File</button>
    <button type="button" class="editorial-tab" data-chart-mode="scale" aria-pressed="false">Codebase Size</button>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" role="img" aria-label="Horizontal bar chart comparing largest source file line counts across nine size-gated codebases against the home portal before adding the 500-line cap"></svg>
  </div>
  <figcaption class="editorial-chart-caption">Across 985 governed source files in nine codebases, zero exceed the 500-line hard cap and seven codebases sit below the 400-line target.</figcaption>
</figure>

<aside class="editorial-pullquote">
  <p>Documentation tells an agent what I prefer. A failing CI gate tells it what cannot merge.</p>
</aside>

## Mechanical Architecture Across Three Languages

Line caps stop vertical bloat, yet they won't stop an agent from slipping a SQL query into an HTTP handler, pulling Node APIs into an edge bundle, or letting architecture docs rot. A single local verification command mirrors CI across every repository. Alongside shared formatting, strict typechecking, and dead-code rules, one lightweight CLI inside `@apadgett/standards` runs four cross-repo guards that enforce file-size ceilings, block accidental secrets, verify that file paths and commands documented in `AGENTS.md` and `ARCHITECTURE.md` still exist on disk, and catch destructive database migrations before they ship.

Each language ecosystem also enforces its own architectural seams mechanically. In my TypeScript apps ([Household Finance](/projects/personal-finance), [Minneapolis Weather](https://github.com/padgett-andrew/weather), and [Kantorei](/projects/kantorei)), dependency checks block circular and upward imports, while separate compiler configs keep Node-only code out of edge bundles. Automated code-structure tests cover what generic linters miss, verifying that every server endpoint requires explicit authentication and that every household table carries PostgreSQL row-level security.

In [Macros](/projects/macros), Go lint rules enforce a strict three-layer backend so HTTP handlers never import database packages and domain services never import web frameworks. Automated route tests inspect every API endpoint to confirm user identity comes only from the authenticated session, never from URL parameters, and that unauthenticated requests are rejected. CI then regenerates the OpenAPI schema and frontend TypeScript client on every commit, failing the build if backend and frontend contracts diverge by a single field.

[Decision Lab](https://github.com/padgett-andrew/decision-lab) applies that same boundary discipline in Python. Import and static checks keep studies independent and ban database, network, and file I/O inside statistical models. Each exported study validates against a versioned JSON Schema that [this site](https://github.com/padgett-andrew/apadgett-com) checks at build time, so an upstream modeling change can't silently corrupt an interactive simulator.

## Executable Design Systems and Strict Browser Boundaries

Copying CSS variables between repositories felt pragmatic on a Saturday afternoon and became quiet maintenance tax by the third month. Coding agents magnify that drift because every fresh repository invites them to invent ad-hoc spacing scales, mismatched button contrast, or stale theme scripts. Pulling shared primitives into `@apadgett/design` moved visual governance out of prose and straight into the test runner.

Every personal app runs a shared design-compliance test suite on every pull request. Tests mechanically enforce semantic color tokens over hardcoded hex values, accessible contrast across light and dark surfaces, 44-pixel mobile touch targets, 16-pixel mobile inputs that prevent iOS auto-zoom, reduced-motion support, and synced theme scripts. Machine-readable design tokens keep browser charts, social preview cards, and page layouts reading from one source of truth.

Shared governance also has to respect distinct visual brands. Kantorei belongs to a chamber choir with its own light-only navy, copper, and ivory identity, so imposing my personal palette would have been wrong. Instead, the design package exports a brand-agnostic UI hygiene suite that enforces contrast, zero inline styles, reduced-motion behavior, and mobile ergonomics on the choir's own colors. That same automated discipline backs strict Content Security Policies forbidding inline scripts and styles on both this static site and server-rendered Household Finance.

## Boring Deployments and Mechanical Recovery

Rapid code generation raises the operational cost of brittle deploys. When an agent can refactor twenty files in ten minutes, release pipelines have to be boring, repeatable, and self-healing. Consolidating CI and deployment into a small set of pinned [reusable workflows](https://github.com/padgett-andrew/workflows) eliminated ad-hoc pipeline YAML across all ten repositories. On Cloudflare Workers, deploys update secrets atomically, run post-deploy health checks, and roll back automatically if readiness fails, with staging always verified ahead of production on Household Finance.

Self-hosted backends carry harsher failure modes, so they get tighter isolation. For Macros, CI builds container images tagged to immutable commits with signed build provenance. Releases flow through a private runner with no open inbound ports, triggered only by manual dispatch or schedules rather than pull requests, a rule verified by CI tests. Before updating, the deploy script records the running image digest, starts the new build, probes the readiness endpoint, and rolls back automatically if health checks fail.

Disaster recovery deserves the same mechanical skepticism as application code. File-level backup scripts don't automatically discover new PostgreSQL containers, making silent backup gaps dangerously easy to introduce when spinning up a service. My private infrastructure repository runs a CI parity check that inspects every Docker Compose stack for PostgreSQL services and fails the build if any database lacks matching dump and restore coverage. Daily endpoint health probes and a weekly cross-repo drift audit catch failing checks or dependency lag before silent decay compounds.

## Deterministic Cores and Verified AI Boundaries

Governance inside the development loop still covers only half the risk. The sharper architectural question sits inside each application. Where does a probabilistic language model genuinely earn its keep, and what must remain deterministic code?

Household Finance forced me to draw that line precisely. Fixed-precision accounting, transfer deduplication, look-through portfolio exposure, and retirement projections all execute in deterministic TypeScript and PostgreSQL, backed by over 1,000 automated tests. When modeling retirement, the planner runs a historical block bootstrap over nearly a century of real market returns (1928–2025) alongside Guyton-Klinger withdrawal guardrails, never asking an LLM to guess market outcomes.

Language models enter only where deterministic rules run out, classifying unfamiliar merchants above a strict confidence threshold or drafting optional financial briefings. Even inside that perimeter, raw output never reaches the screen unchecked. Every briefing passes a deterministic verifier checking cited figures against source records, backed by an offline evaluation suite covering numeric faithfulness, hallucination rejection, and prompt-injection defense (drawing on [Anthropic's guide to agent evaluations](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)). When AI is disabled, deterministic summaries take over cleanly.

## Restraint Is the Real Product Judgment

The quietest failure mode of AI-assisted engineering is assuming that because an LLM helped build a product, an LLM belongs inside it. Bolting a chatbot or generative summary onto every screen introduces recurring token costs, latency jitter, and probabilistic failure modes that many users neither asked for nor want.

Both Kantorei and [Decision Lab](/projects/decision-lab), along with this site, use zero runtime AI by deliberate design. For Kantorei, a volunteer-run chamber choir, coding agents accelerated [the weekend rebuild](/writing/rebuilding-kantorei), yet the production site stays deterministic and database-free, reading from the choir's Google Sheet and Shared Drive so future directors inherit zero model keys or token budgets. Decision Lab fits hierarchical Bayesian kicking models and medical screening models offline, publishing posterior intervals instead of asking an LLM to opine on football or medicine.

Where an LLM does earn a place inside an app, it stays optional, on-demand, and subordinate to a deterministic server core. [Minneapolis Weather](/projects/weather) joins Household Finance and Macros in that bounded tier. Its core dashboard unpacks multi-model weather ensembles, radar, and official National Weather Service forecaster discussions without touching an LLM.

An optional forecast briefing and Q&A layer runs only on user request. The server assembles live weather context directly from upstream feeds rather than trusting client prompts, and the dashboard works cleanly without any model configured. That posture mirrors [Anthropic's engineering guidance on agents](https://www.anthropic.com/research/building-effective-agents), which recommends starting with the simplest reliable architecture and reserving language models for open-ended tasks where deterministic code genuinely falls short.

<aside class="editorial-pullquote">
  <p>Knowing where to leave AI out of production is just as important as knowing how to govern it during development.</p>
</aside>

AI coding agents collapse the marginal cost of writing code, which shifts real scarcity onto architecture, verification, operational recovery, and product restraint. Short contracts, hard CI ceilings, typed cross-repo boundaries, automated design checks, reversible deploys, and the discipline to keep deterministic software deterministic are what turn fast generation into systems that still hold together months later.
