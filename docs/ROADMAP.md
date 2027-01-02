# Roadmap

Short on purpose: one line per story. Details live in the story's DECISIONS.md entry (see `docs/DECISIONS_INDEX.md`) and git. The previous long version is in `docs/archive/2026-12-16/ROADMAP.md`.
When a story ships, add **one line** here (version, D-ID, a few words, state). Don't paste commit lists or budget numbers.

## State (2026-12-19)

- `main`: Story 30 (0.30.1), merged 2026-12-19. `origin/main`: Story 29 (0.29.2) until it's pushed.
- Every earlier story branch is merged into `main`.

## Stories

| Story | Version | Decision | Scope | State |
|---|---|---|---|---|
| 1–3 + QA rounds | — | D-001 – D-021 | Food log, targets, backup, photo AI, QA module, 3 tabs | Shipped |
| 4–5 | — | D-022 – D-025 | Design system, tour, Home hub, workouts engine | Shipped |
| 6–10 | — | D-026 – D-032 | Calendar, check-ins, efficiency budgets, Philip's memory, QA batches | Shipped |
| 11–15 + QA batches | 0.12–0.15 | D-033 – D-038 | Next goal, re-plan, goal choices, Update goals | Shipped |
| 16 | 0.16.1 | D-039 | Philip's Playbook as the source of truth | Shipped |
| 17 | 0.17.1 | D-040 | Gym-day food, playbook TDEE, bodyweight progression | Shipped |
| 18 | 0.18.1 | D-041 | Strength-only Home line, Progress groups, CSV export | Shipped |
| 19 | 0.19.1 | D-042 | QA batch, Time away | Shipped |
| 20 | 0.20.1 | D-043 | Strength in green, gap confession, PB-9.2, Focus | Shipped |
| 21 | 0.21.2 | D-044 | Home fit, Strength chart, Est. 1RM view, time-driven Focus | Shipped |
| 22 | 0.22.1 | D-045 | End an exercise early, no-load core, swap mid-exercise | Shipped |
| 23 | 0.23.2 | D-046 | Gyms, machines, workout end time, reminders | Shipped |
| 24 | 0.24.1 | D-047 | Rest by type, supersets, hard sets, lats/mid back, measurements | Shipped |
| 25 | 0.25.1 | D-048 | Engine correction: honest effort, logged RIR, TM in every block | Shipped |
| 26 | 0.26.1 | D-049 | Calorie learning loop, weekly calibration | Shipped |
| 27 | 0.27.1 | D-050 | QA batch on 0.26.1 | On `origin/main` |
| 28 | 0.28.1 | D-051 | Modules phase 1, notifications check, own menu, Talk to Philip | On `origin/main` |
| 29 | 0.29.2 | D-052 | 17 fixes from the 0.28.1 code review; 0.29.2 fixes a double reload found by WebKit e2e | Shipped |
| 30 | 0.30.1 | D-053 | Lighter docs, smaller files, honest strength estimates | Merged into `main`; WebKit 175 passed, 0 failed |
| 31.2 | 0.31.2 | D-054 add. | Record follows TM steps, strength date on charts, cycle-1 TM fix, unrated fallback, protein 2.0, Gemini relay, goal pace block, deload blue | Built on `story-31.2`; WebKit on the Mac pending; Worker deploy needed |
| 31 | 0.31.1 | D-054 | Record chart, several photos, QA order, unit switch, Talk to Philip fixes | Merged into `main`; WebKit 176 passed, 7 skipped, 0 failed |
| 32 | 0.32.1 | D-055 | Past training import, all-time best line, time fit, Low battery, "Didn't feel it here", pain line | Built on `story-32`; WebKit on the Mac pending |
| 33 | 0.33.1 | D-056 | QA batch on 0.32.1: reps-left ladder + calibration set, treadmill measured, carry-the-weight ask, honest last-week line, Settings regrouped | Built on `story-33`; WebKit on the Mac pending |
| 34 | 0.34.1 | D-057 | Sharper Philip, portraits drawn to size, same budget: 8 portraits at their final framing, no crop, tour uses the portrait (closes T-018). **+ Story 34.1 in the same commit:** the 12 pre-existing Chromium failures, 8 causes — service-worker `Vary`, cold-offline crash, two lost writes, two forms ahead of their data, four flaky specs | Built in the chat session; unit 945/945, typecheck/build/size; Chromium 189/189; WebKit 181 passed, 7 skipped, 1 known parallel flake (`story29` crash safety, passes at 1 worker). Ready to commit |
| 36.7 | 0.36.7 | D-059 addendum 4 | Rendered clay mannequins on an FFMI × FMI grid, rings measured on each, schematic as fallback; MPFB render script + checklist; corrections: Meal log button really inside its card, two dropped import readings, Remove restores replaced weigh-ins | Built in the chat session on `story-36`; unit 1012/1012, typecheck, build, size (no budget raise); Chromium 196 of 196; WebKit on the Mac pending |
| 36.4 | 0.36.4 | D-059 addendum 3 | The faceless figure: front and side drawn from height, weight and body fat (FFMI / FMI), with the goal body beside it. SVG only, no new CSS | Built in the chat session on `story-36`; unit 998/998, typecheck/build/size, no budget raise; Chromium + WebKit on the Mac pending |
| 36.3 | 0.36.3 | D-059 addendum 2 | Goal-body countdown on the Big 4: the lift expected at his goal weight and body fat (allometric scaling from his own numbers, PB_GOAL_BODY), and the day the planned line reaches it | Built in the chat session on `story-36`; unit 993/993, typecheck/build/size, no budget raise; Chromium + WebKit on the Mac pending |
| 36.2 | 0.36.2 | D-059 addendum | Import past body data: his 2024-2026 scale readings pasted as text become real weigh-ins; muscle %, BMR, body age and visceral level are optional on any weigh-in; past bulk/cut blocks in Progress › Body | Built in the chat session on `story-36`; unit 987/987, typecheck/build/size, no budget raise; Chromium + WebKit on the Mac pending |
| 36 | 0.36.1 | D-059 | QA batch on 0.35.1 (5 of 7): rest countdown survives leaving the screen, "Keep it, nothing changes" recorded, Meal log dialog no longer covered, start-lifting asks how to answer first, iPhone shortcut name is his. Body-data import (OBS-1F810A) and the goal-body countdown / photo goal body / silhouette (OBS-8C73DF) still to come | Built in the chat session on `story-36`; unit 978/978, typecheck/build/size, no budget raise; Chromium + WebKit on the Mac pending |
| 35 | 0.35.1 | D-058 | Body fat by method, the full tape, Philip breaks the frame | Built in the chat session; unit 974/974, typecheck/build/size (no budget raise). First e2e run on the Mac found 8 Chromium / 6 WebKit failures — 3 app defects (endless caret vs the perf budget, the action hidden behind paging, the duplicate full-line text node) and 3 stale specs — all fixed; a second run then showed what the removed hidden full-line copy had been masking — six specs asserting on text that paging moves to page 2. Owner accepted the cost (2026-12-24); those specs now tap through with the new `readPhilip` helper. Causes in D-058. **Fourth run green: Chromium no failures, WebKit 187 passed / 7 skipped / 0 failed.** Ready to merge and push |
| fix | 0.42.3 | D-066 | Training max tracks measured strength: a skipped deload after a break no longer holds a clean Block B lift (PB-9.2 update); the day review proposes a higher TM when two measured sessions support a full step (PB-4.17, 7.5 % while regaining a recent tested max, PB-4.18); reps left asked on top and + sets (PB-4.12); the press counts half for side delts, so Focus plans the raises (PB-4.9); sanity checks on typed sets, timer-left-running logs and carried goals; review, coach and undo rows keep the TM bank | Draft PR, owner review; typecheck, unit 1303/1303, build, size pass in the cloud; e2e on the Mac pending |
| fix | 0.42.5 | D-068 | Body figure: light skin over the clay, shaded muscle lines on torso, arms and legs, waist taper, lean-end veins and fat folds from the body fat % itself; a now-to-goal slider; a side view from 16 new profile renders | PR, owner review; unit logic checked in the cloud; `npm run verify` on the Mac pending |
| story | 0.42.6 | D-069 | Scale from Apple Health: an iPhone Shortcut sends the Omron scale's weight and body fat to the Worker, Philip saves them as weigh-ins on open | PR, owner review; Worker tests pass in the cloud; `npm run verify` and the Worker redeploy on the Mac pending |

