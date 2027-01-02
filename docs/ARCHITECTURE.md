# Architecture

> **Reading this file:** don't read it whole. Run `grep -n '^##' docs/ARCHITECTURE.md`, then read only the sections your task touches. Keep new sections short and update the existing section instead of appending a per-story one where you can.

> Verified against `story-3-simplify` (`82a2bd9`) on 2026-11-02. Parallel-development boundaries (shared files, ownership zones) are in [DEVELOPMENT_RULES.md](DEVELOPMENT_RULES.md). Architectural changes must be recorded in [DECISIONS.md](DECISIONS.md).

Local-first single-page PWA. No server: everything runs in the browser and is stored in IndexedDB.

```
src/
  main.tsx              boot: open DB, set locale, render, request persistent storage, register SW
  App.tsx               shell: hash routing (3 tabs: Home · Progress · Settings; Meal log, Workout, Talk to Philip and the Settings › Targets page are entered from inside), shared selected date, sheet host, toasts
  ui.tsx                UI context (date, openSheet, navigate) + SheetState union
  db/
    types.ts            persisted types (metric units)
    db.ts               Dexie schema (v1 → v2), default profile, init
    repo.ts             all reads/writes used by the UI
  lib/
    date.ts             local YYYY-MM-DD helpers (DST-safe)
    nutrition.ts        sums, plan resolution, scaling
    targets.ts          Mifflin–St Jeor / Katch–McArdle calculator + safety rules
    remaining.ts        Today card: left / over / to go per phase (cut, maintain, bulk)
    weight.ts           weight log: expected-weight line from the plan, goal date
    foodText.ts         local (no-AI) parsing of typed food text + My Foods / recents matching
    adherence.ts        daily adherence score
    history.ts          day/week summaries and averages
    backup.ts           export / validate / restore / delete-all
    recents.ts          recent & frequent foods
    numbers.ts          decimal parsing and validation
    format.ts           Intl number/date formatting
    pwa.ts              service worker + storage persistence
  services/foodAnalysis/
    index.ts            provider-independent entry point (analyzeFoodPhoto, analyzeFoodText)
    gemini.ts           the only Gemini-aware module (REST, error mapping)
    image.ts            in-browser resize to ≤1024px JPEG
    prompt.ts           shared prompt + JSON shape + Gemini response schema
    parse.ts            JSON extraction + strict validation (used by Gemini and Claude handoff)
  views/                screens and sheets (Today, Progress, Settings, TargetsPage, Add (log), Entry (edit), Suggest, photo/*); MealsView is no longer routed;
                        TargetsView.tsx now only supplies CurrentCard + TargetsSections, used by TargetsPage (Settings › #/targets)
  components/           small shared UI (Sheet, ConfirmDialog, TodayCard, WeightChart, …)
  i18n/                 en.ts strings + t() helper
  styles/               tokens.css, global.css, view styles
  sw-template.js        service worker; precache list injected at build (vite.config.ts)
  qaFeedback.config.ts  connects the QA & Feedback module to Philip (app name, screen context, Gemini key)
  modules/qa-feedback/  self-contained QA & Feedback Capture module (see its README.md)
```

## Navigation

The app opens on **Home** (`#/home`). Tab bar: Home · Progress · Settings (Story 5, T-011). Meal log,
Workout and Talk to Philip are entered from inside, not from the bar; `#/targets` is a sub-page of
Settings. Hash routing, so GitHub Pages needs no rewrites (`hooks/useRoute.ts`). `#/today` and
`#/history` redirect to `#/meals` with `history.replaceState`; empty or unknown hashes go to Home.
Tapping the Meal log always resets the date to today (UX-2). Philip's tour starts on Home and walks
into the Meal log (`TourStep.screen`).

