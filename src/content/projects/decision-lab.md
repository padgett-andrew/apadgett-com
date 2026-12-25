---
title: "Decision Lab"
subtitle: "Interactive studies in statistical modeling and decisions under uncertainty"
summary: "Interactive models for high-stakes decisions under uncertainty, from NFL fourth-down kicks and medical screening to immediate annuities and 50-state retirement tax strategy."
accent: "plum"
featured: true
order: 3
repoUrl: "https://github.com/padgett-andrew/decision-lab"
---

## How I Structure Each Study

Every study in Decision Lab starts from a concrete decision under uncertainty where raw intuition or a single headline metric misleads. Instead of wrapping a black-box score in false precision, each model follows three principles.

### Explicit counterfactuals and cost asymmetry
Probabilities mean very little without the payoff structure attached to them. [NFL 4th Downs](/projects/decision-lab/nfl-fourth-down) asks whether a kick's make odds clear the exact win-probability breakeven against punting, [Why More Tests Is Bad, Actually](/projects/decision-lab/screening-thresholds) shows how a highly accurate test can still cause net harm when a condition is rare and false alarms carry real cost, [Should I Buy an Annuity?](/projects/decision-lab/spia-annuities) weighs guaranteed lifetime paychecks against diversified stock-and-bond portfolios and tax-account placement, and [Retirement & 50-State Tax Strategy Lab](/projects/decision-lab/retirement-tax) models how state tax exclusions, Roth conversion brackets, Medicare IRMAA cliffs, and couples Social Security timing interact across historical market regimes.

### Reproducible pipelines and static simulators
Studies combine reproducible Python empirical pipelines with a shared Rust and WebAssembly engine (`@apadgett/decision-engine`), exporting compact static data and running live simulations directly in the browser with no server round-trip.

### Honest uncertainty and out-of-sample checks
Every study reports uncertainty ranges instead of false point estimates and tests its predictions out of sample. The kicking model pairs play-by-play records with hourly airport weather observations to separate kicker skill from cold air and wind, the screening study uses exact Bayes' theorem and proper scoring rules to show how rare base rates and correlated errors warp decision thresholds, and the retirement studies pair SSA and SOA mortality tables with 1928–2025 block-bootstrap return simulations and progressive 2026 federal and state tax rules.

## Where Modeling Fits vs. Human Judgment

Calibrated models work best when they invert the burden of proof rather than replace human judgment. Setting the model's expected-value threshold as the default, showing uncertainty transparently, and requiring any override to state what belief would cross breakeven keeps both the math and the decision-maker honest. For the fuller argument on thin-margin calls and human overrides, read [Invert the Burden of Proof](/writing/invert-the-burden-of-proof).
