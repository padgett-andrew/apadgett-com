---
title: "Decision Lab"
subtitle: "A workspace for statistical modeling and policy analysis under uncertainty"
summary: "Interactive studies in statistical modeling and decision-making under uncertainty, built around explicit counterfactuals, propagated uncertainty, and out-of-sample checks. Current studies cover NFL fourth-down kicks and Bayes-optimal screening thresholds."
timeframe: "2026"
accent: "plum"
featured: true
order: 3
repoUrl: "https://github.com/padgett-andrew/decision-lab"
---

## How I Structure Each Study

Every study in Decision Lab starts from a concrete decision under uncertainty where raw intuition or a single headline accuracy metric misleads. Instead of wrapping a black-box score in false precision, each study follows three core principles.

### Explicit counterfactuals and cost asymmetry
Probabilities mean very little without the payoff matrix attached to them. In [Study 01: NFL 4th Downs](/projects/decision-lab/nfl-fourth-down), a 59-yard field goal only makes sense when make odds clear the exact win-probability breakeven against punting, including the option value of burning a second-half timeout. In [Study 02: Why More Tests Is Bad, Actually](/projects/decision-lab/screening-thresholds), a 99%-accurate test can still cause net harm when base rates are low and false-positive costs outweigh missed cases.

### Reproducible pipelines and static browser bundles
All inference, simulation, and out-of-sample checks run inside a reproducible Python workspace where each study stays independent while sharing common calibration and scoring modules. Every study exports a schema-validated JSON bundle checked at build time on apadgett.com, so every interactive simulator runs statically in the browser with zero backend latency.

### Honest uncertainty and out-of-sample validation
In Study 01, hierarchical inference across 11 seasons of nflverse kicks matched to hourly Iowa Environmental Mesonet airport weather observations shrinks small-sample rookies toward league reality and surfaces a 5–6 percentage-point jump in recent long-kick make rates directly in the out-of-sample calibration chart. In Study 02, exact Bayes' theorem and proper scoring rules (Brier score and log loss) walk through real-world presets, from cancer screening and elective whole-body MRI to payment fraud and AI escalation, showing why optimizing raw accuracy or F1 destroys expected utility under rare base rates and how correlated errors weaken two-stage confirmatory testing.

## Where Modeling Fits vs. Human Judgment

Calibrated models work best when they invert the burden of proof rather than replace accountable judgment: set the model's explicit expected-value threshold as the default, propagate uncertainty transparently, and require any override to state the belief required to cross breakeven. For the fuller argument on thin-margin calls and human overrides, read [Invert the Burden of Proof](/writing/invert-the-burden-of-proof). All modeling pipelines, tests, and notebooks live in the [Decision Lab repository](https://github.com/padgett-andrew/decision-lab).
