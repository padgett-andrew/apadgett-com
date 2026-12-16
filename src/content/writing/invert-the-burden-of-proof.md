---
title: "Invert the Burden of Proof: What Six Seasons of NFL 4th Downs Reveal About Algorithmic Leadership"
summary: "Starting from Green Bay's freezing 59-yard field goal against Buffalo and expanding across 2,260 gray-zone 4th downs, an empirical look at where NFL coaches leave wins on the table and why probabilistic models should set the default."
publishedAt: 2026-12-16
tags:
  - "Data Science"
  - "Decision Theory"
  - "NFL"
  - "Product Strategy"
draft: false
---

Late in the third quarter of Week 14 Sunday Night Football at Lambeau Field, Green Bay led Buffalo 30–20 and faced 4th-and-11 at the Bills' 41-yard line. Matt LaFleur's first instinct was sound. He planned to let the play clock expire, absorb a 5-yard delay-of-game penalty, and punt into the corner. During the final fifteen seconds on the headset, someone talked him out of it. LaFleur burned a second-half timeout and sent rookie kicker Trey Smack out for a 59-yard field goal in 30°F air and a 9 mph wind. The kick fell short, Buffalo took over near midfield, scored in four plays, and rallied to win 40–37.

Hindsight is easy, so I built a [weather-adjusted kicking and 4th-down model](/projects/decision-lab) trained on eleven seasons of `nflverse` play-by-play data and hourly airport weather observations to see what the ex-ante math actually said. Expanding that model across 2,260 gray-zone 4th downs from 2021 to 2026 reframed both the Lambeau miss and a much broader question in economics and management. When probabilistic models consistently outperform seasoned experts, what should human discretion look like?

## What the Model Saw at Lambeau

At kickoff temperature and air pressure, Green Bay's nearest weather station recorded 30.0°F air, an 18.0°F dew point, and a 7.1 mph crosswind across Lambeau's north–south axis. That combination made the air 5.8% denser than a 70°F dome and added nearly four yards of effective distance, turning a 59-yard try into roughly a 63-yard indoor kick. Smack had gone 5-for-5 from 50+ yards in warm air or domes earlier in the season, which made him look invincible on highlights, yet a hierarchical Bayesian model shrinks a 22-kick rookie sample back toward league reality. His true make probability in those conditions sat at **47.6%** (with a 90% interval from 38.2% to 56.9%).

The quieter error was the timeout. Taking an intentional 5-yard delay of game and punting from the 46 costs just 0.19% in expected win probability (touchbacks actually drop from 20.2% to 17.7%). Burning a second-half timeout in a game with a 65.8% probability of remaining within one score inside the final four minutes costs 0.65% win probability, more than three times the penalty. That decision pushed the breakeven make rate from 57.1% up to 61.2%, leaving the kick worth **−1.47% in expected win probability**, the worst non-end-of-half gray-zone field goal attempt of the 2026 NFL season.

<aside class="editorial-stat-strip" aria-label="Lambeau 4th-and-11 headline numbers">
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">Projected Make Odds</p>
    <p class="editorial-stat-value editorial-stat-value-accent">47.6%</p>
    <p class="editorial-stat-note">Bayesian estimate in 30°F air and 7.1 mph crosswind (62.8 yd dome equivalent).</p>
  </div>
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">Breakeven After Timeout</p>
    <p class="editorial-stat-value editorial-stat-value-warn">61.2%</p>
    <p class="editorial-stat-note">Burning Timeout #1 added +4.1 points to the required make threshold.</p>
  </div>
  <div class="editorial-stat-item">
    <p class="editorial-stat-eyebrow">Expected Win Impact</p>
    <p class="editorial-stat-value editorial-stat-value-warn">−1.47%</p>
    <p class="editorial-stat-note">1.1% posterior probability of beating Delay + Punt; #1 worst gray-zone FG of 2026.</p>
  </div>
</aside>

<figure class="editorial-chart bleed-mobile" data-essay-chart="nfl-lambeau-gap">
  <div class="editorial-chart-head">
    <p class="editorial-chart-kicker">Weather Physics &amp; Timeout Cost</p>
    <p class="editorial-chart-title">How Cold Air and One Timeout Opened a 13.6-Point Shortfall</p>
    <p class="editorial-chart-sub">Projected 59-yard make probability (shaded 90% credible interval) versus the breakeven make rate needed to beat Delay + Punt.</p>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" role="img" aria-label="Comparison of projected field goal make probability against breakeven thresholds across dome, cold outdoor, and burned timeout scenarios"></svg>
  </div>
  <figcaption class="editorial-chart-caption">Source: Weather-adjusted hierarchical kicking and win-probability model trained on 2016–2026 nflverse play-by-play and hourly ASOS/METAR observations. Interactive simulator available in the <a href="/projects/decision-lab">Decision Lab</a>.</figcaption>