## Open verification

- **The 12 pre-existing Chromium failures are fixed** (Story 34.1, in the 0.34.1 commit; causes in D-057). Worth re-checking after the next few stories that the suite stays at 0 failed: the cluster built up because "known failing" was accepted without a cause from Story 26 on.
- **Budget:** largest lazy chunk **26.3 / 30 KB**; precache 1102.3 / 1435. Initial CSS is the tight one after Story 35: **15.9 / 16 KB (16,218 of 16,384 bytes, 166 spare)**, so the next CSS addition needs a trim or an approved raise.
- **WebKit at 5 workers:** `story29` "crash safety" fails there and passes at 1 worker (reload + a fresh chunk fetch inside a 5 s wait). Re-check at 1 worker before treating it as a bug.
- Real-iPhone checklist (T-003): install, offline launch, camera, share sheet, Dynamic Type, VoiceOver.
- Live Gemini key (T-004): photo, text, invalid key, rate limit.
- Worker redeploy for `/health` (Story 28).

## Later (needs owner decision)

| ID | Milestone | Status |
|---|---|---|
| M4 | Remove unused files (CalorieChart, CalorieRing, MacroBars, …) | Needs owner approval (file deletion) |
| M5 | Long-term analytics (30-day / weekly views) | Needs confirmation |
| M8 | zh-TW and ja translations | Planned, not started |

