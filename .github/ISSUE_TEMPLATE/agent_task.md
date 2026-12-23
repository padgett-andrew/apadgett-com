---
name: Agent Task
about: Well-scoped vertical slice ready for an autonomous agent or solo founder to implement
title: "[Task] "
labels: ["ready-for-agent"]
assignees: []
---

## Goal & User Outcome
<!-- 1–2 sentences: what concrete user-facing or engineering outcome is true when this slice lands? Keep copy in first-person singular ("I"/"my") per AGENTS.md. -->

## Behavioral Acceptance Criteria / Evals
<!-- Define concrete, executable checks (Vitest invariant/CSP/contract test or rendered HTML assertion) -->
- [ ] 
- [ ] 
- [ ] 

## Scope & File Boundaries
<!-- List shared lock files and sibling slice paths under Out of scope; parsed by `agent-prompt-builder.mjs` as a hard forbidden-path guard. -->

**In scope:**
- `src/...`
- `tests/...`

**Out of scope (do not modify):**
- `wrangler.jsonc`
- `package.json`
- `public/_headers`
- `.github/workflows/**`

## Verification
- [ ] New or updated tests pass (including strict static CSP with zero inline `<script>`, `<style>`, or `style=` attributes)
- [ ] `npm run verify` passes
- [ ] UI verified on desktop + mobile (`390x844`) in Light & Dark themes (if applicable)

## Automerge Eligibility
<!-- Low-risk slices only (`chore`, `drift`, `docs`, or explicit `agent-automerge` opt-in). Changes touching schema, migrations/drizzle, auth, billing, wrangler, Dockerfile, `.github/` workflows, `enable-rls`, or secrets are ALWAYS ineligible for automerge. -->
- [ ] **Ineligible — human review required** (default; mandatory if touching wrangler, workflows, CSP headers, schemas, or secrets)
- [ ] **Eligible for automerge** (low-risk `chore` / `drift` / `docs` / `agent-automerge` slice with zero sensitive paths)
