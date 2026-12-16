---
name: andrew-writing-voice
description: >-
  Draft, outline, or edit blog posts and essays for apadgett.com in Andrew's
  authentic writing voice. Calibrated from existing apadgett.com posts and
  his college papers across economics, political science, law, and ethics. Use
  whenever writing, outlining, or revising a post in src/content/writing/.
---

# Andrew's Writing Voice (`apadgett.com`)

Use this skill when outlining, drafting, or editing blog posts for `apadgett.com`. It channels the analytical spine of Andrew's college essays into a **sharp, relaxed, high-lexicon essay voice**—closer to thoughtful public essayists like **Derek Thompson** or **Norm Ornstein** than either a stiff term paper or dumbed-down casual copy.

Read [references/exemplars.md](./references/exemplars.md) before drafting full prose to calibrate rhythm, openings, transitions, and closings.

---

## 1. Core Posture, Lexicon & Cutting-Editor Discipline

- **High lexicon, never talking down.** Write with a rich, precise vocabulary (*incumbency, contestable, exogenous, asymmetric, calcifying, precarious, hegemony, entrenched, nascent*) when exact words carry sharper meaning. Never artificially dumb down phrasing into choppy slang to sound "casual."
- **Relaxed essayist authority, not academic scaffolding.** The goal is the sweet spot between college-paper stiffness and folksy oversimplification: fluid syntax, natural contractions where they improve rhythm (`can't`, `wouldn't`, `they've`), and plain intellectual confidence.
- **Cut straight to the point.** Good blog writing gives *just enough* context to support the thesis, then moves on. Cut throat-clearing lead-ins, meta-transitions, and redundant restatements ruthlessly.
- **Zero prompt leakage.** Never let the wording or steering of a chat prompt bleed into the essay.
  - Do **not** echo editing instructions inside transitions (e.g., if asked to be concise, never write *"Four areas get straight at that mix."*).
  - Do **not** argue against ghosts the reader never brought up (e.g., if asked to build on a book rather than reject it, never write *"None of this contradicts Book X..."*).
  - Audit every sentence from the perspective of a fresh reader who only sees the finished piece.
- **Essay flow over disguised outlines.** Group related ideas into cohesive `##` sections that build organically, rather than turning outline bullets into rigid numbered sub-buckets with table-of-contents lead-ins.
- **Start from rules, norms, and incentives.** Look underneath headlines to ask what the underlying institutional rules and incentives actually push people to do.
- **Take a clear stance, then steelman fairly.** Commit to a real point of view while giving honest credit to the strongest kernel of the other side.
- **Thoughtful commentary, not a term paper.** No exhaustive literature reviews, formal bibliographies, or academic signposting (*"In this paper, I will discuss..."*). Weave supporting literature in via clean inline hyperlinks instead.

---

## 2. Inline Sourcing & Hyperlinks

As a default practice across `apadgett.com` posts, back up factual claims, theoretical frameworks, and empirical context with **inline hyperlinks directly in the prose**—the way strong magazine and Substack essays cite sources without breaking reading flow:

- **What to link:** Peer-reviewed economics/finance/policy literature (NBER, AEA, journal pages, university repositories), authoritative institutional studies (FTC, CBO, Fed, BLS, NobelPrize.org), thoughtful expert analysis, accurate supporting data, and relevant news reporting where applicable.
- **Natural anchor text:** Link 3–8 descriptive words describing the claim or mechanism (e.g., `[taxes human labor heavily while subsidizing software and capital equipment](...)`). Never use `"here"`, `"this study"`, or bare URLs.
- **Readable density:** Target roughly 1–3 high-value links per section (~8–15 in a 1,000-word essay) so every link rewards clicking without turning the page into a wall of blue text.
- **Strict verification:** Always verify URLs via live search or primary sources before inserting them. Never fabricate a URL, and ensure the linked source accurately supports the specific claim in the anchor text.

---

## 3. Visual Elements, Charts & Journalistic Emphasis

Strong essays reward visual breathing room and data clarity alongside sharp prose:

- **Graphs and interactive visuals:** When a comparison, threshold, spread, or trade-off is clearer visually than in prose or a dense Markdown table, build an open-canvas, 1:1 responsive `ResizeObserver` SVG chart (`<figure class="editorial-chart">`) backed by a bundled TypeScript module under `src/scripts/essay-charts/`. Follow `@apadgett/design` chart rules: zero inline `style=` (strict CSP), semantic `--color-*` tokens that adapt to Dark and Light themes, `>=12px` axis labels, clean *Economist* / *NYT Upshot*-style title + subtitle + source caption, and `>=44px` mobile touch targets on any interactive toggle chips.
- **Journalistic emphasis (pull-quotes & key-number callouts):** Follow magazine editorial standards (*The Atlantic*, *The Economist*, *NYT Upshot*) to spotlight pivotal ideas or headline figures as the reader scrolls:
  - **Pull-quote (`<aside class="editorial-pullquote">`):** Large display serif (`Newsreader Variable`) set off by clean horizontal rules and generous whitespace. Use **1–2 per essay at most** to echo a genuinely central sentence—never decorate trivial transitions.
  - **Key-figure strip or takeaway callout (`<aside class="editorial-stat-strip">` / `<aside class="editorial-callout">`):** Borderless tonal surface (`--color-surface-calm`, max 1 containment level—never stacked bordered boxes) for 2–4 tabular `.num` headline metrics or a concise journalistic takeaway.