## Story 37 (0.37.1-0.37.5, D-060, D-061) - shipped 2026-12-25

"Philip shows his working." The trace behind the training max, the chart, the strength date and the pace; PB-4.13 corrected; PB-4.15 banked percentage steps; PB-4.16 pre-flag deciding sets; PB-8.7 floored decay; PB-9.3 off-track quiet period; PB-9.4 the keep-the-goal lever; PB-5.9 real rest; PB-10.1 keeping the record; the mannequin centred, plus its explorer. Plan: `claude/story-37-plan.md` (project).

0.37.5 adds the rest he cuts short (`restCutSec`), and the three defects the device runs found: see D-061.

Both projects ran green on the Mac before the merge: Chromium 202/202, WebKit 194 passed with one
pre-existing flake (story10:120's treadmill label, a lazily loaded string that also fails on `main`
under parallel load). Playwright's browser download is blocked in the cloud workspace, so every e2e
run is owed to the Mac.

Still owed: **14** renders from Blender (the grid is 5 FFMI x 6 FMI = 30, `public/body/` has 16;
`FFMI_BUCKETS`/`FMI_BUCKETS` in `silhouette.ts` stay at 16 until they land, and must move in the same
commit as the images), device verification below, the `manualChunks` vendor split for the 500 kB raw
warning (the gzip budget is the real gate and it passes at 171.3/177).

## Story 39 (0.39.1-0.39.5, D-063) - "a Merge that keeps what you have, every field back from a backup, no fit that was never checked, Is this right? before a bad weigh-in, one reader for every amount you type"

Built in the chat session on `story-39`, not yet merged. 0.38 is skipped: Story 38 shipped inside the
0.37 line as 0.37.6, which left the versions a story behind, and they agree again from here.

Eighty-five points from four outside checks of 0.37.5 -- saving and restore, food logging, goals and
numbers, workouts. All eighty-five are built, in sub-versions by area: 0.39.1 saving, backup, restore
and import; 0.39.2 food text and the AI reply parser; 0.39.3 goals, calories and numbers; 0.39.4
workouts, breaks and rest alerts; 0.39.5 wording, labels and layout.

Two structural fixes open it, both in Story 38's `BACKUP_SECTIONS` spirit: a backup round trip over
every optional field of the stored training types, typed `Required<T>` so a new field cannot be added
without the reader naming it, and one pinned list of what a Replace clears from `meta`. The round trip
caught four new fields during the story itself.

Every point was tested against the code before it was believed, and five of them were wrong as written:
see D-063. W-B4 needs a Worker deploy. Chromium and WebKit are owed on the Mac.

## Story 38 (0.37.6, D-062) - "Clean history, proven on the phone"

Shipped 2026-12-26.

"Clean history, proven on the phone." Part A done and live: the repo was rewritten to drop about
21 MB of working files, including his training-history CSV, and the commit hashes the docs cite were
repointed. Part B, device verification, ran on his phone on 2026-12-26: see below.

