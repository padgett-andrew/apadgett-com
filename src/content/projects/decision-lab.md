---
title: "Decision Lab"
subtitle: "A workspace for statistical modeling and policy analysis under uncertainty"
summary: "An expanding workspace for statistical modeling and policy analysis under uncertainty — built around explicit counterfactuals, propagated uncertainty, and out-of-sample checks. The first published study models 11 seasons of NFL 4th-down kicks with hourly airport weather and timeout option value."
timeframe: "2026"
accent: "plum"
featured: true
order: 3
repoUrl: "https://github.com/padgett-andrew/decision-lab"
---

## The Problem & Constraint

Standard public 4th-down calculators collapse messy decisions into a single recommended action while missing three factors that shaped Green Bay's Week 14 kick against Buffalo on Dec 13, 2026: real-time atmospheric conditions relative to stadium geometry, sample-size shrinkage across kickers, and the option value of burning a 3rd-quarter timeout.

Decision Lab starts from a broader product constraint: good decision tools should model counterfactuals explicitly, propagate parameter uncertainty end to end, and verify probabilistic claims out of sample rather than projecting false precision.

## Trade-offs & What I Chose Not to Build

### Interpretable hierarchical inference instead of a black-box classifier
A hierarchical logistic model across 11 seasons (`8,971` kicks of 30+ yards across `108` kickers) shrinks small-sample rookies toward league reality rather than over-trusting a short warm-weather streak, and passes full posterior covariance into 90% uncertainty bands for both make odds and win impact.

### Airport weather matching with honest uncertainty
Box-score weather blurbs omit dew point, station pressure, and wind angle relative to the goalposts, and leave over 1,100 outdoor kicks missing numeric temperatures. Matching nflverse play-by-play kicks to nearby Iowa Environmental Mesonet hourly airport observations (`87.5%` match rate across `8,153` outdoor kicks) lets the model compute moist air density via the ideal gas law and project wind onto each stadium's compass orientation. Crosswind emerges as the clearest individual weather penalty, while overlapping cold, air-density, and wind-component effects carry wide posterior uncertainty that the model propagates instead of pretending individual weather terms are cleanly separable.

### Static exported bundle instead of a live Python server
Rather than running a stateful inference backend, the reproducible Python workspace exports a compact static JSON artifact directly to the browser. Shared calibration and evaluation helpers sit apart from individual studies so future policy and resource-allocation models drop in cleanly beside this NFL study.

## Where Modeling Fits vs. Human Judgment

Single-play win probability models understate 3rd-quarter timeout value because trailing teams rely on timeouts defensively late in the 4th quarter. Pricing a timeout as an option (the probability the game enters the final four minutes within one score times measured late-game timeout equity) captures the real cost of burning one versus taking a 5-yard delay of game and punting.

Calibrated models work best when they invert the burden of proof rather than replace accountable judgment: flag clear negative-value calls like Green Bay's `-1.5%` win-impact attempt while showing wide uncertainty bands wherever conditions are genuinely close. For the fuller argument on thin-margin risks, read [Invert the Burden of Proof](/writing/invert-the-burden-of-proof).

## Out-of-Sample Validation

In walk-forward validation trained on `2016–2023` and tested on `2024–2026` (`2,548` kicks), the full model improves on a distance-only baseline in both Brier score (`0.1376` vs `0.1390`, and `0.2095` vs `0.2135` on 50+ yard attempts) and log loss (`0.4343` vs `0.4374`). The calibration panel also surfaces where modern long-kick accuracy has drifted above historical priors rather than hiding model limitations. All modeling code, walk-forward checks, and notebooks live in the [Decision Lab repository](https://github.com/padgett-andrew/decision-lab).
