# Task assignments

Active and open tasks only. Finished tasks are in `docs/archive/2026-12-16/TASK_ASSIGNMENTS.md`; every story branch through Story 28 (T-009 … T-035) was confirmed merged into `main` with `git merge-base --is-ancestor` on 2026-12-16.
Philip is built one story at a time in one session, so update this file only when a task starts, changes status or finishes (one table row plus a short entry).

Statuses: **Proposed** → **In progress** → **Ready for owner review** → **Completed**; or **Blocked** (say on what).

## Active tasks

| ID | Feature | Status | Branch |
|---|---|---|---|
| T-040 | 0.42.3 fix: training max tracks measured strength (D-066) | Ready for owner review (draft PR; unit, build, size pass; e2e on the Mac pending) | `fix/tm-tracks-strength` |
| T-039 | Story 32: past training import, time fit, Low battery, feel and pain help (D-055) | Ready for owner review (WebKit pending) | `story-32` |
| T-038 | Story 31: record chart, several photos, QA order, unit switch, Talk to Philip fixes (D-054) | Done (WebKit 176 passed, 7 skipped, 0 failed; merged) | `story-31` |
| T-037 | Story 30: lighter docs, smaller files, honest strength estimates (D-053) | Merged into `main` 2026-12-19: unit 888/888, typecheck, build, size; WebKit 175 passed, 0 failed (Chromium not run) | `main` |
| T-036 | Story 29: optimizations from the 0.28.1 code review (D-052) | Completed: 0.29.2 on `origin/main` (`2c55875`, 2026-12-19); WebKit 175 passed, 0 failed | `main` |
| T-003 | Real-iPhone verification checklist | Proposed (owner) | — |
| T-004 | Live Gemini key verification | In progress: "What should I eat?" works; photo, text and errors unchecked | — |
| T-005 | Remove unused files | Proposed, needs owner approval (file deletion) | — |
| T-006 | SW `ignoreVary` + update-available prompt | Proposed (Story 29 added the update bar; re-check scope) | `fix/T-006-sw-offline-update` |


### T-036 — Story 29: optimizations from the 0.28.1 code review (D-052)
- **Role:** Core Development (owner approved the scope 2026-12-15).
- **Description:** 17 fixes in seven phases: crash safety (error boundary, lazy-chunk retry, SW update on request), instant and safe set logging (transactional session updates, field sync, wake lock), progress never stalls (unrated rated sets, setTm from chat), training within five minutes (weigh-in in the briefing, food targets later, bar in the plate unit, days/minutes in setup, strength board for new lifters, training-first tour), Philip's voice (button labels, one coaching card, outside flag, lifter's unit), performance (indexed reads, budget headroom). Item list: D-052.
- **Allowed files:** `src/**` (except `src/modules/qa-feedback/**`, `src/lib/targets.ts` safety rules), `e2e/**`, `vite.config.ts`, `scripts/size-budget.mjs` (no budget raise), `package.json`/`package-lock.json` (version only), `docs/**`.
- **Excluded files:** `push-worker/**`, wrangler config, secrets.
- **Owner approval needed:** dependencies, deleting files, backup `schemaVersion`, Dexie versions, any budget raise, `lib/targets.ts` safety rules, the precache list change (item 16 step 2).
- **Interfaces:** additive only (`updateWorkoutSession`, `coachReady`, `splitOutside`, optional `outside`, optional `keepScreenOn`, `TmReason` gains `'unrated'`).
- **Status:** Ready for owner review (WebKit and real iPhone pending) · **Branch:** `story-29-optimizations` from `main` @ `10cf9fd`.
- **Log:** 2026-12-15 Core (cloud clone): baseline 846/846 unit, typecheck, build; size with the push settings JS 176.7/177, CSS 15.6/16, lazy 29.1/30, precache 1427.4/1435.
  2026-12-16 Core: all 17 items built (7 phase commits), owner approved the precache option "shell + workout only". Unit 879/879, typecheck, build, size (JS 173.8, CSS 15.7, lazy 26.1, precache 1041.0 with the push settings). Chromium e2e 180 passed, 2 failed as on unmodified `10cf9fd` (offline after first load; story17 AC 1–2). WebKit pending on the Mac. Version 0.29.1.

### T-003 — Real-iPhone verification
- **Role:** Ryan (device) + QA (checklist, reporting)
- **Description:** ROADMAP.md Stage 8 real-device checklist, plus Story 3 flows: camera → review → save, saved meal, swipe actions, QA panel.
- **Story 29 (D-052) checks:** (1) Home Screen app: the screen stays on through a rest during a workout (Settings › Training › Keep screen on), and locks normally with it off. (2) Typing into set fields with the iPhone keyboard (next key, no autofill bar), then Done at once: numbers kept after reopening. (3) Deploy a new version while a workout is open: the "New version ready" bar shows; Reload keeps the workout. With no workout open the app reloads by itself. (4) Error-boundary fallback: in airplane mode open a screen never opened before (e.g. Settings on a fresh install): plain message, Reload, Details.
- **Status:** Proposed · **Depends on:** T-001

### T-004 — Live Gemini verification
- **Role:** Ryan (key) + QA
- **Description:** With a free-tier key: Test key, photo analysis, text analysis, "What should I eat?", invalid key, rate limit. Confirm `gemini-3.1-flash-lite` works or pick a new default (DECISIONS entry if changed); tune the prompt if estimates are off.
- **Status:** Proposed · **Depends on:** T-001

### T-005 — Remove unused files
- **Role:** Core
- **Description:** Confirm with `grep`/build which of `CalorieChart`, `CalorieRing`, `MacroBars`, `TargetsView` default export, `MyFoodsSheet`, `SavedFoodSheet`, unused `en.ts` keys are truly unreachable, then remove them. `MealsView.tsx` is **not** dead (TodayView imports `MealCard`).
- **Allowed files:** the files above, `src/views/SheetHost.tsx`, `src/ui.tsx`, `src/i18n/en.ts` (shared — PM coordinates), their tests.
- **Status:** Proposed — needs owner approval (file deletion) · **Depends on:** T-001

### T-006 — SW offline + update prompt
- **Role:** Core
- **Description:** `ignoreVary: true` in `src/sw-template.js` cache matching; wire `registerServiceWorker(onUpdate)` in `main.tsx` to a toast using the existing `update.*` strings.
- **Allowed files:** `src/sw-template.js`, `src/main.tsx`, `src/lib/pwa.ts`, `src/i18n/en.ts` (only if strings need changes), e2e offline spec.
- **Status:** Proposed · **Depends on:** T-001

## Entry template

- **T-039 Story 33 (QA batch on 0.32.1):** built on `story-33`, 0.33.1. Unit 945/945, typecheck, build, size ok (workout chunk 30.0/30). WebKit on the Mac and the owner's review pending. Open: the correction-vs-reps engine rule (D-056 item 5) and editable original words (item 6) both wait on the owner.

```
### T-0XX — <feature name>
- **Role:** Core | Feature | QA | PM
- **Description:**
- **Allowed files:**
- **Excluded files:**
- **Shared files needing PM approval:**
- **Interfaces that must not change:**
- **Dependencies:**
- **Deliverables:**
- **Acceptance criteria:** Given … when … then … (incl. edge cases)
- **Status:** Proposed
- **Branch / worktree:** feat/T-0XX-… · ../philip-T0XX
- **Known conflicts:**
- **Log:** <date> <role>: <what happened>
```
