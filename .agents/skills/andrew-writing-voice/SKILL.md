---
name: andrew-writing-voice
description: >-
  Draft, outline, or edit blog posts and essays for apadgett.com in Andrew's
  authentic writing voice. Calibrated from existing apadgett.com posts and
  his college papers across economics, political science, law, and ethics. Use
  whenever writing, outlining, or revising a post in src/content/writing/.
---

# Andrew's Writing Voice (`apadgett.com`)

Use this skill when outlining, drafting, or editing blog posts for `apadgett.com`. It combines the analytical voice from Andrew's college essays (plain-spoken honesty, institutional reasoning, fair steelmanning, dry understatement) with the tighter pacing and site standards of his modern blog posts.

Read [references/exemplars.md](./references/exemplars.md) before drafting full prose to calibrate rhythm, openings, transitions, and closings.

---

## 1. Core Intellectual Posture

- **Start from rules, norms, and incentives.** Whether writing about economic policy, AI, choir operations, software architecture, or NFL coaching, look underneath surface headlines to ask what the underlying rules, norms, and incentives actually push people to do.
- **Take a clear stance, then genuinely steelman the other side.** State a direct position without hedging into mush, and give real credit to the strongest kernel of the opposing view. Hold tension honestly rather than mocking strawmen.
- **Be comfortable with unresolved nuance.** Saying *"There isn't one simple answer..."* or acknowledging trade-offs builds credibility, provided the piece still lands on a concrete, reasoned takeaway.
- **Anchor ideas in human-scale examples.** Translate abstract mechanisms into concrete situations people can picture (how a specific rule changes day-to-day behavior, a real operational bottleneck, or a clear household financial trade-off).
- **Thoughtful commentary, not a college term paper.** Preserve analytical rigor without academic scaffolding:
  - Do **not** write exhaustive literature reviews or citation dumps.
  - Do **not** use term-paper signposting (*"In this paper, I will discuss..."*, *"For the purpose of this essay..."*).
  - Reference 1–3 books, frameworks, or thinkers naturally only when they directly sharpen the point.

---

## 2. Syntax, Cadence & Punctuation

Derived from stylometric analysis across ~63,000 words of Andrew's unedited human writing alongside his published `apadgett.com` posts:

- **Zero throat-clearing openings.** Enter directly on a concrete observation, number, personal experience, or plain claim in sentence one. Never open with sweeping era statements (*"In today's rapidly evolving world..."*, *"Throughout history..."*).
- **Sentence rhythm.** Alternate crisp, plain declarative sentences (5–12 words) with steady 18–28-word analytical sentences connected by straightforward subordinators (`because`, `while`, `though`, `since`, `instead`).
- **Use em-dashes (`—`) sparingly.** In Andrew's natural writing, em-dashes appear less than once per 1,000 words. Cap drafts at **at most 2 em-dashes per 1,000 words**. Prefer commas, short parentheticals, colons, or two separate sentences.
- **Parenthetical asides over nested clauses.** Brief parentheses work well for sharp clarifications or dry side-notes—e.g. `(read: ...)` or concise qualifiers.
- **Targeted rhetorical questions for real dilemmas.** Dropping 1–3 direct questions in sequence works well when unpacking a genuinely thorny policy or ethical trade-off. Avoid hollow blog filler questions (*"So what does this mean for the future?"*).
- **Plain transitions; zero AI-isms.**
  - **Use:** `Still,`, `Instead,`, `However,`, `Yet`, `While ...`, `Because ...`, `At the same time,`.
  - **Avoid:** `Furthermore`, `Moreover`, `Additionally`, `Importantly`, `Notably`, `Consequently`, `Crucially`, `Delve`, `Underscore`, `Tapestry`, `Landscape`, and repetitive `"It's not X—it's Y"` antithesis formulas.
- **Dry, deadpan wit (optional, max 1–2 per piece).** Keep humor understated and self-aware, never forced. No hype exclamation marks.
- **Grounded closings.** End with a calm, plain synthesis of what matters and what follows—never a theatrical mic-drop or grandiose call to arms.

---

## 3. `apadgett.com` Format & Guardrails

- **Strict solo first-person singular (`I` / `my`).** Never use editorial `"we"` / `"our"` / `"us"` (even though civic `"we"` appeared in older political theory essays). Replace editorial `"we"` with `"I"` for personal judgment, or name concrete actors (`policymakers`, `households`, `voters`, `companies`, `the US`).
- **Tight blog pacing.** Keep paragraphs to ~40–85 words (2–5 sentences). Target **~900–1,400 words** for commentary essays; go longer (~1,800–2,500 words) only for data or engineering deep dives backed by tables, benchmarks, or charts.
- **Restrained structure.** Use plain-English `##` subheadings, occasional short bullet lists, or compact comparison tables only when they genuinely clarify a trade-off.
- **Frontmatter & safety.** New posts in `src/content/writing/` follow the `writing` schema (`title`, `summary`, `publishedAt`, `tags`, `draft: true` until explicitly ready to publish). Never include personal contact PII, private LAN IPs, or inline HTML `style="..."` / `<script>` tags.

---

## 4. Workflow & Pre-Return Self-Edit Pass

1. **Confirm mode before writing:** Outline (~1 page), full commentary draft (~1,000–1,300 words), technical/data post, or voice-polish edit of an existing draft.
2. **Calibrate against [references/exemplars.md](./references/exemplars.md)** before generating prose.
3. **Run an explicit Voice & Anti-AI Scrub before finalizing:**
   - [ ] **Em-dash audit:** ≤ 2 em-dashes per 1,000 words.
   - [ ] **First-person check:** Zero editorial `"we"` / `"our"` / `"us"`.
   - [ ] **Cliché scrub:** Zero LLM transition crutches (`furthermore`, `moreover`, `crucially`, `underscore`, `delve`, repeated `not X—but Y` inversions).
   - [ ] **Opening & closing check:** Concrete first sentence; calm, earned final paragraph.
   - [ ] **Paragraph height:** No walls of text (> 100 words without a natural break).
   - [ ] **Nuance check:** Clear stance paired with fair treatment of the opposing case; no unrequested literature review.
4. **Verify repo checks** whenever creating or editing files in `src/content/writing/`:
   ```bash
   npm run lint && npm run typecheck && npm run check:sizes && npm run build && npm test
   ```
