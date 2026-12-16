---
title: "Beyond One Bad Kick: What Six Seasons of Gray-Zone 4th Downs Say About NFL Coaches"
summary: "Starting from Green Bay's freezing 59-yard field goal attempt against Buffalo, I refined my weather-adjusted model and expanded it to 2,260 gray-zone 4th downs from 2021 to 2026, looking at punts, going for it, unusual blunders, and the coaches who consistently beat the crowd."
publishedAt: 2026-12-15
tags:
  - "Data Science"
  - "NFL"
  - "Decision Theory"
draft: false
---

After watching Matt LaFleur burn a timeout in 30°F Lambeau wind to send rookie Trey Smack out for a 59-yard field goal against Buffalo, I built a [weather-adjusted kicking and 4th-down model](/projects/sports-decision-lab) trained on 11 seasons of `nflverse` play-by-play data and hourly airport weather (`ASOS/METAR`).

The result on that play was straightforward. Denser cold air and a 7 mph crosswind turned 59 yards into roughly 63 yards indoors, dropping Smack's make odds to 47.6%. Taking the 5-yard delay of game and punting from the 46 only costs 0.19% in win probability, while burning a second-half timeout in a game with a 66% chance of still being within one score late costs 0.65%. That pushed the breakeven make rate from 57.1% up to 61.2% and made the call worth -1.47% in expected win probability, the worst non-end-of-half long field goal attempt of 2026 by nearly a factor of two.

After sharing that breakdown, a few better questions came up. What happens if I stop looking only at plays where coaches kicked and include every gray-zone punt, delay-of-game punt, and 4th-down conversion attempt across recent seasons? Which extra features actually improve the model out of sample rather than overfitting? And if most coaches are too conservative on 4th down, who makes the truly unusual blunders, and which coaches consistently follow the math against the wisdom of crowds?

## What Actually Improved the Model (and What Overfit)

Before scaling the analysis across six seasons, I ran a walk-forward ablation study (training on 2016 to 2023 and testing blindly on 2024 to 2026) across all three sub-models: win probability (111,650 test plays), 4th-down conversion (2,328 test plays), and kick makes (2,548 test kicks).

Two additions delivered clean out-of-sample gains:

