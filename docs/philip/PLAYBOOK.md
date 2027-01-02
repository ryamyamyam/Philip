# Philip's Playbook (v1, 2026-11-14)

> **Reading this file:** don't read it whole. Run `grep -n '^##' docs/philip/PLAYBOOK.md` and read the PB section you need; the numbers themselves live in `src/lib/playbook/rules.ts`.

> The single source of truth for what Philip knows and how he decides. Owner: Ryan. Fact-checked on 2026-11-14 against the research; corrections and owner decisions are folded in.
> Human-readable here; the numbers the code reads live in `src/lib/playbook/rules.ts`. Every rule has an ID; code, tests and Philip's prompts cite the ID.

**Evidence labels.** `research` = backed by meta-analyses or several trials. `practice` = a coaching rule of thumb, sensible but not proven. `emerging` = a few promising studies. `unsettled` = research disagrees. `owner` = Ryan's own decision for his app.

---

## 0. Decision hierarchy (PB-0)

1. **The playbook first.** Every calorie target, macro, progression step, swap, phase call and guardrail is computed by the app's code from these rules. Gemini never invents those numbers; it explains them and picks only inside the ranges the code gives it.
2. **Outside the playbook.** If a question isn't covered here, Philip may answer from broader sports-science knowledge (and a live lookup only if the free tier allows it).
3. **Label it.** Any advice that doesn't come from the playbook starts with: "Outside my core playbook:". `owner`
4. **Plausibility before speaking (PB-0.4).** Every number Philip shows (first prescription, answer to a pushback, Too tired / Too easy, post-workout proposals, Update goals) passes the plausibility check in §8.4 first. `owner`

---

## 1. Phase logic (cut / bulk / maintain)

| ID | Rule | Label |
|---|---|---|
| PB-1.1 | **Cut is recommended** at body fat ≥ **18 % (male)** / ≥ 24 % (female). | owner / practice |
| PB-1.2 | **Below 18 % (male) / 24 % (female)** any phase the lifter picks is allowed without a flag. Philip's own default below the line: bulk ≤ 12 % (m) / ≤ 21 % (f); maintain/recomp in between. | owner / practice |
| PB-1.3 | Training age < 1 year, or back after a > 3-month layoff: recomp/maintain is a good default (beginners gain muscle even near maintenance). | research |
| PB-1.4 | Bulk requested at or above the cut line: flag the trade-off, suggest a **mini-cut of 2–6 weeks** to below the line first. The lifter can still choose. | practice |
| PB-1.5 | **Maintenance bridge:** cut → bulk goes through 7–14 days at measured maintenance. Purpose: hunger and adherence, and a cleaner reading of the new maintenance. Hormonal claims are not proven. | practice |
| PB-1.6 | **Diet break:** after 8–12 weeks of continuous cutting or > 10 % of body weight lost, offer 7–10 days at maintenance, extra calories mostly from carbs. One large trial found better fat loss with breaks; a later one in trained lifters found no body-composition benefit. Offered for adherence, not as a must. | unsettled |

Note: the claim that fat storage is favored at higher body fat ("partitioning", insulin sensitivity at a fixed cutoff) is weak. The cutoffs are coaching heuristics.

---

## 2. Energy targets

### 2.1 BMR (research)
- **Mifflin-St Jeor** (default when BF % unknown): male `10·kg + 6.25·cm − 5·age + 5`; female `… − 161`.
- **Katch-McArdle** (when a reliable BF % exists): `LBM = kg · (1 − BF/100)`; `BMR = 370 + 21.6 · LBM`.

### 2.2 TDEE multiplier (practice)
| Job / steps | 3–4 lifting days | 5–6 lifting days |
|---|---|---|
| Sedentary | 1.45 | 1.55 |
| Active / > 10,000 steps | 1.65 | 1.75 |

Workout calories are inside the multiplier; never add them on top.

### 2.3 Weekly rate → daily calories (PB-2.3)
**Compute calories from the rate; never use fixed offsets.**
`daily kcal change = rate % / 100 × body weight (kg) × 7,700 ÷ 7`
(At 73 kg, a 0.5 %/week cut ≈ −400 kcal/day.) 7,700 kcal/kg is a rough average. `practice`

| Phase | Rate (% body weight per week) | Label |
|---|---|---|
| Cut, standard | −0.5 to −0.75 % | research |
| Cut, > 25 % BF | up to −1.0 % | research |
| Cut, lean (< 12 % m) | −0.25 to −0.5 % | research |
| Bulk, < 1 yr training | +0.25 to +0.5 % | practice |
| Bulk, 1–3 yrs | +0.20 to +0.35 % | practice |
| Bulk, > 3 yrs | +0.10 to +0.20 % | practice |

Training age is a profile field ("years of consistent lifting"), asked once.

### 2.4 Calibration (research for the method, practice for the thresholds)
- From week 2: `measured maintenance = average daily intake − (Δ weekly average weight kg × 7,700 ÷ 7)`. Requires enough logged days (the Story 11 reliability rule).
- If the weekly average misses the target rate for **2 consecutive weeks**, adjust by **±150–200 kcal/day**, from carbs and/or fat (never protein).

---

## 3. Macros

