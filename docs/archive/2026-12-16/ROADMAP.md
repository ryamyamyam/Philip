# Roadmap

Status legend: ✅ Completed (verified) · 🟡 In progress · ⬜ Planned · ⛔ Blocked · ❓ Requires confirmation.
"Completed" means implemented **and** verified with evidence; code on an unmerged branch is not completed.
Owner: PM. Update when a milestone or task changes status.

## Completed milestones

| Stage | Scope | Status |
|---|---|---|
| 0 | Scaffold, tokens, shell & nav, Dexie, i18n, PWA (manifest, icons, SW), Pages workflow | ✅ Done |
| 1 | Food entries CRUD, Today dashboard, calorie ring, macro bars, date nav + swipe | ✅ Done |
| 2 | JSON backup/restore (merge/replace), validation, delete-all, backup reminder | ✅ Done |
| 3 | Target calculator, safety rules, manual override, append-only plan history | ✅ Done (Opus review applied) |
| 4 | Recent / frequent / favorites / My Foods, one-tap relog, save-from-entry | ✅ Done |
| 5 | Gemini photo analysis, review & edit, error handling, Claude handoff | ✅ Done (needs live-key test) |
| 6 | History: daily log, 7/30-day averages, SVG chart, target comparisons | ✅ Done (UI removed in round 2 / Story 3; code kept) |
| 7 | Adherence score (optional), weekday target planning, weekly planned vs actual | ✅ Done |
| 9 | QA & Feedback Capture module (capture, screenshots, inbox, prompt builder, optional AI) | ✅ Done (needs real-iPhone voice test) |
| — | Development operating system (CLAUDE.md + docs/*) | ✅ Shipped in `main` (owner review of D-016 ❓) |
| M1 | QA round 2 + Story 3 merged and deployed | ✅ `main` `c64490c` (2026-11-03); WebKit verified later (`5c5d5c1`) |
| — | Owner feedback round (units switch, 1-month target, Today log buttons, Gemini temperature) | ✅ `c64490c`; Chromium e2e 54/54 |

Several later stages changed earlier UI (calorie ring, macro bars, History tab, My Foods in the add sheet). Their code is kept; see PROJECT_CONTEXT.md.

## Current milestone — M2: verify on real devices

| Item | Status | Notes |
|---|---|---|
| Voice + emoji copy (D-020) + docs refresh | 🟡 Ready to ship | `release/voice-emoji-docs` → merge into `main` |
| “What should I eat?” failure | ✅ Works with the owner's key (2026-11-03) | T-004 |
| WebKit e2e (`--project=webkit-iphone`) | ✅ 51 passed, 3 skipped (2026-11-03) | T-002; skipped items go to the iPhone check |
| Real-iPhone checklist | ⬜ Planned | T-003 |
| Live Gemini key (photo, text, suggestions) | ⬜ Planned | T-004 |
| Story 20 (0.20.1, D-043): Strength green, gap confession, PB-9.2, Focus (PB-4.9) | 🟡 Built, Chromium e2e green | Owner merge; WebKit on the Mac; precache 1355 KB approved 2026-12-01 |
| Story 21 (0.21.1, D-044): Home fit, Strength chart (RIR e1RM, anchored line, PR label), Goals by goal, Est. 1RM view + n/a, custom export, time-driven Focus | 🟡 Merged (`c26f8a7`), push pending | WebKit on the Mac; precache 1380 KB approved 2026-12-01 (CI build 1376 KB). Arch: ARCHITECTURE.md §Story 21 |
| Story 22 (0.22.1, D-045): Done for this one + stop notes, no-load core moves, swap mid-exercise, main lift can move (PB-5.4) | ✅ Shipped (owner, 2026-12-06) | OBS-C76DE3, OBS-70CF9A, OBS-E46BD9; WebKit on the Mac; precache 1390 KB approved 2026-12-04 (1384.9 with push settings). Arch: ARCHITECTURE.md §Story 22 |
| Story 23 (0.23.1 + 0.23.2, D-046 + addendum): workout end time (ask after 2.5 h or 30 min idle, fix later), gyms, machines with photos and calibration (PB-8.6); reminders: rest 10 s early, workout still open, meals not logged by 11/14/20 + teasing follow-up, sound toggle | ✅ Pushed 2026-12-06 (`771d4a7`); renamed from "Story 23 + 24" on 2026-12-07 | Precache 1420 KB (owner approved). Worker redeploy for reminders (migration v3). Arch: ARCHITECTURE.md §Story 23 |

## Stage 8 — QA & polish (🟡 In progress)

- [x] Unit tests: calculations, dates, DB, backup, AI parsing, Gemini adapter (mocked)
- [x] Browser tests (Chromium mobile emulation): logging, validation, dates, recents, offline, photo flow, handoff, backup, calculator
- [x] Screenshots at 375 and 440 CSS px, plus 150% text pass; no horizontal scroll
- [x] Run Playwright with WebKit (`--project=webkit-iphone`) — 51 passed, 3 skipped (swipe, offline reload, clipboard → real iPhone)
- [ ] Real iPhone: install from Safari, offline launch, camera capture, share-sheet export, Files import, Dynamic Type at largest sizes, VoiceOver pass
- [ ] Live Gemini free-tier key: success, invalid key, rate limit
- [ ] Performance check on device (cold start, 1 year of entries)
- [ ] QA & Feedback: voice capture in the installed iPhone app, screenshot from Photos, share-sheet .txt export, live Gemini structuring

## Upcoming milestones

| ID | Milestone | Status | Depends on |
|---|---|---|---|
| M3 | Hardening: SW `ignoreVary`, update-available prompt, e2e in CI (optional) | ⬜ Planned / ❓ scope | M1 |
| M4 | Cleanup of unused files (CalorieChart, CalorieRing, MacroBars, …) | ❓ Requires owner approval (file deletion) | M1 |
| M5 | Body-weight & long-term analytics (bring back 30-day / weekly views?) | ❓ Requires confirmation | M1 |
| M6 | Workout tracking | ⬜ Planned (not started) | Data-model decision (new Dexie version + backup fields) |
| M7 | AI coaching / training plans | ⬜ Planned (not started) | M6; zero-cost AI approach decision |
| M8 | zh-TW and ja translations | ⬜ Planned (not started) | i18n catalog structure is ready |

## Story 24 (D-047, 0.24.1)

V-taper training quality: rest by exercise type (PB-5.6), supersets (PB-5.7), hard sets and drop-offs (PB-4.10), lats and mid back as Focus groups, low-to-high cable fly, goal pace check, waist and shoulder measurements. See DECISIONS.md D-047 and ARCHITECTURE.md "Story 24". WebKit and a real-iPhone pass still to run.

## Story 25 (D-048, 0.25.1)

Training engine correction from the 2026-12-10 scientific audit: main-lift loads and RIR made consistent (PB-4.11, phased in per block), logged reps in reserve on the last set of each exercise (PB-4.12), training-max progression in all four blocks via rated sets (PB-4.13); Focus, e1RM and hard sets read actual effort. See DECISIONS.md D-048 and ARCHITECTURE.md "Story 25". Precache 1364.4/1435 KB with the push settings after lossless PNG recompression (no limit raise): 1364.4 is the verified baseline, 1400 an attention threshold, 1435 the hard limit; JS, CSS and lazy-chunk budgets are the tight ones. WebKit and a real-iPhone pass still to run.

## Story 26 (D-049, 0.26.1)

Calorie learning loop from the 2026-12-10 audit (G2): one smoothed weight trend used everywhere (PB-6.1 update), measured maintenance from intake and the trend's slope (PB-2.4), and the automated weekly PB-2.4 check that offers ±150–200 kcal (protein unchanged, carbs:fat ratio kept) on Home, applied only on Yes. See DECISIONS.md D-049 and ARCHITECTURE.md "Story 26". Precache 1375.7/1435 KB with the push settings. WebKit and a real-iPhone pass still to run.

## Story 27 (D-050, 0.27.1)

QA batch on 0.26.1: the QA tool shares the screenshots again (read from the prompt, not the selection), real load choices only and the lightest-weight case, "Too heavy" asks the reps, a first-time estimate is re-set from the first set, notes answered at once (a weight in a note is applied), the why line follows the exercise, "I need more time" when rest runs out, the push subscription is checked and renewed on every open (test says if it arrived), "Were you away?" after 2 days with a missed training day (PB-9.1, owner approved), a weigh-in renews the targets with Undo, an "Enter yourself" page with suggestions from past foods, and readable Big 4 charts on Home. See DECISIONS.md D-050 and ARCHITECTURE.md "Story 27". WebKit and a real-iPhone pass still to run.

## Story 28 (D-051, 0.28.1)

Modules phase 1 (`src/features/`, boundary test, story-named files renamed), Check notifications with a Worker `/health` (redeploy the Worker), optional iPhone timer via a Shortcut, "My own menu" mode, Extra features hidden by default, clearer strength card, Talk to Philip with weekly, monthly and long-term check-ins. See DECISIONS.md D-051 and ARCHITECTURE.md "Story 28". WebKit and a real-iPhone pass still to run.

## Story 29 (D-052, 0.29.1)

17 fixes from the 0.28.1 code review: crash safety (error boundary, lazy chunks reload once after a deploy, service-worker update on request with a "New version ready" bar during a workout: milestone M3), set logging saved in one transaction with fields that follow outside changes, screen kept on during workouts, no TM freeze from unrated B/D sets, a blank TM from Talk to Philip, training before any food setup, bar in the plate unit, days and minutes in setup, strength board for new lifters, a training-first tour, Philip's brain card, button labels and units in prompts, an off-playbook tag instead of a prefix, indexed session reads, and a smaller precache (shell, entry, workout screen; owner approved). See DECISIONS.md D-052 and ARCHITECTURE.md "Story 29". WebKit and a real-iPhone pass still to run.

## Dependencies and technical prerequisites

- Anything that changes persisted data needs: a new Dexie version + upgrade + migration test, and optional backup fields (schemaVersion stays 1 unless approved).
- Any new AI feature must go through `services/foodAnalysis` (or a sibling service) + validation + a review step, and must work without a key.
- M6/M7 must stay within zero-cost constraints (Gemini free tier, no backend).

## Outstanding blockers

1. Real-iPhone checklist (T-003) not yet run.
2. Owner confirmation on QA screen labels and the dev OS (D-016).
