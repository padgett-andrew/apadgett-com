---
title: "Sports Decision Lab — Weather, Timeouts & NFL 4th Downs"
subtitle: "A Python data science pipeline and interactive Bayesian lab modeling atmospheric kicking physics, partial-pooled kicker skill, and timeout-aware EWPA"
summary: "Built to quantify the exact math behind cold-weather 4th-down kicking decisions—enriching 11 seasons of nflverse play-by-play data with hourly airport ASOS/METAR observations, stadium wind-vector geometry, hierarchical Bayesian shrinkage, and an option-value timeout model."
category: "Data Science & Modeling"
role: "Data Science & Engineering"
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
  - "Joins 87.3% of outdoor NFL field goals (2016–2026) to hourly airport METAR observations to compute moist air density and stadium-aligned crosswind vs. axial wind."
  - "Fits an Empirical-Bayes Laplace hierarchical logistic kick model across 8,971 kicks and 108 kickers, beating a distance-only baseline out-of-sample on 2024–2026 50+ yard kicks."
  - "Introduces an Option-Value Timeout Model showing why burning a 2nd-half timeout to kick costs 3× more Win Probability than taking a 5-yard delay-of-game penalty before punting."
  - "Packages all fitted model parameters into a 58 KB zero-fetch static bundle embedded directly inside this page under strict CSP."
repoUrl: "https://github.com/padgett-andrew/sports-decision-lab"
privacyNote: "All data comes from public nflverse play-by-play archives and Iowa Environmental Mesonet (IEM) hourly ASOS weather stations."
---

## Why I Built It

During Week 14 Sunday Night Football at Lambeau Field (Dec 13, 2026), Green Bay led Buffalo 30–20 with 3:20 left in the third quarter, facing 4th-and-11 at the Buffalo 41. Matt LaFleur initially planned to take a 5-yard delay-of-game penalty and punt—then burned a timeout on the headset and sent rookie Trey Smack out for a 59-yard field goal in 30°F air. The kick came up short, Buffalo took over at their own 49, scored in four plays, and won 40–37.

Standard public 4th-down bots miss two nuances that defined that play:

1. **Real atmospheric physics and wind geometry:** Kickoff box-score blurbs omit dew point, station pressure, and true crosswind angles relative to the goalposts—and in `nflverse` 2016–2026 data, over 1,100 outdoor kicks have `NULL` numeric temperature fields even when weather text exists.
2. **The hidden cost of burning a timeout:** Almost every 4th-down calculator evaluates `Kick vs. Punt` *after* a timeout is already spent, ignoring the actual coaching fork between **keeping your timeout + taking a nearly free 5-yard delay-of-game punt** versus **burning a 2nd-half timeout to attempt a low-percentage kick**.

## Statistical Architecture

### 1. Hourly Airport METAR Enrichment & Stadium Azimuths
Rather than relying on noisy kickoff weather blurbs, the Python pipeline (`ingest/metar.py`) pulls historical hourly `ASOS/METAR` observations from the Iowa Environmental Mesonet for each outdoor NFL stadium's nearest airport station (matching **7,118 of 8,153 outdoor kicks = 87.3%** within ±90 minutes).

Using station altimeter pressure, stadium elevation, temperature, and dew point, the pipeline computes **moist air density (ρ, kg/m³)** via the barometric ideal gas law and projects wind onto each stadium's compass orientation (`azimuth_deg`):

- At Lambeau Field (`KGRB` ASOS, 0° N–S axis) during Sunday's kick, observed conditions were **30.0°F**, **18.0°F dew point**, **29.99 inHg**, and **9.2 mph SW wind (230°)**—yielding **7.1 mph crosswind**, **5.9 mph axial wind**, and **1.269 kg/m³ air density (+5.8% denser than a 70°F dome)**.
- Across 2016–2026 kicks, **crosswind penalizes make probability ~45% more per mph than axial wind** (`β = −0.0194` vs. `−0.0134`), and Lambeau's 30°F/9.2 mph conditions add **+4.0 yards of dome-equivalent distance**, turning a 59-yard kick into a **63.0-yard dome kick**.

### 2. Hierarchical Bayesian Kick-Make Model (Empirical Bayes + Laplace)
To avoid overfitting small-sample rookies (Trey Smack entered Sunday with just 22 career attempts ≥30 yards), `models/kicking.py` fits a hierarchical logistic model across **8,971 kicks and 108 kickers** with random kicker intercepts `θ_k ~ Normal(0, τ²)`.

The between-kicker standard deviation **τ̂ = 0.2053** is selected by maximizing the **Laplace log marginal likelihood**, and the full inverted Hessian (`H⁻¹`) provides joint posterior covariance for 90% credible intervals on both **P(make)** and EWPA.

- **Walk-Forward Out-of-Sample Validation** (trained on `2016–2023`, tested on `2,548` held-out `2024–2026` kicks):
  - Overall Brier: **`0.13807`** vs. `0.13899` (distance-only baseline)
  - 50+ Yard Brier: **`0.21006`** vs. `0.21347` (distance-only baseline)
  - Overall Log Loss: **`0.43582`** vs. `0.43743`

### 3. Option-Value Timeout Pricing
Naive single-play Win Probability regressions severely underestimate 3rd-quarter timeout value because trailing teams burn timeouts defensively late in Q4, creating reverse-causality confounding. Instead, `models/win_prob.py` models a 2nd-half timeout as a financial option:

1. **Close-Finish Reachability:** A logistic model fitted on 2016–2026 2nd-half plays estimates the probability a game enters the final 4 minutes within one score (≤ 8 points) given score margin, clock, and pre-game spread (**65.8%** for GB up 10 as a 2.5-point underdog at Q3 3:20).
2. **Late-Q4 Marginal Equity:** Empirically measured symmetric 1-timeout Win Probability value in the final 4 minutes of close games (`n = 5,588` plays), scaled by diminishing marginal return across 3rd (`0.78×`), 2nd (`1.00×`), and final (`1.28×`) timeouts.

On Sunday's play, **taking the 5-yard delay of game and punting from the BUF 46 cost only `0.20% WP`** (touchbacks actually drop from `20.2%` to `17.7%`), whereas **burning Timeout #1 cost `0.65% WP`**—more than 3× the delay penalty—pushing the breakeven make rate from **`59.8%`** up to **`63.8%`**.

### 4. Selection Bias & Game-Theory Takeaways
Even with weather physics, observed cold-weather long-kick make rates suffer from strong **attempt-selection bias**: on non-end-of-half 4th downs from the opponent 40–44, coaches attempt a field goal **6.8%** of the time indoors versus just **1.1%** outdoors at ≤35°F—and **85.7%** of all 58+ yard kicks at ≤35°F occurred with seconds left in the half. Across 2021–2026, in Sunday's exact game state outdoors at ≤40°F, **7 out of 7 NFL coaches punted**—including Matt LaFleur himself at Lambeau in 2022.

Because Kick vs. Punt is a sequential decision against nature (the defense already sees your personnel before the snap), there is no mixed-strategy reason to deviate from the higher-EWPA play—making Sunday's **−1.78% EWPA** (`0.2%` posterior probability of beating Delay + Punt) the single lowest-EWPA gray-zone field goal attempt of the 2026 NFL season.