0.37.6 carries four fixes from two outside reviews of 0.37.5: the training-max bank survives a plan
revision and pays out every step it has earned, an import asks for a backup again, and the backup
check reports a file that is missing whole sections instead of summarising it. A second pass answers the
review's three copy points: the stuck panel leads with the answer rather than the arithmetic, the bank is
said to be safe from a miss and from a plan revision, and the body explorer marks where he actually is and
calls itself a rough guide. See D-062 for what was declined and for the points that did not survive
checking.

Merged to `main` as `40bd1db` and pushed 2026-12-26, deployed. On the Mac before the merge:
Chromium 202/202, WebKit 195 passed with 7 skipped, all deliberate.

## Story 40 (0.40.1-0.40.5, D-064) - "group headers that answer, one door for why, Your data in three tiers, the card's actions behind one row"

Shipped 2026-12-30. Structure, not correctness: the owner asked for a tree of every user scenario -- the
functions behind it, the steps he goes through, the pain point it solves -- and then for what to
simplify, build and delete from it. The tree and the plan are in the Philip project
(`claude/story-40-plan.md`). Cut from `story-39`, not from `main`: Story 39 was committed and unmerged,
so branching off `main` would have dropped sixteen commits.

- **0.40.1** A live `summary` line on every collapsible group, outside the `lazy` gate (Strength and
  Progress estimation get none: their numbers live in their lazy chunks). Your data in three tiers, the
  checks behind the `diagnostics` switch. Extra features promoted to its own group; "App" split into
  Units and Help & feedback. One plate unit. Keep screen on removed with its hook and `lib/wakeLock.ts`.
- **0.40.2** One `why` sheet in place of `whyPlan` and `whyStuck`, the two sections as tabs, six entry
  points repointed. Playbook keeps its own sheet: it runs the one-time update and carries actions.
- **0.40.3** The exercise card's swap, machine, skip and note behind "More"; **Hurts stays in the open**
  as the PB-7.4 safety path. The Meal-log backup pop-up deleted -- Home has owned the one nudge since
  Story 38. Usual meals capped at two.
- **0.40.4** Three real defects from the first WebKit run, among fifteen failures: the App group's stale
  name, the export confirmation (withdrawn -- two controls reading "Back up now" must behave alike), and
  Re-test losing the other unit.
- **0.40.5** Optimization. `scripts/size-budget.mjs` counted one entry file, which is honest only while
  the build emits one; it sums them all now and prints which. React, react-dom and Dexie in their own
  chunk: a deploy re-downloads 71.6 KB instead of 173, and first load is 1.5 KB *lower*. Fifteen dead
  CSS rules. One `mmss`.

**Four plan items were dropped once the code contradicted them**, and are recorded in D-064 rather than
quietly skipped: `BasisTag` is a label, not an explainer; "five doors into fix-the-plan" was two sheet
kinds and three buttons; folding the calorie check into the goal sheet would have fixed a bug Story 37
already fixed, across two subsystems whose state lives in different places; and the backup strip rested
on the false premise that `homeSlot` lets backup displace coaching, when it already orders it last. S8
(adherence into extras) was withdrawn too: extras are excluded from backups.

Validation: typecheck, unit **1255/1255**, build exit 0. On the Mac 2026-12-30: **Chromium 200/200**,
**WebKit 193 passed, 7 skipped** (all deliberate). `works offline after first load` passes on Chromium,
the only project that can run it -- the check that matters for the vendor split.

Budgets, no raise. Baseline measured on `story-39` itself, because the kickoff's table was stale
(JS 173.6, CSS 15.8, lazy 28.7, precache 1115.7): **JS 171.5/177, CSS 15.5/16, largest lazy 28.5/30,
precache 1110.3/1435**. Vite's 500 KB raw warning is gone, closing the item owed since Story 37.

## Device verification - Story 40 (0.40.5, after deploy)

