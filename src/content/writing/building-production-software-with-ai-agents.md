---
title: "How I Govern AI Coding Agents Across Ten Repositories"
summary: "Generating code with AI agents is easy; keeping ten repositories from drifting into architectural sprawl is the hard part. What building a unified standards, architecture, design, and deployment control plane taught me about mechanical guardrails and product restraint."
publishedAt: 2026-12-18
updatedAt: 2026-12-18
tags:
  - "AI"
  - "Software Engineering"
  - "DevOps"
  - "Product Strategy"
draft: false
---

Over the past year, I built and operated ten repositories solo across TypeScript, SolidJS, Astro, Go, Python, PostgreSQL, Docker, and Cloudflare Workers using AI coding agents. That portfolio spans five applications and analytical tools, two shared platform packages, a static personal site, and two private operational repositories. The throughput jump is unmistakable. One product manager can now ship a multi-account household finance app, a nonprofit choir portal, a multi-model weather dashboard, a nutrition tracker, and a Bayesian modeling pipeline in months rather than years.

Speed only exposes the deeper institutional problem sooner. Left without structural constraints, coding agents respond rationally to short-horizon prompt incentives. They optimize for closing the immediate request in the fewest round trips, appending logic to whichever file is already open, inventing ad-hoc tokens, and blurring layer boundaries. Industry telemetry points in the same direction. [DORA's 2025 State of AI-assisted Software Development report](https://dora.dev/dora-report-2025/) concluded that AI acts primarily as an amplifier of existing engineering discipline, while [GitClear's analysis of 211 million lines of code](https://www.gitclear.com/ai_assistant_code_quality_2025_research) found copy-pasted blocks overtaking refactored code for the first time.

Shipping durable software with AI agents depends far more on the institutional rules wired around a repository than on clever prompt phrasing. Over the past several months, I consolidated those rules across all ten repositories into a single control plane covering code structure, executable design compliance, automated deployment, and runtime AI boundaries.

## Short Contracts and the Two-Act File-Size Experiment

Early on, I wrote long instruction files to codify every convention in prose. Agents routinely skipped paragraphs buried halfway down the manual or followed stale rules contradicted by a newer refactor. Short contracts hold up far better. Every repository opens with a terse `AGENTS.md` covering layer boundaries, security invariants, and the exact verification command required before merge, paired with an `ARCHITECTURE.md` map and concise decision records. Recurring procedures, such as adding a PostgreSQL table with Row-Level Security or wiring an API endpoint, live in narrow skills loaded on demand.

Written norms still erode unless continuous integration prices every shortcut. Across my nine size-gated codebases, CI enforces a 400-line soft warning and a 500-line hard ceiling on hand-written source files (the shared standards repository enforces a tighter 350-line target and 400-line cap, while my tenth private deployment-ops repository keeps every script at or below 203 lines). Whenever a feature would push a module past the ceiling, the build fails until the agent extracts pure helpers, schemas, or sub-components into focused files.

A two-act natural experiment inside my own workspace settled any doubt about whether those gates work. When I first built an internal home portal without a size ceiling, the exact same coding agents stretched its client script to **980 lines** and its stylesheet to **880 lines**. Once I brought that portal under [`@apadgett/standards`](https://github.com/padgett-andrew/workflows) v2 and [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design) v1.5, the failing gate forced a clean split into five JavaScript modules (peaking at **290 lines**) and four stylesheets (peaking at **280 lines**), dropping the largest of its **19** governed files to **299 lines**.

Across all nine size-gated codebases today, **0 of 985** charted governed files exceed 500 lines, and seven of those nine codebases sit under even the 400-line soft target. Transparency matters with legacy debt too. Across all **994** files scanned by CI, there are zero ceiling failures because `standards.json` handles legacy exceptions through time-boxed expiring allowlists rather than silent opt-outs. Exactly one file carries an expiring allowance right now, a legacy Google Sheet provisioning CLI in [Kantorei](/projects/kantorei) (`scripts/init-sheets.mjs`, expiring June 2027), while every file inside Kantorei's `src/` stays at or below 474 lines.

<aside class="editorial-stat-strip" aria-label="Empirical file-size governance contrast across ten repositories">
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">CI-Enforced Suite</p>
    <p class="editorial-stat-value editorial-stat-value-accent">0 / 985</p>
    <p class="editorial-stat-note">Charted governed files exceeding 500 lines across nine size-gated codebases (zero CI failures across 994 scanned files).</p>
  </div>
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">Before vs. After Gate</p>
    <p class="editorial-stat-value editorial-stat-value-warn">980 → 299</p>
    <p class="editorial-stat-note">Peak file lines in my home portal before adding a size gate (980 JS, 880 CSS) versus after modularization.</p>
  </div>
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">Control Plane</p>
    <p class="editorial-stat-value">10 repos</p>
    <p class="editorial-stat-note">TypeScript, SolidJS, Astro, Go, Python, and ops repositories governed under one automated rule set.</p>
  </div>
</aside>

<figure class="editorial-chart bleed-mobile" data-essay-chart="agent-governance-ceiling">
  <div class="editorial-chart-head">
    <p class="editorial-chart-title">Mechanical CI Ceilings Hold Where Prose Guidelines Drift</p>
    <p class="editorial-chart-sub">Largest governed source file across nine CI-gated codebases versus the home portal's historical before-gate baseline, or switch to governed file scale.</p>
  </div>
  <div class="editorial-chart-controls" role="group" aria-label="Repository governance chart view">
    <button type="button" class="editorial-tab" data-chart-mode="ceiling" aria-pressed="true">Largest Source File</button>
    <button type="button" class="editorial-tab" data-chart-mode="scale" aria-pressed="false">Governed Scale</button>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" role="img" aria-label="Horizontal bar chart comparing largest governed source file line counts across nine CI-gated codebases against the home portal before its 500-line gate"></svg>
  </div>
  <figcaption class="editorial-chart-caption">Audited across 985 governed files in nine size-gated codebases (0 over 500 lines; 7 of 9 under the 400-line soft target). Kantorei charts its 192 src/ files while one expiring legacy setup CLI allowlist keeps all 994 CI-scanned files at zero failures; the tenth ops repository stays at or below 203 lines.</figcaption>
</figure>

<aside class="editorial-pullquote">
  <p>Documentation tells an agent what I prefer. A failing CI gate tells it what cannot merge.</p>
</aside>

## Mechanical Architecture Across Three Languages

Line caps stop vertical bloat, yet they won't stop an agent from slipping a SQL query into an HTTP handler, pulling Node APIs into a Cloudflare Worker bundle, or letting architecture docs rot. To catch those structural failures early, I rebuilt my shared workflows repository into a dual-use control plane pairing reusable GitHub Actions with `@apadgett/standards`, a zero-dependency package installed across the fleet.

Its `padgett-check --all` CLI runs four guards locally and in CI. It enforces file ceilings and expiring allowlists, blocks tracked secrets while checking Node and Wrangler parity, verifies that backticked paths and commands in `AGENTS.md`, `ARCHITECTURE.md`, and skills exist on disk, and guards Drizzle and Goose migrations against unannotated `DROP` or `TRUNCATE` statements. Shared presets for Biome `2.6.11`, strict TypeScript, SolidJS 2.0 ESLint, `dependency-cruiser`, and Renovate pair with `knip` behind one `npm run verify` or `make verify` command so local runs match CI exactly.

Each language ecosystem also enforces its own architectural seams mechanically. Across TypeScript and Cloudflare Workers apps, `.dependency-cruiser.cjs` blocks circular imports and upward dependencies in [Household Finance](/projects/personal-finance), [Minneapolis Weather](https://github.com/padgett-andrew/weather), and [Kantorei](https://github.com/padgett-andrew/kantorei), while split TypeScript configs keep Node-only utilities out of edge bundles. Custom AST invariant tests cover what generic linters miss, scanning every exported `"use server"` RPC in Household Finance for fail-closed auth and 100% PostgreSQL Row-Level Security coverage, and checking every `/api/*` and `/portal/*` handler in Kantorei for explicit singer or admin authorization.

In [Macros](/projects/macros), `golangci-lint` v2 `depguard` enforces a strict three-layer Go backend (`httpapi` to `service` to `db`) so HTTP handlers never import SQL packages and domain services never import web frameworks. Reflection tests walk every Huma OpenAPI operation and Chi route to forbid `{user_id}` path parameters and confirm unauthenticated requests return `401`. CI then regenerates `openapi.json` and the SolidJS TypeScript client on every commit, failing the build if backend and frontend contracts diverge by a single field.

[Decision Lab](https://github.com/padgett-andrew/decision-lab) applies that same contract discipline in Python. `import-linter` enforces strict cross-study independence and blocks `duckdb`, `httpx`, `pyarrow`, and `urllib` from pure statistical models, backed by Python AST scans that forbid file I/O inside model code. Each exported study bundle validates against strict Pydantic v2 models emitting Draft 2020-12 JSON Schemas pinned to `schema_version` `"1.0.0"`. [This site](https://github.com/padgett-andrew/apadgett-com) vendors those schemas and verifies every bundled study with Ajv at build time, so an upstream modeling change can't silently corrupt an interactive simulator.

## Executable Design Systems and Strict Browser Boundaries

Copying CSS variables between repositories felt pragmatic on a Saturday afternoon and became quiet maintenance tax by the third month. Coding agents magnify that drift because every fresh repository invites them to invent ad-hoc spacing scales, mismatched button contrast, or stale theme scripts. Pulling shared primitives into `@apadgett/design` v1.5 moved visual governance out of prose and straight into the test runner.

Every personal app now runs `describeDesignCompliance` inside Vitest, mechanically auditing **18 `[DESIGN-*]` rules** on every pull request. Those checks verify byte-synced strict-CSP `theme-init.js` files, lockfile parity, zero raw Tailwind palettes or hex literals, WCAG 2.1 AA contrast across surfaces, borderless tonal `<Card>` defaults, 44px mobile touch targets, 16px mobile inputs, `<Skeleton>` loaders, reduced-motion spinners, and responsive SVG chart hygiene. Machine-readable exports (`@apadgett/design/tokens`, `tokens.json`, and `design-manifest.json`) keep browser charts, build-time OpenGraph cards, and theme bootstraps reading from one source of truth.

Shared governance also has to respect distinct visual brands. Kantorei belongs to a chamber choir with its own light-only navy, copper, and ivory identity, so imposing my personal palette would have been wrong. Instead, `@apadgett/design` exports a brand-agnostic `describeUiHygiene` suite that Kantorei runs as a dev dependency, inheriting WCAG contrast checks, zero inline style attributes, reduced-motion rules, and mobile ergonomics on its own colors. The same test discipline backs zero-`'unsafe-inline'` Content Security Policies on static `apadgett.com` (external assets only) and server-rendered Household Finance (per-request nonces plus `style-src-attr 'none'`).

## Boring Deployments and Mechanical Recovery

Rapid code generation raises the operational cost of brittle deploys. When an agent can refactor twenty files in ten minutes, release pipelines have to be boring, repeatable, and self-healing. Consolidating CI and deployment into SHA-pinned reusable [`workflows@v2`](https://github.com/padgett-andrew/workflows) pipelines (`cf-verify`, `cf-preview`, `cf-deploy`, `go-verify`, `docker-publish`, `python-verify`, `ops-verify`, and `health-monitor`) eliminated ad-hoc YAML across all ten repositories. On Cloudflare Workers, deploys inject secrets atomically through `--secrets-file`, run post-deploy health smoke checks, and trigger an automatic `wrangler rollback` if readiness fails, with staging serialized ahead of production on Household Finance.

Self-hosted backends carry harsher failure modes, so they get tighter isolation. For Macros, CI publishes multi-architecture container images tagged with immutable `sha-<short>` commits and signed SLSA build provenance. Releases flow through a private, zero-inbound-port self-hosted control plane polling outbound on manual dispatch or schedules, never `pull_request` triggers (enforced by an offline unit test). Before pulling an image, the deploy script records the running image digest, starts the pinned commit tag, probes `/readyz`, and rolls back to the previous digest automatically if readiness fails.

Disaster recovery deserves the same mechanical skepticism as application code. File-level backup scripts don't automatically discover new PostgreSQL containers, making silent backup gaps dangerously easy to introduce when spinning up a service. My private infrastructure repository runs a zero-dependency parity check in CI that parses every Compose stack for Postgres images and fails the build if any database lacks matching dump and restore coverage. Across the portfolio, daily endpoint health probes and a weekly automated cross-repo drift audit (`portfolio-audit.yml`) surface version lag or failing checks before silent decay compounds.

## Deterministic Cores and Verified AI Boundaries

Governance inside the development loop still covers only half the risk. The sharper architectural question sits inside each application. Where does a probabilistic language model genuinely earn its keep, and what must remain deterministic code?

Household Finance forced me to draw that line precisely. Fixed-precision accounting math, bank-feed circuit breakers, internal transfer neutralization, look-through portfolio X-Ray exposure, and retirement projections execute in deterministic TypeScript and PostgreSQL with row-level security, backed by over 1,000 automated tests across 126 test files plus real-Postgres integration suites. When a user models retirement, the planner blends look-through asset weights across a 3-year circular historical block bootstrap spanning 98 years of real returns (1928–2025) alongside toggleable Guyton-Klinger withdrawal guardrails—never an LLM guessing market outcomes.

Language models enter only where deterministic rules run out, classifying unfamiliar merchants above a 0.85 confidence gate or drafting optional briefings. Even inside that perimeter, raw output never reaches the screen unchecked. Every briefing passes a deterministic numeric-faithfulness verifier checking figures against source records, backed by 30 offline CI evaluation cases (30 of 30 passing across faithfulness, hallucination rejection, prompt injection containment, parameter clamping, `$0` demo isolation, and categorization calibration, drawing on [Anthropic's guide to agent evaluations](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)). When AI is disabled or unconfigured, deterministic summaries take over cleanly.

## Restraint Is the Real Product Judgment

The quietest failure mode of AI-assisted engineering is assuming that because an LLM helped build a product, an LLM belongs inside it. Bolting a chatbot or generative summary onto every screen introduces recurring token costs, latency jitter, and probabilistic failure modes that many users neither asked for nor want.

Two of my five showcased applications (Kantorei and [Decision Lab](/projects/decision-lab), along with this static site) use zero runtime AI by deliberate design. For Kantorei, a volunteer-run 501(c)(3) chamber choir, coding agents accelerated [the weekend rebuild](/writing/rebuilding-kantorei), yet the production Cloudflare Worker stays deterministic and database-free, reading from the choir's Google Sheet and Shared Drive so future directors inherit zero model keys or token budgets. Decision Lab fits hierarchical Bayesian kicking models and calibrated screening presets offline, publishing posterior intervals instead of asking an LLM to opine on football or medicine.

Where an LLM does earn a place inside an app, it stays optional, on-demand, and subordinate to a deterministic server core. [Minneapolis Weather](/projects/weather) joins Household Finance and Macros in that bounded tier. Its core dashboard unpacks 122-member numerical weather prediction ensembles, multi-model overlays, radar, and official National Weather Service forecaster discussions without touching a model.

An optional forecast briefing and Q&A layer runs only on user request. The server validates inputs, assembles the live weather snapshot strictly server-side from cached upstream feeds, caches briefings for fifteen minutes, rate-limits questions, and degrades cleanly if no model key is present. That posture mirrors [Anthropic's engineering guidance on agents](https://www.anthropic.com/research/building-effective-agents), which recommends starting with the simplest reliable architecture and reserving language models for open-ended tasks where deterministic code genuinely falls short.

<aside class="editorial-pullquote">
  <p>Knowing where to leave AI out of production is just as important as knowing how to govern it during development.</p>
</aside>

AI coding agents collapse the marginal cost of writing code, which shifts real scarcity onto architecture, verification, operational recovery, and product restraint. Short contracts, hard CI ceilings, typed cross-repo boundaries, executable design compliance, reversible deploys, and the discipline to keep deterministic software deterministic are what turn fast generation into systems that still hold together months later.
