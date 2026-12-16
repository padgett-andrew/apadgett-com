---
title: "Decision Lab — Decision Science & Policy Modeling"
subtitle: "My quantitative workspace for modeling real-world decisions and policy trade-offs under uncertainty—starting with weather-adjusted NFL 4th-down & kicking decisions"
summary: "I built Decision Lab as a general home for modeling tough decisions and policy trade-offs under uncertainty using Bayesian inference, option value, and out-of-sample calibration. Its first published case study models 11 seasons of NFL kicks and real airport weather to grade 4th-down calls—including Green Bay's freezing 59-yard attempt against Buffalo."
category: "Data Science & Modeling"
role: "Data Science & Policy Modeling"
timeframe: "2026"
accent: "plum"
featured: true
order: 3
stack:
  - "Python 3.12 + uv"
  - "DuckDB + Polars"
  - "SciPy / Empirical Bayes"
  - "nflverse + IEM ASOS/METAR"
  - "Interactive Static SVG"
highlights:
  - "Structured as a reusable multi-study Python lab (`decision_lab.core` + domain studies) so future policy and decision models share the same uncertainty and calibration primitives."
  - "Study 01 shows why freezing crosswind made 59 yards play like 63 yards indoors—and why burning a timeout cost 3× more win probability than taking a 5-yard delay of game and punting."
  - "Walk-forward validated on 2,548 held-out 2024–2026 kicks, beating a distance-only baseline on 50+ yard attempts with full uncertainty ranges."
  - "Includes a filterable 2026 season explorer so you can load any notable long kick straight into the what-if simulator."
repoUrl: "https://github.com/padgett-andrew/decision-lab"
privacyNote: "All Study 01 data comes from public nflverse play-by-play archives and Iowa Environmental Mesonet (IEM) hourly ASOS weather stations."
---

## A Workspace for Decision & Policy Analysis

I created **Decision Lab** as a general place to think rigorously about decision-making and public policy trade-offs—modeling actual counterfactuals, propagating parameter uncertainty end-to-end, and validating probabilistic claims out of sample rather than relying on hindsight or simplified heuristics. The repository separates domain-agnostic evaluation and calibration tools (`decision_lab.core`) from self-contained case studies (`decision_lab.studies/*`) so future policy and resource-allocation models can drop in alongside this first study.

## Study 01: Weather, Timeouts & NFL 4th Downs

During Week 14 Sunday Night Football at Lambeau Field (Dec 13, 2026), Green Bay led Buffalo 30–20 with 3:20 left in the third quarter, facing 4th-and-11 at the Buffalo 41. Matt LaFleur initially planned to take a 5-yard delay-of-game penalty and punt—then burned a timeout on the headset and sent rookie Trey Smack out for a 59-yard field goal in 30°F air. The kick came up short, Buffalo took over at their own 49, scored in four plays, and won 40–37.

Standard public 4th-down bots miss two nuances that defined that play:

1. **Real atmospheric physics and wind geometry:** Kickoff box-score blurbs omit dew point, station pressure, and true crosswind angles relative to the goalposts—and in `nflverse` 2016–2026 data, over 1,100 outdoor kicks have `NULL` numeric temperature fields even when weather text exists.
2. **The hidden cost of burning a timeout:** Almost every 4th-down calculator evaluates `Kick vs. Punt` *after* a timeout is already spent, ignoring the actual coaching fork between **keeping your timeout + taking a nearly free 5-yard delay-of-game punt** versus **burning a 2nd-half timeout to attempt a low-percentage kick**.

## Statistical Architecture

### 1. Hourly Airport METAR Enrichment & Stadium Azimuths
Rather than relying on noisy kickoff weather blurbs, the Python pipeline (`ingest/metar.py`) pulls historical hourly `ASOS/METAR` observations from the Iowa Environmental Mesonet for each outdoor NFL stadium's nearest airport station (matching **7,131 of 8,153 outdoor kicks = 87.5%** within ±90 minutes).

Using station altimeter pressure, stadium elevation, temperature, and dew point, the pipeline computes **moist air density (ρ, kg/m³)** via the barometric ideal gas law and projects wind onto each stadium's compass orientation (`azimuth_deg`):

