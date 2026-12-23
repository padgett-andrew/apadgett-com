---
title: "How I Govern AI Coding Agents Across Ten Repositories"
summary: "Generating code with AI agents is easy; keeping ten repositories from drifting into architectural sprawl is the hard part. What building and evolving shared mechanical guardrails taught me about complexity, live verification, and knowing where to leave AI out."
publishedAt: 2026-12-18
updatedAt: 2026-12-23
tags:
  - "AI"
  - "Software Engineering"
  - "DevOps"
  - "Product Strategy"
draft: false
---

Over the past year, I built and operated ten repositories solo across TypeScript, Go, Python, and Rust using AI coding agents, spanning five applications, shared platform packages, this personal site, and home-server operations. The throughput jump is unmistakable. One product manager can now ship a multi-account household finance app, a nonprofit choir portal, a multi-model weather dashboard, a nutrition tracker, and a quantitative modeling suite with a shared WebAssembly retirement engine in months rather than years.

Speed only exposes the deeper institutional problem sooner. Left without structural constraints, coding agents respond rationally to short-horizon prompt incentives. They optimize for closing the immediate request in the fewest round trips, appending logic to whichever file is already open, inventing ad-hoc tokens, and blurring layer boundaries. Industry telemetry points in the same direction. [DORA's 2025 State of AI-assisted Software Development report](https://dora.dev/dora-report-2025/) concluded that AI acts primarily as an amplifier of existing engineering discipline, while [GitClear's analysis of 211 million lines of code](https://www.gitclear.com/ai_assistant_code_quality_2025_research) found copy-pasted blocks overtaking refactored code for the first time.

Shipping durable software with AI agents depends far more on the institutional rules wired around a repository than on clever prompt phrasing. Across all ten repositories, I consolidated those rules into automated checks covering code structure, design and copy consistency, live browser verification, safe deployment, and where AI belongs in production, then tightened those guardrails whenever watching agents in practice exposed a blind spot.

## Short Contracts and Outgrowing Blind Line Caps

Early on, I wrote long instruction files to codify every convention in prose. Agents routinely skipped paragraphs buried halfway down the manual or followed stale rules contradicted by a newer refactor. Short contracts hold up far better. Every repository opens with a terse `AGENTS.md` covering layer boundaries, security invariants, copy-restraint standards, and the exact verification command required before merge, paired with an `ARCHITECTURE.md` map and concise decision records. Recurring procedures, such as adding a PostgreSQL table with row-level security or wiring an API endpoint, live in narrow skills loaded on demand.

Written norms still erode unless continuous integration prices every shortcut. A two-act natural experiment inside my own workspace settled any doubt about whether mechanical gates work. When I first built an internal home portal without size checks, the exact same coding agents stretched its client script to **838 logical lines** (980 raw lines) and its stylesheet to **747 logical lines** (880 raw). Once I brought that portal under [`@apadgett/standards`](https://github.com/padgett-andrew/workflows) and [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design), the failing gate forced a clean split into focused JavaScript and CSS modules, dropping its largest file to **283 logical lines**.

Yet blunt raw line caps eventually run into Goodhart's law. As a codebase scales past a few hundred files (Household Finance alone now spans 502 governed source files, with 50 sitting past 400 logical lines), a rigid 500-line raw cutoff starts distorting agent behavior in the opposite direction. Agents shave thirty lines by carving cohesive modules into grab-bag helper files, strip helpful comments or validation to duck the counter, or trip over flat JSX templates and Rust source files that house inline unit tests right beside production code.

Watching those workarounds pushed me to replace blind line caps with guards aimed at append-only rot and branching complexity. My shared standards CLI now counts **logical lines**, skipping blank lines, comments, Python docstrings, and Rust inline test modules, and widens the default band to **400 and 750 logical lines** (600 and 1,000 for Rust). Once an existing file crosses 400 lines, pull-request checks compare it against the base branch and fail on any net addition over **100 logical lines**. Small files grow freely and surgical fixes stay unblocked; bolting a big new feature onto an already-large file breaks the build until the agent creates a cohesive module.

Exceptions now separate overdue technical debt from deliberate structure. Legacy scripts awaiting decomposition, like Kantorei's standalone spreadsheet-seeding utility, require a time-boxed expiring ratchet that warns once overdue. Legitimately large declarative files such as schemas or catalogs can claim a permanent allowlist entry, provided they include a written reason and a ceiling. Across TypeScript, Go, Python, and Rust, shared linter presets keep cognitive complexity, cyclomatic complexity, and nesting depth strict while relaxing blunt function-length limits. Flat JSX components carry no function-length cap at all, and Python permits early-return guard clauses because they flatten nesting.

Across all nine size-gated codebases today, **0 of 1,179** non-allowlisted source files exceed the 750-line logical ceiling (or even the older 500-line raw cap). Seven codebases sit completely below the 400-line soft target, while the 52 files inside the 400-to-750 band now operate under the 100-line append-growth cap.

<figure class="editorial-chart bleed-mobile" data-essay-chart="agent-governance-ceiling">
  <div class="editorial-chart-head">
    <p class="editorial-chart-title">Mechanical Size Gates Hold Where Prose Guidelines Drift</p>
    <p class="editorial-chart-sub">Largest non-allowlisted source file (logical lines, excluding comments and blanks) across nine size-gated codebases versus the ungoverned home portal.</p>
  </div>
  <div class="editorial-chart-controls" role="group" aria-label="Repository governance chart view">
    <button type="button" class="editorial-tab" data-chart-mode="ceiling" aria-pressed="true">Largest Source File</button>
    <button type="button" class="editorial-tab" data-chart-mode="scale" aria-pressed="false">Codebase Size</button>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" viewBox="0 0 640 444" role="img" aria-label="Horizontal bar chart comparing largest non-allowlisted source files in logical lines across nine size-gated codebases against the home portal before adding size gates"></svg>
    <noscript><p class="editorial-chart-noscript">All nine size-gated codebases sit well below the 750-line logical ceiling (zero files over 750 lines, seven codebases below the 400-line soft target), compared with the Home Portal before adding size gates (838 logical lines of JS and 747 of CSS).</p></noscript>
  </div>
  <figcaption class="editorial-chart-caption">Nine size-gated codebases (excludes shell/YAML ops configs, one legacy Kantorei seed script, and Decision Lab's Rust crates).</figcaption>
</figure>

<aside class="editorial-pullquote">
  <p>Documentation tells an agent what I prefer. A failing CI gate tells it what cannot merge.</p>
</aside>

## Mechanical Architecture Across Four Languages

Logical-line budgets and complexity caps curb vertical bloat and tangled branching, yet they won't stop an agent from slipping a SQL query into an HTTP handler, pulling Node APIs into an edge bundle, letting docs rot, or adding an unpinned action to a pipeline. A single local verification command mirrors CI across every repository. Alongside shared formatting, strict typechecking, and dead-code rules, one lightweight CLI inside `@apadgett/standards` runs five cross-repo guards.

Four guards govern application code directly. They enforce logical-line and append-growth budgets, block tracked secrets while checking runtime parity across Node pins, Dockerfiles, and edge configs, verify that paths and commands cited in `AGENTS.md` and `ARCHITECTURE.md` still exist on disk, and parse Drizzle and Goose SQL to catch destructive migrations lacking an explicit safety marker. A fifth guard audits GitHub Actions YAML itself, requiring full commit-SHA pinning on third-party actions, explicit permissions and timeouts, zero raw shell interpolation of untrusted inputs, and no duplicate dependency bots.

Each language ecosystem also enforces its own architectural seams mechanically. In my TypeScript apps ([Household Finance](/projects/personal-finance), [Minneapolis Weather](/projects/weather), and [Kantorei](/projects/kantorei)), dependency checks block circular and upward imports, while separate compiler configs keep Node-only code out of edge bundles. Automated code-structure tests cover what generic linters miss, verifying that every server endpoint requires explicit authentication and that every household table carries PostgreSQL row-level security.

In [Macros](/projects/macros), Go lint rules enforce a strict three-layer backend so HTTP handlers never import database packages and domain services never import web frameworks. Automated route tests inspect every API endpoint to confirm user identity comes only from the authenticated session, never from URL parameters, and that unauthenticated requests are rejected. CI then regenerates the OpenAPI schema and frontend TypeScript client on every commit, failing the build if backend and frontend contracts diverge by a single field.

[Decision Lab](https://github.com/padgett-andrew/decision-lab) applies that same boundary discipline across both Python and Rust. In Python, import and static checks keep studies independent and ban database, network, and file I/O inside statistical models, exporting schema-validated bundles checked by [this site](https://github.com/padgett-andrew/apadgett-com) at build time. When I added a Rust retirement engine to Decision Lab, I carried identical isolation across the language boundary. The core crate forbids `unsafe` code, prohibits filesystem, network, and wall-clock I/O, compiles cleanly to WebAssembly, and exports one deterministic package shared by both this site's [interactive annuity study](/projects/decision-lab/spia-annuities) and Household Finance.

## Executable Design Systems, Copy Restraint, and Live Browser Gates

Copying CSS variables between repositories felt pragmatic on a Saturday afternoon and became quiet maintenance tax by the third month. Coding agents magnify that drift because every fresh repository invites them to invent ad-hoc spacing scales, mismatched button contrast, or stale theme scripts. Pulling shared primitives into `@apadgett/design` moved visual governance out of prose and straight into the test runner.

Every personal app runs a shared design-compliance test suite on every pull request. Tests mechanically enforce semantic color tokens over hardcoded hex values, accessible contrast across light and dark surfaces, 44-pixel mobile touch targets, 16-pixel mobile inputs that prevent iOS auto-zoom, reduced-motion support, and synced theme scripts. Machine-readable design tokens keep browser charts, social preview cards, and page layouts reading from one source of truth.

Shared governance also has to respect distinct visual brands. Kantorei belongs to a chamber choir with its own light-only navy, copper, and ivory identity, so imposing my personal palette would have been wrong. Instead, the design package exports a brand-agnostic UI hygiene suite that enforces contrast, zero inline styles, reduced-motion behavior, and mobile ergonomics on the choir's own colors.

Clean interfaces still fail when agents bury them under version badges, internal file names, and repeated numbers. Rather than re-explaining editorial taste in every prompt, `@apadgett/design` bundles a shared copy-restraint skill wired directly into consumer repositories, paired with an always-on End-User Value Test in `AGENTS.md`. On this site, end-to-end build tests back that posture mechanically by catching stray badge pills, decorative kickers, and plural-voice drift before anything deploys.

Static checks still miss failures that appear only in a real browser—an edge asset route dropping a strict Content Security Policy, a chart overflowing a phone screen, or a client error boundary swallowing a hydration crash. Every Cloudflare web repository now sends its pull-request preview URL straight into a shared browser-verification workflow. Before merge, it checks live HTTP security headers (Content Security Policy, strict transport security, cross-origin opener isolation, and permissions policy) and renders key routes in headless Chromium across desktop and mobile viewports for zero overflow and zero blocking accessibility violations. It also intercepts same-origin telemetry error beacons so even a gracefully caught client crash fails the pull request instead of vanishing into logs.

## Boring Deployments and Mechanical Recovery

Rapid code generation raises the operational cost of brittle deploys. When an agent can refactor twenty files in ten minutes, release pipelines have to be boring, repeatable, and self-healing. Consolidating CI and deployment into a small set of pinned [reusable workflows](https://github.com/padgett-andrew/workflows) eliminated ad-hoc pipeline YAML across all ten repositories. Dependency updates also enforce a three-day cooldown on third-party packages so supply-chain regressions have time to surface, while internal packages roll out immediately.

On Cloudflare Workers, deployments can pull runtime secrets directly from Doppler with fail-closed empty-config guards and line-by-line masking, ship atomic releases, run post-deploy health checks, and roll back automatically if readiness fails. On Household Finance, every release verifies against a staging environment through automated browser checks over real login and interactive flows before production ships, backed by scheduled synthetic probes in production.

Self-hosted backends carry harsher failure modes, so they get tighter isolation. For Macros, CI builds multi-architecture container images tagged to immutable commits. Releases flow through a private runner with no open inbound ports, triggered only by manual dispatch or schedules rather than pull requests, a rule verified by CI tests. Before updating, the deploy script records the running image digest, starts the new build, probes the readiness endpoint, and rolls back automatically if health checks fail.

Disaster recovery deserves the same mechanical skepticism as application code. File-level backup scripts don't automatically discover new PostgreSQL containers, making silent backup gaps dangerously easy to introduce when spinning up a service. My private infrastructure repository runs a CI parity check that inspects every Docker Compose stack for PostgreSQL services and fails the build if any database lacks matching dump and restore coverage. Daily endpoint health probes with failure webhook alerts and a weekly cross-repo drift audit that opens and auto-closes tracking issues catch failing checks or dependency lag before silent decay compounds.

## Deterministic Cores and Verified AI Boundaries

Governance inside the development loop still covers only half the risk. The sharper architectural question sits inside each application. Where does a probabilistic language model genuinely earn its keep, and what must remain deterministic code?

Household Finance forced me to draw that line precisely. Fixed-precision accounting, transfer deduplication, and look-through portfolio exposure execute in deterministic TypeScript and PostgreSQL, backed by over 1,500 automated tests. Retirement projections run inside the shared deterministic Rust and WebAssembly engine compiled from Decision Lab, combining a historical block bootstrap over nearly a century of real market returns (1928–2025), Guyton-Klinger withdrawal guardrails, progressive 50-state tax schedules, and joint strategy optimization without ever asking an LLM to guess market outcomes or tax brackets.

Language models enter only where deterministic rules run out, classifying unfamiliar merchants above a strict confidence threshold or drafting optional financial briefings. Even inside that perimeter, raw output never reaches the screen unchecked. Every briefing passes a deterministic verifier checking cited figures against source records, backed by an offline evaluation suite covering numeric faithfulness, hallucination rejection, and prompt-injection defense (drawing on [Anthropic's guide to agent evaluations](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)). When AI is disabled, deterministic summaries take over cleanly.

## Restraint Is the Real Product Judgment

The quietest failure mode of AI-assisted engineering is assuming that because an LLM helped build a product, an LLM belongs inside it. Bolting a chatbot or generative summary onto every screen introduces recurring token costs, latency jitter, and probabilistic failure modes that many users neither asked for nor want.

Both Kantorei and [Decision Lab](/projects/decision-lab), along with this site, use zero runtime AI by deliberate design. For Kantorei, a volunteer-run chamber choir, coding agents accelerated [the weekend rebuild](/writing/rebuilding-kantorei), yet the production site stays deterministic and database-free, reading from the choir's Google Sheet and Shared Drive so future directors inherit zero model keys or token budgets. Decision Lab fits hierarchical Bayesian kicking and medical screening models offline and compiles its annuity lifecycle model to WebAssembly, publishing posterior intervals and exact after-tax payouts instead of asking an LLM to opine on football, medicine, or retirement math.

Where an LLM does earn a place inside an app, it stays optional, on-demand, and subordinate to a deterministic server core. [Minneapolis Weather](/projects/weather) joins Household Finance and Macros in that bounded tier. Its core dashboard unpacks multi-model weather ensembles, radar, and official National Weather Service forecaster discussions without touching an LLM.

An optional forecast briefing and Q&A layer runs only on user request. The server assembles live weather context directly from upstream feeds rather than trusting client prompts, and the dashboard works cleanly without any model configured. That posture mirrors [Anthropic's engineering guidance on agents](https://www.anthropic.com/research/building-effective-agents), which recommends starting with the simplest reliable architecture and reserving language models for open-ended tasks where deterministic code genuinely falls short.

<aside class="editorial-pullquote">
  <p>Knowing where to leave AI out of production is just as important as knowing how to govern it during development.</p>
</aside>

AI coding agents collapse the marginal cost of writing code, which shifts real scarcity onto architecture, verification, operational recovery, and product restraint. Short contracts, logical-line and complexity guards, typed cross-repo boundaries, live browser verification, reversible deploys, and the discipline to keep deterministic software deterministic are what turn fast generation into systems that still hold together months later.
