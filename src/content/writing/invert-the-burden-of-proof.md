---
title: "Invert the Burden of Proof: What a 59-Yard Field Goal Teaches Us About Algorithmic Leadership"
summary: "Analyzing Green Bay's freezing 59-yard field goal attempt against Buffalo—and what economics and game theory say about replacing human play callers, managers, and CEOs with probabilistic models."
publishedAt: 2026-12-15
tags:
  - "Data Science"
  - "Decision Theory"
  - "Product Strategy"
  - "NFL"
draft: true
---

<!--
  DRAFT STATUS: Set `draft: false` when ready to publish to apadgett.com/writing.
  Interactive companion lab: /projects/sports-decision-lab
-->

## 1. Fifteen Seconds on the Lambeau Headset

<!-- Hook: Week 14 SNF (Dec 13, 2026), Lambeau Field, Q3 3:20 remaining.
     GB leads Buffalo 30–20, facing 4th-and-11 at the BUF 41 (BUF −2.5).
     LaFleur initially planned to let the play clock expire, take a 5-yard delay-of-game penalty,
     and punt. Instead, a headset discussion convinced him to burn a timeout and send rookie
     Trey Smack out for a 59-yard FG in 30°F air. It came up short, Buffalo took over at own 49,
     scored in 4 plays, and came back to win 40–37.

     Thesis setup: Hindsight is cheap—so what did the ex-ante math say? And if a probabilistic
     model beats elite human decision-makers in moments like this, how far can we push algorithmic
     play calling—or algorithmic executive leadership? -->

## 2. What the Model Actually Saw

<!-- Link readers to the interactive companion: [Sports Decision Lab](/projects/sports-decision-lab) -->

- **Real atmosphere & stadium geometry (`KGRB` METAR):** At Q3 3:20, Green Bay's nearest ASOS station observed **30.0°F**, an **18.0°F dew point**, **29.99 inHg**, and a **9.2 mph SW wind (230°)**—producing a **7.1 mph crosswind** across Lambeau's north–south axis and **1.269 kg/m³ air density (+5.8% denser than a 70°F dome)**. Across 2016–2026 NFL kicks, crosswind penalizes make probability ~45% more per mph than axial wind, and Lambeau's conditions added **+4.0 yards of dome-equivalent distance** (making 59 yards play like **63.0 yards indoors**).
- **Recency bias vs. partial pooling:** Trey Smack was 5-for-5 from 50+ yards indoors or in warm air (including 59 at U.S. Bank Stadium and 58 in 86°F Tampa), but 0-for-2 below 50°F at Lambeau. A hierarchical Bayesian model shrinks his 22-kick sample toward the league prior: **47.5%** make probability (90% CI: **38.0%–56.8%**).
- **The hidden variable—timeout option value:** Most public 4th-down bots evaluate `Kick vs. Punt` *after* a timeout is already spent. Taking the 5-yard delay of game and punting from the BUF 46 costs only **0.20% WP** (touchbacks actually drop from 20.2% to 17.7%). Burning Timeout #1 in a game with a **65.8%** probability of entering the final 4 minutes within one score costs **0.65% WP**—more than 3× the delay penalty—pushing the breakeven make rate from **59.8%** to **63.8%**.
- **Verdict & how it compares across 2026:** **−1.78% EWPA** (90% CI: −2.82% to −0.76%, **0.2%** posterior probability of beating Delay + Punt)—ranking as the **#1 lowest-EWPA gray-zone FG attempt (52–63 yds, non-end-of-half) of the 2026 NFL season**.
  - **The outcome-bias irony:** The #2 lowest-EWPA attempt of 2026 was Green Bay's *own* Week 1 59-yarder indoors at Minnesota (**−1.55% EWPA**, tied with TB's Week 2 59-yarder at 84°F)—except Smack *made* that one. Good outcomes from negative-EV calls quietly reinforce overconfidence.
  - **Same distance, completely different math:** By contrast, when the venue, kicker, and score state align, 56–58 yard attempts are huge winners—such as Houston's Week 12 indoor 57-yarder vs. Baltimore (**+10.17% EWPA**, 67.6% make prob) or Week 1 indoor 58-yarder vs. Buffalo (**+6.09% EWPA**). The gap between **+10%** and **−1.78%** isn't yardage; it's weather physics, game state, kicker skill, and timeout cost.
  - **Selection bias & coaching precedent:** Raw cold-weather averages are further inflated by attempt selection: from opp 40–44, coaches attempt a FG **6.8%** of the time in domes vs. **1.1%** outdoors at ≤35°F, and **85.7%** of freezing 58+ yd attempts occur at the end of a half. Across 2021–2026 in this exact cold outdoor game state, **7 of 7 coaches punted**—including Matt LaFleur himself at Lambeau in 2022.

## 3. Game Theory: Where Models Dominate vs. Where Opponents Adapt

<!-- Address the core counterargument: "If you always follow the model, won't opponents adapt?" -->

- **Sequential decisions against nature (`Kick vs. Punt`):** Once the field goal or punt unit trots out, there is no hidden information left. Predictability does not help the defense stop a punt.
  - **Romer (2006):** Showed in *Journal of Political Economy* that even in hyper-competitive NFL markets, coaches depart systematically from Win-Probability-maximizing 4th-down decisions.
