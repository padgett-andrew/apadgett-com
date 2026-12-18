---
title: "How I Govern AI Coding Agents Across Seven Production Repositories"
summary: "Generating code with AI agents is easy; preventing silent architectural sprawl across multiple stacks is the hard part. What operating seven CI-governed repositories taught me about short contracts, mechanical ceilings, deterministic boundaries, and knowing when to leave AI out."
publishedAt: 2026-12-18
tags:
  - "AI"
  - "Software Engineering"
  - "Product Strategy"
draft: false
---

Over the past year, I built and maintained a small suite of production software solo across TypeScript, SolidJS, Astro, Go, Python, PostgreSQL, and Cloudflare Workers using AI coding agents. The throughput jump is genuine. One product manager can now ship a multi-account household finance app, a nonprofit choir portal, a multi-model weather dashboard, a nutrition tracker, and a Bayesian sports modeling pipeline in months rather than years.

Speed only exposes the deeper institutional problem sooner. Left without structural guardrails, coding agents respond rationally to the incentives a prompt creates. They optimize for completing the immediate request in the fewest round trips, which pushes them to keep appending logic into whichever file is already open, invent ad-hoc color values instead of reusing shared tokens, and paper over edge cases with plausible-looking fallbacks. Broad industry telemetry mirrors that pattern. [DORA's 2025 State of AI-assisted Software Development report](https://dora.dev/dora-report-2025/) concluded that AI acts primarily as an amplifier of existing engineering discipline, while [GitClear's analysis of 211 million lines of code](https://www.gitclear.com/ai_assistant_code_quality_2025_research) found copy-pasted blocks overtaking refactored code for the first time.

Shipping durable software with AI agents turns out to have less to do with prompt phrasing and almost everything to do with the rules built around the repository.

## Short Contracts and Mechanical Ceilings

Early on, I tried writing long instruction files that tried to anticipate every coding convention in prose. Agents routinely ignored paragraphs buried halfway down a sprawling manual, or followed a stale note that contradicted a newer refactor. Short, enforceable contracts work far better. Every governed repository now opens with a terse `AGENTS.md` file covering architectural layering, runtime boundaries, security invariants, and the exact verification commands required before a change finishes. Multi-step workflows that happen repeatedly, such as adding a PostgreSQL table with Row-Level Security policies or calibrating an essay to my own voice, live in narrow procedural skills loaded only when needed.

Written norms still erode unless continuous integration prices every shortcut. Across seven CI-governed repositories, every pull request runs a mechanical file-size check targeting 400 lines with a strict 500-line hard ceiling and zero legacy exceptions. Whenever a new feature would push a module past 500 lines, the build fails until the agent extracts pure helpers, schemas, or sub-components into focused files.

The natural experiment across my own workspace made the effect unmistakable. Across all seven CI-enforced repositories, **0 of 832** non-test hand-written source files exceed the 500-line limit, even in full-stack applications spanning hundreds of modules. In the single internal home dashboard I built without that size gate, the exact same coding agents expanded the client script to **980 lines** and the stylesheet to **880 lines**.

<aside class="editorial-stat-strip" aria-label="Empirical file-size governance contrast across repositories">
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">CI-Enforced Suite</p>
    <p class="editorial-stat-value editorial-stat-value-accent">0 / 832</p>
    <p class="editorial-stat-note">Governed non-test source files exceeding the 500-line ceiling across seven repositories.</p>
  </div>
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">Ungoverned Baseline</p>
    <p class="editorial-stat-value editorial-stat-value-warn">980 lines</p>
    <p class="editorial-stat-note">Client script sprawl in the one web app built without a CI file-size gate (stylesheet reached 880).</p>
  </div>
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">Stacks Governed</p>
    <p class="editorial-stat-value">7 repos</p>
    <p class="editorial-stat-note">TypeScript, SolidJS, Astro, Go, and Python codebases held to identical mechanical ceilings.</p>
  </div>
</aside>

<figure class="editorial-chart bleed-mobile" data-essay-chart="agent-governance-ceiling">
  <div class="editorial-chart-head">
    <p class="editorial-chart-title">Mechanical CI Ceilings Hold Where Prose Guidelines Drift</p>
    <p class="editorial-chart-sub">Largest non-test hand-written source file in each CI-governed repository versus the single ungoverned web app, or switch to governed file scale.</p>
  </div>
  <div class="editorial-chart-controls" role="group" aria-label="Repository governance chart view">
    <button type="button" class="editorial-tab" data-chart-mode="ceiling" aria-pressed="true">Largest Source File</button>
    <button type="button" class="editorial-tab" data-chart-mode="scale" aria-pressed="false">Governed Scale</button>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" role="img" aria-label="Horizontal bar chart comparing largest source file line counts across seven CI-governed repositories against an ungoverned web app"></svg>
  </div>
  <figcaption class="editorial-chart-caption">Audited across hand-written non-test source files (excluding generated API clients and test suites). Every CI-enforced repository sits strictly under the 500-line ceiling.</figcaption>
</figure>

<aside class="editorial-pullquote">
  <p>Documentation tells an agent what I prefer. A failing CI gate tells it what cannot merge.</p>
</aside>

That distinction scales well beyond line counts. Automated checks catch strict Content Security Policy regressions, private network leaks, missing multi-tenant household scopes, and OpenAPI schema drift between Go backends and TypeScript clients before a human reviewer ever opens the diff.

## Shared Systems Beat Per-Repo Drift

Copying CSS variables and deployment YAML between repositories feels pragmatic on the first weekend and becomes quiet tax by the third month. Coding agents magnify copy-paste drift because each fresh repository invites them to invent slightly different spacing scales, button contrast ratios, or deprecated GitHub Actions runners.

Pulling visual primitives into [`@apadgett/design`](https://github.com/padgett-andrew/padgett-design) and consolidating build and deployment pipelines into [reusable GitHub Actions workflows](https://github.com/padgett-andrew/workflows) moved quality enforcement upstream. Every personal application now consumes the same dark-and-light semantic token system, WCAG contrast invariants, strict zero-inline-style CSP checks, and responsive SVG chart helpers. When a regression surfaces in one app, fixing the component once, tagging a versioned release, and bumping downstream lockfiles closes the gap across the entire fleet.

## Deterministic Cores and Verified AI Boundaries

Governance inside the development loop only covers half the risk. The trickier architectural question sits inside each application. Where does a probabilistic language model actually earn its keep, and what must remain deterministic code?

[Household Finance](/projects/personal-finance) forced me to draw that line sharply. Fixed-precision accounting math, bank-feed circuit breakers, internal transfer neutralization, look-through portfolio X-Ray exposure, and retirement projections all execute in deterministic TypeScript and PostgreSQL with row-level security isolation. When a user models retirement, the planner blends look-through asset weights across a 3-year circular historical block bootstrap spanning 98 years of real returns (1928–2025) alongside toggleable Guyton-Klinger withdrawal guardrails—never an LLM guessing market outcomes.

Language models enter only where deterministic rules genuinely run out, such as classifying unfamiliar merchant strings above a 0.85 confidence threshold or drafting optional on-demand briefings and metric explainers. Even inside that narrow boundary, raw model output never reaches the screen unchecked. Every generated briefing passes through a deterministic numeric-faithfulness verifier that audits dollar amounts and percentages against source records, backed by a 30-case offline evaluation suite run directly in CI with zero live API calls (30 of 30 passing across numeric faithfulness, hallucination rejection, prompt injection containment, parameter clamping, `$0` demo isolation, and 3-tier categorization calibration, following [Anthropic's guide to agent evaluations](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)). Whenever AI is toggled off or an upstream key is absent, every surface falls back cleanly to deterministic summaries so the workspace never stalls.

## Restraint Is the Real Product Judgment

The quietest failure mode of AI-assisted engineering is assuming that because an LLM helped build a product, an LLM belongs inside it. Adding a chatbot or generative summary to every screen creates recurring token costs, latency jitter, and probabilistic failure modes that many users neither asked for nor want.

Three projects in my portfolio rely on zero runtime AI by deliberate design. For [Kantorei](/projects/kantorei), a volunteer-run 501(c)(3) chamber choir, I leaned heavily on coding agents during [the weekend rebuild](/writing/rebuilding-kantorei) so I could show busy board members working software instead of slide decks. In production, the Cloudflare Worker is completely deterministic and zero-database, reading directly from the choir's Google Sheet and Shared Drive so future directors inherit zero API keys, zero token budgets, and zero surprises during Tuesday rehearsals.

The same discipline holds for analytical tools. [Minneapolis Weather](/projects/weather) unpacks 122-member numerical weather prediction ensembles and parses official National Weather Service forecaster discussions directly rather than wrapping meteorological uncertainty in generic prose. [Decision Lab](/projects/decision-lab) fits hierarchical Bayesian kicking and 4th-down models across eleven seasons of play-by-play and airport weather data, exposing posterior intervals instead of asking a language model to opine on football. Even [Anthropic's own engineering guidance on agents](https://www.anthropic.com/research/building-effective-agents) emphasizes starting with the simplest reliable architecture and reserving autonomous models for open-ended tasks where fixed code paths fall short.

<aside class="editorial-pullquote">
  <p>Knowing where to leave AI out of production is just as important as knowing how to govern it during development.</p>
</aside>

AI coding agents collapse the marginal cost of writing code, which raises the relative value of architecture, verification, and editorial restraint. Short contracts, hard CI ceilings, shared primitives, deterministic verifiers, and the willingness to keep simple products simple are what turn fast generation into software that still holds together months later.