- Settings shows **seven** groups, each with a live line beside its title; the line alone says what is inside.
- Settings › Your data shows only Back up now, Restore and Bring in past data. Verify, history CSV, boot times and the storage lines appear only with Extra features › "Why isn't this moving?" on.
- Settings › Units: height only. The top-left switch is the one kg/lb control.
- Settings › Workout: no "Keep screen on". Re-test carries its own entry switch, starting at the gym's plate unit.
- An exercise card mid-workout shows **More** and **Hurts** only; More opens swap, different machine, skip and note.
- "Why this plan" and "Why isn't this moving?" open **one** sheet titled "Why", on the tab you came from.
- Meal log shows no backup pop-up; Home still carries the backup line when one is due.
- Home and Meal log still fit one screen with real data.
- **Airplane mode, force-close, reopen**: the app loads and a meal can be logged. Two entry files are precached now instead of one.

## Device verification - Story 38 (0.37.6, 2026-12-26)

14 of 17 checks confirmed on his phone. Passed: version 0.37.6; the backup export through the iOS
share sheet, and a dismissed sheet records nothing; the file check shows counts and dates and now
survives a force-quit, saying it is from the last export; both export labels read correctly; Home's
line and its button agree; the explorer marks his position and calls itself a rough guide; the stuck
panel leads with a short answer per lift; offline after first load; swipe to delete with undo; swipe
to copy to today. **The Different machine race is fixed** - a tap the instant the screen appears
opens the picker rather than silently flagging `otherMachine`.

**VoiceOver card names are covered by automation, not by hand.** `e2e/calendar.spec.ts:36` selects a
card by its accessible name and passes on `webkit-iphone`, which only resolves if the `aria-label` is
there. Checking it by hand on the device is optional, not the proof.

**Still owed:** the backup nudge and its button, which are unreachable right after a backup and need
an import since the last export or seven days; and the rest he cuts short, which needs a real session
because the report only appears at Finish.

**Found on the device, deferred to 0.37.7 (owner, 2026-12-26):** the machine picker opens below the
fold - `ExerciseCard.tsx:140` scrolls it into view only when `swapNudge && swapOpen`, so opening it
from Different machine takes a path with no nudge and nothing scrolls. And `exportHistoryCsv` catches
every share failure bare and falls through to a download, so a real failure is indistinguishable from
success, while `exportBackupNow` already separates a cancel from a failure.

## Device verification — Story 37 (after deploy)

- Version reads **0.37.5**.
- Settings › Units, help & feedback › Extra features has **"Why isn't this moving?"**; with it on, Settings › Philip & AI shows the button, and Progress › Goals' strength-date line does too.
- The panel opens and, per lift, names the training-max decision for each cycle, the earnings and the bank ("1.5 of 2.5 kg banked"), every chart point's reason, the evidence line ("in N finished sessions, not one set has set or moved a chart point"), the strength date and the pace numbers.
- **Rest section** shows the real rest between sets against the ordered rest, and the median session span.
- **A cycle's close:** each lift steps, holds with a bank or holds on a miss, and the briefing says why for each.
- **Drift line:** answer an off-track prompt, leave Home, come back — it is gone, and stays gone. Each reason reads differently (stalled / too fast / body-fat ceiling), not one shared line.
- **Keep this goal** states the new body-fat line before anything is written, and refuses with the date instead if it would fall under 10 %.
- **Backup:** with the last backup 9 days old Home says so; at 20 days it insists; the action goes to Settings. "Check the last file" after an export reports rows, date range and the newer fields. The history CSV opens in a spreadsheet with both sections.
- Settings offers the persistence retry only when the browser has refused.
- **Mannequin** sits centred with the rings off and larger than before; with rings on it returns to the wide frame with its callouts.
- **Explorer:** both scrolls move the figure, the lean/fat line follows, the ends say the figure stops changing (until the 25 renders land), and "Use these as my goal" opens Update goals.
- Home still fits 393×793 with real data.

## Rules that still apply

- Persisted data changes need a new Dexie version, an upgrade and a migration test; backup fields stay optional (`schemaVersion` 1 unless approved).
- New AI features go through `services/foodAnalysis` (or a sibling), validation and a review step, and work without a key.
- Zero cost: no backend beyond the owner's free Cloudflare Worker.

## Story 42 (0.42.1, D-065) - "the checks, cut to the shortest" - SHIPPED 2026-12-31, pushed `433b94b..31f98b5`