- At Lambeau Field (`KGRB` ASOS, 0° N–S axis) during Sunday's kick, observed conditions were **30.0°F**, **18.0°F dew point**, **29.99 inHg**, and **9.2 mph SW wind (230°)**—yielding **7.1 mph crosswind**, **5.9 mph axial wind**, and **1.269 kg/m³ air density (+5.8% denser than a 70°F dome)**.
- Across 2016–2026 kicks, **crosswind penalizes make probability ~33% more per mph than axial wind** (`β = −0.0155` vs. `−0.0117`), and Lambeau's 30°F/9.2 mph conditions add **+4.0 yards of dome-equivalent distance**, turning a 59-yard kick into a **63.0-yard dome kick**.

### 2. Hierarchical Bayesian Kick-Make Model (Empirical Bayes + Laplace)
To avoid overfitting small-sample rookies (Trey Smack entered Sunday with just 22 career attempts ≥30 yards), `models/kicking.py` fits a hierarchical logistic model across **8,971 kicks and 108 kickers** with random kicker intercepts `θ_k ~ Normal(0, τ²)`.

The between-kicker standard deviation **τ̂ = 0.2053** is selected by maximizing the **Laplace log marginal likelihood**, and the full inverted Hessian (`H⁻¹`) provides joint posterior covariance for 90% credible intervals on both **P(make)** and EWPA.

- **Walk-Forward Out-of-Sample Validation** (trained on `2016–2023`, tested on `2,548` held-out `2024–2026` kicks):
  - Overall Brier: **`0.13759`** vs. `0.13899` (distance-only baseline)
  - 50+ Yard Brier: **`0.20947`** vs. `0.21347` (distance-only baseline)
  - Overall Log Loss: **`0.43432`** vs. `0.43743`

### 3. Option-Value Timeout Pricing & Refined WP / 4th-Down Models
Naive single-play Win Probability regressions severely underestimate 3rd-quarter timeout value because trailing teams burn timeouts defensively late in Q4, creating reverse-causality confounding. Instead, `models/win_prob.py` pairs a 13-feature outcome-calibrated Win Probability model (including scoring-zone field-position non-linearity, an exponential late-Q4 urgency ramp, 2-minute scoring-territory value, and Vegas O/U lead-safety scaling; walk-forward Brier **`0.15027`** on 111,650 plays) and a Vegas-implied offensive scoring 4th-down conversion model (walk-forward Log Loss **`0.63883`** vs. `0.64129` distance-only) with option-value timeout pricing:

1. **Close-Finish Reachability:** A logistic model fitted on 2016–2026 2nd-half plays estimates the probability a game enters the final 4 minutes within one score (≤ 8 points) given score margin, clock, and pre-game spread (**65.8%** for GB up 10 as a 2.5-point underdog at Q3 3:20).
2. **Late-Q4 Marginal Equity:** Empirically measured symmetric 1-timeout Win Probability value in the final 4 minutes of close games (`n = 5,588` plays), scaled by diminishing marginal return across 3rd (`0.78×`), 2nd (`1.00×`), and final (`1.28×`) timeouts.

On Sunday's play (`O/U 51.5`), **taking the 5-yard delay of game and punting from the BUF 46 cost only `0.19% WP`** (touchbacks actually drop from `20.2%` to `17.7%`), whereas **burning Timeout #1 cost `0.65% WP`**—more than 3× the delay penalty—pushing the breakeven make rate from **`57.1%`** up to **`61.2%`**.

### 4. Selection Bias & Game-Theory Takeaways
Even with weather physics, observed cold-weather long-kick make rates suffer from strong **attempt-selection bias**: on non-end-of-half 4th downs from the opponent 40–44, coaches attempt a field goal **6.8%** of the time indoors versus just **1.1%** outdoors at ≤35°F—and **85.7%** of all 58+ yard kicks at ≤35°F occurred with seconds left in the half. Across 2021–2026, in Sunday's exact game state outdoors at ≤40°F, **7 out of 7 NFL coaches punted**—including Matt LaFleur himself at Lambeau in 2022.

Because Kick vs. Punt is a sequential decision against nature (the defense already sees your personnel before the snap), there is no mixed-strategy reason to deviate from the higher-EWPA play—making Sunday's **−1.47% EWPA** (`1.1%` posterior probability of beating Delay + Punt) the single lowest-EWPA gray-zone field goal attempt of the 2026 NFL season, nearly twice as costly as #2.