- Adding Vegas implied team scoring (`(total_line + spread) / 2`) to the 4th-down conversion model cut Log Loss by -0.00246 and Brier by -0.00115. It captures offensive strength, opponent defense, and quarterback health in one low-noise input, and outperformed raw rolling EPA per play.
- Adding red-zone field-position non-linearity, an exponential late-fourth-quarter urgency ramp, two-minute scoring-territory value, and a Vegas total interaction to the win probability model cut Log Loss by -0.00114 and Brier by -0.00044 (closing roughly a quarter of the gap to `nflverse`'s gradient-boosted `vegas_wp`).

Everything else fans talk about turned out to be noise or active overfitting. Rolling offensive and defensive EPA hurt win probability once the point spread was already in the model. Momentum (recent 20-play scoring runs, in-game net EPA, and whether a kicker made or missed his previous kick) added essentially zero predictive power. Clutch pressure, icing the kicker, and weather in 4th-down conversions all degraded out-of-sample accuracy.

One side effect of fixing early-game field position in the win probability model was worth noting: my first linear model overweighted first-quarter field position, making indoor Q1 long kicks like Green Bay's Week 1 59-yarder at Minnesota look heavily negative. Once field-position urgency was properly concentrated in the fourth quarter, Week 1 at Minnesota flipped to a slight +0.34% win, while Week 14 against Buffalo stood out even more clearly as the season's worst long field goal decision (-1.47% vs. -0.82% for #2).

## Including Punts Flips the League-Wide Story

With the refined model in place, I matched hourly airport weather to all 2,260 non-end-of-half gray-zone 4th downs from 2021 to 2026 (opponent 34 to 45 yard line, within 14 points, at least 3 minutes remaining) and reconstructed the pre-penalty yard line on intentional delay-of-game punts.

Evaluating only field goal attempts hides the larger mistake. Under the refined model, only 11 of 115 gray-zone field goals in 2026 (9.6%) were worse than punting, losing just -3.2% total win probability across the entire league, and Sunday's Packers kick was the only one worse than -1.0%. Over the same stretch, 64 of 84 gray-zone punts (76.2%) were worse than kicking, costing -48.5% total win probability.

The same pattern holds across all six seasons:

| Season | Gray-Zone FGs | Bad FGs (Worst) | Gray-Zone Punts | Bad Punts vs. FG (Worst) |
|---:|---:|---:|---:|---:|
| 2021 | 85 | 12 (-1.17%) | 154 | 77 (-2.38%) |
| 2022 | 84 | 5 (-1.76%) | 158 | 69 (-2.02%) |
| 2023 | 115 | 7 (-1.21%) | 155 | 94 (-2.23%) |
| 2024 | 139 | 1 (-0.89%) | 146 | 82 (-2.28%) |
| 2025 | 125 | 10 (-0.44%) | 134 | 79 (-2.06%) |
| 2026* | 115 | 11 (-1.46%) | 84 | 64 (-2.64%) |

*2026 through Week 14.*

In 2026, the worst Kick-vs-Punt calls were mostly coaches punting indoors or in mild weather instead of attempting a high-value kick, led by John Harbaugh's Giants punting indoors from the Houston 37 (-2.64% WP) and Zac Taylor's Bengals taking a delay of game and punting down 11 from the Cleveland 38 (-2.42% WP).

Delay-of-game punts remain a useful tool when punting is the right call: across 105 gray-zone Delay + Punts from 2021 to 2026, the 5-yard penalty averaged just 0.08% WP lost. Burning a second-half timeout in the gray zone is rare and costly: only four times in six years did a coach burn one just to punt (averaging 0.77% WP lost to save 0.13%), and only five times did a coach burn one to kick a long field goal. LaFleur accounts for two of those five, and Sunday's kick ranks as the #2 worst second-half gray-zone field goal attempt in the NFL over the last six seasons (behind only Dan Campbell's 2022 Week 15 miss at the Jets in 37°F weather, -1.76%).

## Adding "Go For It" Dwarfs Everything Else

Bringing going for it into a full three-way comparison shifts the scale again. Across all 2,260 gray-zone plays from 2021 to 2026, refusing to go for it accounted for 80% of all win probability lost:

| Mistake Type (Chosen -> Optimal) | Plays | Avg WP Lost | Worst Play | Share of Total Loss |
|---|---:|---:|---:|---:|
| Punted -> Should Go | 402 | -1.84% | -7.00% | 47% |
| Kicked FG -> Should Go | 313 | -1.63% | -7.00% | 33% |
| Punted -> Should Kick FG | 238 | -0.79% | -2.64% | 12% |
| Went -> Should Kick FG | 73 | -0.92% | -5.39% | 4% |
| Went -> Should Punt | 28 | -0.80% | -4.27% | 1% |
| Kicked FG -> Should Punt | 35 | -0.42% | -1.76% | 1% |

Breaking those plays down by distance to go shows exactly where coaches have caught up and where they have not:

| Distance | Plays | Coaches (Go / FG / Punt) | Model Best (Go / FG / Punt) | Avg Regret |
|---|---:|---|---|---:|
| 4th & 1-2 | 464 | 88% / 6% / 6% | 95% / 3% / 3% | -0.41% |
| 4th & 3-5 | 542 | 47% / 28% / 26% | 88% / 6% / 7% | -1.17% |
| 4th & 6-9 | 595 | 13% / 38% / 49% | 66% / 24% / 10% | -0.86% |
| 4th & 10+ | 659 | 4% / 39% / 57% | 12% / 67% / 22% | -0.35% |

Coaches have largely solved 4th-and-1 and 4th-and-2, going for it 88% of the time. The biggest remaining leak is 4th-and-3 to 4th-and-5, where teams still kick or punt more than half the time despite going for it being favored almost nine times out of ten. Even in that same Packers-Bills game, Green Bay's punt on 4th-and-2 from their own 22 while leading 37-34 with 5:36 left rivaled the 59-yard field goal: using `nflverse` win probability states, converting leaves Green Bay around 71% WP, punting drops them to 59%, and failing still leaves them around 46% because a quick Buffalo score gives Green Bay a real possession back instead of 21 seconds. That puts breakeven near 48% on a play teams convert 55% to 60% of the time, costing roughly 1.6% to 3.0% WP.

## Separating Common Conservatism from Truly Unusual Calls

Ranking decisions purely against optimal math has a drawback: it treats a coach who kicks on 4th-and-4 (which half the league does) the same as a coach who does something almost none of his peers would consider.

To isolate genuinely unusual decisions in both directions, I fit a leave-one-season-out "typical coach" model on all 2,260 gray-zone plays predicting how often an average NFL coach goes for it, kicks, or punts given field position, distance, score, clock, weather, kicker skill, and conversion odds (80.2% out-of-sample accuracy). Comparing each play to the expected win probability of a typical coach in that exact spot (`EWP(chosen) - EWP(typical coach)`) automatically discounts routine conservatism and flags true outliers.

### The Most Unusual Blunders (2024 to 2026)

Filtering to decisions made by fewer than 15% of NFL coaches in that spot surfaces the clearest "what was he doing?" plays of the last three seasons:

| # | Game | Coach | Situation | Call | Peer Rate | WP vs. Typical |
|---:|---|---|---|---|---:|---:|
| 1 | 2025 Wk 18 CIN vs CLE | Zac Taylor | Q2 9:51 (-8), 4th&1, CLE 45 | Delay + Punt | 2.4% (98% go) | -6.84% |
| 2 | 2024 Wk 11 PIT vs BAL | Mike Tomlin | Q3 10:51 (+2), 4th&1, BAL 39 | 57-yd FG | 2.0% (97% go) | -4.89% |
| 3 | 2024 Wk 3 MIA @ SEA | Mike McDaniel | Q1 8:41 (-3), 4th&1, SEA 39 | 57-yd FG | 2.3% (96% go) | -4.85% |
| 4 | 2026 Wk 5 CLE @ NYJ | Todd Monken | Q4 4:01 (+2), 4th&10, NYJ 43 | Go For It | 0.8% (98% punt) | -4.22% |
| 5 | 2026 Wk 2 HOU vs CIN | DeMeco Ryans | Q3 7:33 (-7), 4th&1, CIN 40 (Dome) | 58-yd FG | 2.6% (97% go) | -3.28% |
| 6 | 2024 Wk 3 BAL @ DAL | John Harbaugh | Q2 5:53 (+11), 4th&1, DAL 44 (Dome) | Delay + Punt | 7.8% (92% go) | -2.82% |
| 7 | 2024 Wk 8 NYJ @ NE | Robert Saleh | Q1 11:55 (0), 4th&3, NE 40 | Delay + Punt | 13.0% (82% go) | -2.81% |
| 8 | 2026 Wk 7 NYG @ HOU | John Harbaugh | Q3 10:13 (0), 4th&13, HOU 37 (Dome) | Punt | 5.7% (94% kick) | -2.47% |

Refusing to go on 4th-and-1 dominates the list, alongside rare over-aggression like Todd Monken going for it on 4th-and-10 up 2 with four minutes left when 98% of coaches punt. LaFleur's freezing 59-yarder against Buffalo also registers as a clear outlier: only 3.9% of peers kick there (93% punt), costing -1.58% WP against a typical coach, the #8 most unusual bad call in the NFL in 2026.

## Coaches Who Consistently Beat the Crowd

The mirror image of a rogue blunder is even more interesting: coaches who consistently pick high-EWPA decisions in spots where most of their peers punt or settle for a long field goal.

Defining a "contrarian win" as a call made by fewer than 35% of typical coaches that gains at least +0.75% WP over peer behavior highlights some of the best individual coaching calls of the last three seasons:

| # | Game | Coach | Situation | Call | Peer Rate | WP vs. Typical | Outcome |
|---:|---|---|---|---|---:|---:|---|
| 1 | 2026 Wk 3 LA @ DEN | Sean McVay | Q1 7:30 (0), 4th&4, DEN 35 | Go For It | 16.6% (83% kick) | +2.81% | Converted |
| 2 | 2026 Wk 7 NE @ CHI | Mike Vrabel | Q1 11:35 (0), 4th&5, CHI 45 | Go For It | 20.4% (79% punt) | +2.69% | Failed |
| 3 | 2025 Wk 16 ATL @ ARI | Raheem Morris | Q1 10:05 (-3), 4th&6, ARI 39 (Dome) | Go For It | 22.5% (57% kick) | +2.47% | Failed |
| 4 | 2024 Wk 7 MIA @ IND | Mike McDaniel | Q4 5:19 (-3), 4th&1, IND 36 (Dome) | 54-yd FG | 4.1% (96% go) | +2.36% | Missed |
| 5 | 2024 Wk 21 WAS @ PHI | Dan Quinn | Q1 11:28 (0), 4th&5, PHI 43 | Go For It | 23.9% (76% punt) | +2.35% | Converted |
| 6 | 2025 Wk 7 PHI @ MIN | Nick Sirianni | Q1 7:07 (0), 4th&4, MIN 37 (Dome) | Go For It | 19.8% (78% kick) | +2.07% | Converted |
| 7 | 2025 Wk 7 GB @ ARI | Matt LaFleur | Q1 1:24 (-3), 4th&5, ARI 38 (Dome) | Go For It | 21.5% (75% kick) | +1.96% | Failed |
| 8 | 2025 Wk 15 LA vs DET | Sean McVay | Q1 4:14 (-7), 4th&8, DET 37 (Dome) | Go For It | 11.3% (84% kick) | +1.95% | Converted |

Notice two things about that table. First, many of the best contrarian calls failed on the field (Vrabel at Chicago, Morris at Arizona, LaFleur at Arizona), which is exactly why most coaches avoid them: failing unconventionally invites criticism even when the math is solidly on your side. Second, contrarian analytics does not always mean "always go for it." Mike McDaniel's 2024 Week 7 field goal at Indianapolis with a backup quarterback in a low-scoring game is a rare case where kicking on 4th-and-1 actually beat going for it by +2.36% WP over typical peers.

Aggregating across coaches reveals who consistently follows the math against the crowd.

Over the last three seasons (2024 to 2026, minimum 20 gray-zone plays):

| Coach | Plays | Go% | Contrarian Wins | Contrarian WP Gained | Rogue Blunders | Avg WP vs. Typical |
|---|---:|---:|---:|---:|---:|---:|
| Nick Sirianni | 30 | 43% | 4 (13%) | +8.5% | 0 | +0.45% |
| Raheem Morris | 34 | 35% | 2 (6%) | +4.3% | 0 | +0.39% |
| Sean McVay | 36 | 50% | 4 (11%) | +7.5% | 0 | +0.35% |
| Dan Campbell | 33 | 36% | 0 (0%) | +0.0% | 0 | +0.29% |
| Dave Canales | 41 | 49% | 0 (0%) | +0.0% | 1 | +0.18% |
| Dan Quinn | 38 | 37% | 3 (8%) | +5.2% | 0 | +0.16% |
| ... | | | | | | |
| Matt LaFleur (#13 of 27) | 34 | 47% | 1 (3%) | +2.0% | 1 | +0.02% |
| ... | | | | | | |
| Kevin Stefanski | 39 | 31% | 0 (0%) | +0.0% | 1 | -0.14% |
| Andy Reid | 33 | 36% | 0 (0%) | +0.0% | 1 | -0.16% |
| Mike Tomlin | 26 | 23% | 0 (0%) | +0.0% | 1 | -0.23% |
| Todd Bowles | 32 | 25% | 1 (3%) | +0.9% | 1 | -0.28% |
| Sean Payton | 35 | 29% | 1 (3%) | +1.3% | 0 | -0.29% |

Over the full six-season window (2021 to 2026, minimum 35 plays), one name jumps to the very top who rarely gets mentioned in analytics conversations: Mike Vrabel. Across 42 gray-zone plays with Tennessee and New England, Vrabel leads the NFL in average WP over a typical coach (+0.36% per play, +15.0% total) and in contrarian win rate (7 contrarian wins in 42 plays, or 16.7%, totaling +10.8% WP with zero rogue blunders). Right beside him is Nick Sirianni (+0.31% per play, +20.3% total, 5 contrarian wins including a 4th-and-5 conversion in Super Bowl LVII and another in the 2024 NFC Championship).

The leaderboard also shows that there are two distinct ways to beat the league:

- Contrarian edge: Nick Sirianni, Mike Vrabel, Sean McVay, and Dan Quinn actively hunt the 4th-and-4 to 4th-and-6 spots where 75% to 85% of coaches punt or settle for a long field goal, racking up big positive swings without giving them back on rogue blunders.
- Disciplined consistency: Dan Campbell (+0.29% per play in 2024 to 2026, zero rogue blunders) and Dave Canales (+0.18% per play, 49% Go rate) generate almost all of their edge by staying disciplined in the 40% to 60% split spots on 4th-and-short where half the league still blinks.

At the bottom over the six-year span sit Robert Saleh (-0.30% per play, with 7 rogue blunders), Sean Payton (-0.28% per play, -18.5% total), Andy Reid (-0.21% per play, zero contrarian wins), Dennis Allen (-0.20%), and Todd Bowles (-0.16%).

Zooming out puts Matt LaFleur's record in fairer context than a single Sunday Night Football miss. Across 74 gray-zone plays from 2021 to 2026, LaFleur grades slightly above a typical NFL coach (+0.05% per play, +3.8% total, #13 of 30 qualifying coaches). He goes for it 47% of the time in the gray zone, well above the 34% NFL average, has two genuine contrarian wins (2023 at Pittsburgh and 2025 at Arizona), and Sunday against Buffalo was his only rogue gray-zone blunder in six years.

Separating these lenses makes NFL 4th-down grading much more useful. Asking "what beats optimal math?" points to 4th-and-3 to 4th-and-5 across almost the entire league. Asking "what beats a typical coach?" separates rare blunders from routine conservatism, and highlights the small group of coaches like Nick Sirianni, Mike Vrabel, and Sean McVay who are willing to trust the math even when three-quarters of their peers would take the safe play.