The verification round was the slowest part of a story, and it was not the tests' fault. Measured on
the Mac before any change: unit **6.9 s**, build **9.2 s** (of which `tsc -b` 7.6 s and `vite build`
1.5 s), WebKit e2e **4:41** with 5 workers - and 11 of its 201 tests failing, **none of them an
assertion**: nine were `browserContext.close: ENOENT` on `test-results/.playwright-artifacts-*`
trace files and two were `page.goto: Could not connect to the server`. Nothing in `e2e/` or
`scripts/` touches `test-results`, and the working clone sat in `~/Desktop`, which is an iCloud
"Desktop & Documents" sync root: iCloud was moving Playwright's artifacts while it wrote them. That
is also why a 4:41 run was really 4:41 twice.

What changed:

- **The clone moved off the sync root** (`~/Desktop/philip` to `~/dev/philip`). The pre-purge clone
  at `~/Desktop/philip-v0.1` stays where it is, still with its push URL set to DISABLED.
- **`trace: 'retain-on-failure'` to `'on-first-retry'`, with `retries: 1`.** Every test used to
  record a trace to disk to throw it away. A real failure still gets a full trace, on the retry.
- **`fullyParallel: true`, `workers: '75%'`.** `false` parallelised files only, so the 74- and
  41-button crawls in `buttons.spec.ts` and the long sessions in `workout.spec.ts` ran internally
  serial and formed the tail of the run. `perf.spec.ts` is pinned serial: its CPU budgets cannot be
  measured while other workers load the same machine.
- **One build, one server.** `webServer.command` is `vite preview` alone; `npm run verify` builds
  once and runs both projects in a single invocation, instead of a build and a cold boot per project.
- **`typecheck` is plain `tsc -b`** (the config already sets `noEmit`), so a second run reuses
  `.tsbuildinfo` instead of recompiling from cold - and it is dropped from the end-of-story sequence,
  where `npm run build` already does it.
- **Three gates** in `CLAUDE.md`: A per edit (seconds), B per sub-version (`verify:smoke`, 14
  `@smoke` e2e tests on WebKit), C before a merge or push only (`verify`, all 402).

Not done, and deliberately: the unit setup cost. `fake-indexeddb/auto` loads into all 133 files and
is 17 s on a Linux box, but only 3.8 s of the Mac's 6.9 s total, so there is nothing here worth
buying. Held in reserve if gate C misses its target: a cheaper `fresh()` (an `addInitScript` instead
of goto, delete the database, reload, two tour clicks, 123 times) and the 25 `page.waitForTimeout`
calls.

No runtime dependency, no app-code change, budgets untouched. -> ARCHITECTURE.md: Build and deploy
(the checks row).

**Results (2026-12-31).** Gate B 23.7 s (e2e 14.9 s); gate C **6:02** for build, size, 1261 unit tests
and all 402 e2e across both projects - 394 passed, 7 skipped, 1 flaky, **0 failed, no `ENOENT`**. The
round it replaces was about ten minutes plus a re-run. Two real flakes surfaced and were fixed, not
left to the retry: `story21.spec.ts:127` sampled the chart's `x1`/`y1` before it settled (now
`toPass`), and `buttons.spec.ts:157`'s 1500 ms settle window was short for a Dexie write under load
(now 3000 ms). `workers` raised `'75%'` -> `'100%'`: the run averaged ~1.2 busy cores, so the suite is
wait-bound and most of the machine was idle.

**Second round, and the correction it forced.** `workers: '100%'` measured **6:16 with three flakes**
against `'75%'`'s **6:02 with one**, and cpu moved only 118 % to 125 %. More workers bought contention,
not throughput, so the worker count is not the lever and `'75%'` stands. The experiment is recorded
here rather than dropped, because the next session will otherwise reach for the same knob.

What the two rounds pointed at instead was **the button crawl**. `buttons.spec.ts` re-opened the screen
**before every button** - a `goto`, a seed, a `reload()`, `networkidle` and a flat
`waitForTimeout(500)` - 39 times on Settings and 74 in a workout session, across four crawl tests and
two projects. The half second alone is about a minute per test. Now the screen is re-opened only when
the last tap actually left it somewhere else: `fingerprint` already covers the hash, the DOM and the
IndexedDB write count, so "nothing changed" means the state is still the one it opened with. The flat
half second is gone, `networkidle` already covers it.

