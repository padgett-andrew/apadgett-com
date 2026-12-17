---
title: "Decision Lab — Decision Science & Policy Modeling"
subtitle: "My quantitative workspace for modeling real-world decisions and policy trade-offs under uncertainty—starting with weather-adjusted NFL 4th-down & kicking decisions"
summary: "I built Decision Lab as a general home for modeling tough decisions and policy trade-offs under uncertainty using Bayesian inference, option value, and out-of-sample calibration. Its first published case study models 11 seasons of NFL kicks and real airport weather to grade 4th-down calls—including Green Bay's freezing 59-yard attempt against Buffalo."
category: "Data Science & Modeling"
timeframe: "2026"
accent: "plum"
featured: true
order: 3
repoUrl: "https://github.com/padgett-andrew/decision-lab"
privacyNote: "All Study 01 data comes from public nflverse play-by-play archives and Iowa Environmental Mesonet (IEM) hourly ASOS weather stations."
---

## About Decision Lab

I created **Decision Lab** as a general place to examine real-world decision-making and public policy trade-offs—modeling counterfactuals explicitly, propagating parameter uncertainty end-to-end, and validating probabilistic claims out of sample rather than leaning on hindsight or static heuristics. Shared evaluation and calibration primitives sit cleanly apart from individual studies so future policy and resource-allocation models can drop in alongside this first case study.

## Study 01 Methodology Notes

Standard public 4th-down bots missed two dynamics that defined Green Bay's Week 14 kick against Buffalo (Dec 13, 2026):

1. **Hourly Airport Weather & Stadium Geometry:** Kickoff box-score blurbs omit dew point, station pressure, and wind angle relative to the goalposts—and leave over 1,100 outdoor kicks with missing numeric temperatures. Matching outdoor kicks to nearby airport observations lets the model compute moist air density via the ideal gas law and project wind onto each stadium's compass orientation, where crosswind penalizes make probability roughly a third more per mph than axial wind.
2. **Hierarchical Partial Pooling for Kickers:** Fitting a hierarchical logistic model across 11 seasons of kicks shrinks small-sample rookies toward league reality rather than over-trusting a hot streak of warm-weather makes, while propagating full posterior covariance into 90% uncertainty intervals for both make odds and win impact.
3. **Option-Value Timeout Pricing:** Naive single-play win probability models understate 3rd-quarter timeout value because trailing teams burn timeouts defensively late in the 4th quarter. Pricing a timeout as an option—the probability the game enters the final four minutes within one score times empirically measured late-game timeout equity—captures the true cost of burning a timeout versus taking a 5-yard delay of game and punting.

For the full argument on why coaches and organizations should invert the burden of proof on low-margin risks, read [Invert the Burden of Proof](/writing/invert-the-burden-of-proof). All modeling code, walk-forward checks, and reproducible notebooks live in the [Decision Lab GitHub repository](https://github.com/padgett-andrew/decision-lab).
