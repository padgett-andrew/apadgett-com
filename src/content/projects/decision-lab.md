---
title: "Decision Lab"
subtitle: "Interactive studies in statistical modeling and decisions under uncertainty"
summary: "Four interactive browser simulators powered by a shared Rust and WebAssembly engine alongside reproducible Python pipelines, covering NFL fourth downs, medical screening, immediate annuities, and 50-state retirement tax strategy."
accent: "plum"
featured: true
order: 2
proofSignal: "Interactive WASM lab"
repoUrl: "https://github.com/padgett-andrew/decision-lab"
---

## How I Structure Each Study

Every study in Decision Lab starts from a concrete decision under uncertainty where raw intuition or a single headline metric misleads. Instead of wrapping a black-box score in false precision, each model follows three principles.

### Explicit counterfactuals and cost asymmetry
Probabilities mean very little without the payoff structure attached to them. [NFL 4th Downs](/projects/decision-lab/nfl-fourth-down) asks whether a kick's make odds clear the exact win-probability breakeven against punting. [Why More Tests Is Bad, Actually](/projects/decision-lab/screening-thresholds) shows how an accurate test can still cause net harm when a condition is rare and false alarms carry real cost. [Should I Buy an Annuity?](/projects/decision-lab/spia-annuities) weighs guaranteed lifetime paychecks against staying invested across Traditional, taxable, and Roth accounts. [Retirement & 50-State Tax Strategy Lab](/projects/decision-lab/retirement-tax) maps how state tax exclusions, Roth conversion ladders, Medicare IRMAA cliffs, and couples Social Security timing interact across nearly a century of market history.

### Unified Rust/WebAssembly math and reproducible pipelines
All four browser simulators execute one shared, safe-only Rust and WebAssembly engine (`@apadgett/decision-engine`) rather than maintaining forked TypeScript math. Feature-split subpaths keep pages lean—a 233 KB studies binary powers NFL fourth downs, medical screening, and immediate annuities, while an 866 KB planning binary powers the 50-state retirement tax, Social Security, and 1928–2025 Monte Carlo simulator (and also backs [Household Finance](/projects/personal-finance)). Offline Python pipelines fit empirical models from play-by-play and weather records and export schema-validated static bundles checked on every build.

### Honest uncertainty and out-of-sample checks
Every study reports uncertainty ranges instead of false point estimates and tests its predictions out of sample. The kicking model pairs play-by-play records with hourly airport weather observations to separate kicker skill from cold air and wind; the screening model uses exact Bayes' theorem and correlated two-stage testing to map where screening crosses from harm to net benefit; and the retirement models pair SSA and SOA mortality tables with progressive 2026 federal and 50-state tax schedules and historical block-bootstrap returns.

## Where Modeling Fits vs. Human Judgment

Calibrated models work best when they invert the burden of proof rather than replace human judgment. Setting the model's expected-value threshold as the default, showing uncertainty transparently, and requiring any override to state what belief would cross breakeven keeps both the math and the decision-maker honest. For the fuller argument on thin-margin calls and human overrides, read [Invert the Burden of Proof](/writing/invert-the-burden-of-proof).