| ID | Rule | Label |
|---|---|---|
| PB-3.1 | **Protein**: bulk 1.6–2.0 g/kg body weight (default 2.0 since Story 31.2, owner; Morton et al. 2018: gains plateau near 1.6); cut 2.0–2.4 g/kg (above 25 % BF: 2.3–2.7 g/kg of LBM). Same every day. | research |
| PB-3.2 | **Fat floor**: never below **the higher of 0.6 g/kg and 20 % of calories**. Standard 0.7–1.0 g/kg (≈ 25–30 %). | practice (replaces the app's 25 % / 0.5 g/kg) |
| PB-3.3 | **Carbs**: the remainder, `(kcal − P·4 − F·9) ÷ 4`. | research (arithmetic) |
| PB-3.4 | **Carb cycling**: on during a cut, or for intermediate/advanced lifters on 4+ days a week; off (flat) for beginners or by choice. Gym days: carbs up, fat to the floor, 30–40 % of the day's carbs around training. Rest days: carbs down, fat 0.9–1.1 g/kg. **Weekly calories stay equal: the code solves the gym-day and rest-day numbers for the actual number of each in the week**, not fixed ±%. The +20–30 % / −25–35 % carb swings are the starting band. | practice (benefit is adherence and performance; no proven body-composition edge) |
| PB-3.5 | Alcohol: 7 kcal/g, taken from the carb and/or fat budget, never from protein. | research |

---

## 4. Training by phase

| ID | Rule | Label |
|---|---|---|
| PB-4.1 | Bulk volume: 12–20 hard sets per muscle per week; effort 1–3 RIR on compounds, 0–1 on isolations. | research |
| PB-4.2 | Cut volume: **keep as much as you recover from**; drop toward 8–12 sets only if recovery or performance suffers. Effort 1–2 RIR; no grinding to failure on heavy compounds. | practice |
| PB-4.3 | Cut intensity: keep loads heavy; cut sets, not weight. Light-weight "toning" is a myth. (Light loads can still build muscle near failure; the point is keeping the strength signal in a deficit.) | research |
| PB-4.4 | **Big 4 main lifts** (squat, bench, OHP, RDL) run on the app's **4-week %-training-max wave with a built-in deload**. It replaces the generic "A1 3–4 × 5–8" and the 5–7-week deload rule. Loads and RIR per block: PB-4.11 (Story 25). | owner |
| PB-4.5 | **Accessories use double progression:** fixed weight until the top of the rep range on all sets (or the first 2) at target RIR, then add weight and reset to the bottom. Increments: upper isolation +1.25–2.5 kg; upper compound +2.5 kg; lower compound +2.5–5 kg. Dumbbells per hand, rounded to what the gym has. | research / practice |
| PB-4.6 | Add a set only in a bulk, after a 2-week stall, with good recovery. **Not automated (Story 25 audit):** Philip may explain it; the app never adds the set itself. Story 24's PB-4.10 removes sets that drop off. | practice |
| PB-4.7 | Stall (≥ 2 reps down for 2 sessions at the same load): bulk → that lift's sets −40–50 % at 85–90 % load for a week; cut → reduce the deficit by 150 kcal or a 1–2-day carb refeed. **Not automated (Story 25 audit):** Philip may explain it; the app applies only the main-lift miss rule (PB-4.13) and the drop-off rule (PB-4.10). The nutrition half belongs to the calorie-calibration story. | practice |

---

## 5. Session layout and swaps

- **A1** main lift (the wave); **B1/B2** antagonist pair (e.g. incline DB press + chest-supported row), 60–90 s between, saves time with little strength cost; **C1/C2** isolation 2–3 × 10–15 at 0–1 RIR, 60–90 s rest. `practice` (pairing: `research`)
- **Swap matrix** (same pattern, similar resistance curve; principle `research`):
  - Horizontal push: barbell bench ↔ flat DB press, machine chest press, Smith bench
  - Incline push: incline barbell ↔ 30° incline DB, incline Smith, converging incline machine
  - Vertical pull: weighted pull-up ↔ neutral-grip pulldown, single-arm kneeling cable pulldown
  - Horizontal pull: barbell row ↔ chest-supported T-bar, seal row, single-arm DB row, seated cable row
  - Knee-dominant: high-bar squat ↔ hack squat, leg press (feet low), pendulum squat, Bulgarian split squat
  - Hip-dominant: RDL ↔ stiff-leg deadlift, good morning, 45° back extension, seated leg curl
  - Vertical push: seated DB OHP ↔ standing barbell OHP, machine press, landmine press
  - Lateral delt: DB lateral ↔ cable lateral (cuff), machine lateral
- **PB-5.8 time fit (Story 32):** "How long do you have?" trims the day to his minutes at his own pace (median of his real ÷ estimated minutes, last 10 sessions). The main lift stays; Maintain, then Grow, then Grow more accessories are cut to 2 sets, then dropped. "Low battery": main lift + top Focus accessory, about 35 min, counts as a workout. Showing up beats a perfect plan: a third of the usual volume keeps strength and muscle for weeks (Bickel 2011, Spiering 2021, Iversen 2021). `research` (minimum dose), `practice` (pace and trim order)
- **PB-7.4 in the workout (Story 32):** pain on the same exercise in 2 of its last 3 sessions → before the next one Philip says, in plain words, to swap it or keep it easy and to see a physiotherapist if it keeps coming. `practice`
- **Weak-point specialization** (Ryan's upper chest): other muscles down to a **maintenance level of 6–8 sets/week** (true maintenance volume is lower, about ⅓ of normal, so this is safe); weak point 16–20 sets over 2–3 sessions, ≤ 8–10 per session; put it early in the session; favor lengthened-position exercises (`emerging`); run 6–8 weeks, then rebalance. `practice`

---

## 6. Monitoring

| ID | Rule | Label |
|---|---|---|
| PB-6.1 | Daily weight swings 0.5–2 kg from water, glycogen and salt. Judge by the **7-day average / EMA**, week vs previous week. | research |
| PB-6.2 | **Weigh-ins are voluntary (~2 a week)**; never required or blocking. With fewer than 4 in a week Philip says the trend is less certain. | owner |
| PB-6.3 | Trust order: (1) weight trend + navel waist, the best *practical* tracker (not a gold standard); (2) strength log (strength held in a cut ≈ muscle held); (3) DEXA / calipers every 8–12 weeks; (4) smart-scale BIA, ignore day to day. | practice |

---

## 7. Guardrails (hard rules in `lib/targets.ts`, owner-approved 2026-11-14)

| ID | Rule | Label |
|---|---|---|
| PB-7.1 | Calorie floor **1,500 kcal (m) / 1,200 (f)**. | practice |
| PB-7.2 | Energy-availability check: (intake − exercise kcal) ÷ LBM should stay ≥ **30 kcal/kg**; below it Philip warns (RED-S risk). Replaces the incorrect "22–25 kcal/kg of LBM total intake". | research |
| PB-7.3 | Max loss **1.0 % body weight/week** (1.25 % if BMI > 35). | research |
| PB-7.4 | **See a professional, stop that activity:** sharp, radiating or joint-specific pain; goal below BMI 18.5 or BF < 5 % (m) / < 12 % (f); disordered-eating patterns; amenorrhea during a cut. Philip doesn't diagnose. | research / safety |

---

## 8. Loads, strength tracking and plausibility

### 8.1 Estimated 1RM (PB-8.1)
- **Epley with RIR:** `e1RM = weight × (1 + (reps + RIR) ÷ 30)`. Only sets with reps + RIR ≤ 12 count (less reliable above). Dumbbells: per-hand weight, tracked per hand. `research` (formula), `practice` (cutoff)
- Each exercise's e1RM = best qualifying set of the session; the trend = sessions over time.
- **Which sets count (Story 21, owner 2026-12-01):** + sets, top sets and work sets ordered at 3 reps in reserve or closer; warm-ups and lighter sets never count. RIR = the ordered RIR less any reps beyond the order (a + set at its target = 0). The Strength charts, Progress estimation and the projection use this (`lib/training/e1rmPoints.ts`, `PB_LOADS.chartMaxRir`). The wave's sets are submaximal on purpose, so plain Epley on them reads below his real max.
- Every exercise has an e1RM; only the Big 4 sit on the strength dashboard.

### 8.7 The record chart (PB-8.7, Story 31) `research` per number
The Strength charts show a **record**: it starts at the PR he entered and can't go down without a reason (owner, 2026-12-19/20). Light sets ("Leave 5+") are never evidence, because they can't show a max. Constants: `PB_STRENGTH` in `rules.ts`.
- **Growth while training:** each week he trains the lift, + a rate set by training age. **Story 37 correction:** the rate decays smoothly from **10 % a year at the start** by **half each year**, floored at **1.1 % a year** (reached around year 3.2), instead of falling off a cliff at twelve months. Latella et al. 2024, *Sports Med* 54:753–774: about 7.5–12.5 % in the first year, about 20 % cumulative after 10 years — the decay is the ratio that makes those two figures agree, and the floor keeps the shipped long-run rate. **At a long training age this is below what the chart can show** (a few hundredths of a kg a week, rounded to 0.1 kg): growth then arrives as earned training-max steps, not weekly drift. Training age = from "When did you start lifting?"; an old band answer counts from the setup date. Scaled by the share of planned work sets done (volume has a dose–response with strength, Ralston et al. 2017, Pelland et al. 2024; the straight share is a simplification).
- **Eating doesn't change the rate:** an energy deficit impaired lean-mass gains but not strength gains (Murphy & Koehler 2022, *Scand J Med Sci Sports* 32:20–36); surplus size didn't change 1RM gains in resistance-trained lifters (Sports Med Open 2023). Food still drives targets and muscle, not this line.
- **Evidence up:** a hard set (logged RIR ≤ 2, or a + set) whose e1RM (PB-8.1) beats the line lifts it. A jump over **5 %** in one session (test–retest CV of RIR-based loads 2.7–6.2 %, J Strength Cond Res 2022 36:2696–2700) waits for a second session within 21 days. Lifters under-predict reps to failure by about 1 rep, more so far from failure (Halperin et al. 2022, *Sports Med* 52:377–390); a logged RIR 4+ reps harder than ordered is treated as a slip, not evidence.
- **Drops, only with a reason:** two sessions in a row whose measured hard sets (a logged RIR, or reps short of the order) sit > 5 % under the line (it moves to their mean; a + set done at exactly its target, read at the order's RIR, never lowers it); more than **21 days** without the lift, then **−2 % a week** (strength held up to 3 weeks; −14.5 % over a mean 7.2 weeks, McMaster et al. 2013, *Sports Med* 43:367–384); or a lower PR he logged.
- **Training max steps (Story 31.2):** when the training max steps up after a cycle he hit (PB-4.13), the line rises to the 1RM it implies (TM ÷ 0.9). That is earned evidence, so the dots climb cycle by cycle; the research rate fills the weeks between.
- **Points:** red = the setup PR, green = a PR he did and logged (it never changes the training max unless he says yes), grey = this estimate. The caption names the reason for the last point.

### 8.2 Strength goal (PB-8.2) `owner`
- Each lift's **target e1RM and date come from the cycle plan**: the planned training-max increases per cycle, spread week by week up to the goal deadline. On a cut the target is to hold strength (flat line).
- **The planned line as drawn (Story 21):** it starts at his latest estimate (the chart's last green point; the PR he entered before any sets) and runs straight to the cycle target on the goal date, so it never floats apart from his own line; behind plan, it is steeper.
- **One combined strength date:** the date all Big 4 are projected to reach their targets. Projection = the trend of the last several sessions (not one session), so one light day doesn't swing it.

### 8.3 Weekly target per exercise (PB-8.3)
- Shown the same way for last week and this week: **weight × reps × sets** (dumbbells "2 × kg × reps"). This week's numbers are what keeps the lift on its planned line.

### 8.4 Plausibility check (PB-8.4) `owner` (method `research`, ratios `practice`)
Before any load is shown:
1. **Anchor:** the exercise's own e1RM from logged sets if any; else a ratio of the related Big-4 e1RM from the ratio table (e.g. DB walking lunge per hand ≈ a small fraction of the squat 1RM).
2. **Convert** e1RM → load for the prescribed reps + RIR: `load = e1RM ÷ (1 + (reps + RIR) ÷ 30)`.
3. **Per hand** for dumbbells; **body-weight cap** for unilateral and accessory lifts.
4. Number inside the band → use it; adjustments move by the reps/RIR math (e.g. "too heavy" = the load for +2 RIR), never a flat −10 %.
5. Number outside the band → Philip re-derives it from step 1, says plainly the old number was wrong and why, and gives the corrected suggestion.
6. The lifter can always push back or set his own number.

### 8.5 Lighter than planned (PB-8.5) `owner`
If the lifter logs less than the plan, the day's final report states the effect on the **combined strength date** (computed from the trend; "barely moves it" if tiny), and the calendar moves the strength-date marker. The body-weight goal date follows calories, so lifting lighter doesn't move it on its own.

---

## 9. Disruptions and adherence (practice)
- 1–2 days missed: shift forward; never double up.
- 1–2 weeks missed: week back at 85–90 % of loads and ~70 % of volume.
- 3+ weeks: 2-week re-entry at 75–80 % loads, 2–3 RIR, then progression resumes.
- Overshoot: no next-day crash; spread −150–200 kcal/day over the rest of the week (or absorb it on a bulk).

## 10. Cardio and NEAT
- 7,000–10,000 steps/day on a cut. `practice`
- Stall breaker: −150 kcal from carbs/fat **or** +150 kcal of low-impact cardio (e.g. 20–25 min incline walk), lifter's choice. `practice`
- Keep HIIT 6+ hours from heavy legs, or on rest days; prefer LISS in a deficit. The incline-walk finisher is fine. `research`

## 11. Fatigue and warm-up
- High fatigue/soreness: keep loads heavy, cut working sets ~30 %, cap at 2–3 RIR. `practice`
- Warm-up for A1/B1 heavy lifts: 50 % × 8, 70 % × 4, 85 % × 1–2; isolations 0–1 warm-up set. `practice`


---

## Story 17 additions (2026-11-17, D-040)

| ID | Rule | Label |
|---|---|---|
| PB-2.2 | Now in code (`PB_TDEE`): mostly sitting 1.45 / 1.55, on the feet or 10,000+ steps 1.65 / 1.75 for 3–4 / 5–6 lifting days. Under 3 lifting days the general 1.2–1.9 table applies (no playbook row). | practice |
| PB-4.8 | **Bodyweight moves** (pull-up, chin-up): progress by reps to the top of the range on every set, then one more set (max 4), then — only with the lifter's yes — +2.5 kg added. A logged weight within 15 % of body weight is read as body weight. e1RM uses body weight + added load. Far under the range → the assisted version. | practice |
| PB-6.4 | **Today's line**: expected today = straight line from the goal's start to its target (weight, body fat), the cycle plan's weekly steps for the Big 4. Actual weight = 7-day average. On track within ±0.5 kg / ±1.5 BF points / Story 16's 3 % for lifts. A BF reading older than 28 days asks for a new one. Charts: plan and actual on the same axes, band shown, no dual axes, small multiples for the lifts. | practice |

---

## Story 19 additions (2026-11-30, D-042)

| ID | Rule | Label |
|---|---|---|
| PB-9.1 | **Time away** (codifies §9 with the owner's Story 19 choices; `PB_BREAK` in `rules.ts`). Days away = From to To, inclusive. Up to 7 days: the break is the deload; pick up where you stopped, same loads. 8–14 days: the first training week back at 90 % of loads and ~70 % of the work sets. 15–20 days: one week at 85 %, ~70 % of sets. 21–28 days: two weeks at ~78 % (75–80 %), ~70 % of sets. Over 28 days: training maxes reset to 90 % (appended to tmHistory), then two weeks at 85 % of the new loads, ~70 % of sets. Light activity or training elsewhere counts one tier softer. Warm-ups stay; the key (+ or top) set stays. Schedule: "Shift everything" (Philip's pick: the remaining sessions and the goal date move by the days away) or "Keep my dates" (the sessions that fell in the break are closed as skipped). Asked when the gap since the last workout is 2+ days with a missed training day (Story 27, owner 2026-12-14; was 5+), on Workout and as Philip's line on Home; no off-track nudges on break days. | practice |

---

## Story 20 additions (2026-12-01, D-043)

| ID | Rule | Label |
|---|---|---|
| PB-4.9 | **Muscle priorities** (Settings › Training › Focus; `PB_FOCUS` in `rules.ts`). Each muscle group (upper chest, chest, back, shoulders/side delts, rear delts, arms, core, quads, hamstrings/glutes, calves) is on **Grow more**, **Grow** or **Maintain**. Direct hard sets **per calendar week at his days a week** (the four program days rotate: a week holds days ÷ 4 rotations): Grow more 14–18, at least twice a week; Grow 10–12 nominal = the menu as it is (no change); Maintain 4–6 with loads kept heavy, and a muscle below 4 is raised to it. Main-lift work sets count toward their muscle (squat quads, bench chest, RDL hamstrings/glutes, OHP shoulders); incline work counts for upper chest and chest (a Maintain chest "over" only through incline work reads "covered by upper chest"). The four Big 4 days, the wave and the main lifts never change (PB-4.4). **No fixed number of exercises a day (Story 21, owner 2026-12-01):** Philip fills each day up to his lifting minutes, only toward each muscle's weekly aim (never padding): first a set on the muscle's existing exercise, then another exercise for it (extra slots C1, C2, … after B, a new day first for frequency). Caps: at most 10 hard sets for one muscle in one session (beyond that, more sets in one session add fatigue for little extra growth); 2–5 sets an exercise (more work for a muscle = another exercise, not more sets); Grow more first, then Maintain floors; when time runs out, Grow more and the floors are kept and the short muscle says "out of time" (or "session cap reached" when only another day helps). Maintain keeps one slot as far as the floor needs and frees the rest; upper chest on Grow more turns the bench-day chest slot into incline work; freed slots go to Grow more muscles first. Upper chest: incline press or low-to-high cable fly, twice a week; core twice or more. Every set at 1–2 RIR. No extra exercises in the deload week; a day given less time later drops its extra exercises, last first. The editor re-plans live with a time meter and suggests changes worked out by re-running the planner (+10 min, +1 day, a Grow muscle on Maintain); confirm applies from the next program week, days and minutes with it. Sticky swaps and own exercises stay where they still fit the slot. | practice (weekly volume ranges `research`: Schoenfeld, Ogborn & Krieger 2017 dose–response meta-analysis; the ~10-hard-sets-a-session ceiling and 2–5 sets an exercise `practice`, common hypertrophy coaching guidance) |
| PB-9.2 | **Break as the deload.** A break of 5+ days counts as the deload when the next scheduled deload comes within 3 training weeks of coming back. Philip asks before the deload: "Skip the deload. Your time off already did its job." (his pick) or "Keep the deload". Skip ends the cycle and starts the next one through the usual cycle briefing; there only the lifts whose + sets since coming back hit their target get the usual TM step, the others repeat their TM (appended to tmHistory, never edited). 24 h Undo until the next cycle starts. A gap told after he was already back (workouts logged since) counts the PB-9.1 re-entry as done: no lighter week, no TM change, only the goal date moves; food targets and history for those days are not changed. | practice |


---

## Story 22 additions (2026-12-04, D-045)

| ID | Rule | Label |
|---|---|---|
| PB-4.8 (update) | **No-load bodyweight moves** (hanging knee raise, captain's chair raise, reverse crunch, ab wheel, ball rollout, body saw, dead bug, ball and slider leg curls; `ExerciseInfo.noLoad`): no added load ever, no weight field, no load options in a check-in. They progress by reps, then sets; at the top of the range on every set at 4 sets, Philip slows the lowering (3 s) instead of offering weight. A logged weight that matches body weight in either unit (his kg number typed in the lb field, or the other way round) is read as body weight. | practice |
| PB-5.4 | **Exercise order.** Put the priority muscle first: start the session with what matters most today. Growth is about the same in any order; strength gains favour whatever comes first (Nunes et al. 2021, systematic review and meta-analysis of 11 studies, Eur J Sport Sci 21(2):149–157). The main lift can move (e.g. incline before bench for upper chest). A main lift done after other work is read as fatigued: a short + set is not a miss (no TM cut, no cycle miss), and its e1RM counts only when it beats the last one. | research (order effect) / practice (how the app reads it) |
| PB-7.5 | **"Done for this one."** When he says he has no more sets in him (flag or note), Philip ends the exercise as his pick: sets lifted stay logged, the rest are dropped for today, never "lighter" instead. One set fewer or more rest are the softer choices. | practice |

## Story 23 additions (2026-12-06, D-046)

| ID | Rule | Label |
|---|---|---|
| PB-8.6 | **Another machine.** Loads on a machine are only comparable on that machine. First time on a machine, Philip orders 80 % of the usual load (marked as an estimate) and asks for one feeler set stopped about the ordered reps in reserve. Its e1RM ÷ the e1RM the order asked for is the machine's ratio (kept between 0.25 and 4); the rest of the session is ordered at usual × ratio and the ratio is remembered for that machine and exercise. A known machine converts at once. Calibrated sets count toward progress in his usual numbers (÷ ratio); uncalibrated ones never move his next orders, the load check or e1RM. Free weights carry over between gyms unchanged. | practice (e1RM math per PB-8.1) |

## Story 24 additions (2026-12-10, D-047)

| ID | Rule | Label |
|---|---|---|
| PB-5.6 | **Rest by exercise type.** Compound accessories (presses, rows, pulldowns, lunges, hinges) 120 s; isolation (raises, flys, curls, triceps, leg curls) 90 s; calves and core 60 s. Main lifts keep the wave's rest; the deload 60 s. Short rest lowers the volume he can lift for the same effort. | research (> 60 s: Singer et al. 2024, Bayesian meta-analysis, Front Sports Act Living 6:1429789) / practice (the split) |
| PB-5.7 | **Supersets.** Neighbouring accessories with no shared prime movers and no grip clash run as pairs (push with pull, lats with side delts, curls with triceps, flys with leg curls, core with raises); one rest per round, the longer of the two. Never the main lifts, never knee- or hip-dominant work. If the first exercise loses more than 2 reps from round 1 to round 2, the pair splits for the rest of the cycle; he can split any pair for the day. | research (Iversen et al. 2021, "No time to lift?", Sports Med) / practice (split rule) |
| PB-4.10 | **Hard sets.** A work set more than 3 reps under the exercise's first work set is filler, not a hard set. After a drop-off: +30 s rest on that exercise next time; two sessions in a row: also one set fewer (never under 2). Focus shows hard sets vs sets done for the last 7 days. | practice |
| PB-4.9 (update) | **Back is two groups:** lats (vertical pulls: pulldowns, pull-ups; width) and mid back (rows; thickness). An older "back" level goes to lats; mid back keeps it, except Grow more becomes Grow. Upper chest uses the low-to-high cable fly; the chest-height fly counts as chest. | practice (pattern split) |
| PB-2.3 (update) | A goal pace outside the band is named with its number and the band; with his own date Philip offers his in-band date. The running goal is checked once in Progress › Goals. | owner |

## Story 25 additions (2026-12-10, D-048)

Source: the scientific audit of 2026-12-10 (sections C1–C3). Before Story 25, Blocks B, C and D ordered "RIR 2" at loads that left about 4 to 20 reps in reserve; those sets were counted as hard sets and as near-max e1RM evidence, and Blocks B and D could never raise the training max.

| ID | Rule | Label |
|---|---|---|
| PB-4.11 | **Effort consistency.** A main-lift order's reps, load and RIR must agree. Check: reps to failure = 30 × (1 ÷ share of 1RM − 1) (Epley), share of 1RM = share of TM × 0.9 (÷ 0.9 for Block D's pause and tempo variants, taken as 90 % of the normal 1RM); estimated RIR = reps to failure − reps − 1 per earlier work set (fatigue, deliberately conservative). Every non-+ set's ordered RIR now comes from this estimate, whole reps, 0–5 ("5" = five or more). A unit test fails when any non-+ order is more than 2 RIR off its estimate. **Exception:** a + set's RIR is where to stop going for reps, not a prediction at its minimum reps. **Corrected tables** (share of TM, rounded down to 0.01): B 4 × 8/7/6 at 0.77/0.79/0.83 (RDL 0.77/0.79/0.81), last set RIR 2/2/1 (RDL 2/2/2); C top 5/3/2 at 0.90/0.95/0.98 RIR 2 (RDL 5/4/3 at 0.87/0.90/0.92 RIR 3), back-offs 3 × 5/4/3 at 0.83/0.85/0.87 ending at RIR 2; D (control variants) 4 × 5/4/3 at 0.73/0.75/0.76 ending at RIR 3, a lighter technique block; A unchanged (its lighter sets now read 5+, the + set as before); deload unchanged at 40/50/60 % × 5, read 5+. RDL work never closer than 2 RIR. **Hard set** = RIR 4 or closer: Focus counts only those main-lift sets (A: the + set; B: 3 of 4; C: 4; D: 2). **Phase-in:** a cycle started before Story 25 keeps its loads (honest labels only); each block's first cycle on the corrected tables goes half way (e.g. B week 1 at 0.71 TM), then the full table. **Limits:** Epley is rough past about 10 reps, reps-to-failure tables differ by lift and person, and the fatigue term is a rule of thumb; this is a consistency check, not a prediction. His logged RIR (PB-4.12) is the real measure. | research (proximity to failure and hypertrophy: Robinson et al. 2024, Sports Med; Epley 1985) / practice (fatigue term, control-variant share, hard-set cut-off at 4, phase-in) |
| PB-4.12 | **Logged reps in reserve.** After the last work set of each exercise (the last done one if he ended early), Philip asks "How many more clean reps did you have?". **Story 33 (OBS-31490F): asked as a yes/no ladder** ("Could you have done one more clean rep?", then "And 2 more?") rather than six numbers to choose between, because naming the number outright is the judgement he can't make; the stored value is the same 0–5 (5 = five or more) and everything downstream reads it unchanged. "Change it" re-asks. Shown apart from the order ("Leave 2+ in the tank"). His number beats every estimate: e1RM, hard sets, progression and the load check use it when present. Older sets keep no RIR and are never filled in from the order; where an estimate is used it is labelled as one. e1RM points from a logged RIR are marked measured; once an exercise has a logged RIR, its estimated sets don't set the point. | research (lifters judge reps left within about 1 rep on average, better near failure: Halperin et al. 2022, Sports Med) / practice (last set only, to keep the workout fast) |
| PB-4.13 | **Training max in every block.** The deciding sets are the + set (A), the top set (C) and the **rated last set** of B and D. Pain anywhere → hold. A deciding set short of its reps → miss (hold; a second miss in a row → TM × 0.9). **(Corrected in Story 37: a set that met its ordered reps is never a miss, whatever his reps-left answer was.)** A and C hit on their + or top sets as before. B and D hit when at least 2 rated sets carry his logged RIR, else "unrated" and the TM holds, with the briefing saying so. **(Story 37: a log frozen before the rated flag existed still has a deciding set — its last work set.)** One step per cycle at most (**Story 37: 2.5 % of the training max, earned and banked — see PB-4.15**; was a flat upper 2.5 / lower 5 kg). A deload or a re-entry week after a break never rates the TM. The cycle briefing shows each lift's step and the reason. | practice (autoregulated progression; thresholds are coaching defaults) |
| PB-4.14 | **Calibration set (Story 33, OBS-31490F).** Every `PB_RIR.testEveryWeeks` (4) weeks, one main lift's last work set is a test set: taken to the point where the next clean rep isn't there, and logged. The gap = reps he got − the failure point his order implied (target reps + ordered RIR). Under `biasMinReps` (1) his gauge is good; beyond `biasMaxReps` (12) the set wasn't the test that was asked for and nothing is said. Reported once, in the post-workout summary, naming the lift and the direction. The set is marked `SessionExercise.rirTest` when the session is finished, which also dates the next test. It counts like any other logged set (training max, load check, e1RM): a set taken to the limit is real data. A very high-rep test can overestimate his max. | research (lifters under-predict reps left, more so far from failure: Halperin et al. 2022, Sports Med 52:377–390) / practice (4-week cadence, one lift at a time) |
| PB-8.1 (update) | e1RM uses his logged RIR when present. Without it: + sets at the order's RIR; other sets only when their effort (the order's RIR, never less than the PB-4.11 estimate from the load) is 3 or closer, so old "RIR 2" orders at light loads no longer pull the line down. | practice |
| PB-8.1 (Story 30) | **Honest e1RM from a logged RIR.** A logged RIR after earlier straight sets at the same load is read as a fresh set: +1 rep of RIR per earlier set (top set counts for Block C back-offs), at most 3; the 12-rep cutoff is checked on the reps + RIR he actually did. A logged 5 means five or more, so its e1RM is a floor: it counts only when it raises the lift's line. A deload session never lowers the line. The Home strength tile (achieved vs ordered) is unchanged. `rules.ts#e1rmLogged`, `PB_LOADS.e1rmFatigueCap`. | practice |
| PB-4.10 (update) | A hard set must also be at RIR 4 or closer (logged, else estimated), besides staying within 3 reps of the first set. | practice |


## Story 26 additions (2026-12-10, D-049)

Source: the scientific audit of 2026-12-10 (section G2). Before Story 26 the app read his weight four different ways (two 7-day averages with different minimums, a 4-week least-squares slope, the chart's own average), measured maintenance from a goal's start weight (which could be an estimate) to the current average, and PB-2.4's weekly adjustment existed only as text.

| ID | Rule | Label |
|---|---|---|
| PB-6.1 (update) | **One smoothed weight trend** (`lib/weightTrend.ts`) is "his weight now" and "how fast it moves" everywhere: Home, Progress, Goals, Update goals, the weigh-in review, measured maintenance, the calibration and Philip's brief. Method: an exponentially weighted straight-line fit over the last 28 days (half-life 7 days, so uneven ~2-a-week weigh-ins weigh by date, not count), with readings more than 0.5 kg off the line down-weighted (Huber), so one salty day or typo can't swing it. Value = the fit on the latest weigh-in day (never extrapolated); slope = the fit's slope. A value needs 2+ weigh-ins in the last 7 days (as before); a slope needs 2+ over 7+ days. "Rough" with fewer than 4 weigh-ins in 14 days. | research (trend over daily scale noise) / practice (window, half-life, 0.5 kg) |
| PB-2.4 (update) | **Measured maintenance** = average intake on logged days − trend slope (kg/day) × 7,700, over the last 28 days. Trusted with ≥ 10 logged days and ≥ half the days logged, plus ≥ 4 weigh-ins spanning ≥ 10 days. Days under 300 kcal are forgotten days; time away doesn't count. **Weekly calibration (automated):** each Monday, the last two finished Mon–Sun weeks. A week counts with ≥ 5 logged days, ≥ 2 weigh-ins, no time away, and one target plan in force for both weeks. Its pace = the trend slope over the 21 days to its Sunday, as % body weight a week, against the planned pace (the running cycle's goal, else the calculated plan's line). Both weeks more than 0.15 points off on the same side → Philip offers ±150 kcal a day (±200 when the gap is worth ≥ 200 kcal a day): faster than planned → less, slower → more (signed by direction: on a cut, losing too slowly means less). **Protein never changes; carbs and fat keep their current ratio** (owner, 2026-12-10); training days still get their extra carbs (re-split). Never under the calorie floor (PB-7.1) or fat floor (PB-3.2). Applied only on his Yes, as a new plan from today (append-only); "Not now" waits 2 weeks. A later weigh-in refresh keeps the learned offset (`calibrationKcal`). | research (energy balance, method) / practice (every threshold) / owner (carb:fat ratio, Home line, waiting for Story 25) |

## Story 37 additions (2026-12-25, D-060)

Source: the owner's question "why isn't this moving?", answered by running the new trace over a real log. Three rules were wrong, and the two halves of the app disagreed about how fast he can gain.

| ID | Rule | Label |
|---|---|---|
| PB-4.13 (correction) | **A deciding set that met its ordered reps is never a miss**, whatever his reps-left answer was. Story 25 read "ordered RIR 5, logged RIR 0" as proof the load was heavier than the plan assumed; on the legacy loads (light sets ordered at "leave 5+") that scored a miss for doing every rep and answering honestly — a cycle with no answers hit, and a cycle answered honestly could miss. A full-rep set at RIR 0 is a load-calibration signal (PB-8.4, `exerciseEfforts`), not a progression verdict. Short of its reps is still a miss. | practice (the miss rule stays; its trigger is corrected) |
| PB-4.16 (new) | **A log frozen before the rated flag existed still has a deciding set.** Sessions freeze their prescription when they start, so a Block B or D cycle spanning the Story 25 deploy carried the flag on only its newest sessions and could never reach the 2 rated sets — it held as "unrated" however well he lifted. Where no set in a prescription carries the flag, the block's last work set is the deciding set (what `workSets` would have flagged). Never on a deload. | practice |
| PB-4.15 (new) | **The training-max step is a share of the lift, earned and banked.** A cycle he hits earns **2.5 % of that lift's training max**, never more than the old flat increment, **halved** when a deciding set was ground out (logged 0 or 1 with the reps made). The max rises by one **2.5 kg** step once earnings reach it; earnings below that are **kept, not lost** (`TmRecord.bankKg`). Why: flat increments are a percentage of a lift's own size, so light lifts stepped by a far larger share a cycle than heavy ones, many times the 1.1 % a year PB-8.7 models, and were the first to stop making their reps. A smaller step than 2.5 kg would not change a single ordered load (his gyms' smallest pairs are 1.25 kg and 2.5 lb), so the pace comes from stepping less often. | practice (the tie to PB-8.7 is the point; the figures are coaching defaults) |
| PB-8.7 (correction) | **The growth rate decays instead of falling off a cliff at twelve months** — see §8.7. Floored at the long-run rate, so no training age is modelled slower than before. | research-anchored fit |
| PB-9.3 (new) | **An answered off-track prompt speaks for every off-track reason for 7 days.** The three reasons (stalled, too fast, body-fat ceiling) shared one Home line, so answering one and being shown another the next day was indistinguishable from the answer not registering. After the quiet period a genuinely new reason may speak again; the same reason stays answered for good; a reached goal is never silenced. A request left waiting or ready for 7 days stops counting as open. Each reason now says what it is. | practice |
| PB-9.4 (new) | **Keeping the goal moves the body-fat line.** Holding the goal weight and date while the body has drifted has to give somewhere: the line goes to (goal weight − today's lean mass) ÷ goal weight, stated before anything is written. Lean mass is held at today's figure, so the number is a **ceiling** and any muscle he adds lands under it. Below `BODY_FAT_TARGET.min` (10 %) Philip refuses the lever and says the date has to move instead; between there and 12 % it warns. The drift line clears whenever a plan is confirmed, either branch. | owner (the lever) / practice (the floor, from Story 5) |
| PB-5.9 (new) | **What rest he actually takes** is derived from the tick stamps (`doneAt`), classified within-exercise, superset-partner and between-exercises, with gaps under 20 s (ticks catching the log up) and over 15 min (he left) left out. Read-only in Story 37: nothing is prescribed from it. Real rest usually runs longer than ordered, so sessions run past their budget. Philip keeps ordering the research rest (PB-5.6); what this will change is how long a menu is sized to take. Rest he **cuts short** is recorded outright from 0.37.5: ending the timer himself stores the seconds still on the clock (`restCutSec`) against the set the rest followed, so a skip is a fact rather than an inference. For sessions logged before that, a counted gap shorter than the order is counted as an inferred skip, which reads low (the 20 s floor hides the hardest skips) and is labelled as inferred wherever it is shown. A superset's first partner stops the timer by design and is never a skip. | practice (the filters) / owner (recording the skip) |
| PB-10.1 (new) | **Keeping the record.** The whole history lives in IndexedDB on one phone with no server, and iOS will not let a web app write to Files unattended, so the only off-device copy needs one tap from him. Philip nudges at **7 days** since the last backup, insists at **14**, and always after an import — never blocking anything, and never over a goal or calorie prompt. A backup can be read back on the spot (rows per table, date range, format version, which post-schema fields it holds), and the whole record also exports as plain CSV so it outlives Philip's own format. | practice |

## 0.42.3 additions (2027-01-02, D-066, pending owner approval)

| ID | Rule | Source |
|---|---|---|
| PB-9.2 (update) | **A clean lift after a break steps on Skip.** On "Skip the deload", a lift gets the TM step when its deciding sets since coming back hit, **or** when they are too few to rate on their own (Block B or D with fewer than 2 rated sets, every one done at its full reps) **and** the whole cycle hit. A miss or pain after the break or anywhere in the cycle still holds it, and so does a lift with nothing logged since the break. Before this, one clean session per lift after a short break held squat and bench as "unrated". | practice |
| PB-4.17 (new) | **The training max catches up with measured strength.** After a session, Philip proposes a higher TM when his measured sets say he is stronger than it assumes: sets with his logged reps-left answer (PB-8.1 with the fatigue of earlier sets; "5+" as a floor), or a + set he beat without an answer, read as taken to failure. Sets he didn't answer don't count: an estimate from the order only returns the TM it came from. Two sessions in the last 42 days (after the latest break) are needed; the proposal is 90 % of the weaker of his two best, rounded down, at most 5 % above the TM and only when it is a full 2.5 kg step. Never on a day he missed or struggled, never from deloads, a main lift done after other work, imported history or an entered PR. Shown in the day review, applied only on OK, undone when the log is deleted. `PB_TM_EVIDENCE`. | practice (coaching defaults; method PB-8.1) |
| PB-4.12 (update) | **Reps left is asked on the top set and the + set too**, not only on the last work set. In Block C the last set is a light back-off, where "5+" tells Philip nothing; the top set is the set that decides the training max. One extra answer per main lift; Block A's + set already is its last set. | practice |
| PB-4.18 (new) | **Regaining goes faster.** While a training max sits under 90 % of a tested 1RM from the last 365 days (imported from his sheet or entered in Philip), one PB-4.17 proposal may move it **7.5 %** instead of 5 %. The old max only lifts that cap: his measured sets still decide how far it goes, and an old PR alone never sets a training max. | practice (faster regain of lost strength is well established; the figures are coaching defaults) |
| PB-4.9 (update) | **The overhead press counts half a set for shoulders.** Shoulders in Focus means the side delt (every exercise Philip picks for it is a lateral raise), and pressing trains mostly the front delt; counted in full, the press stood in for raises the plan then never added. Squat, bench and RDL still count whole. Plans are counted on the lighter phase-in table, so a block's first cycle is not credited with hard main sets it doesn't order. A focus planned the old way asks once to be confirmed again. | research (fractional counting of indirect work: Pelland et al. 2024) / practice (the half share) |

