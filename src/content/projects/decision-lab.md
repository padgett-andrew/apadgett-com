---
title: "Decision Lab"
subtitle: "Modeling decisions and policy trade-offs under uncertainty, starting with NFL 4th-down kicks"
summary: "Bayesian inference, option value, and out-of-sample calibration applied to tough decisions. First study: 11 seasons of NFL kicks and hourly airport weather grading 4th-down calls, centered on Green Bay's freezing 59-yard attempt against Buffalo."
category: "Decision Science"
timeframe: "2026"
accent: "plum"
featured: true
order: 3
repoUrl: "https://github.com/padgett-andrew/decision-lab"
privacyNote: "Data: public nflverse play-by-play and Iowa Environmental Mesonet hourly airport weather."
---

## About the Workspace

Decision Lab models counterfactuals explicitly, propagates parameter uncertainty end to end, and checks probabilistic claims out of sample rather than relying on hindsight or static rules of thumb. Shared calibration and evaluation helpers sit apart from individual studies so future policy and resource-allocation models drop in cleanly beside this NFL study.

## Methodology

Standard public 4th-down models missed three factors that defined Green Bay's Week 14 kick against Buffalo on Dec 13, 2026.

### Hourly airport weather and stadium geometry
Box-score weather blurbs omit dew point, station pressure, and wind angle relative to the goalposts, and leave over 1,100 outdoor kicks missing numeric temperatures. Matching outdoor kicks to nearby airport stations lets the model compute moist air density via the ideal gas law and project wind onto each stadium's compass orientation, where crosswind penalizes make probability roughly a third more per mph than axial wind.

### Hierarchical pooling for kickers
A hierarchical logistic model across 11 seasons shrinks small-sample rookies toward league reality instead of over-trusting a hot streak of warm-weather makes. Full posterior covariance flows directly into 90% uncertainty bands for both make odds and win impact.

### Option-value timeout pricing
Single-play win probability models understate 3rd-quarter timeout value because trailing teams rely on timeouts defensively late in the 4th quarter. Pricing a timeout as an option (the chance the game enters the final four minutes within one score times measured late-game timeout equity) captures the true cost of burning one versus taking a 5-yard delay of game and punting.

For the broader argument on inverting the burden of proof on thin-margin risks, read [Invert the Burden of Proof](/writing/invert-the-burden-of-proof). All modeling code, walk-forward checks, and notebooks live in the [Decision Lab repository](https://github.com/padgett-andrew/decision-lab).