</figure>

Raw cold-weather make rates obscure this gap through severe selection bias. From the opponent's 40 to 44 yard line, coaches attempt field goals 6.8% of the time indoors versus just 1.1% outdoors at or below 35°F, and 85.7% of freezing 58+ yard attempts happen at the end of a half when punting isn't an option. Across six seasons in that exact cold second-half game state, seven of seven coaches punted, including LaFleur himself at Lambeau in 2022.

## The Larger Leak Across Six Seasons

Focusing only on botched kicks hides the bigger league-wide mistake. Matching hourly airport weather to all 2,260 non-end-of-half gray-zone 4th downs from 2021 to 2026 (opponent 34 to 45 yard line, within 14 points, at least three minutes left) reveals that aggressive misses are rare. In 2026, fewer than one in ten gray-zone field goals lost win probability relative to punting, whereas 76% of gray-zone punts were worse than kicking.

Once going for it enters the three-way equation, conservatism dwarfs everything else. Refusing to go for it accounted for **80% of all expected win probability lost** across those 2,260 plays. Coaches have largely solved 4th-and-1 and 4th-and-2, going for it 88% of the time. The real blind spot sits on 4th-and-3 through 4th-and-5, where teams still settle for a punt or long kick more than half the time even though the math favors going for it nearly nine times out of ten.

<figure class="editorial-chart bleed-mobile" data-essay-chart="nfl-distance-gap">
  <div class="editorial-chart-head">
    <p class="editorial-chart-kicker">Six Seasons · 2,260 Gray-Zone Plays</p>
    <p class="editorial-chart-title">Coaches Have Solved 4th-and-Short, Yet Still Blink on 4th-and-Medium</p>
    <p class="editorial-chart-sub">Actual NFL go-for-it rates versus model-optimal recommendations across 2021–2026, or switch to the share of total win probability lost by mistake type.</p>
  </div>
  <div class="editorial-chart-controls" role="group" aria-label="Chart metric view">
    <button type="button" class="editorial-tab" data-chart-mode="distance" aria-pressed="true">Go Rate by Distance</button>
    <button type="button" class="editorial-tab" data-chart-mode="mistakes" aria-pressed="false">Share of WP Lost</button>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" role="img" aria-label="Grouped bar chart comparing NFL coach go-for-it rates against model-optimal rates by distance to go"></svg>
  </div>
  <figcaption class="editorial-chart-caption">Source: Out-of-sample walk-forward 4th-down model across 2021–2026 gray-zone situations (opponent 34–45 yard line, within 14 points, ≥3 minutes remaining).</figcaption>
</figure>

Comparing coaches strictly against theoretical perfection still conflates routine league-wide conservatism with genuinely bizarre calls. To separate the two, I fit an out-of-sample "typical coach" model predicting how an average NFL staff behaves in each exact spot, then graded every play against peer expectations.

That peer-adjusted lens clarifies two things immediately. First, two distinct temperaments beat the league. Aggressive contrarians like **Mike Vrabel** (+0.36% WP per play over six seasons, with zero rogue blunders), **Nick Sirianni**, and **Sean McVay** hunt the 4th-and-4 to 4th-and-6 spots where three-quarters of their peers kick or punt, while disciplined coaches like **Dan Campbell** pile up gains by refusing to blink on 4th-and-short. Second, zooming out rescues Matt LaFleur from caricature. Over six seasons, he grades slightly above a typical NFL coach (+0.05% per play), goes for it well above the league average (47% versus 34%), and Sunday against Buffalo was his only rogue gray-zone blunder in six years.

