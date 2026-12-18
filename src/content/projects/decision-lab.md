---
title: "Decision Lab"
subtitle: "A workspace for statistical modeling and policy analysis under uncertainty"
summary: "An expanding workspace for statistical modeling and policy analysis under uncertainty — built around explicit counterfactuals, propagated uncertainty, and out-of-sample checks. Two live interactive studies cover NFL 4th-down kicks with airport weather physics and Bayes-optimal screening thresholds under asymmetric error costs."
timeframe: "2026"
accent: "plum"
featured: true
order: 3
repoUrl: "https://github.com/padgett-andrew/decision-lab"
---

## How I Structure Each Study

Every study in Decision Lab starts from a concrete decision under uncertainty where raw intuition or a single headline accuracy metric misleads. Instead of wrapping a black-box score in false precision, each study follows three non-negotiable engineering and modeling constraints:

### Explicit counterfactuals and cost asymmetry
Probabilities mean very little without the payoff matrix attached to them. In [Study 01: NFL 4th Downs](/projects/decision-lab/nfl-fourth-down), a 59-yard field goal only makes sense when make odds clear the exact win-probability breakeven against punting — including the option value of burning a second-half timeout. In [Study 02: Why More Tests Is Bad, Actually](/projects/decision-lab/screening-thresholds), a 99%-accurate test can still cause net harm when base rates are low and false-positive costs outweigh missed cases.

### Reproducible Python pipelines and versioned schema contracts
All inference, simulation, and out-of-sample checks run inside a multi-study Python workspace (`uv`, offline unit tests, and shared domain-agnostic calibration and scoring modules) governed by `python-verify@v2` CI. As studies grow, `import-linter` enforces strict cross-study independence and pure zero-I/O modeling modules, AST tests block hidden file or database reads inside core math, and strict Ruff complexity caps keep estimation code readable.

Rather than relying on ad-hoc JSON exports, every study validates its browser bundle through strict Pydantic v2 models that generate versioned Draft 2020-12 JSON Schemas (`schema_version: "1.0.0"`). On `apadgett.com`, CI verifies the vendored bundles against those exact schemas using Ajv before deployment, letting every interactive simulator run statically in the browser with zero backend latency or contract drift.

### Honest uncertainty and out-of-sample validation
In Study 01, hierarchical inference across 11 seasons of `nflverse` kicks matched to hourly Iowa Environmental Mesonet airport weather observations shrinks small-sample rookies toward league reality and surfaces `+5–6 pp` 2024–2026 long-kick concept drift directly in the walk-forward calibration chart. In Study 02, exact Bayes' theorem and proper scoring rules (`Brier score`, `log loss`) walk through 7 calibrated presets (including PSA screening, mammography across age cohorts, cited elective whole-body MRI, payment fraud, and AI escalation) to show why optimizing raw accuracy or F1 destroys expected utility under rare base rates, and how correlated errors attenuate two-stage confirmatory testing.

## Where Modeling Fits vs. Human Judgment

Calibrated models work best when they invert the burden of proof rather than replace accountable judgment: set the model's explicit expected-value threshold as the default, propagate uncertainty transparently, and require any override to state the belief required to cross breakeven. For the fuller argument on thin-margin calls and human overrides, read [Invert the Burden of Proof](/writing/invert-the-burden-of-proof). All modeling pipelines, tests, and notebooks live in the [Decision Lab repository](https://github.com/padgett-andrew/decision-lab).