| Route | Tab shown | Content |
|---|---|---|
| `#/home` | Home | Two cartridges -- Meal log (kcal left, protein, meter) and Workout (today's session, rest day, deload) -- the phase chip, this cycle's goal line or the Strength board (extra), and one line from Philip. `lib/homeSlot.ts` decides which question the line and its button both ask: goal, calorie check-in, time away, backup, then whatever the day holds (D-061). |
| `#/meals` | Home | "What's left" card, photo (1-6 of one meal) and Enter yourself on the control deck, up to two usual meals, then the day's foods grouped by meal (tap to edit, swipe to move, copy or delete). `‹ ›`, swipe or the picker for past days. |
| `#/meals/type` | Home | Enter yourself as its own page, keyboard up, suggestions from past foods and saved meals (Story 27). |
| `#/workout` | Home | Calendar with planned days, done stamps and deload in blue; setup or the cycle briefing when one is due; today's session (start screen, live log, finish summary); "Were you away?", the deload question, own-menu mode. |
| `#/workout/plan` | Home | The cycle laid out (`PlanView`). |
| `#/progress` | Progress | Four collapsible groups: Body (pace, chart, weigh-in, tape, figure, history), Strength (Big 4 PR charts, Log a PR, strength date), Goals, and Progress estimation (extra). |
| `#/settings` | Settings | Seven collapsible groups: Extra features, Meal log, Workout, Philip & AI, App, Help & feedback, Your data. |
| `#/targets` | Settings | Daily nutrition targets: current, calculator, manual, weekly plan, adherence, target history. |
| `#/ask` | Home | Talk to Philip: the full brief, week/month/long-term check-ins, Update goals. |

**Collapsible groups (Story 18, D-041; Story 40).** Progress and Settings use one `CollapsibleGroup`:
closed until tapped, open while the app runs (`lib/settingsGroups.ts`, not stored). Each carries a
live `summary` line in its header, so a closed group still answers its own question. The summary
renders outside the `lazy` gate and may not pull a lazy chunk in, so Strength and Progress estimation
have none.

**Sheets.** One at a time: the `SheetState` union in `ui.tsx`, rendered by `views/SheetHost.tsx`. A new
sheet is a new union member plus a `SheetHost` case. `why` is one door for both explainers -- Story
14's "Why this plan" and Story 37's "Why isn't this moving?" -- as tabs, with `section` choosing which
opens (Story 40). Philip's Playbook keeps its own sheet: it runs the one-time playbook update rather
than explaining anything.

**Extra features (Story 28, D-051).** Six device-only switches in Settings (`features/extras/flags.ts`,
meta `extras`, not in backups), all off by default: `strengthBoard`, `gyms`, `planTools`,
`measurements`, `calibration`, `diagnostics`. Off only hides screens and buttons; data, history and the
engine's defaults are untouched.

### Logging flow (Story 3, updated Nov 2026)
Today → Choose photo (camera or library; D-022) → analyzing (PhotoSheet) → **Review** → Save to {meal}. **Enter yourself** reveals an inline panel on Today (`AddPanel` in `views/AddSheet.tsx`): an autofocused text box, saved meals, and “Type the numbers”. The Add food sheet (`AddSheet`, photo buttons + the same `AddPanel`) remains for Meals. The Log food button was removed (D-017). Every path ends in the Review sheet (meal picker, compact rows: name + grams, nutrition rescales with grams, “Edit nutrition” for direct macro edits, add/remove rows, optional “Also save as a meal”). Saving shows “N kcal logged to {meal}” with Undo. My Foods / recents / favorites and the Claude handoff button were removed from the log sheet (the handoff remains on photo-analysis errors); saved foods stay in the database and backups and still prefill typed text without a key.

## Data model (IndexedDB `philip`, Dexie v6)

| Table | Key | Notes |
|---|---|---|
| `profile` | `id = 'me'` | body stats (incl. optional `bodyFatPct`, v2), goal, unit prefs, locale, `geminiKey`, `geminiModel`, `adherenceEnabled` |
| `targetPlans` | `++id`, index `effectiveFrom` | append-only; optional `weekdayOverrides` (0=Sun…6=Sat) |
| `foodEntries` | `id` (UUID), index `date` | `source: manual\|photo\|saved`; `estimate` keeps original AI values |
| `savedFoods` | `id` (UUID) | `useCount`, `lastUsedAt`, `favorite` |
| `meta` | `key` | `lastBackupAt`, `backupReminderSnoozedAt`, `storagePersisted`, `tutorialSeenAt` (T-010: ms when Philip's tour was finished or skipped; null = show it) |
| `savedMeals` (v3) | `id` (UUID), indexes `name`, `lastUsedAt` | `{id, name, items: {name, grams, calories, proteinG, fatG, carbsG}[], useCount, lastUsedAt, createdAt, updatedAt}`. Saving with an existing name (case-insensitive) replaces its foods. Logging copies the foods into entries via the Review sheet (source `manual`). |
| `weightEntries` (v2) | `date` | `{date, weightKg, createdAt, updatedAt}` plus optional `waistCm`, `shoulderCm` (Story 24) and `bodyFatPct`, `bodyFatSource`, `chestCm`, `upperArmCm`, `thighCm` (Story 35); one per local date, logging again overwrites, and a field left blank keeps the day's earlier value. Logging the newest date also updates `profile.weightKg` and `profile.bodyFatPct` (the per-source average, `lib/bodyFat.ts`). |
| `trainingProgram` (v4) | `id = 'me'` | bar (`barKg`, `plateUnit`, `plates`), `weightUnit`, `unavailableEquipment`, `currentCycle` (0 = briefing pending) |
| `tmHistory` (v4) | `++id`, indexes `lift`, `effectiveCycle` | append-only `{lift, tmKg, effectiveCycle, reason: setup\|cycle\|miss\|pain\|retest}`; a cycle's TM = latest row with `effectiveCycle ≤ cycle` (`tmsForCycle`) |
| `cycles` (v4) | `index` | snapshot at cycle start: `block`, `phase`, `tms`, `goal` (start/end weight, weekly rate %, BF line, source, target plan id) |
| `workoutSessions` (v4) | `id`, indexes `date`, `[cycle+week+day]`, `status` | `exercises[]`: `prescription` (Philip's orders, frozen at creation; `saveWorkoutSession` never overwrites them) and `actual` (owner's log only) |
| `slotChoices` (v4) | `slotKey` (`D2-A1-B`) | owner's sticky swap; only approved swaps are honoured |
| `coachNotes` (v5, Story 9) | `++id`, index `createdAt` | `{text ≤140, source: report\|ask, sessionId, createdAt}`: durable facts Philip keeps (Gemini `remember`); deduped, newest 40 kept; survive log deletes; managed in Settings › Philip's memory |
| `coachMessages` (v5, Story 9) | `++id`, index `at` | Ask Philip chat `{from: me\|philip, text, at}`, newest 200 kept. Workout chats stay on `workoutSessions.coach` |
| `planChanges` (v6, Story 11) | `++id`, indexes `at`, `status`, `cycle` | A goal event (reached / off track) and Philip's plan for it: chosen goal, prompt, engine ranges, proposal, accepted levers, Undo data; `status: waiting → ready → applied \| undone \| dismissed` (D-034) |

Migrations: v1 → v2 adds `weightEntries` and sets `profile.bodyFatPct = null`; v2 → v3 adds the empty `savedMeals` table (no record changes); v3 → v4 adds the training tables; v4 → v5 adds the empty `coachNotes` and `coachMessages` tables (no record changes); v5 → v6 adds the empty `planChanges` table (no record changes). Every record is kept (covered by `src/db/migration.test.ts`).

Rules:
- Entry dates are local `YYYY-MM-DD`; a meal at 11:55 PM stays on that day.
- Daily totals are always computed from entries.
- Target for a date = latest plan with `effectiveFrom <= date` (ties: newest `createdAt`), then the weekday override if present.
- Logging a saved food copies its values; editing/deleting the saved food never changes history.

## Backup format (`schemaVersion: 1`)

```json
{
  "format": "philip-backup",
  "schemaVersion": 1,
  "exportedAt": "2026-10-28T21:15:00.000Z",
  "data": {
    "profile": { "...": "Profile; geminiKey is null unless the user opts in" },
    "targetPlans": [ "TargetPlan" ],
    "foodEntries": [ "FoodEntry" ],
    "savedFoods": [ "SavedFood" ],
    "weightEntries": [ "WeightEntry — optional" ],
    "savedMeals": [ "SavedMeal — optional" ]
  }
}
```

Story 35's five weigh-in fields follow the same rule: optional, validated only when present, `schemaVersion` still 1. `weightEntries` and `profile.bodyFatPct` were added in QA round 2 as **optional** fields without bumping `schemaVersion`: backups made before then import unchanged (empty weight log, `bodyFatPct = null`), and older app builds ignore the new fields. `savedMeals` (Story 3) follows the same rule: optional, `schemaVersion` still 1; merge adds missing ids and the newer `updatedAt` wins.

Import is validated completely before touching the database (types, ranges, dates, enums, schema version, duplicate IDs). Restore runs in one transaction:
- **Merge**: keep local data, add missing records; on ID conflict the newer `updatedAt`/`lastUsedAt` wins; local profile kept.
- Weight entries merge by date; on the same date the newer `updatedAt` wins.
- **Replace**: clear everything, write the backup exactly (keeps this device's Gemini key if the backup has none). Requires confirmation.

Future schema versions must add a migration in `parseBackup` rather than rejecting old files.

## Target calculation (`src/lib/targets.ts`)

1. REE: Mifflin–St Jeor (men `10·kg + 6.25·cm − 5·age + 5`, women `… − 161`), or Katch–McArdle `370 + 21.6 · lean mass (kg)` when body fat % (3–60) is set. Result carries `reeMethod`.
2. Maintenance = REE × activity factor (1.2 / 1.375 / 1.55 / 1.725 / 1.9).
3. Adjustment = weekly rate × 7,700 kcal/kg ÷ 7 (rough approximation, labeled as an estimate).
4. Safety: loss ≤ 1% body weight/week, gain ≤ 0.5%/week; calorie floor 1,500 (men) / 1,200 (women) and ceiling 6,000 — hitting either raises a "needs review" warning. Also flagged: low BMI, deficit below REE or > 30% of maintenance, a limit reversing the goal, macros exceeding calories. Adults (18–100) only.
5. Protein g/kg: train ≥1 day → lose 2.0 (2.2 if ≥4 days), maintain 1.6, gain 1.8; no training → 1.2–1.6. Above BMI 30 only 25% of the excess weight counts.
6. Fat = max(25% of calories, 0.5 g/kg reference weight). Carbs = remainder.

Reviewed by a separate Opus pass (Stage 3); findings fixed and covered by tests.

## Adherence score (`src/lib/adherence.ts`)

Calories 40% (full ±10%, linear to 0 at ±35%), protein 35% (full ≥90%, 0 at ≤50%, no penalty above), fat and carbs 12.5% each (full ±20%, 0 at ±50%). Days under 50% of the calorie target are "incomplete" and not scored. A 0 g target earns full credit at ≤5 g.

## Today card (`src/lib/remaining.ts`)

Phase = active plan's `inputsSnapshot.goal`, else `profile.goal`, else maintain. Cutting/maintaining: calories, fat and carbs are ceilings (left → success, over → danger). Bulking: they are minimums (to go → warning, reached → success, shown as “X over”). Protein is always a minimum. Every value carries the words left / over / to go, so color is never the only signal.

## Weight log (`src/lib/weight.ts`)

Expected line: starts at the newest calculated plan's `inputsSnapshot.weightKg` on its `effectiveFrom`, moves by `profile.weeklyRateKg` passed through the calculator's `resolveRate` (same caps), and stops at the goal weight. Goal date = start + ⌈|Δ| / rate⌉ weeks. Manual plans have no starting weight, so no line. Chart is inline SVG (`components/WeightChart.tsx`).

## Food photo analysis

`PhotoSheet` → `analyzeFoodPhoto()` → resize (≤1024px JPEG) → Gemini `generateContent` with JSON mode + response schema (retries once without schema on a generic 400) → `validateAnalysis()` → `ReviewSheet`. Key goes in the `x-goog-api-key` header only. Errors are typed (`noKey`, `invalidKey`, `rateLimited`, `modelUnavailable`, `network`, `timeout`, `blocked`, `invalidResponse`, `server`, `image`) and every error screen offers retry, manual entry and the Claude handoff.

Claude handoff: copy prompt → user attaches the photo in the Claude app (optionally via the share sheet) → paste reply → same validator → same review sheet. Philip never calls Claude itself.

Photos are never stored.

### Typed text (add sheet and review list)

The add panel shows one text box (“2 eggs, 150 g rice, 1 tbsp olive oil”), saved meals and Type the numbers; the photo buttons sit on Today (see “Logging flow” above); My Foods, recents and the Claude handoff button are no longer in it. Text goes to `analyzeFoodText()` → `analyzeTextWithGemini()` (same request, schema, error mapping and `validateAnalysis()` as photos; prompt `FOOD_TEXT_INSTRUCTIONS` with the same JSON shape). The review list has the same text box; sending appends rows. Without a key, on any error, or when Gemini finds nothing, `lib/foodText.ts` splits the text locally (g/kg/ml, tbsp 15 g, tsp 5 g, cup 240 g, bare counts), prefills macros from a My Foods / recent-food name match, and leaves the rest empty for the user. Local rows save as `source: 'manual'` with no estimate; AI rows save as `source: 'photo'` with their own provider/model.

## QA & Feedback Capture (`src/modules/qa-feedback`)

A reusable, self-contained module for capturing observations (bugs, UI/usability issues, ideas) while using the app and turning selected ones into a Claude Code prompt. Details: `src/modules/qa-feedback/README.md`.

- **Integration:** `<QaFeedback config={qaFeedbackConfig} />` in `App.tsx`, a "QA & Feedback" card in Settings, and `src/qaFeedback.config.ts`. The module imports nothing from Philip; Philip's config passes in the Gemini key (from `profile.geminiKey`) and the current screen.
- **Storage:** its own IndexedDB database, `qa-feedback` (Dexie v2: observations gain `archivedAt` / `archivedByPromptId`), with tables `projects`, `observations`, `attachments`, `files` (screenshot blobs), `prompts` and `meta`. Philip's `philip` database, its backups and "Delete all data" are untouched. Rolling back = removing the module and deleting that database.
- **UI:** Philip sets `floatingButton: false` (Story 3), so the panel opens from Settings › QA & Feedback (“Write feedback”, “Feedback list”). It opens a bottom-sheet panel (the app stays visible above it) with Capture, Inbox (search, filters, batch selection, detail) and Prompt (grouping, template or AI-assisted generation, edit, copy, .txt/.md export). The panel and its CSS are lazy-loaded.
- **Archive (Story 3):** right after a prompt is generated (template or AI), the builder asks “Do you want to archive the suggestions included in this prompt?” Archive → `archiveForPrompt` + “N observations archived” toast with Undo, and they leave the selection; Keep active → nothing changes. Copy/export no longer archive. The inbox has Active · n | Archived · n; Archived is grouped by the day archived (struck through, muted), and the detail screen has Unarchive. Archive is separate from status.
- **Manual archive (OBS-97D767, Nov 2026):** `archiveObservations` archives by hand (`archivedByPromptId` stays null; `promptIds` and prompts are untouched) from the detail screen (“Archive”, plus a banner on items already in a prompt), the inbox (“Archive n” on the selection, with Undo; “Unarchive n” in Archived) and the prompt builder (“Archive the n in this prompt”). Inbox rows show “In a prompt”. The Inbox tab count is `countByArchive().active` — the same rule as the Active list — so archived items no longer count (OBS-A09A21). Settings › QA & Feedback has an Archived row (`openQaFeedback('archived')`).
- **One project (OBS-A09A21):** the panel has no project picker; it always opens the host app's project (`ensureDefaultProject(appId)`). Other projects already in the database are kept but not shown. The capture form is words + type + screenshots; feature/screen, priority and the structured fields are edited on the detail screen.
- **AI:** optional; the Gemini provider is used only after an explicit tap ("Analyze with AI" on the detail screen, "Improve with AI" in the prompt builder; capture-time "Structure with AI" was removed in OBS-A09A21). Responses are validated, AI fields are marked, and AI never overwrites what the user typed.

## Philip's tour (`src/lib/tutorial.ts`, D-024)

`App.tsx` mounts `TutorialOverlay` on Today while `META.tutorialSeenAt` is unset and no sheet is open, once the profile and target plans have loaded. The context (`hasTarget`, `hasKey`) is captured when the tour starts, so logging during it can't reshuffle the steps; `stepsFor(ctx)` drops steps whose anchor can't exist. Finishing or skipping sets the flag; "Set targets" also navigates to targets. Settings › Help › Replay tutorial sets it to null. The flag isn't in backups; Delete all clears it, restores keep it. Anchors are `data-tour` attributes, not styling classes.

## Training engine (`src/lib/training/`, D-025)

Pure modules, all tested: `program.ts` (blocks, waves, deload, RDL caps, TM progression, double progression), `session.ts` (builds a day's orders and the lifting-budget (60 min, Story 12) time model + trim order), `plates.ts` (loadable rounding and per-side plates), `cycleGoal.ts` (goal briefing defaults and checks), `exercises.ts` (library + Appendix A menu; copy in `en.ts` as `exercise.*`, `cue.*`, `why.*`), `progress.ts` (TMs per cycle, next day in sequence, e1RM points), `trainingBackup.ts` (optional `training` backup block). Days are a sequence, not weekdays. Cycle numbers never repeat, even after a program reset.

## Workout screens (Story 5, T-013/T-014)

`src/views/WorkoutView.tsx` routes by state (`workoutCardState`): no program → `workout/SetupView` (1RM or weight × reps per lift, kg/lb, bar and plate unit); cycle not started or finished → `workout/StartCycleView` (the goal briefing: phase, Philip's goal or "Set my own" checked by `checkUserGoal`; confirming applies TM progression via `cycleOutcomes`/`nextTm`, updates the profile goal/target/rate, writes a target plan through `calculateTargets` when body stats exist, and calls `startCycle`); otherwise `workout/SessionView` (day preview with tap-to-swap → `createSession` → live log with `ExerciseCard` per exercise → finish → `summarize`). Since Story 30 `SessionView.tsx` is only the shell; the screens live in `workout/session/` (`StartScreen` preview, outlook and calibration; `LiveSession` live log, rest bar, clocks; `Finish` finish check, summary, review; `shared` props and names), all static imports in the same chunk (`vite.config.ts#precachedCode` still finds the chunk by `SessionView.tsx`). A lift with no TM gets a calibration card on its day. `#/workout/plan` is `workout/PlanView` (read-only). Progress › Strength is `StrengthPanel`; Settings › Training is `TrainingSettings` (re-test, bar/plates, exercise menu, end cycle now, reset program). Orders vs log: `saveWorkoutSession` keeps a session's frozen `prescription` unless the slot's exercise was swapped; everything the owner types lives in `actual`, `note`, `skipped`.

## Story 6 (D-028)

- **Schedule:** `lib/training/schedule.ts` `planDates({ today, trainingDays, sessions, cycle })` → the rest of the cycle on training weekdays (default `DEFAULT_TRAINING_DAYS` Mon/Tue/Thu/Fri); never stored. `workoutCardState(program, sessions, today)` adds `doneToday` (one workout a day).
- **Calendar:** `workout/WorkoutCalendar.tsx` — cells (stamp / lift tag / goal flower via `components/PixelStamp.tsx`) and a day box (done, resume, start, planned, goal with the cycle goal snapshot, past logs with Delete log; finished cycles locked).
- **Delete + undo:** `repo.applyReview(sessionId, changes)` records `reviewApplied`; `repo.deleteWorkoutSession(id)` appends `undo` TM rows, lowers `cycle.restBonusSec`, deletes the row (`LockedSessionError` outside the current cycle). `repo.setTrainingDays`.
- **Starting weights:** `lib/training/startLoad.ts` (`startRule`, `startingKg`, rounding down) feeds `session.ts#accessory` when an exercise has no log; `program.ts#nextTargetReps`. `sessionLog.ts#swapInSession` swaps one accessory until its first set is ticked.
- **Rest alerts:** `features/notifications/restPush.ts` (config from `VITE_PUSH_URL`/`VITE_PUSH_VAPID_KEY`, subscribe, `scheduleRestAlert`/`cancelRestAlert` with a 3 s timeout, `beep`). The service worker handles `push` (type `rest`) and `notificationclick`. Server: `push-worker/` (Cloudflare Worker + Durable Object alarm; see its README).

## Philip's memory (Story 9, D-031)

- **Brief:** `lib/coach/brief.ts#buildBrief` (pure) turns the whole history into ≤ 6,000 characters (`BRIEF_BUDGET`), sections in priority order: notes → lifter (age/sex/height, targets, weight 7-day average + 4-week trend, body fat, food last 7 days) → program (cycle, phase, TMs now and in cycle 1, goal) → main lifts (best set per session, e1RM, last 5) → reported pain/notes (6 weeks) → recent workouts (6) → accessories (latest log each, 12) → earlier chats (12 lines). Lines that don't fit are cut from the end. `db/coachBrief.ts#loadBrief(today, {excludeSessionId, excludeAsk})` reads everything in one read transaction; Settings › Philip's memory › "Include body and food data" (`META.coachShareBody`, default on, device-only) drops the lifter's body and food lines.
- **Where it goes:** the workout report and the chat under it (`reportPrompt`/`chatPrompt` take the brief, today's workout follows it), the mid-set check-in (`exerciseHistory` for that exercise + notes), and Ask Philip (`lib/coach/memory.ts#askPrompt`, `#/ask`, advice only; plan changes stay in the report where they're validated).
- **Remember:** any coaching reply may carry `remember: string[]`; `parseRemember` keeps ≤ 2 clean lines (≤ 140 chars); `repo.addCoachNotes` dedupes and keeps the newest 40.
- **Backup:** `training.coachNotes` / `training.coachMessages` (optional; `schemaVersion` stays 1). Delete all data clears them.

## QA batch 2026-11-13 (D-033)

- **Photo details:** `PhotoSheet` opens on a details step; `analyzeFoodPhoto(file, { details })` → `prompt.ts#foodPhotoPrompt(details)`. Handoff gets `details` through `SheetState.handoff`.
- **Everyday meals:** `SavedMeal.everyday` (optional `Meal`), `repo.setSavedMealEveryday` (one per meal), `lib/meals.ts#everydayToOffer`; shown as "Your usual" on the meal log; toggled in the Review sheet.
- **Weigh-in take:** `lib/weighIn.ts#reviewWeighIn` / `refreshPlan`; `ProgressView` `WeighInTake`. `lib/weight.ts#weightPlanLine` honours `inputsSnapshot.lineStartKg/lineStartDate`. `lib/coach/askDraft.ts` pre-fills Ask Philip (in memory only).
- **Coach prompts:** `exercises.ts#loadKind` / `LOAD_RULE` in the report, chat, brief and Ask prompts. Report proposal `{ kind: 'order', day, order }` → `trainingProgram.dayOrder`, `ReviewApplied.orders` for undo.
- **QA module:** `textHistory.ts` (capture undo/redo); `browser.ts#shareFiles` + "Share screenshots" in the prompt builder.

## Network

Two destinations, both optional; the app works fully offline without them:
- **Gemini** (`services/foodAnalysis/gemini.ts`), with the owner's key. Since Story 9 coaching prompts carry Philip's brief (training history, notes, recent chats, and body/food data unless switched off).
- **Rest-alert Worker** (`features/notifications/restPush.ts` → `push-worker/`), only when Rest alerts are on: the push subscription, the rest end time and the next-set text. Apple/Google/Mozilla push services deliver the notification.

## Offline / PWA

`vite.config.ts` generates `dist/sw.js` with a precache list of all build assets. Navigations are network-first with the cached shell as fallback; same-origin assets are cache-first; cross-origin requests (Gemini) bypass the SW. `navigator.storage.persist()` is requested at boot.

## Boundaries and integration points

These are the seams that keep parallel work safe. Changing any of them is an architectural change (PM review + entry in [DECISIONS.md](DECISIONS.md)).

| Boundary | Rule | Integration point |
|---|---|---|
| UI ↔ data | Views/components read through `hooks/useData.ts` (live queries) and write through `db/repo.ts`. A few small direct Dexie reads exist (Settings, BackupReminder) — don't add more. | `repo.ts` function signatures |
| Data ↔ schema | `db/types.ts` + `db/db.ts`. New tables/fields = new Dexie version with an upgrade; never edit an old version. | Dexie version number (currently 3) |
| Data ↔ backups | `lib/backup.ts`. New persisted data must be added to export/validate/merge/replace as an **optional** field; `schemaVersion` stays 1 unless the owner approves. | backup JSON shape |
| Logic | Pure calculations in `lib/*` (no React). Safety rules in `lib/targets.ts` are owner-controlled. | exported functions + their tests |
| AI | Only `services/foodAnalysis/gemini.ts` knows Gemini. Everything goes through `index.ts` (`analyzeFoodPhoto`, `analyzeFoodText`) and `parse.ts#validateAnalysis`, then the Review sheet. | `AnalysisResult`, `AnalysisError` |
| Navigation | `hooks/useRoute.ts` (`Tab`, `TABS`, `ROUTE_REDIRECTS`) + `App.tsx` + `components/TabBar.tsx`. | `Tab` union |
| Sheets | One sheet at a time: `SheetState` union in `ui.tsx`, rendered by `views/SheetHost.tsx`. A new sheet = a new union member + a SheetHost case. | `SheetState`, `useUI()` |
| Strings | `i18n/en.ts` via `t()`. QA module strings only in `modules/qa-feedback/ui/strings.ts`. | string keys |
| Styles | Tokens in `styles/tokens.css`; shared classes in `global.css`; screen styles in `today.css` / `views.css`; QA module uses `qa-` classes only. | CSS custom properties |
| QA module | `modules/qa-feedback/` imports nothing from Philip. Philip wiring only in `src/qaFeedback.config.ts` + `<QaFeedback>` in `App.tsx` + Settings card. | `QaFeedbackConfig`, `index.ts` exports |
| Build / offline | `vite.config.ts` (SW generator plugin, base `./`), `src/sw-template.js`, `public/manifest.webmanifest`. | precache list |
| Checks | Three gates, Story 42 (D-065): `npm run typecheck` + related unit tests per edit; `npm run verify:smoke` per sub-version (build, size, unit, 14 `@smoke` e2e on WebKit); `npm run verify` before a merge (one build, both projects, 402 tests). `playwright.config.ts` is `fullyParallel` at 75% workers, traces on first retry, and `webServer` no longer builds - build first. | `verify`, `verify:smoke`, `@smoke` |
| Deploy | `.github/workflows/deploy.yml`: push to `main` → `npm ci` → `npm test` → `npm run build` (with the `VITE_PUSH_*` repository variables) → GitHub Pages. E2E is not run in CI. The push Worker deploys separately with `wrangler` (`push-worker/README.md`). | `main` branch |

## Owner feedback round (Nov 2026)

- **Targets calculator:** `kg · cm | lb · ft` switch in the card header. `convertForm()` converts the typed, unsaved values, then `updateProfile({ unitPrefs })`; the unit re-sync effect is skipped for that change. Field order: Sex | Date of birth, Weight | Body fat, Height (cm full-width or ft | in). `.input-date` normalizes iOS date inputs.
- **1-month target suggestion:** for Lose/Gain with a weight entered, `resolveRate(goal, weightKg, null)` (the default safe pace from `SAFETY`, unchanged) × 30/7 weeks → “🎯 1 month: X (rate/wk) · Use it”, which fills target weight and rate.
- **Gemini:** `usesDefaultTemperature(model)` — Gemini 3+ requests omit `temperature` (Google advises the default 1.0; low values can loop and truncate JSON); older models keep 0.2. Suggestions use `generateWithRetry` (one retry on `invalidResponse`). SuggestSheet shows the raw error message under “What Gemini said”.
- **Copy:** voice and emoji per D-020; decorative meal (🌅 🌞 🌙 🍿) and macro (🥩 🥑 🍚) symbols are `aria-hidden` spans so accessible names are unchanged.

## Story 11: goal reached → next goal → Philip's plan (D-034)
- **Story 12 (D-035):** the same sheet opens on demand in `manual` mode (`views/goal/ReplanButton.tsx`, `lib/goal/replan.ts`); manual `planChanges` rows never remind on Home (`useGoalState().openManual`). Goals carry an optional date (`lib/goal/deadline.ts`). "Your time" (`lib/training/availability.ts`, `db/availabilityRepo.ts`, `views/goal/YourTime.tsx`) sets 3–5 training days, the lifting budget (`SessionInput.budgetMin`, default 60) and a cardio ceiling. Spec: `docs/stories/STORY_12_REPLAN.md`.
- **Story 14 (D-037):** step 2 of the goal sheet counts an open request only while it is for the goal on screen (`lib/goal/goalChoice.ts`, kept out of `replan.ts` which Home loads); `noAi` marks the request failed. "Why this plan" (`views/learn/WhyPlanSheet.tsx`, lazy) is built by `lib/learn/whyPlan.ts` from engine constants, with an evidence label (`Basis`) per rule and sources only from `SOURCES`; Philip's plans carry optional `GoalProposalRecord.basis`. Strings: lazy pack `src/i18n/learn.ts` (`tl()`). Spec: `docs/stories/STORY_14.md`.
- **Story 15 (D-038):** manual plans are "Update goals" (`views/goal/UpdateGoalsSheet.tsx`; SheetHost routes `{ kind: 'goal', manual: true }` there, goal events keep `GoalSheet`). `lib/goal/update.ts`: phase from now → target, calorie range from the safe pace around maintenance, the goal date estimated from calories, fat range and P/F/C %, the formula draft, the follow-up prompt. `LeverRanges.update` switches the prompt/parser to the new levers (fat, carb days, 3–5 days, accessory sets/reps). Apply keeps the cycle and replaces its goal and phase. Spec: `docs/stories/STORY_15.md`.
- **Pure:** `lib/goal/goalCheck.ts` (events, ETA), `nextGoal.ts` (Same again / Philip's pick / own), `window.ts` (what happened over the goal window, measured maintenance), `proposal.ts` (lever ranges, prompt, validation and caps), `lib/training/nextCycle.ts` (TM progression, shared with the cycle briefing).
- **Data:** `db/goalRepo.ts` (Apply / Undo in one transaction), `db/goalPrompts.ts` (events already shown, `META.goalPrompts`).
- **UI:** `hooks/useGoal.ts` (eager, small) feeds Home's line and the lazy `components/GoalWatcher.tsx`, which opens the `goal` sheet (`views/goal/GoalSheet.tsx`, lazy) and nudges waiting requests. `views/goal/request.ts` builds and sends the request; `GoalHistory` (Progress) and `CloudSettings` (Settings). Strings: lazy pack `i18n/goal.ts`.
- **AI:** `services/coachCloud.ts` talks to the Worker's `/coach` routes (pairing token in `META.coachCloudToken`, device-only); `services/coachAi.ts` is the one way coaching screens ask for JSON (cloud first, then the device key). The Gemini REST details on the phone stay in `services/foodAnalysis/gemini.ts`; the Worker has its own copy in `push-worker/src/coach.js`.


## Story 16: Philip's Playbook (D-039)
- **Rules:** `lib/playbook/rules.ts` holds every playbook number by PB ID (phase lines, rate bands by training age, protein, fat floor, carb cycling, guardrails, increments, e1RM cutoff, the accessory ratio table). `targets.ts`, `goal/carbDays.ts`, `training/cycleGoal.ts`, `goal/update.ts`, `goal/proposal.ts`, `training/startLoad.ts` read from it; `playbook/playbook.test.ts` guards against stray literals and flat-% load nudges. `playbook/prompt.ts` = the compact summary + "Outside my core playbook:" label (`labelOutside`).
- **Loads (PB-8.4):** `playbook/loads.ts` (`plausibleBand`, `checkLoad`, `pushback`, `fixTextLoads`), `playbook/effort.ts` (`rirShift`, `shortSetLoad`; eager-safe), `playbook/loadContext.ts` (profile from TMs, rounding per exercise, `historyFor`, `sessionLoadCheck`, `makeLoadCheck`, `makeTextFixer`). `buildSession` takes an injected `loadCheck` (Session, Plan views; Home doesn't need it) and marks `Prescribed.corrected`. Check-in options and report/Update-goals proposals use RIR math and the band.
- **Today's plan:** `playbook/replan.ts` (pure) + `playbook/sweep.ts` (pure) → `db/playbookRepo.ts` (run once, Undo 24 h, META `playbookUpdate`); `components/PlaybookWatcher.tsx` (lazy) opens `views/playbook/PlaybookSheet.tsx` once on 0.16.1; Settings › Training has `profile.trainingYears` and reopens the sheet.
- **Notes:** `playbook/notes.ts` (signals, `noteReviewItems`, `reviewDay`); `ExerciseCard#NoteField` saves on blur/Enter; `WorkoutSession.note`; `ReviewChange` gains `next` and `swap`.
- **Strength:** `lib/strength/e1rm.ts` (Epley with RIR, `setRatio`, planned lines from the cycle, `planSeries`, `projection`, `combinedStrengthDate`, week lines, `strengthDateShift`). UI: `workout/StrengthStrip.tsx` (card and preview), `StrengthGoal.tsx` (Progress › Strength and next to Goals), dashed planned line in `StrengthPanel`, summary line in `SessionView`, calendar marker in `WorkoutCalendar`.
- **Bundles:** `adjustedTm`/`MAX_REST_BONUS_SEC` moved to `training/program.ts` (re-exported from `checkin.ts`) so the check-in engine is no longer in the first screen; `workout/CoachReportLazy.tsx` lazy-loads the report; Story 16 strings in the lazy pack `i18n/playbook.ts` (`tp()`).


## Story 17 (D-040)
- **Gym days are derived** (`lib/goal/gymDays.ts`): `targetForDate(plans, date, gym)` re-solves carb-day plans for this week's actual gym dates (planned after any one-week move ∪ logged workouts); older weeks use the stored weekday numbers. Views get the context from `useGymContext()`.
- **Schedule order**: `isTrainingDate` (one-week `program.weekDays`), `dayOrderFor` (`weekSwap` → `dayRotation` → 1–4) feed `planDates` and `nextSessionRef`.
- **Today's line**: `lib/goal/todayLine.ts` (pure math) + `views/home/TodayLine.tsx` (lazy chunk, inline SVG charts; Story 18: the Strength card only).
- **One-time updates**: `db/playbookRepo.ts` runs `kind: 'playbook'` (0.16.1) and `kind: 'tdee'` (0.17.1), each with its own META record and Undo.


## Story 18 (D-041)
- **Home:** today's line is the Strength card only (Big 4 small multiples, Goal / 4 wk window); tapping it opens Progress › Strength.
- **Progress** (`#/progress`): no tabs; `components/CollapsibleGroup.tsx` groups (shared with Settings; ids in `lib/settingsGroups.ts`): Body (weight panel, weigh-in, history; open the first time in a run) · Strength (`StrengthPanel`) · Goals (`GoalHistory`, `StrengthGoal`) · Progress estimation (lazy `views/progress/ProgressEstimation.tsx`).
- **Projection (single source for the table and the export):** `lib/training/projection.ts#projectSessions` (pure, read-only) → `lib/training/estimateTable.ts` (`buildEstimateTable`, `groupText`, `exportDates`, `workoutCsvRows`, `toCsv`). Live data: `views/workout/projectionData.ts#useProjection`.
- **Export:** the `exportWorkout` sheet (`views/workout/ExportSheet.tsx`, lazy) from the Workout header (next to Cycle plan) and Progress estimation; CSV via the share sheet, download fallback. Strings: lazy pack `i18n/s18.ts` (`t18()`).


## Story 19 (D-042)
- **QA module:** `browser.ts#shareFiles` hands `[prompt.md, ...screenshots]` to one share sheet ('blocked' → downloads + message); `prompt/files.ts#screenshotNames` = the names the prompt text lists (`template.ts`).
- **Swaps:** `lib/training/exercises.ts` `MORE` / `FREE` / `optionsFor` / `moreFor`; `exerciseFor` accepts any offered option or a custom exercise of that row. UI: `views/workout/SwapMore.tsx` (pre-workout preview, mid-workout swap, Settings › Exercise menu).
- **Own exercises:** `lib/training/custom.ts` (registry, `custom-<n>` ids, `startRule` kind `free`); stored on `program.customExercises`; refreshed by `trainingProgram` reading/creating/updating hooks in `db/db.ts`; `t('exercise.custom-n')` falls back to the name. `db/repo.ts#addCustomExercise`.
- **Different machine:** `SessionExercise.otherMachine` skipped by `sessionLog#lastSetsFor/lastSessionIdFor` (`countsForProgress`), `playbook/loadContext#historyFor`, `strength/e1rm` and the Strength strip; `heavyOk` → `HistorySet.trusted` → `plausibleBand` trusts his log above the outer band.
- **Time away:** `lib/training/breaks.ts` (PB-9.1 tiers `pb9For`, `gapToAsk`, `activeReentry`, `applyReentry`, `inBreak`), `PB_BREAK` in `rules.ts`, writes in `db/breakRepo.ts` (`previewBreak`, `logBreak`, `undoBreak`, `dismissGap`). `planDates` takes `breaks`. UI: `views/workout/TimeAway.tsx` (lazy: `AwayPrompt`, `TimeAwayPanel`, `BreaksCard` in Cycle plan); calendar BREAK tag; session start line; projection re-entry. `goalCheck#goalEvent` is quiet on break days; `coach/brief.ts` lists breaks.
- **Units:** `projectionData#useProjection` returns the program in the switch's unit for display; `StrengthPanel` / `StrengthGoal` read `profile.unitPrefs.weight`.
- **Charts:** `StrengthPanel#LiftChart` (scale, PR reference line, legend, break band). Panel « » only with tabs (`components.css`).
- **Strings:** lazy packs `i18n/s19.ts` (`t19`), `i18n/away.ts` (`ta`); technique cues `i18n/cues.ts` (lazy, cached in `ExerciseCard`).


## Story 20 (D-043)
- **Strength is green:** `views/home/TodayLine.tsx` cards use `pm-cat-leaf`; `StrengthPanel` estimated line/dots, `.strength-dot-est` and the calendar's `.cal-strength` use `--cat-leaf`. Meal log `pm-cat-coral`, Workout `pm-cat-sky`.
- **Gaps told after the fact:** `lib/training/breaks.ts#pastGaps` (earlier unexplained gaps in the cycle, newest first) and `doneSince`; `WorkoutView` asks after `gapToAsk` (`AwayPrompt past`). "No" is kept per gap (`CycleRecord.breakAskDismissedAll`, `breakRepo#dismissGap`). Cycle plan › `BreaksCard` has "Tell Philip about a gap" (`suggestedGap`). `breakRepo#previewBreak/logBreak`: `back` > 0 → Shift only, no re-entry, no TM change, `CycleBreak.confessed`. Breaks never reach `goal/gymDays`, so food targets and history don't change.
- **PB-9.2:** `PB_BREAK.deloadSkip`; `lib/training/deload.ts` (`breakCountsAsDeload`, `stepLiftsSince`, `deloadQuestion`, `deloadRefs`, `stepsAfterSkip`); writes in `db/deloadRepo.ts` (`answerDeload`, `undoDeloadSkip`, `canUndoSkip`); UI `views/workout/DeloadAsk.tsx` (lazy: the question on the calendar screen, the Undo line on the cycle briefing). Skip = deload sessions closed with `WorkoutSession.skipReason: 'deload'` (hidden on the calendar, not counted as skipped in the goal window) and `CycleRecord.deloadCall`; `training/nextCycle.ts#progressionFor` and `projection.ts#tmsFor` step only `stepLifts`. `coach/brief.ts` reports the call. D-066: `stepLiftsSince` also steps a lift whose stretch since the break is `unrated` when the whole cycle hit.
- **PB-4.9 Focus:** `PB_FOCUS`; `lib/training/focusSlots.ts` (eager, tiny: `Muscle`, `FocusLevel`, `FocusSetting`, `FocusSlot`, registry `setFocus`/`focusSlotFor`, refreshed by the `trainingProgram` Dexie hooks); `lib/training/focus.ts` (lazy planner: `rowMuscle`, `muscleOf`, `FOCUS_POOL`, `countWeek`, `planBlock`, `planFocus`, `rangeStatus`, `focusStart`, `settingFor`); `db/focusRepo.ts#saveFocus`. `exercises.ts` `menuSlot/optionsFor/moreFor/exerciseFor` and `session.ts#accessory` take an optional `at` (cycle, week): a moved slot brings its own pick/swaps/more/rep range, a re-sized slot its sets; nothing before `focus.from`. UI: Settings › Training › Focus (`TrainingSettings#Focus` → lazy `views/workout/FocusSettings.tsx`, preview table), Exercise menu tags, `CoachReport` line (`views/workout/focusCopy.ts`), `coach.ts#contextText` and `coach/focusText.ts` for the prompts.
- **Data:** optional `program.focus`, `CycleRecord.breakAskDismissedAll/deloadCall`, `CycleBreak.confessed`, `WorkoutSession.skipReason` (parsed in `trainingBackup.ts`; `schemaVersion` 1; no Dexie version change).
- **Strings:** lazy pack `i18n/s20.ts` (`t20`).



## Story 21 (D-044)
- **Home fit:** `e2e/story21.spec.ts` seeds a real training state at 375/393/440 × 793; `.tl-foot .tl-window` is drawn 32 px with a 44 px tap; `.home-dialog .pm-dialog-text` clamps to two lines.
- **e1RM (PB-8.1):** `lib/training/e1rmPoints.ts` (`bestQualifyingE1rm`, `e1rmPoints`; lazy users only: `StrengthPanel`, `projection.ts`, `views/progress/plannedFor.ts`). `PB_LOADS.chartMaxRir`. Story 30 (D-053): a logged RIR goes through `rules.ts#e1rmLogged` (earlier straight sets' fatigue added back, `PB_LOADS.e1rmFatigueCap`); a logged 5+ (`isLowerBoundRir`) counts only above the lift's last point; a deload session's point only when it beats the last one. The Home tile is unaffected: it scores each session against its own order (`setRatio`).
- **Planned line (PB-8.2):** `strength/e1rm.ts#anchoredLine`; `StrengthPanel` draws it from the last point, `prLabelY` places the PR label.
- **Goals:** `lib/goal/history.ts#goalGroups` → `views/goal/GoalHistory.tsx`.
- **Progress estimation:** `buildEstimateTable(sessions, today, program, mode, { plannedFor })`; cells `skipped` and `e1rm`; `ProjectedStatus` gains `skipped`; `ProjectedExercise.e1rm` (`orderedE1rm` for orders).
- **Export:** `estimateTable.ts#customDates`, `customFileName`, `EXPORT_MAX_AHEAD_WEEKS`; `workoutCsvRows(…, rangeFrom)`.
- **Focus:** `Slot` = `BaseSlot | ExtraSlot` (`C1`–`C6`); `menuSlot/optionsFor/moreFor/exerciseFor` serve extra slots from the focus; `session.ts#buildSession` appends `extraSlotsFor(day, block, at)` (no deload) and trims `dropExtra`; `estimateSeconds` counts them as straight sets; `order.ts` keeps them. Planner `focus.ts`: `PlanContext.daysPerWeek`, `weekFactor`, `BlockPlan.short/factor`, `WeekCount.exercises`, `weeklyShortfall`, `suggestFor`. UI: `views/workout/FocusSettings.tsx` (live), `FocusCard.tsx` + `focusOpen.ts` (Cycle plan → Settings with the editor open), `goal/YourTime.tsx#useAvailabilityResult` (shared) and Focus re-plan on Your time changes. Coach context and the load sweep list extra slots.
- **Strings:** lazy pack `i18n/s21.ts` (`t21`); `en.ts` adds `session.slot.extra`, `why.extra`.
- **0.21.2:** `WorkoutCardState` 'next' has `date`; `workoutCardState(program, sessions, today, breaks?)`; Home `WorkoutCardBody` and `WorkoutCalendar` show rest days (`home.workout.restDay/nextOn`, `cal.line.restDay`, `cal.trainAnyway`).

## Story 22 (D-045)
- **End an exercise (OBS-C76DE3):** `CheckinFlag` adds `'stop'` ("Done for this one"); `TodayChange.endAll` → `checkin.ts#endExercise` (typed sets count as done, the rest leave today's orders, `originalPrescription` kept, `SessionExercise.endedEarly`). `checkin.ts#noteIntent` reads a typed note on the phone ('stop' | 'machine'); `SessionView#checkin` and `#missed` use it before any Gemini call. `parseCoachReply` accepts `endExercise`.
- **No-load moves (OBS-70CF9A):** `ExerciseInfo.noLoad` (hanging/floor core, ball and slider curls). `session.ts` never orders added load for them (`bw: 'top'` replaces `offerLoad`); `ExerciseCard` hides the weight field and ignores stored loads; `checkinOptions` has no load options. `program.ts#isBodyWeightTyped` reads body weight typed in either unit as body weight (all bodyweight moves).
- **Swap mid-exercise (OBS-E46BD9):** `sessionLog.ts#swapInSession` splits after done sets: the first entry keeps its done sets, a new entry (`continues: true`, same slot) carries the sets left. `repo.saveWorkoutSession` matches entries by slot + exercise + `continues`. A machine note opens the swap list (`ExerciseCard` `swapNudge`).
- **TM evidence (PB-4.17, D-066):** `lib/training/tmEvidence.ts` (`measuredE1rm`, `sessionEvidence`, `tmRaise`, `evidenceSince`; constants `PB_TM_EVIDENCE`). `checkin.ts#reviewSession` takes `ReviewContext.tmRaise` (a callback, so the eager check-in module doesn't load it) and adds a `tm` item with `why: 'strong'`; `views/workout/session/Finish.tsx#Review` builds the callback, with `recentPeak` over the imported `history.prs` and `enteredPrPoints` (PB-4.18). `ExerciseCard` asks reps left on the main lift's top and + sets as well as the last work set (PB-4.12 update). `focus.ts#MAIN_SHARE` (press 0.5, PB-4.9 update) feeds the planner, `countWeek` and `hardWeek`; `buildWeek` plans on `effort: 'phaseIn'`; `FocusSetting.planner` / `FOCUS_PLANNER` (2) and `focusMigrate.ts` mark an older plan `replan` (Settings shows `focus.replanCount`). Sanity checks (D-066): `lib/training/setCheck.ts` (`repsTypo`, `muchLighter`) drive two notes on `ExerciseCard`; `machines.ts#loggedMinutes` is the one reading of a log's length (StrengthPanel, WorkoutCalendar, `coach/brief.ts`, `training/coach.ts`); `goal/deadline.ts#continuation` moves a carried goal's date out to `PB_GUARD`'s caps; `FinishCheck` notes an empty day. `bankFor` lives in `progress.ts` (re-exported by `nextCycle.ts`) so `db/repo.ts` can keep the bank on review, coach and undo rows.
- **Order (PB-5.4):** `order.ts` no longer pins the main lift. `training/mainOrder.ts#mainAfterWork` (no imports; Home reads it) feeds `checkin.ts#reviewSession` (no TM cut), `progress.ts#cycleOutcomes` (no miss), `sessionLog.ts#summarize` (no "missed") and `e1rmPoints.ts` (fatigued points only when higher). `ExerciseCard` `notice` on the main card.
- **Bundles:** `ReorderList` and `StartCycleView` are lazy (`useLongPress` moved to `views/workout/longPress.ts`). Strings: lazy-ish pack `i18n/s22.ts` (`t22`, in the workout chunk).

## Story 23 (D-046)
- **End time:** `ActualSet.doneAt` stamped in `ExerciseCard#setActual`. `lib/training/machines.ts` (light, in the workout chunk): `LEAVE_ASK_MIN`, `shouldAskLeave`, `defaultGymId`, `barAt`, `memoryKey`, `photoKey`. `lib/training/machineCalc.ts` (Story 23 chunk): `suggestedEnd`, `lastDoneAt`, `endFromClock`, `clockOf`. `SessionView` shows `LeaveAsk` and passes `FinishTime` into `FinishCheck` (`endField`, `yesDisabled`); `finish()` uses the chosen time; a reopened log can change its `finishedAt`.
- **Gyms:** `TrainingProgram.gyms/gymId`, `WorkoutSession.gymId`; new sessions start at `defaultGymId`; `GymChip` (lazy) on the session screen; `barAt` gives the gym's plate set to every rounding in the session. Settings › Training › Gyms: `views/workout/GymSettings.tsx` (lazy) + `db/gymSettingsRepo.ts`, strings `i18n/gyms.ts`.
- **Machines (PB-8.6):** `TrainingProgram.machines/machineLast`, photos in `meta` (`machinePhoto:<id>`). Workout side: `db/gymRepo.ts` (`addMachine`, `pickMachine`, `forgetMachineChoice`, `setMachineRatio`, `machinePhoto`, `setCurrentGym`), `views/workout/SessionParts.tsx` (`MachinePicker`, `MachineLine`, `GymChip`, `LeaveAsk`, `FinishTime`; re-exports `onMachine/offMachine/feelerFrom/setMachineRatio` for `SessionView`, which loads them on demand). `machineCalc.ts#onMachine/offMachine/feelerRatio/feelerFrom/machinesFor`. `ExerciseCard` props `onMachine`, `machinePanel`.
- **Progress:** `sessionLog.ts#forProgress` (single place): used by `lastSetsFor/lastSessionIdFor/countsForProgress`, `loadContext#historyFor`, `strength/e1rm.ts#sessionE1rm/lastWeekLine`, `StrengthStrip`, `projection.ts`.
- **Backup:** `trainingBackup.ts` (since Story 30 a re-export of `lib/training/backup/`: `io` export/restore, `check` strict readers, `program`, `sessions`, `parse`) validates the new fields and `machinePhotos` (JPEG/PNG data URLs only); `exportTraining` reads photos from `meta`; `restoreTraining` writes them (replace clears old ones). `backup.ts` export/restore transactions include `meta`.
- **Strings:** `i18n/s23.ts` (`t23`, Story 23 chunk) and `i18n/gyms.ts` (`t23g`, GymSettings chunk).

## Story 23, reminders (D-046 addendum)
- **Worker:** `push-worker/src/reminders.js` (`checkConfig`, `zoned`, `atLocal`, `mealEvents`, `due`, `checkMeal`, `checkWorkout`, `prune`; types in `reminders.d.ts` for the app's contract test); `index.js` `remindersRoute` + `Reminders` Durable Object (binding `REMINDERS`, migration `v3`). `/timer` passes `silent`.
- **App:** `features/notifications/reminders.ts` (settings in `meta` `reminders`, `configBody`, `saveReminders`, `resyncReminders`, `mealLogged`, `workoutPing`, `stopReminders`, `scheduleRest`), strings `features/notifications/internal/i18n.ts` (`t23r`). `features/notifications/reminderHook.ts#watchMeals` (Dexie hook, from `PlaybookWatcher`). `SessionView` loads the service on demand for the rest push, ticked sets, finish and discard. `features/notifications/ReminderSettings.tsx` (lazy, in Training › Rest). `restPush.scheduleRestAlert(…, silent)`. `sw-template.js`: `type: 'reminder'`, `silent`, every push shown.
- **Leave question:** `machines.ts#shouldAskLeave` also after `IDLE_ASK_MIN` (30) since the last ticked set.

## Story 24 (D-047)
- **Movers:** `lib/training/movers.ts` (eager, small): `moverOf` (pattern from the menu row + `OWN` exceptions; own exercises by their row), `restClass` / `restFor` (PB-5.6), `canPair` / `pairIndexes` (PB-5.7). `session.ts`: accessories rest by type; `SessionInput.dropOffs` (PB-4.10: +30 s, two in a row one set fewer, `Prescribed.dropOff`); `estimateSeconds` pairs accessories in slot order (any slots, not only A1/A2).
- **Session log:** `sessionLog.ts#pairUp` (in his order; skips main, `continues`, `single`, skipped, ended; split pairs), `partnerOf`, `splitPairs` (from this cycle's logs), `dropOffsFor`, `hardReps`, `droppedOff`, `hardSetCount`. `createSession(…, { split })`. `SessionView#restAfter` (first of a pair: no timer while the partner has sets left; second: the round's rest), `splitPair`; reorder and swaps call `pairUp`. Card line: lazy `views/workout/PairLine.tsx` via `ExerciseCard.extra`.
- **Focus:** `Muscle` has `lats` and `midBack` (no `back`); `rowMuscle` D2-A1 mid back, D4-A1 lats; `muscleOf` reads the mover in back rows; `FOCUS_POOL.lats/midBack`; upper chest uses `low-to-high-cable-fly`. `lib/training/focusMigrate.ts` (lazy): `migrateFocus`, `migrateStoredFocus` (from `PlaybookWatcher`); `trainingBackup.focus` accepts `back` and migrates. `FocusSetting.replan` → a line in Focus, the Cycle plan card and Settings › Training until confirmed. `focus.ts#hardWeek` → Focus "Last 7 days: hard sets".
- **Goals:** `views/goal/rateText.ts` (pace vs band), used by `GoalSheet` (+ "Use <date> instead") and `UpdateGoalsSheet`; `views/goal/RateCheck.tsx` (lazy, Progress › Goals, `meta` `rateCheck24`).
- **Body:** `WeightEntry.waistCm`, `shoulderCm` (`MEASURE_CM`); `logWeight(…, tape)`; Progress weigh-in fields + `Measurements` panel.
- **Strings:** `i18n/s24.ts` (`t24`); `i18n/lazyEn.ts` (`lazyStrings`, `addStrings` in `i18n/index.ts`; `StringKey` includes its keys).
- **Rules:** `PB_REST`, `PB_HARD`, `PB_SUPERSET` in `rules.ts`; `PLAYBOOK_PROMPT` carries PB-4.10, PB-5.6, PB-5.7.

## Story 25 (D-048)
- **Effort rules:** `rules.ts` `PB_EFFORT`, `repsToFailure`, `estRir`, `shareForRir`, `orderRir`, `isHardRir` (PB-4.11). `program.ts`: `EffortMode` (`legacy` | `phaseIn` | `full`), `LEGACY` / `FULL` tables, `EFFORT_TARGETS`, `derivedRir`, `workSets(block, week, lift, mode)` (every non-+ RIR derived from the load; last work set of B and D `rated`), `effortOf(cycle)`, `effortForNewCycle(cycles, block, index)`.
- **Cycle table:** `CycleRecord.effort` (`phaseIn` | `full`; absent = before Story 25 → `legacy`), set in `repo.startCycle` and `goalRepo` (restart). `SessionInput.effort` is passed by `HomeView`, `WorkoutCalendar`, `SessionView` (and `liftOutlook`), `PlanView` and `projection.ts` (future cycles: `effortForNewCycle`). Planner and tests default to `full`.
- **Progression (PB-4.13):** `CycleOutcome` adds `unrated`; `LoggedMainSet.rated/rir/orderedRir`; `PB_PROGRESS` (`tolerance` 2, `minRated` 2); `decidesProgress`. `progress.ts#cycleOutcomes` feeds rated sets and logged RIR; `nextCycle.ts#progressionFor` rows carry `fromKg` and `outcome`; `StartCycleView` shows "Your training max" per lift (`i18n/s25.ts`). `breaks.ts#applyReentry` drops `rated` and rescales share and RIR.
- **Logged RIR (PB-4.12):** `ActualSet.rir` (0–5); lazy `views/workout/RirAsk.tsx` on the last work set (`ExerciseCard` `rate`), CSS `.set-rir`. `sessionLog.ts#exerciseEfforts` (RIR + `logged`/`estimated`), `hardSets`; `playbook/effort.ts#setRir` (moved from `loadContext`, re-exported) and `actualRir`.
- **Analytics:** `focus.ts` planner and `countWeek` count main-lift sets only at RIR ≤ 4; `hardWeek` uses `hardSets`. `e1rmPoints.ts#bestQualifyingSet` (logged RIR first; estimated non-+ sets only at ≤ 3 RIR effort), `E1rmPoint.measured`. `strength/e1rm.ts` and `loadContext.historyFor` use `actualRir`.
- **Backups:** `trainingBackup.ts` accepts `actual.rir` (0–5), `prescribed.rated`, `cycle.effort`; `schemaVersion` 1.

## Story 26 (D-049)
- **Weight trend:** `lib/weightTrend.ts` (`weightTrend`, `trendKg`, `trendSlope`, `TREND_RULES`), eager (Home). `cycleGoal.ts#rollingWeight` and `weight.ts#weeklyTrend` delegate to it; `weightProgress`, `goalEta`, `todayLine#weightSeries`, `weighIn` (via `startingWeight`) and `coach/brief.ts` read it.
- **Maintenance:** `goal/maintenance.ts#measuredMaintenance` (lazy); `goalWindow` uses it (`WindowInput.skip`); `coachBrief.ts` loads 28 days of food for the brief's maintenance line.
- **Calibration:** `goal/calibrate.ts` (pure), `db/calibrateRepo.ts`, `components/calibrationHook.ts` (in `GoalWatcher`), `views/goal/CalibrateSheet.tsx` (sheet kind `calibrate` in `ui.tsx` / `SheetHost`), `i18n/calibrate.ts` (`tc`). Home: `useMeta(META.calibrationOffer)` → line `home.line.calib`, action `home.calibAction`.
- **Data:** meta `calibrationOffer`, `calibrationState` (device-only). `TargetPlan.inputsSnapshot` may carry `source: 'calibrate'`, `calibrationKcal`, `calibration` (free-form, already accepted by backups; `schemaVersion` 1). `weighIn.TargetRefresh.calibrationKcal` carries the offset.
- **Rules:** `PB_CALIBRATE` in `rules.ts` (PB-2.4).

## Story 27 (D-050)
- **QA share:** `modules/qa-feedback/prompt/shareFiles.ts#loadPromptScreenshots` (loaded with the prompt builder) reads a prompt's screenshots from `prompt.observationIds`, never the Inbox selection.
- **Check-in additions:** `lib/training/checkinLoads.ts` (`usefulLoadOptions`, `lightestOptions`, `isFirstEstimateSet`, `estimateCalibration`, `noteLoad`, `needMoreTime`), `lib/training/whyLine.ts`, words in `i18n/checkinWords.ts`; loaded together as `views/workout/checkinChunk.ts` through `useCheckinChunk()` (own lazy chunk). `TodayChange` gains `calibrate` and `setKg`; `SessionExercise.restMore`; `reviewSession` reads it.
- **Workout chunks:** `PlanView` and `CardioCard` are lazy (`cardioValue` moved to `views/workout/cardioValue.ts`).
- **Push health:** `features/notifications/pushHealth.ts` (`checkPush`, `browserPush`), `reminders.ts#healAndResync` (from `features/notifications/reminderHook.ts`), meta `pushHealth`; the service worker posts `{ type: 'push-seen' }` to open windows on each push; Settings › Rest alerts shows the test result and Reconnect.
- **Time away:** `PB_BREAK.askAfterDays` 2; Home's Philip line `home.line.away` / `home.awayAction` (gap check imported after the first paint).
- **Weigh-in:** `ProgressView#WeighInTake` applies `refreshPlan` on mount once per weigh-in (keyed by a counter, shown when the live list has the new entry), Undo appends the previous plan effective today.
- **Enter yourself:** route `mealsType` (`#/meals/type`, lazy `views/TypeFoodView.tsx`, `views/SuggestBox.tsx`), `lib/foodSuggest.ts`, `lib/keyboard.ts`. `AddPanel` takes `renderBox` and `onReview`.
- **Home Strength board:** `views/home/TodayLine.tsx#LiftChart` draws at the measured width (`useWidth`, ResizeObserver).
- **Words:** `i18n/s27.ts` (Settings, Progress, Enter yourself), `i18n/checkinWords.ts` (workout).

## Story 28 (D-051)
- **Modules:** `src/features/<name>/` — top-level files are public entries, subfolders (`internal/`) private; enforced by `src/features/features.test.ts` (also the emoji check for feature strings). Current modules: `notifications` (rest alerts, reminders, push health, the check, iPhone timer, their settings), `extras` (switches), `own-menu`, `insights`. Target layout and move order: the "Philip app map" artifact (13 modules: shell, nutrition, food AI, workout UI, training engine, strength & progress, goals, coach AI, playbook, body weight, notifications, backup, QA).
- **Notifications:** `features/notifications/check.ts` (`runCheck`, `healthSteps`, `sendStep`, `workerFetch`), `NotificationSettings.tsx` (lazy from `TrainingSettings`; beep, alerts, Reconnect, check, iPhone timer, reminders), `iphoneTimer.ts` (meta `iphoneTimer`; `SessionView#startRest` and the own-menu rest call it inside the tap), strings `internal/i18nSettings.ts` (`tn`). Worker: `GET /health`, `WORKER_VERSION` 28.
- **Extras:** `features/extras/flags.ts#useExtras` (meta `extras`, all off by default), `ExtrasSettings.tsx` (Settings › App). Read by `HomeView` (strength board, calorie line), `ProgressView` (measurements, estimation), `WorkoutView` (export), `PlanView` (Focus card), `TrainingSettings` (Focus, gyms, treadmill), `SessionView` (gym chip, machine picker, `CardioCard simple`).
- **Own menu:** `TrainingProgram.mode`, `WorkoutSession.own` (cycle 0). `features/own-menu/ownSession.ts` (pure), `OwnMenuView.tsx` (lazy from `WorkoutView`), `PlanModeSetting.tsx` (lazy from `TrainingSettings`). Home's Workout card shows `OwnCardBody`. `saveWorkoutSession` keeps an own session's prescriptions as sent; `sessionE1rm` counts every work set of an own session.
- **Strength card:** `todayLine.ts#planPoints` (continuous plan), `s17` `line.unit`, `line.tileNums`.
- **Talk to Philip:** `features/insights/insights.ts` (pure: `computeInsight`, `insightText`, `insightPrompt`, `parseInsightReply`), `load.ts`, `InsightPanel.tsx` (lazy from `AskView`), chips via `chips.ts`.

## Story 29 (D-052)
- **Crash safety:** `components/ErrorBoundary.tsx` (class; around the routes in `App.tsx`, keyed by tab, and around `SessionView` in `WorkoutView.tsx`; plain fallback, Reload, Details; offline it says the screen is not saved yet). `lib/lazyRetry.ts#lazyRetry` replaces `React.lazy` everywhere outside `modules/qa-feedback` (portable, untouched): a failed import sets sessionStorage `philip-chunk-reload` and reloads once (not offline); with the flag set it rethrows to the boundary; the next chunk that loads clears it.
- **Service-worker update (M3):** `sw-template.js` no longer calls `skipWaiting()` on install; a `{type: 'SKIP_WAITING'}` message does. `lib/pwa.ts#registerServiceWorker(onWaiting)` announces a waiting worker (also checks for updates on return to view); `setPendingUpdate`/`onPendingUpdate`; `components/UpdateBar.tsx` applies it at once with no open workout (`repo.hasOpenWorkout`), else shows "New version ready." with Reload; the page reloads on `controllerchange`.
- **Precache:** `vite.config.ts#precachedCode`: the entry chunk and its imports, and the chunk holding `SessionView` with its imports and lazy chunks (plus their CSS); fonts (not latin-ext), images and public files as before. Every other chunk is cached by the fetch handler on first use. `npm run size` counts the service worker's list.
- **Set saves:** `repo.updateWorkoutSession(id, change)` reads, changes and writes in one `rw` transaction through the frozen-orders helper shared with `saveWorkoutSession`; `repo.sameSessionExercise` (slot + exerciseId + continues). `SessionView` edits go through `update`/`updateEx` change functions; `ExerciseCard`'s `onChange(next, apply)` passes the change as a function. `SetRow` keeps typed text locally and writes on blur, Done or 400 ms idle; follows outside changes to the stored set when its field is not focused; `enterKeyHint="next"`, `autoComplete="off"`.
- **Wake lock:** `lib/wakeLock.ts#holdScreenOn`, `hooks/useWakeLock.ts` (in `LiveSession`); `TrainingProgram.keepScreenOn` (optional; absent = on), Settings › Training switch.
- **Unrated sets:** `TmReason` adds `'unrated'` (`nextTm`); `lib/training/ratedSets.ts` (`ratedSets`, `unratedSets`, `cycleRatedSets`); `FinishCheck` lists done rated sets with no RIR; `StartCycleView` lists the ended cycle's rated sets for lifts held as unrated and writes RIR through `updateWorkoutSession`; `RirAsk` (optional `label`) shows once reps are in and never clears on a second tap. The brief notes TMs held for that reason.
- **setTm proposal:** `lib/training/setupEstimate.ts` (`tmFromSet`, `tmFromOneRmKg`, shared with `SetupView`); `lib/coach/memory.ts` (`parseSetTm`, `parseAskReply(raw, {blank, question})`); `AskView` shows "Start {lift} at a {tm} training max?", Yes → `addTm({reason: 'setup'})`.
- **Training-first start:** `StartCycleView` weigh-in field (`logWeight`) and "Food targets later" (`targetPlanId: null`); `lib/training/plates.ts` (`defaultUnit`, `defaultBarIn`, `barKgFrom`, `BAR_KG`), `SetupView#BarField` (also Settings › Training › Bar); `setUpTraining(input.time)` saves `trainingDays` and `availability`, and writes meta `extras` `{strengthBoard: true}` only when no row exists.
- **Tour:** `TourContext.focus` (`'training' | 'food'`), first step `focus` with choices, training steps `trainStart`, `trainProgress`, `trainBye` on Home; meta `tutorialFocus` (device only).
- **Philip's brain:** `lib/coachReady.ts#readyFrom`, `services/coachAi.ts#coachReady`, `hooks/useCoach.ts#useCoachReady`; Settings `BrainCard` (`#settings-brain`, cloud pairing + device key, one status line) at the top; `lib/settingsGroups.ts#focusSettingsCard`; `components/OpenBrainButton.tsx` under every no-key message.
- **Prompts:** `i18n/labels.ts#REPLAN_LABEL` (shared with the goal pack); `playbook/prompt.ts#splitOutside` replaces `labelOutside`; `outside` on `CoachChatMessage`, `CoachMessage`, `CoachThread.reportOutside`, `GoalProposalRecord` (optional, not indexed; in backups); `components/OutsideTag.tsx`. `buildBrief` takes `unit` (the plate unit), writes every load with its unit and blank TMs as "not set yet"; `askPrompt` asks for his unit and his numbers.
- **Indexed reads:** `db/coachBrief.ts#recentSessions` (last 3 cycles by `[cycle+week+day]` + 84 days by `date`); `useGymContext` reads the last week; `applyAvailability` counts open workouts by `status`. Full reads stay where full history is the point (backup, calendar/strength views, insights, goal planning).
- **Strings:** 324 strings used only by lazy screens moved from `en.ts` to `lazyEn.ts`; every lazy file that uses one imports `i18n/lazyEn`. The workout calendar is its own chunk.

## Story 31 (D-054)
- **Record chart (PB-8.7):** `lib/training/recordLine.ts` (`recordLine`, `hardSetE1rm`, `RecordPoint` with `source` start | logged | model and a `why`); `PB_STRENGTH`, `trainingYearsOn`, `profileYears`, `weeklyGainPct` in `lib/playbook/rules.ts`. `views/StrengthPanel.tsx#recordInputs` (first setup PR = start; later re-tests and `program.loggedPrs` = green; a re-test made from a logged PR isn't drawn twice); the planned line anchors at the last record point. `e1rmPoints.ts#setsBefore` is exported and matches loads within `PB_LOADS.sameLoadShare`. Strings in `i18n/s31.ts` (lazy pack). The Home strength board (an extra) and `projection.ts` are unchanged.
- **Log a PR:** `views/progress/LogPr.tsx` (`parsePr`); `TrainingProgram.loggedPrs?: LoggedPr[]` (optional; backup `program.loggedPrs`, `backup/program.ts#loggedPr`). "Use it for my training max?" appends a `retest` TM row.
- **RIR chips:** `RirAsk` takes `ordered` and shows "Logged: …" plus the slip line (`PB_STRENGTH.slipRirGap`); `.set-rir-n[aria-checked='true']` is inverted.
- **Training start:** `views/TrainingStart.tsx` (Settings › Training and the playbook sheet); `Profile.trainingStart?` (backup optional); `ConfirmDialog` takes `cancelLabel`.
- **Several photos:** sheet `photo` carries `files: File[]`; `ActionFileButton` `multiple` + `onFiles`; `PhotoSheet` (`takePhotos`, carousel CSS in `views/photo/photos.css`, lazy); `services/foodAnalysis` `analyzeFoodPhotos`, `gemini.ts#photosParts` / `analyzePhotosWithGemini`, `prompt.ts#foodPhotosPrompt`, `PHOTO_MAX` 6.
- **Talk to Philip:** `BriefFoodDay` adds optional `fatG`, `carbsG`, `items`; the brief's "Today so far" line and the goal deadline; `memory.ts#fitReply` (cap `ASK_REPLY_MAX` 1200, sentence end) and `fixButtonName`.
- **QA module:** `PromptBuilder` asks to archive after `shareFiles` delivers (not after Generate).
- **Workout unit:** `LiveSession` and `StartScreen` read `profile.unitPrefs.weight` live; a gym change syncs the switch to `gym.plateUnit`, a flip at a gym saves to it.
- **Progress:** no group starts open.

## Story 31.2 (D-054 addendum)
- `lib/training/recordLine.ts`: `tmStepsFor`, `recordLines` (one builder for Strength charts, Goals and the calendar), `recordDate` / `combinedRecordDate`, `recordInputs` moved here from StrengthPanel. `RecordWhy` adds `tm`.
- `lib/training/progress.ts#withCycleTms`, applied in `hooks/useData#useCycles`.
- `program.ts#cycleOutcome`: full-rep fallback for unrated lifts. `RirAsk` takes `decides`.
- `PB_PROTEIN.gain.def` 2.0; `TargetsView#CurrentCard` (i) (`pfc.*` in `i18n/s31.ts`).
- `services/foodAnalysis/gemini.ts`: `relay` option and `viaRelay`; `PhotoSheet` passes the Worker URL and pairing token. Worker: `POST /food` (`push-worker/src/index.js#foodRoute`, `MAX_FOOD_BODY`), `[placement] mode = "smart"`.
- `cycleGoal.ts#PB_RATE_BLOCK`: `rateOutOfRange` can be an error.
- Calendar `.cal-deload`, session header `.deload-tag`.

## Story 32 (D-055)
- `src/features/workout-help/` (public: `pace.ts`, `fit.ts`, `feel.ts`, `TimeFitPicker.tsx`, `WorkoutHelp.tsx`, `FeelBox.tsx` lazy): personal pace, the time fit (PB-5.8, `PB_FIT`), Low battery, "Didn't feel it here", the pain line (`PB_PAIN`). `StartScreen` holds the choice and starts the fitted plan; `PreviewRow` takes `help`; `ExerciseCard` lazy-loads `FeelBox`. `focus.ts#plannedMuscle`.
- `src/features/history-import/` (public: `parse.ts`, `store.ts`, `summary.ts`, `labels.ts`, `ImportHistory.tsx` lazy in Settings › Backup, `PastTraining.tsx` in Progress › Strength). `StrengthPanel` draws the "All-time best" line (`data-line="best"`).
- Data: `WorkoutSession.fit`, `SessionExercise.feltOff`, `ImportedHistory` in `meta` `historyImport`; backup `training.history` (`lib/training/backup/history.ts`, `io.ts#restoreHistory`). All optional; schemaVersion 1.

## Story 33 (D-056)
- **Settings** is five collapsible groups, nothing open on landing: Meal log (the targets link) · Workout (`training.title`, renamed) · Philip & AI (the brain card, photo note, memory) · Units, help & feedback · Your data. `settingsGroups.ts` adds `settings-meals`; `focusSettingsCard('brain')` opens `settings-ai`, and `OpenBrainButton` opens the card's `<details>` before scrolling.
- **Reps left (PB-4.12 update):** `views/workout/RirAsk.tsx` is a yes/no ladder (`i18n/s33rir.ts`), same stored 0–5.
- **Calibration set (PB-4.14):** `lib/training/rirTest.ts` (`dueForTest`, `lastTestDate`) decides it in `LiveSession` and marks `SessionExercise.rirTest` at finish; `lib/training/rirGap.ts` (`testGap`, `biasVerdict`, `testedExercise`) is read by the lazy summary line. `PB_RIR` in `rules.ts`; instruction in `i18n/s33session.ts`.
- **Treadmill (OBS-AEAF05):** `Treadmill.calibration` (`speedRatio`, measured/from mph, date). `treadmill.ts` splits `dialMph` (model) from `settingToMph` (model × ratio) and adds `measuredMph`, `calibrateSpeed`, `CALIBRATION`; `parseTreadmillRead` takes the stored machine so a re-read keeps it. UI in `CardioCard` (`i18n/s33cardio.ts`); backup `treadmillCalibration` in `backup/program.ts`.
- **Carry the weight (OBS-098875):** `ExerciseCard` asks after an off-order logged set; panel is `views/workout/Story33.tsx#CarryAsk` (lazy).
- **Last week vs this week (OBS-31567E):** `lib/strength/e1rm.ts#lastWeekLines` returns what he did and what was ordered; `StrengthStrip` labels them and shows the order when they differ.
- **QA module:** the correction box sits under "Original words"; prompt heading "Correction or extra detail the user added later". `originalText` stays immutable.
- **CSS:** the iOS date normalisation is keyed off `[type='date']` / `[type='time']`, not only `.input-date`.
- **Budgets:** new words and panels in their own chunks (`s33*`, `Story33.tsx`, `rirGap.ts`) to keep the workout chunk inside D-030. It sits at exactly 30.0/30 KB gzip.

## Story 35 (D-058)
- **Body fat:** `db/types.ts` `BodyFatSource`, `BODY_FAT_SOURCES`, `ARM_CM`, `THIGH_CM`, `TAPE_FIELDS` (the one list the form, the Body panel and the backup validator iterate). `lib/bodyFat.ts` (pure): `bodyFatReadings`, `lastBodyFatSource`, `currentBodyFat` — the mean of the newest `BF_AVERAGE_OVER` (3) readings sharing the newest reading's source. `repo.logWeight(date, kg, db, extras: WeighInExtras)` writes the entry and, when the date is the newest, syncs `profile.weightKg` and `profile.bodyFatPct` + `bodyFatDate` in the same transaction. Nothing downstream changed: `targets.ts`, `weighIn.ts`, `replan.ts` and `cycleGoal.ts` already read `profile.bodyFatPct`.
- **UI:** `ProgressView` `WeighIn` (body fat + source always, the five tape sites behind `extras.measurements`), `BodyFatPanel` (targets-use / latest / change / readings), `Measurements` now loops `TAPE_FIELDS`. Strings `i18n/s35.ts` (`t35`).
- **Dialog box:** `lib/dialogPages.ts` (`DIALOG_ROWS` 2, `splitSentences`, `paginate(text, fits)` — pure, measurement injected), `hooks/useDialogPages.ts` (measures the real paragraph in a layout effect, re-pages on width change only), `components/DialogBar.tsx` (`unpaged` prop, caret button `.pm-dialog-next`, action only on the last page, full text in a `.visually-hidden` span). `GymCharacter` is called at `scale={2}` in every dialog bar. Styles in `components.css` under `.pm-dialog-with-portrait`.


## Story 36 (D-059)
- **Rest survives the screen (OBS-C790AE):** `META.restTimer` holds `{ sessionId, endsAt, durSec, index }` for the rest running now (device-only, not in backups). `LiveSession` writes it in `startRest`, clears it in `stopRest` and when the rest ends, and reads it once on mount (`StoredRest`, `REST_BACK_MS` 60 s): still running → the bar comes back ticking with `restOf` restored; ended within a minute → "Time's up"; older → forgotten. The 10 s push was always scheduled on the Worker, which is why the alert arrived while the bar did not.
- **Keeping the plan is recorded (OBS-10BEA6):** `db/goalRepo.ts#keepPlan` writes a `dismissed` `PlanChange` for the cycle, event and reason. `isResolved` (`lib/goal/replan.ts`) counts only applied or dismissed rows, so Home's line now clears. In `GoalSheet`, mode `keep` on an off-track event shows "Keep it, nothing changes" as the primary action and drops "Ask Philip for the plan" to secondary. Another reason is still its own event.
- **The dialog box inside a card (OBS-E5DD54):** with a portrait the action hangs below the bottom frame. Inside `.today-card` (`.pm-hero`, chamfered with `clip-path`) that would be cut off, so `today.css` keeps the action inside the box there and gives it 12 px more room (36.6).
- **When did you start lifting (OBS-FFB4E1):** `TrainingStart.tsx` asks how he wants to answer first — "Enter by date" or "Enter number of years" — and shows only that field; Save says why it is disabled; the current value reads "Since Mar 1, 2022, about 4.8 years" (the `short` format dropped the year). Pure helpers unchanged.
- **The iPhone shortcut's name (OBS-909AD2):** Shortcuts answered "Could not find the shortcut Philip Rest", so the scheme works and the shortcut was not there under that name. `SHORTCUT_NAME_KEY` (device-only meta) holds his name for it; `shortcutUrl(sec, name)` and `startIphoneTimer(sec, name, nav)` take it; `NotificationSettings` has the field and a line after Test naming what to compare. Read at both call sites (`LiveSession`, `OwnMenuView`).
- **Body figure (36.5–36.7):** `lib/body/silhouette.ts`: `silhouetteOf` (schematic widths), `bodyIndexes` (FFMI, FMI + capped muscle / visceral nudge), `renderPick` (nearest bucket + faded neighbour). `views/progress/BodyFigure.tsx` (lazy): backdrop, `Mannequin` (render or `Schematic`), `Rings`. `public/body/*.webp` listed at build in `__BODY_RENDERS__` (`vite.config.ts`), outside the precache. `lib/body/renderRings.ts` is generated by `scripts/body-renders.py`; see `docs/BODY_RENDERS.md`.
- **Body import (36.2, 36.6):** `features/body-import/`: `parseBody.ts` (values by label), `store.ts` (`BodyImportStamp.replaced` holds his own entries that "replace" wrote over), `PastBlocks.tsx`.

## Story 40 (0.40.1-0.40.5, D-064)

**Collapsible group summaries.** `CollapsibleGroup` takes `summary?: string | null`, rendered in the
`<summary>` beside the title and **outside** the `lazy` gate -- a summary inside it would be exactly the
text a closed group cannot show. Keep it a plain string computed from data the screen already holds: a
group whose numbers live in its lazy chunk gets no summary rather than pulling the chunk in. That is why
`progress-strength` and `progress-estimate` have none.

**Settings groups.** Seven: `settings-extras`, `settings-meals`, `settings-training`, `settings-ai`,
`settings-app` (units), `settings-help`, `settings-data`, all in `lib/settingsGroups.ts`. Your data is
three tiers in one component, because the verify tier reads the JSON the export tier just wrote.

**One `why` door.** `SheetState` has `why` with `section?: 'plan' | 'number'`; `WhySheet` owns the modal
and the tabs, and `WhyPlanSheet` / `WhyStuckSheet` take a `bare` flag to render without their own.
Playbook stays a separate kind: it runs the one-time update, not an explanation.

**Wake lock removed.** `keepScreenOn` remains in the stored types and `backup/program.ts` so older
backups still import; nothing reads it.

**Build and budget.** `vite.config.ts` puts react, react-dom and dexie in a `vendor` chunk, so a deploy
re-downloads the app chunk alone. `scripts/size-budget.mjs` therefore sums **every** script and
stylesheet `index.html` loads, and prints which files it counted; taking only the first was honest only
while the build emitted exactly one entry.

## Scale from Apple Health (0.42.6, D-069)
- `features/scale-sync/pull.ts`: `pullScale()` GETs `/scale` (Bearer cloud token), writes each valid day via
  `logWeight` unless his own weigh-in is newer than the measurement, stamps `meta.scaleSync`, POSTs `/scale/ack`
  with `{date, at}` pairs. Never throws; `notPaired | oldWorker | unauthorized | network` otherwise.
- `ScaleWatcher.tsx` (lazy, background in `App.tsx`): pulls on mount, `visibilitychange` and `online`.
- `ScaleSettings.tsx` (Settings › Your data, beside Import past body data): address, copy token, check now.
- Worker: `push-worker/src/scale.js` (checks) and `ScaleInbox` in `index.js`. Shortcut: `docs/SCALE_SHORTCUT.md`.

## Story 37 (0.37.1-0.37.4, D-060)

- **The trace (`lib/diagnose/trace.ts`, read-only):** `traceTm` (per cycle: block, effort mode, deciding sets with the reason each was dropped, verdict, earnings and bank, what `tmHistory` actually recorded and whether rule and record disagree), `traceRecord` (the record line's own `why` per point, plus the evidence and logged-answer counts and the modelled weekly rate), `traceE1rm` (per-set include/exclude for the older e1RM path; built and tested, not surfaced), `traceStrengthDate`. Every verdict comes from the function the app decides with, and `lib/diagnose/trace.test.ts` asserts the trace against `cycleOutcomes`, `progressionFor`, `e1rmPoints` and `combinedStrengthDate`, so it cannot drift from them. Its own folder because nothing may import it from first-screen code.
- **Progression:** `program.ts` gains `tooHardForOrder` (exported, no longer a verdict — PB-4.13 correction), `ratedOrders` (PB-4.16, never on a deload), `stepShare` and `nextTmBanked` (PB-4.15). `nextTm` is unchanged and still tested alone; `progressionFor` and the trace both go through `nextTmBanked`. `TmRecord.bankKg` is optional, so `schemaVersion` stays 1 and `tmHistory` stays append-only; a cycle that earns part of a step writes a row at the same weight to keep the bank.
- **Growth rate:** `rules.ts#weeklyGainPct` decays from `yearOneGainPct` by `decayPerYear` each year, floored at `laterGainPctPerYear` (PB-8.7 correction).
- **The drift flow:** `lib/goal/replan.ts#isAnswered` (PB-9.3 quiet period) and `#isOpenRequest` (stale requests), read by `hooks/useGoal.ts`; `lib/goal/keepGoal.ts#keepGoalLever` (PB-9.4) feeding `GoalSheet`'s `mode === 'keep'` through the existing `GoalIssue` codes `bfBelowFloor` and `bfLow`; each off-track reason has its own Home line. `breaks.ts#gapToAsk` now reads `dismissedAll`.
- **Planned line:** `linesFor(cycle, tms?)` takes the live training maxes; the Strength chart, strength date, calendar, Progress planned values and Home's today line pass `tmsForCycle(tmHistory, cycle.index)`. Omitted, the cycle snapshot stands, so `combinedStrengthDate` and `planSeries` are unchanged internally.
- **Rest (`lib/training/restActual.ts`, PB-5.9):** `sessionRest`, `restByKind`, `restForExercise` over the `doneAt` stamps, filtered by `PB_REST_ACTUAL`. Read-only; nothing is prescribed from it yet.
- **Keeping the record (PB-10.1):** `lib/backupHealth.ts` (`backupUrgency`, `daysSinceBackup`, `PB_BACKUP`) is read by Home, so it stays small; `lib/backupRead.ts#readBackup` (verify a file) and `lib/historyCsv.ts` (the whole record as CSV) are Settings-only. Persistent storage is still `lib/pwa.ts#requestPersistentStorage`, called from `main.tsx`; Settings adds a retry when it was refused.
- **Panel:** `views/learn/WhyStuckSheet.tsx`, sheet `whyStuck` in `ui.tsx` / `SheetHost`, behind the `diagnostics` extra; copy in `i18n/s37.ts`.
- **Body figure:** `BodyFigure.tsx` narrows its SVG window to `NARROW` (100 units around x 50) once a render has loaded and the rings are off. `lib/body/explore.ts` holds the explorer's ranges. `scripts/body-renders.py` is widened to FFMI 17-25 / FMI 1-12; `FFMI_BUCKETS` and `FMI_BUCKETS` follow only when the nine renders are checked in.

### Reading a setting before acting on it (0.37.5, D-061)

`useMeta` answers `undefined` while a row loads, so any `read*` helper that fills in defaults cannot
tell "off" from "not read yet". Where a switch decides **behaviour** rather than only what is drawn,
take both the value and its readiness from one read — `useExtrasState()` is the pattern — and hold
the control until the answer is known. Two `useMeta` calls on one key are two live queries and can
disagree for a render.

### Suspense fallbacks (0.37.5)

A boundary a control opens uses `<Suspense fallback={<SlowPart />}>`, never `null`: a stalled chunk
must not leave a pressed button with nothing under it. `SlowPart` is quiet for 600 ms, then says the
part is still loading, then offers the reload. Whole-view boundaries keep `null`.