- **Simultaneous mixed-strategy games (`Run vs. Pass`, blitz cadence):** Here predictability *is* punished—yet human intuition is bad at randomizing too.
  - **Kovash & Levitt (2009):** Showed NFL play-callers and MLB pitchers fail to play minimax, exhibiting predictable serial patterns (repeating successes, over-correcting after failures). Sampling from a calibrated probabilistic distribution beats gut feel here too.
- **Where the coach still matters:** Private information invisible to the model (injuries, pre-snap tells, warmups—ironically, Smack's warmups pointed *even harder* toward punting), play invention, teaching, and keeping 53 humans aligned.

## 4. Applying CEO-Automation Research to the Sideline

<!-- Flip the usual analogy: there is already a serious academic literature studying how far
     algorithms can automate or replace high-stakes executive and CEO decisions. Applying that
     exact framework *to NFL head coaches* makes the case even sharper—because an NFL coach's
     in-game decision problem is strictly easier to automate than a CEO's. -->

- **What executive & institutional decision research shows about human discretion:**
  - **Kleinberg et al. (2018):** Bail algorithms substantially outperformed human judges because judges mistook salient surface noise for predictive signal.
  - **Hoffman, Kahn & Li (2018):** Hiring managers who frequently overruled algorithmic test recommendations systematically ended up with worse hires—showing executive discretion often injects bias rather than private insight.
  - **Dietvorst, Simmons & Massey (2015, 2018):** *Algorithm aversion*—leaders abandon a superior model after a single visible miss while forgiving noisier human errors, reinforced by principal-agent career risk (failing conventionally is safer than failing unconventionally). Giving decision-makers a small, bounded adjustment lever dramatically improves adoption without surrendering calibration.
- **Why *Prediction Machines* makes head-coach automation strictly easier than CEO automation:**
  - **Agrawal, Gans & Goldfarb (2018):** *Prediction Machines* frames the limit of CEO automation around **prediction** (estimating probabilities—what models excel at) versus **judgment** (defining the payoff/utility function—what keeps CEOs hard to replace).
  - For a CEO, the hard part *is* judgment: deciding how to weight 12-month margin against 5-year brand trust, navigating Knightian uncertainty with no clean training set, guarding against Goodhart's Law, and aligning thousands of employees around contested goals.
  - **Apply that exact lens to an NFL head coach on Sunday afternoon, and almost every barrier to CEO automation disappears:** the reward function is already settled (`maximize P(win)`), the rules and 100-yard geometry are fixed, and 45,000 cleanly labeled plays per season provide rich ground truth. On 4th downs, clock management, and timeout budgeting, the job is overwhelmingly **prediction**, not contested judgment—so whatever economic case exists for algorithmic defaults in the C-suite applies *with even greater force* on the sideline.

## 5. Invert the Burden of Proof

<!-- Closing synthesis: don't replace the leader—invert the default. -->

- Instead of *"leader follows intuition and occasionally glances at a dashboard,"* the probabilistic model sets the **default** and forces any override to name the exact belief required to clear the breakeven.
- On 4th-and-11 at 30°F Lambeau, that turns a rushed 15-second headset debate into one plain question: *"Overriding Delay + Punt here requires believing Trey Smack is **>63.8%** from 59 yards in freezing crosswind—higher than his dome projection. Do we actually believe that?"*
- Good models don't eliminate leadership; they make the price of intuition explicit—freeing leaders to spend their judgment on the problems where the objective function isn't already written on the scoreboard.

---

## References

- **Agrawal, A., Gans, J., & Goldfarb, A. (2018).** *Prediction Machines: The Simple Economics of Artificial Intelligence.* Harvard Business Review Press.
- **Dietvorst, B. J., Simmons, J. P., & Massey, C. (2015).** "Algorithm Aversion: People Erroneously Avoid Algorithms After Seeing Them Err." *Journal of Experimental Psychology: General*, 144(1), 114–126.
- **Dietvorst, B. J., Simmons, J. P., & Massey, C. (2018).** "Overcoming Algorithm Aversion: People Will Use Imperfect Algorithms If They Can (Even Slightly) Modify Them." *Management Science*, 64(3), 1155–1170.
- **Hoffman, M., Kahn, L. B., & Li, D. (2018).** "Discretion in Hiring." *Quarterly Journal of Economics*, 133(2), 765–800.
- **Kleinberg, J., Lakkaraju, H., Leskovec, J., Ludwig, J., & Mullainathan, S. (2018).** "Human Decisions and Machine Predictions." *Quarterly Journal of Economics*, 133(1), 237–293.
- **Kovash, K., & Levitt, S. D. (2009).** "Professionals Do Not Play Minimax: Evidence from Major League Baseball and the National Football League." *NBER Working Paper No. 15347*.
- **Meehl, P. E. (1954).** *Clinical versus Statistical Prediction: A Theoretical Analysis and a Review of the Evidence.* University of Minnesota Press.
- **Romer, D. (2006).** "Do Firms Maximize? Evidence from Professional Football." *Journal of Political Economy*, 114(2), 340–365.