**The dead-button check got stricter, not looser,** in the same pass. Rather than every button paying
the slowest one's window, a tap waits 1200 ms; a button that did nothing is then re-tried from a
freshly opened screen with 4000 ms before it is called dead. That is what "Set 3: mark done" needed -
it is a Dexie write plus a re-render, and the earlier blanket raise to 3000 ms was treating the symptom.

**And `noHorizontalScroll` now polls** (`toPass`, 4 s). Sampled once it measured the layout before a
lazily loaded stylesheet or font had applied, which is what overflowed by 50 px at 375 px under load -
the same class as the `story10:120` treadmill-label flake carried since Story 37, and the likely cause
of the `story20:131` flake too, since it calls the same helper.

**Final, 2026-12-31 (green).** `npm run verify`: **5:04** for build, size, 1261 unit tests and all 402
e2e across both projects - **395 passed, 7 skipped, 0 flaky, 0 failed.** `npm run verify:smoke`:
**23.7 s**. The crawl still taps every button (15, 12, 42 and 77 in the four groups, as before); it
simply no longer reboots the app between taps. The round this replaces was 4:41 + 3:39 of e2e alone,
two builds and the unit suite, ending in eleven failures that were not the app's.

Gate C at 5:04 is above the 2-3 minutes estimated when the story was planned; that estimate assumed the
worker count would scale the run, and it does not. **What is left, if it is ever worth another pass:**
`fresh()`'s reload and two tour clicks across 123 tests x 2 projects, and the 25 `page.waitForTimeout`
calls. Perhaps another minute, and it touches every spec - a worse trade than banking a green run.

**Next story's version.** Story 41 is numbered **0.43.1 - 0.43.4**, not 0.41.x: Story 42 shipped as
0.42.1, and the version at the bottom of Settings is how the owner confirms a deploy landed, so it
must never go backwards. The ROADMAP keeps the story order; only the version has to stay monotonic.

## 0.42.2 - the second cut (2026-12-31)

Gate C **5:04 -> 4:14**, 423 passed, 7 skipped, and cpu 128 % -> 151 %, so the work did spread rather
than queue. Four changes, in the order they paid:

1. **The app is installed once, not 240 times.** Playwright's `storageState` has carried IndexedDB
   since 1.51 and this repo is on 1.63, so a new `setup` project runs `install()` - delete the
   database, reload, skip the tour, switch the extras on - and saves the result. Every other test
   opens an app that is already installed. Only `tutorial.spec.ts` (`tour: true`) and the
   `extras: false` specs still pay for the real thing, which is what `helpers.ts` now splits
   `install()` out of `fresh()` for.
2. **One crawl test per screen** instead of four grouped ones (201 -> 216 tests a project). A suite
   cannot finish sooner than its slowest test, and the 74-button workout session was that test.
3. **`networkidle` deleted** from the crawl's screen open; the heading assertion above it was already
   the real signal, and Playwright's own guidance is not to wait on network silence.
4. **The fixed waits were examined and mostly kept.** Of the 25 `page.waitForTimeout` calls, the
   press-and-hold durations (600 ms, 1200 ms), the typing-step debounce (1100 ms), the autosave before
   a reload, the perf idle window and the "assert nothing was sent" pauses are all load-bearing:
   removing them removes behaviour, not waiting. Only the redundant one went. **This corrects the
   0.42.1 note** that listed all 25 as a lever.

**One flake, fixed at the source.** `story11.spec.ts`'s `setKey` waited for the transient "Gemini
settings saved." toast, which `Toast.tsx:22` clears after 3 s - a stalled worker sees nothing. It now
polls for the stored key instead, which cannot expire. **A known class remains:** 24 assertions across
the suite wait on `getByRole('status')` toasts, and each is the same race. They are not rewritten
blind; each needs its own substitute for what the toast announces, and they get fixed as they surface.

**Still not done:** trimming Chromium to the six areas only it can cover (offline, the CDP perf
budgets, two clipboard paths, two synthetic swipes, the CSV download event). That would roughly halve
the suite, but it is a coverage decision, not an optimisation - Story 34.1's twelve Chromium failures
included four real app defects, and Story 40's WebKit run caught three Chromium had passed.

**Confirmed green (2026-12-31): `npm run verify` 4:12, 424 passed, 7 skipped, 0 flaky, 0 failed.**
Story 42 end to end: the round that was about ten minutes and a re-run is **4:12**, and the
per-sub-version gate is 23.7 s.