<figure class="editorial-chart bleed-mobile" data-essay-chart="nfl-coach-leaderboard">
  <div class="editorial-chart-head">
    <p class="editorial-chart-kicker">Peer-Adjusted Coaching Grade</p>
    <p class="editorial-chart-title">Who Consistently Beats the Typical NFL Coach?</p>
    <p class="editorial-chart-sub">Average expected win probability gained or lost per gray-zone play relative to an average NFL staff in the same situation.</p>
  </div>
  <div class="editorial-chart-controls" role="group" aria-label="Coach leaderboard window">
    <button type="button" class="editorial-tab" data-chart-mode="six" aria-pressed="true">2021–2026 (6 Seasons)</button>
    <button type="button" class="editorial-tab" data-chart-mode="three" aria-pressed="false">2024–2026 (3 Seasons)</button>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" role="img" aria-label="Diverging horizontal dot plot of NFL head coaches ranked by win probability over a typical coach"></svg>
  </div>
  <figcaption class="editorial-chart-caption">Minimum 35 qualifying gray-zone plays for 2021–2026 and 20 plays for 2024–2026. Positive values reflect superior ex-ante decision-making independent of whether individual plays converted.</figcaption>
</figure>

## Why Experienced Leaders Overrule Better Math

Even in hyper-competitive sports markets, human decision-makers leave systematic value on the table. Twenty years ago, David Romer demonstrated in the *Journal of Political Economy* that NFL coaches [systematically depart from win-maximizing 4th-down choices](https://ideas.repec.org/a/ucp/jpolec/v114y2006i2p340-365.html). One common pushback is that opponents would adapt if play-calling followed a model too rigidly. On sequential decisions against nature like kicking versus punting, predictability costs nothing once the special teams unit trots out. Even in simultaneous mixed-strategy games like run versus pass, Kenneth Kovash and Steven Levitt found that [NFL play-callers and MLB pitchers fail to randomize cleanly](https://www.nber.org/papers/w15347), exhibiting serial patterns that calibrated probabilistic sampling beats anyway.

The deeper obstacle is psychological and institutional. Studies of [bail judges](https://academic.oup.com/qje/article-abstract/133/1/237/4095198) and [hiring managers](https://academic.oup.com/qje/article-abstract/133/2/765/4430650) repeatedly find that human overrides of statistical models inject salient surface noise more often than genuine private insight. Berkeley Dietvorst, Joseph Simmons, and Cade Massey identified a reinforcing mechanism they call [algorithm aversion](https://marketing.wharton.upenn.edu/wp-content/uploads/2016/10/Dietvorst-Simmons-Massey-2014.pdf): people abandon a superior model after watching it miss once while forgiving noisier human mistakes. Career incentives compound that instinct. In the NFL, losing after punting draws a shrug; losing after a failed 4th-and-5 triggers a week of talk-radio outrage.

<aside class="editorial-pullquote">
  <p>Apply the economics of CEO automation to an NFL head coach on Sunday afternoon, and almost every barrier disappears. The objective function is already written on the scoreboard.</p>
</aside>

In [*Prediction Machines*](https://www.predictionmachines.ai/), Ajay Agrawal, Joshua Gans, and Avi Goldfarb divide high-stakes decisions into **prediction** (estimating probabilities) and **judgment** (weighing competing values when goals conflict). Executive leadership resists automation because corporate strategy consists largely of judgment, balancing near-term margin against long-term brand trust, navigating novel uncertainty, and keeping an organization aligned around contested priorities. On a Sunday sideline, that barrier shrinks dramatically. The rules and 100-yard geometry are fixed, maximizing win probability is unambiguous, and tens of thousands of cleanly labeled plays provide reliable ground truth.

## Invert the Burden of Proof

Even on the sideline, the head coach remains indispensable. Models can't detect an undisclosed hamstring tweak, conjure a new red-zone coverage beater, or hold fifty-three players together across an eighteen-week season. What the evidence calls for is inverting the default.

Instead of treating intuition as the baseline and glancing at an analytics card when convenient, teams should let the calibrated model set the default and require any override to name the exact belief needed to beat breakeven. Follow-up work by Dietvorst and colleagues shows that [giving human experts a bounded adjustment lever](https://ideas.repec.org/a/inm/ormnsc/v64y2018i3p1155-1170.html) sharply reduces algorithm aversion without surrendering calibration.

At 30°F Lambeau, inverting the default turns a rushed fifteen-second headset debate into a single plain question. Overriding Delay + Punt required believing a rookie kicker was better than 61.2% from 59 yards in freezing crosswind—higher than his own indoor projection. Stated out loud, that threshold answers itself. Good models price intuition honestly, freeing decision-makers to spend their judgment on the problems where the trade-offs remain genuinely contested.