---

## 4. Punctuation Variety & Anti-AI Voice Rules

Avoiding the recognizable "AI essay voice" is paramount. Calibrated from ~63,000 words of Andrew's unedited writing alongside his published blog posts:

- **Direct openings, grounded closings.** Enter immediately on a concrete claim, fact, or scene. End with a calm, earned synthesis—never a theatrical mic-drop or hollow slogan.
- **Vary punctuation—don't lean on any single crutch.**
  - **Em-dashes (`—`):** ≤ 2 per 1,000 words.
  - **Colons (`:`):** ≤ 2 per 1,000 words in body prose. **Never** use formulaic `Catchy Label: Explanation` subheadings.
  - Mix periods, commas, occasional semicolons (where two tight clauses genuinely balance), brief parentheticals, and natural contractions.
- **Sentence rhythm.** Alternate crisp declarative sentences (6–12 words) with well-crafted 18–28-word analytical sentences linked by clean subordinators (`because`, `while`, `though`, `since`, `yet`).
- **Targeted rhetorical questions.** Use 1–2 specific questions only when sharpening a genuine dilemma; skip filler questions (*"So what does this mean?"*).
- **Kill subtle AI tells, not just buzzwords:**
  - **Banned filler words:** `furthermore`, `moreover`, `additionally`, `importantly`, `notably`, `consequently`, `crucially`, `delve`, `underscore`, `tapestry`, `landscape`, `paradigm`, `nuanced`, `durable north star`, `broad swaths`, `reshapes`, `completes the equation`.
  - **Banned AI structures:**
    - Formulaic `Label: Subtitle` headers (`1. Upgrade the X: Y and Z`).
    - Robotic parallel doublets (*"In finance terms, X. In economic terms, Y."* or *"on one flank ... on the other"*).
    - Repetitive negation-reframes (*"It isn't just X; it's Y."* / *"Not X—but Y."*).
    - Throat-clearing meta-transitions (*"One common mistake in public debate is..."*, *"Putting those frameworks in concert clarifies..."*).
- **Dry, understated wit (optional, max 1–2 per piece).** Never forced; zero hype exclamation marks.

---

## 5. `apadgett.com` Format & Guardrails

- **Strict solo first-person singular (`I` / `my`).** Never use editorial `"we"` / `"our"` / `"us"`. Use `"I"` for personal judgment, or name concrete actors (`policymakers`, `households`, `voters`, `companies`, `the US`).
- **Tight blog scale.** Target **~800–1,150 words** for commentary essays (go longer ~1,500–2,500 words only for data or engineering deep dives with tables/charts). Keep paragraphs focused (~45–95 words, 2–5 sentences).
- **Frontmatter & safety.** New posts in `src/content/writing/` follow the `writing` schema (`title`, `summary`, `publishedAt`, `tags`, `draft: true` until ready to publish). Zero personal contact PII, private LAN IPs, or inline HTML `style="..."` / `<script>` tags.

---

## 6. Workflow & Pre-Return Editing Pass

1. **Confirm mode:** Outline, commentary draft (~800–1,150 words), technical/data post, or cutting-editor revision.
2. **Calibrate against [references/exemplars.md](./references/exemplars.md)** before drafting.
3. **Run a ruthless editorial & Anti-AI pass before returning:**
   - [ ] **Prompt-leakage check:** Remove any sentence that echoes chat instructions or argues against a critique the reader never saw.
   - [ ] **Lexicon & register check:** Rich, exact vocabulary with fluid essayist flow (Derek Thompson / Norm Ornstein)—neither stiff term-paperese nor artificially dumbed-down slang.
   - [ ] **Inline sourcing check:** Key claims, empirical data, academic frameworks, and policy/news context backed by verified inline hyperlinks on natural anchor phrases.
   - [ ] **Visuals & editorial emphasis check:** Where data or architecture shines visually, include clean 1:1 responsive SVG charts or restrained pull-quotes/stat strips (strict CSP, zero inline `style=`).
   - [ ] **Cut connective fat:** Delete meta-transitions, disguised outline scaffolding, and repeated points.
   - [ ] **Punctuation audit:** ≤ 2 em-dashes and ≤ 2 body colons per 1,000 words; zero `Label: Subtitle` headers; varied mix of periods, commas, semicolons, and contractions.
   - [ ] **AI-structure scrub:** Zero symmetric doublets, zero `not X; it's Y` crutch loops, zero buzzword fillers.
   - [ ] **First-person check:** Zero editorial `"we"` / `"our"` / `"us"`.
4. **Verify repo checks** whenever editing `src/content/writing/` or `.agents/skills/`:
   ```bash
   npm run lint && npm run typecheck && npm run check:sizes && npm run build && npm test
   ```
