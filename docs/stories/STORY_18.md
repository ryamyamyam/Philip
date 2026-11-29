# Story 18 — Strength-only Home line, Progress groups, Progress estimation, workout export (0.18.1, D-041)

Owner ask (2026-11-29):
1. Remove the weight and body-fat plan card from Home.
2. Progress in collapsible groups, like Settings.
3. A "Progress estimation" section: every exercise × the next four weeks as weight × reps × sets; deload weeks say "deload".
4. An export next to "Cycle plan" (Home › Workout): today, this week, or the next four weeks, saved to Files on the iPhone.

Owner answers: every set (warm-ups included, marked `*`); plain CSV; "This week" lets him choose the full week or today onward; Export also under Progress estimation; keep the Goal / 4 wk switch on the Strength card.

## Built
- **Home:** `views/home/TodayLine.tsx` keeps the STRENGTH card only (no carousel, no dots); tapping it opens Progress with Strength open. `lib/goal/todayLine.ts` unchanged (Progress › Body and tests still use the body math).
- **Groups:** `components/CollapsibleGroup.tsx` (taken out of SettingsView unchanged; optional `lazy`). `lib/settingsGroups.ts` holds Settings and Progress ids. Progress: Body (open the first time in a run) · Strength · Goals (goal history + strength goal) · Progress estimation; the tabs are gone.
- **Projection:** `lib/training/projection.ts` (pure, read-only): logged sessions as lifted, a running one as frozen, then `buildSession` (with the injected load check and Story 7 next-time orders) on `planDates` dates. Later sessions assume each order was hit (double progression; bodyweight reps → set, never load on its own; deloads don't progress). Past the cycle: TM + phase step, next block, same phase, status `projected`.
- **Table / CSV:** `lib/training/estimateTable.ts`: four Monday-start weeks, main lifts first, cells `100×5×3`, `85×5+`, `2×22×10×3`, `BW×8×3`, `assist 20×8×3`, `45s`; one set drops `×1`; warm-ups end in `*`; a week of only deload sessions reads `deload`. CSV: UTF-8 BOM, CRLF, RFC 4180; columns Date, Weekday, Week, Day lift, Exercise, Set group, Weight, Unit, Reps, Sets, Status.
- **UI:** `views/progress/ProgressEstimation.tsx` (lazy, sticky name column, scrolls sideways inside its box), `views/workout/ExportSheet.tsx` (lazy sheet `exportWorkout`; Today / This week [Full week | Today onward] / Next 4 weeks; share sheet → Save to Files, download fallback; cancel is silent), `views/workout/projectionData.ts`. Strings: lazy pack `i18n/s18.ts`.

## Tests
`lib/training/projection.test.ts` (17), `e2e/story18.spec.ts` (4); `e2e/story17.spec.ts` AC 10, `buttons.spec.ts`, `workout.spec.ts` updated for the groups.
