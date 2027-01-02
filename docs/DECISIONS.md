# Decision log

> **Reading this file:** start from `docs/DECISIONS_INDEX.md` and read only the entries you need by ID.

Significant product and architectural decisions. Never silently reverse one: propose a new entry that supersedes it, get the owner's approval, and mark the old entry "Superseded by D-0XX".

Backfilled entries (D-001 – D-015) were reconstructed on 2026-11-02 from the repository (code, CLAUDE.md, ARCHITECTURE.md, commit history). Their dates are the commit in which they first appear; alternatives were not recorded at the time and are marked as such.

Format: **Decision · Reason · Alternatives · Consequences · Date · Decided by · Status**

---

### D-001 — No backend, zero added cost
- **Decision:** Static client-only PWA on GitHub Pages; no server, accounts, paid hosting, APIs or services.
- **Reason:** Personal single-user app; owner requirement of zero cost beyond Claude access.
- **Alternatives:** Not recorded.
- **Consequences:** All data on one device; no sync; backups are manual JSON files; any AI must be free-tier and client-side.
- **Date:** 2026-10-29 · **By:** Ryan (owner) · **Status:** Accepted

### D-002 — IndexedDB via Dexie, reactive reads with `useLiveQuery`
- **Decision:** Persist everything in IndexedDB (`philip` DB) through Dexie 4; UI reads with live queries; writes through `src/db/repo.ts`.
- **Reason:** Local-first storage with migrations and reactivity without a state library.
- **Alternatives:** Not recorded.
- **Consequences:** Schema changes need Dexie versions + upgrades; no in-memory cache layer.
- **Date:** 2026-10-29 · **By:** Initial build · **Status:** Accepted

### D-003 — Minimal dependencies
- **Decision:** Runtime deps limited to `react`, `react-dom`, `dexie`, `dexie-react-hooks`. No router, state, UI, chart or HTTP libraries; hand-rolled SW plugin instead of a PWA plugin.
- **Reason:** Keep the app small and maintainable.
- **Alternatives:** PWA plugin (rejected per `vite.config.ts` comment); others not recorded.
- **Consequences:** Hash routing, SVG charts and the SW are maintained in-house. New dependencies need owner approval.
- **Date:** 2026-10-29 · **By:** Initial build · **Status:** Accepted

### D-004 — Hash-based routing
- **Decision:** `#/<route>` routing in `src/hooks/useRoute.ts`.
- **Reason:** Works on GitHub Pages without server rewrites.
- **Alternatives:** Not recorded.
- **Consequences:** Sheets and selected date are not in the URL; old routes are redirected with `replaceState`.
- **Date:** 2026-10-29 · **By:** Initial build · **Status:** Accepted

### D-005 — Gemini optional, client-side, user's own free-tier key
- **Decision:** AI estimates via Gemini REST from the browser with a key stored in IndexedDB; only `services/foodAnalysis/gemini.ts` knows Gemini; the app must be fully usable without a key.
- **Reason:** Zero cost; no backend to hide a key.
- **Alternatives:** Claude handoff (kept as a copy/paste fallback; Philip never calls Claude itself).
- **Consequences:** Key readable on the device (documented); default model `gemini-3.1-flash-lite` must be verified and may age.
- **Date:** 2026-10-29 · **By:** Ryan (owner) · **Status:** Accepted

### D-006 — Mandatory review before saving AI results
- **Decision:** Every AI result passes `validateAnalysis` and the Review sheet before anything is saved.
- **Reason:** AI estimates are untrusted and approximate.
- **Alternatives:** Not recorded.
- **Consequences:** No one-tap AI logging; all AI paths converge on `ReviewSheet`.
- **Date:** 2026-10-29 · **By:** Ryan (owner) · **Status:** Accepted

### D-007 — Local dates, metric storage, computed totals, append-only target plans
- **Decision:** Dates are local `YYYY-MM-DD`; nutrition stored in g/kcal; daily totals computed, never stored; target changes append a new plan (`planForDate`).
- **Reason:** Correct day boundaries; history keeps its old targets.
- **Alternatives:** Not recorded.
- **Consequences:** Never use `toISOString()` for dates; plans are never edited in place.
- **Date:** 2026-10-29 · **By:** Initial build · **Status:** Accepted

### D-008 — Safety rules in the target calculator are owner-controlled
- **Decision:** `lib/targets.ts` safety limits (rate caps, calorie floor/ceiling, BMI, adults only, review codes) change only with owner approval.
- **Reason:** Avoid unsafe targets; reviewed by a separate Opus pass in Stage 3.
- **Alternatives:** —
- **Consequences:** Any calculator change touching these needs explicit approval and tests.
- **Date:** 2026-10-29 · **By:** Ryan (owner) · **Status:** Accepted

### D-009 — QA & Feedback as a portable, isolated module
- **Decision:** `src/modules/qa-feedback/` imports nothing from Philip, has its own DB (`qa-feedback`), strings and `qa-` CSS; wiring only in `src/qaFeedback.config.ts`.
- **Reason:** Reuse in Ryan's future apps.
- **Alternatives:** —
- **Consequences:** Two Gemini adapters and two toast systems exist intentionally; QA data is not in backups.
- **Date:** 2026-10-29 · **By:** Ryan (owner) · **Status:** Accepted

### D-010 — WebKit is the primary e2e target
- **Decision:** Playwright `webkit-iphone` is the primary project; `chromium-mobile` exists for environments without WebKit.
- **Reason:** Closest to iPhone Safari.
- **Alternatives:** —
- **Consequences:** Sandboxes that can't install WebKit leave a verification gap that must be closed on the Mac.
- **Date:** 2026-10-29 · **By:** Initial build · **Status:** Accepted

### D-011 — `.npmrc` `legacy-peer-deps=true`
- **Decision:** Keep legacy peer resolution.
- **Reason:** Works around an npm peer-resolution bug (README).
- **Alternatives:** Not recorded.
- **Consequences:** Peer conflicts aren't flagged by npm; review dependency changes manually.
- **Date:** 2026-10-29 · **By:** Initial build · **Status:** Accepted

### D-012 — New backup fields are optional; `schemaVersion` stays 1
- **Decision:** `weightEntries`, `profile.bodyFatPct` (round 2) and `savedMeals` (Story 3) were added as optional backup fields without bumping `schemaVersion`. Bumping requires owner approval; future versions must migrate in `parseBackup`, not reject.
- **Reason:** Old backups keep importing; old builds ignore new fields.
- **Alternatives:** Bump `schemaVersion` (rejected).
- **Consequences:** Validators must treat new fields as optional.
- **Date:** 2026-11-02 · **By:** Ryan (owner) · **Status:** Accepted (on unmerged branches)

### D-013 — Philip's voice in UI copy, plain text for safety
- **Decision:** UI copy uses a bossy, sassy coach voice; errors, data loss, delete/replace, safety and backup text stays plain; never comment on body, weight or appearance.
- **Reason:** Owner preference.
- **Alternatives:** —
- **Consequences:** All copy lives in `en.ts`; reviewers check tone.
- **Date:** 2026-11-02 · **By:** Ryan (owner) · **Status:** Accepted (on unmerged branches)

### D-014 — Navigation: 3 tabs (Today · Progress · Settings)
- **Decision:** Story 3 replaces round 2's 4 tabs (Today · Meals · Progress · Settings). Meals folded into Today; Targets moved to Settings › `#/targets`; `#/meals`, `#/history` → Today.
- **Reason:** Simplify around the daily logging workflow (Story 3).
- **Alternatives:** Round 2's 4-tab layout (supersedes it); round 1's Today · History · + · Targets · Settings.
- **Consequences:** Logging starts on Today; Progress is weight-only.
- **Date:** 2026-11-02 · **By:** Ryan (owner), implemented in Story 3 · **Status:** Accepted — shipped to `main` by the owner (2026-11-03)

### D-015 — Today may scroll
- **Decision:** Today scrolls when many foods are logged; the card and the log buttons (now Take photo / Choose photo / Enter yourself, D-017) must stay above the fold at 393×793. Replaces the earlier "Today and Meals fit 393×793 without scrolling" rule.
- **Reason:** Meals folded into Today (D-014).
- **Alternatives:** Keep no-scroll by capping visible foods.
- **Consequences:** e2e asserts above-the-fold actions instead of no-scroll.
- **Date:** 2026-11-02 · **By:** Story 3 session · **Status:** Accepted — owner confirmed 2026-11-03

### D-016 — Development operating system
- **Decision:** Adopt the four-role model (PM, Core, Feature, QA), the task registry, worktree-per-session parallel development, and the docs set referenced from CLAUDE.md.
- **Reason:** Safe parallel development with multiple Claude Code sessions.
- **Alternatives:** Single-session development (still allowed for small changes via the simplified process).
- **Consequences:** Every session follows CLAUDE.md's startup procedure; shared files are coordinated by the PM.
- **Date:** 2026-11-02 · **By:** Ryan (owner) request; drafted by PM session · **Status:** Shipped to `main` with the docs (2026-11-03); explicit owner review ❓

### D-017 — Today log buttons: Take photo · Choose photo · Enter yourself
- **Decision:** Remove the Log food button. Today shows three buttons; Enter yourself toggles an inline panel (text box, saved meals, Type the numbers) instead of opening a sheet. The by-hand entry button is renamed “Type the numbers”.
- **Reason:** Owner feedback (2026-11-02): fewer taps, typing box only when asked for.
- **Alternatives:** Keep the Log food sheet.
- **Consequences:** `AddPanel` shared by Today and the Add food sheet; e2e `openAdd()` opens the inline panel.
- **Date:** 2026-11-02 · **By:** Ryan (owner) · **Status:** Accepted — shipped (`c64490c`); Take photo removed by D-022

### D-018 — Units switch and 1-month target on the Targets page
- **Decision:** A metric ⇄ imperial switch lives in the calculator (still also in Settings › Units); switching converts typed values. Lose/Gain shows a 1-month target weight at the default safe pace with a “Use it” button. `SAFETY` is unchanged.
- **Reason:** Owner feedback (2026-11-02).
- **Alternatives:** Units only in Settings; free-form target weight only.
- **Consequences:** Suggestion uses `resolveRate()`; no new safety rules.
- **Date:** 2026-11-02 · **By:** Ryan (owner) · **Status:** Accepted — shipped (`c64490c`)

### D-019 — Gemini 3+ uses the default temperature
- **Decision:** Omit `temperature` for Gemini 3 and later; keep 0.2 for older models. Suggestions retry once on an unreadable reply; errors show the raw message.
- **Reason:** Google advises keeping Gemini 3 at the default temperature; low values can make replies loop and get cut off. Owner reported “What should I eat?” not working.
- **Alternatives:** Keep 0.2 everywhere.
- **Consequences:** Gemini 3 numbers may vary a little more between calls; the review step still applies (D-006). Root cause of the owner's failure unconfirmed until live-key test (T-004).
- **Date:** 2026-11-02 · **By:** Owner feedback round session · **Status:** Accepted — shipped (`c64490c`)

### D-020 — Voice: dominant, campy coach; fewer words, more emoji
- **Decision:** Philip's coaching copy is a dominant, campy, bossy gay coach: short commands, pet names (“sweetie”, “darling”, “good boy”), and an emoji where it replaces a phrase. Meal and macro labels get decorative, `aria-hidden` emoji. Errors, data loss, delete/replace, safety warnings and backup text stay plain. Never comment on body, weight or appearance; no sexual content.
- **Reason:** Owner feedback (2026-11-02); owner asked on 2026-11-03 to ship the proposed samples in the next update.
- **Alternatives:** The earlier dry, bossy voice (D-013 — this refines it).
- **Consequences:** Reviewers check tone and that emoji never carry meaning alone.
- **Date:** 2026-11-03 · **By:** Ryan (owner) · **Status:** Accepted — emoji-in-copy part superseded by D-023

### D-021 — QA capture simplified; manual archive; one project in the UI
- **Decision:** Remove the project picker, Feature or screen, Structure with AI and More details from the QA capture flow; the panel always uses the host app's project. Add manual archive (detail, inbox selection, prompt builder) that keeps prompts and `promptIds`. Inbox count = active items only. PFC targets can be entered as grams or as % of calories; grams stay the saved values (no schema change).
- **Reason:** Owner QA observations OBS-A09A21, OBS-97D767, OBS-E49D0F (2026-11-03).
- **Alternatives:** Keep the fields behind a disclosure; store a ratio on `TargetPlan` (rejected: schema/backup change for no gain, since grams can be derived).
- **Consequences:** Projects created earlier stay in the `qa-feedback` database but are hidden. No Dexie or backup changes. Detail-screen editing and AI analysis are unchanged.
- **Date:** 2026-11-03 · **By:** Ryan (owner) request · **Status:** Implemented on `qa-obs-nov3` (not merged)

### D-022 — Handheld-RPG design system (T-009)
- **Decision:** Replace the orange-and-white look with an original design system inspired by DS-era handheld monster-RPG interfaces: top display zone + dark bottom control deck; HP-style meters (ceilings drain green→yellow→red, minimums fill blue→green); chamfered buttons with one slate face for every button; category chips (8-color palette); info panels with a dark «header» bar; angled name plate; Philip's dialog bar; pixel-art ambient scenes; a self-hosted OFL pixel font for all text (15px floor) and a 12×12 pixel icon set. Today shows one photo button (no `capture`: iOS offers camera or library), "N left" with eaten/target beside the meter, no goal chip, adherence in the panel header, "What do I eat?" inside the dialog bar. Spec: docs/DESIGN_SYSTEM.md.
- **Reason:** Owner request and feedback rounds (2026-11-03/04).
- **Alternatives:** Keep the minimal orange look; flat-vector scenes (replaced by pixel art on owner feedback); system font for body text (replaced on owner feedback).
- **Consequences:** Supersedes the visual part of the earlier DESIGN_SYSTEM.md and the three-button part of D-017. Visual layer only: no data, storage, AI or QA-module logic changed; no dependencies. Macro color tokens keep their names with new values. The QA module is themed only through `--qa-*` variables (`src/styles/qa-theme.css`). Copy changes: short labels appended to `en.ts`; e2e assertions updated for the new copy and layout.
- **Date:** 2026-11-04 · **By:** Ryan (owner) · **Status:** Accepted (on `feat/T-009-design-system`)

### D-023 — No emoji in copy (guardrail)
- **Decision:** No string in `src/i18n/en.ts` contains emoji: sentences in text boxes (Philip's dialog bar, toasts, banners, hints, status lines) and button labels are words only. Words that an emoji replaced were written out (“📸 your next plate” → “Snap your next plate”). Decorative meal/macro emoji stay only on markup chips, `aria-hidden`.
- **Reason:** Owner feedback (2026-11-03) during the T-009 redesign: emoji clash with the pixel style; owner asked to keep this as a guardrail.
- **Alternatives:** Keep D-020's emoji-in-copy (superseded in that part).
- **Consequences:** Supersedes the emoji part of D-020 (voice otherwise unchanged). Enforced by `src/i18n/en.test.ts`. e2e assertions updated.
- **Date:** 2026-11-03 · **By:** Ryan (owner) · **Status:** Accepted (on `feat/T-009-design-system`)

### D-024 — Philip's guided tour and gym-trainer character (T-010)
- **Decision:** First-run tour in the style of a DS-era handheld game, run over the real Today screen: dim layer plus spotlight on `data-tour` anchors, a bottom dialog box in the DialogBar look with Philip at 2×, typewriter text (~30 ms a character, longer after punctuation; first tap completes the line, next tap advances), game-style choices (Set targets / Later), Skip and Escape, focus trap, and an `aria-live` region that announces each full line once. Steps are data (`lib/tutorial.ts`, `stepsFor({hasTarget, hasKey})`). Shown once for everyone, existing installs included, until `META.tutorialSeenAt` is set by finishing or skipping; Settings › Help › Replay tutorial clears it. Philip is drawn from 11 owner-supplied pose images (pixel art of a gym trainer based on the owner's own look), reduced to a 4× pixel grid with a shared palette and packed into one atlas (`src/assets/character/philip-poses.png`); `lib/character.ts` maps tour lines and Today moods (`COACH_POSE`) to poses, and Today's dialog bar shows his head and shoulders.
- **Reason:** Owner request (Story 4, 2026-11-04): first-time users don't know what anything does; the coach should explain it in his own voice.
- **Alternatives:** Static intro cards; a hand-drawn 32×40 SVG portrait and a 3D-rendered sprite (both rejected by the owner on review).
- **Consequences:** One new `META` key, no Dexie version or backup change. "Delete all data" clears the flag, so the tour starts again after it; a restore (Merge or Replace) keeps it. The tour never blocks logging: it closes when a sheet opens and only changes data through the flag and the optional navigate-to-targets. Pixelify's "fi" ligature draws as "A", so ligatures are off inside the tour. Known art gaps: outfits vary between poses as generated, and there are no mouth frames (he bobs while text types). e2e: `fresh()` skips the tour unless `{ tour: true }`.
- **Date:** 2026-11-05 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-010-tutorial`

### D-025 — Workouts engine: orders vs actuals, block rotation, 45-minute sessions (Story 5, T-012)
- **Decision:** Philip prescribes training; the owner logs what he did. 4 days a week (squat, bench, **Romanian deadlift** — the owner doesn't do conventional or sumo deadlifts — and overhead press), 4-week cycles (3 build weeks + deload) from a training max (TM = 90% of 1RM). Cycles rotate blocks A Wave (5/3/1-style) → B Volume → C Heavy (top set + back-offs) → D Control (paused/tempo variants), and every accessory slot changes exercise each cycle (Appendix A menu: Philip's pick + 2 approved swaps). One phase (`profile.goal`) drives calories and training: TM increments per cycle, accessory sets (cut: slot B 2 sets; bulk: +1 A1/A2 round when it fits). RDL caps: ≥3 reps, ≥2 reps in reserve, no singles. Every generated session estimates ≤45 min (cardio excluded) with a fixed trim order. Orders are frozen on the stored session; the log (`actual`) is user input only. Barbell orders are rounded to loadable weights for the owner's bar and plates (20 kg bar + lb plates by default). Before each cycle a goal briefing proposes phase and end-of-cycle weight/BF (lean bulk default +0.3%/wk); the owner can set his own, checked by the safety rules (BF target refused below 10%, warning below 12%).
- **Reason:** Owner request and answers (2026-11-05). Spec: `docs/stories/STORY_5_WORKOUTS.md`.
- **Alternatives:** RPE-autoregulated or linear progression; user-editable accessories (owner: accessories are Philip's prescription).
- **Consequences:** Dexie v4 (new tables `trainingProgram`, `tmHistory` append-only, `cycles`, `workoutSessions`, `slotChoices`; `profile.targetBodyFatPct`). Backup gains an optional `training` block; `schemaVersion` stays 1. `BODY_FAT_TARGET` added to `lib/targets.ts` (owner-approved). Engine lives in `src/lib/training/*` (pure, tested). The numbers (increments, set changes, block order, goal rates) are coaching defaults in constant tables.
- **Owner changes during build (2026-11-05):** Home opens the app (no photo shortcut; empty space under the cards stays for future features). Weigh-ins are voluntary, about twice a week: the briefing uses the 7-day average when there are 2+ weigh-ins, else the latest weigh-in from 14 days, else the Targets weight, and says which. Swaps are picked during the day check before starting (tap an accessory) or in Settings › Training › Exercise menu; there is no equipment-availability list. The plan shows weights in the plate unit; the session shows kg and lb.
- **Date:** 2026-11-05 · **By:** Ryan (owner) · **Status:** Implemented across `feat/T-012-training-engine`, `feat/T-011-home`, `feat/T-013-session`, `feat/T-014-plan`, `feat/T-015-qa` (stacked; not merged)

### D-026 — Owner feedback round (Nov 5): finer pixel font, tour that can't be lost, clearer Targets
- **Decision:** (1) App font switches from Pixelify Sans + Silkscreen digits to **Jersey 15** (OFL), a pixel font on a ~1.5× finer grid, `size-adjust: 112%`, one weight, no synthesized bold. (2) Philip's tour: hold the screen to type at 2×; Skip and Escape ask first ("Keep going" / "Skip tour"); the current step is saved in `META.tutorialStep`, so "Set targets" pauses the tour and it resumes at the next line back on Home or the Meal log (also after a reload). (3) Static dialog bars no longer show the blinking ▼ caret (it read as "tap to continue"); only the tour does. (4) Targets page renamed **Daily nutrition targets** with one-line explainers under Calculator and Manual; both forms stay mounted so switching tabs never clears typed values. (5) The day check shows the main lift's 4 weeks plus next cycle's week 1 (`liftOutlook`).
- **Reason:** Owner testing feedback, 2026-11-05.
- **Consequences:** D-022's font choice is superseded for the family (tokens, sizes and the 15px floor unchanged). One new `META` key. Copy: `targets.pageTitle`, `settings.targetsOpen`, new `tutorial.*`, `outlook.*`, `targets.*Intro`.
- **Date:** 2026-11-05 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-016-owner-feedback`

### D-027 — Mid-workout check-in, end-of-day review, Workout opens on a calendar
- **Decision:** (1) Each work set has "Tell Philip": flags (out of breath, too heavy, too easy, pain) and an optional note (≤400 chars). Rules: too heavy → sets left 10% lighter; out of breath → +60 s rest and one set fewer (never the last set); too easy → accessories 5% heavier, main lift unchanged (push the + set); pain → the existing Hurts stop. A note is also sent to Gemini when a key is set; its reply is clamped (load −25%…+10%, rest 0–120 s, drop ≤2 sets) and any error falls back to the rules. Nothing changes without the owner's OK; the original orders are kept on the session (`originalPrescription`). (2) After Finish, Philip's review proposes changes for the rest of the cycle: main lift flagged heavy/out of breath or a missed key set → TM ×0.95 (append-only TM row, reason `adjust`); any out-of-breath flag → +30 s rest on work sets (`cycle.restBonusSec`, capped at 90 s). Each change has a checkbox; "OK, apply" or "Not now". (3) Workout opens on a month calendar with today selected; days show trained/started/skipped; a past day shows its read-only log with flags and notes; today's button opens the session ("Next workout" if a workout is already done today).
- **Reason:** Owner request, 2026-11-05 (answers: "Also read my free text (Gemini)", "Today + review at the end").
- **Consequences:** New optional fields only (`ActualSet.flag/note`, `SessionExercise.originalPrescription`, `WorkoutSession.reviewed`, `CycleRecord.restBonusSec`, `TmReason` `adjust`); no Dexie version bump, backup `schemaVersion` stays 1. Orders still change only through a swap or an owner-approved check-in. Safety text for pain stays plain. Sessions are dated by the day they were started.
- **Date:** 2026-11-05 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-017-checkin-calendar`

### D-028 — Story 6: one workout a day, projected training calendar, delete with undo, starting weights, mid-workout swaps, rest alerts
- **Decision:**
  1. **One workout a day.** A `done` session dated today (its start date) blocks starting another until tomorrow; a skipped one doesn't. `workoutCardState(…, today)` has a `doneToday` state; Home and the calendar say "Done today" and name the next planned date. The cycle briefing may still open on a done day.
  2. **Projected calendar, never stored.** `lib/training/schedule.ts` maps the rest of the cycle onto training weekdays (Philip's pick Mon/Tue/Thu/Fri, a coaching default; the owner can pick any 4 in Settings › Training › Training days). Recomputed from today every time, so missed days push the goal day forward and no guilt marks exist. The last planned day is the goal day. The calendar shows an ink stamp on trained days, lift tags on planned days and a hanamaru flower (よくできました) on the goal day; the goal box shows the cycle's goal snapshot (bulk: BF ceiling, never a promised drop) and the BF error footnote. Stamps are original pixel art generated from shapes (`PixelStamp`). The squat/RDL warning fires at 2 days apart: with exactly 4 distinct weekdays they can't be back to back.
  3. **Delete a log** (current cycle only; finished cycles are locked because their results already set the TMs). `applyReview` now records what it applied (`reviewApplied`); `deleteWorkoutSession` appends `undo` TM rows (TM += from − to, additive, so later changes survive; `tmHistory` stays append-only), lowers the rest bonus, and deletes the row. In-progress workouts can be discarded.
  4. **Every exercise gets a number.** `lib/training/startLoad.ts`: anchor (a Big 4 TM or body weight) × ratio per exercise, rounded down, body-weight fallback; bodyweight/band/timed moves get reps or seconds. Orders carry a single `targetReps` (middle of the range first, then double progression) and an `estimate` flag ("Estimate" tag until the exercise has a log). Ratios are coaching defaults in one table, conservative (2–3 reps in reserve); machine stacks vary by gym.
  5. **Swap during a workout** from the exercise name or a labelled Swap button, until that exercise's first set is ticked (then "Skip the rest instead"). Today only by default; "Keep this swap" writes the sticky slot choice. The main lift has no swap.
  6. **Rest end:** the rest bar becomes a "Time's up. Next: …" banner for 8 s with a Web Audio beep (Settings › Training › Rest timer). **Rest alerts** (opt-in, installed app only): when a rest starts the app asks the push Worker (`push-worker/`, Cloudflare free plan: Worker + one SQLite Durable Object per device with an alarm) to send a Web Push at the rest end. The service worker shows "Time's up" unless a Philip window is visible. No keep-screen-on (owner choice).
- **Reason:** Owner requests 2026-11-06 and gym feedback 2026-11-07 ("only one exercise date per day", "show what dates to workout… goal date with a yokudekimashita flower", "delete workout log", "give me a number for A1/A2", "swap after I start the day", "message when the timer is done").
- **Platform facts (checked 2026-11-07):** iPhone home-screen web apps get Web Push from iOS 16.4, need a server to send it, can't schedule local notifications, and don't support vibration; Screen Wake Lock works in installed PWAs from iOS 18.4 (not used). Sources: firt.dev/notes/pwa-ios, progressier.com/pwa-capabilities/screen-wake-lock. Cloudflare's free-plan quotas could not be re-read from the build session; the owner checks them at setup (`push-worker/README.md`).
- **Alternatives:** stored planned dates (would go stale and shame missed days); deleting TM rows on undo (breaks append-only); a Web Push library in the Worker (not needed: VAPID + aes128gcm on WebCrypto, tested by decrypting on the subscriber side); iOS Shortcuts timer; keep-screen-on.
- **Consequences:** New optional fields only: `TrainingProgram.trainingDays`, `WorkoutSession.reviewApplied`, `Prescribed.targetReps/estimate/assist`, `TmReason` `undo`. No Dexie bump; backup `schemaVersion` stays 1. Two device-only META keys (`restSound`, `restAlertSub`, not in backups). **Second network destination** (after Gemini): the owner's push Worker, which receives only the push subscription, the end time and the next-set text. App dependencies unchanged; the Worker has none. Build variables `VITE_PUSH_URL` and `VITE_PUSH_VAPID_KEY` (public, GitHub Actions Variables); without them Rest alerts stay hidden. Philip's art resolution was moved out of this story (owner is making better creatives; `claude/philip-art-brief.md`).
- **Date:** 2026-11-08 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-019-core` → `feat/T-022-push-worker` → `feat/T-020-calendar` → `feat/T-021-session` (linear)

## D-029 — Story 7: gym QA batch (order, cardio, Philip's report + chat, dumbbell pairs)
- **Context:** Four QA observations from the gym, 2026-11-09 (OBS-F52773, OBS-93A8C0, OBS-3DB146, OBS-C94181). Owner answers the same day: any order, remembered but changeable every session; a cardio finisher every session outside the 45 minutes, more on a cut; Gemini free tier for the report and chat; dumbbells as "2 × 12.5 kg × 10".
- **Decision:**
  1. **Exercise order (OBS-F52773).** Up/Down on accessory cards during a session; the main lift stays first (heavy compound on a fresh lifter) and nothing passes it. The order is saved per program day (`TrainingProgram.dayOrder`) and used when the next session for that day is created; the start screen previews it. `saveWorkoutSession` now matches frozen orders by slot, not position. The 45-min estimate reads slots, so order doesn't change it.
  2. **Cardio finisher (OBS-93A8C0).** Cardio was absent by design (Story 5 §4.6 budgeted lifting only), not because of the bulk. Every session gets `WorkoutSession.cardio`: incline walk, 15 min (gain/maintain) or 25 min (cut), Philip's coaching default (a hypothesis, not evidence), one constant in `lib/training/cardio.ts`. Logged as minutes (needed for Done), incline % and speed (mph when the weight unit is lb). Never counted in the 45. Shown on the summary and the calendar log.
  3. **Philip's report + chat (OBS-3DB146).** After Finish (and from the calendar for current-cycle logs) Gemini writes an observation report and proposes changes: TM (±10%), extra rest (15–60 s, cycle cap 90 s), an accessory's next weight (±20% of today's order, per hand for dumbbells) / reps (inside its range) / sets (2–5), a swap (Philip's approved menu only), training days (exactly 4). `lib/training/coach.ts` validates every proposal and drops anything out of bounds. Nothing applies until the owner taps Apply (`applyCoachProposals`, one transaction, recorded in `reviewApplied`). Under the report he can comment; Philip replies and may revise proposals (a newer one for the same target replaces the open one). Thread stored on the session (`WorkoutSession.coach`). The rules review stays and works offline; without a key the report says what's needed.
  4. **Next-time orders.** An applied accessory proposal is stored as `TrainingProgram.nextOverrides` keyed to the session that set it; it applies while that session is the exercise's latest log, so it is used once and then double progression takes over. No clearing needed.
  5. **Dumbbell pairs (OBS-C94181).** `ExerciseInfo.pair` marks two-dumbbell exercises (22). Loads were already stored per hand; display only: summary "4 sets · 2 × 35 lb × 9 per side (8–10)", set line "2 × 35 lb · 15.9 kg", muted total, "2 ×" before the per-hand input; also plan view, swap list, calendar log and report.
- **Reason:** Owner QA observations 2026-11-09 and answers in the build session.
- **Alternatives:** free reordering including the main lift; cardio inside the budget (would trim lifting); rules-only report (no chat); a Claude hand-off prompt instead of Gemini; storing overrides with a "consumed" flag.
- **Consequences:** New optional fields only (`dayOrder`, `nextOverrides`, `cardio`, `coach`, `reviewApplied.swaps/days`); no Dexie bump; backup `schemaVersion` stays 1 and round-trips them. Deleting a log now also restores swaps (unless changed since) and training days, and drops its next-time orders. Gemini receives the workout log, TMs, phase, training days and the approved menus (no body stats). No new dependencies.
- **Date:** 2026-11-09 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-024-gym-qa`

## D-030 — Story 8: efficiency budgets
- **Context:** Owner asked (2026-11-09) to check Philip is built efficiently: size on the phone, speed, battery, and other standard metrics. Nothing was measured before. Spec: `docs/stories/STORY_8_EFFICIENCY.md`.
- **Decision:**
  1. **Budgets that fail the build.** `scripts/size-budget.mjs` (`npm run size`, no dependencies, runs in `deploy.yml` after the build): initial JS ≤ 172 KB gzip, initial CSS ≤ 16 KB, largest lazy chunk ≤ 30 KB, precache ≤ 1,200 KB. `e2e/perf.spec.ts` (Chromium/CDP): cold FCP < 2.5 s at 4× CPU slowdown; idle CPU < 15 ms/s on Home and < 25 ms/s in a session with the rest timer; no infinite animations while idle.
  2. **Clocks live in the smallest component and stop when hidden.** Per-second ticking only in `RestBar`; the session header ticks per minute; one-shot timers instead of polling for rest end and banner dismissal.
  3. **Network-only code loads on use** (Gemini food analysis), and screens that need a big module only for one helper import the helper from a small file (`lib/backupName.ts`).
  4. Offline-critical sheets stay in the first bundle until T-006.
- **Reason:** Owner request; measured baseline: session idle 10.3 ms CPU per second (whole session re-rendered every second), first-screen JS 178 KB gzip with the Gemini service and backup code in it.
- **Alternatives:** a bundle-analyzer dependency (not needed: Rollup module info and zlib); splitting `en.ts` (biggest remaining item, deferred until the budget is tight); Lighthouse CI (needs Chrome + a dependency; CDP covers what we need).
- **Consequences:** Raising a budget needs a line here. Results: initial JS 167.5 KB gzip (−6%), session idle 2.8–3.1 ms/s (−70%). New Settings line for space used (`navigator.storage.estimate`). No data model change, no new dependencies. Story 9 (Philip's memory) must stay inside these budgets and adds a Gemini prompt-size budget.
- **Date:** 2026-11-10 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-025-efficiency`

## D-031 — Story 9: Philip's memory (brief, notes, Ask Philip)
- **Context:** Owner (2026-11-09): every conversation with Philip should use the whole history (sets, weights, exercises, earlier conversations) from a well-organised database. Gemini saw only today's session (report/chat) or one set (check-in). Spec: `docs/stories/STORY_9_PHILIP_MEMORY.md`.
- **Decision:**
  1. **A pure, budgeted brief** (`lib/coach/brief.ts`, ≤ 6,000 characters, sections in priority order) goes in front of every coaching prompt: report, report chat, Ask Philip; the mid-set check-in gets that exercise's last logs + notes. Never the raw database.
  2. **Notes Philip keeps** (`coachNotes`, Dexie v5): replies may carry `remember` (≤ 2 lines, ≤ 140 chars); deduped, newest 40 kept, visible and deletable in Settings › Philip's memory. They are text facts only: nothing in the plan changes from a note.
  3. **Ask Philip** (`#/ask`, from Home's dialog bar): a chat outside workouts (`coachMessages`, newest 200), advice only; plan changes stay in the validated report flow.
  4. **Body and food sharing switch** (`META.coachShareBody`, default on, device-only). This reverses the D-029 note "no body stats to Gemini" for coaching prompts, at the owner's request for full-history coaching; the owner can turn it off.
- **Reason:** owner request; free-tier friendly (one bounded prompt per question); keeps the "AI never changes the plan without Apply" rule.
- **Alternatives:** sending all sessions as JSON (slow, large, leaks more); Gemini function calling to query the DB (more requests per answer on the free tier, more code); a separate vector store (needs a server); storing every chat in one new table (would have meant migrating Story 7 threads; the brief reads both places instead).
- **Consequences:** Dexie v5 (additive). Backup gains optional `training.coachNotes` / `training.coachMessages`; `schemaVersion` stays 1. Initial JS 168.7 KB gzip (within D-030's 172). No new dependencies.
- **Date:** 2026-11-10 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-026-philip-memory`

## D-032 — Story 10: QA batch 2026-11-11 (check-in options, realistic miss rule, read-back + edit log, drag reorder, treadmill mph, voice)
- **Context:** Eight gym/app observations from the owner (spec: `docs/stories/STORY_10_GYM_QA_2.md`).
- **Decision:**
  1. A check-in flag tap shows Philip's options at once; nothing changes until Apply. Rule options are pure (`checkinOptions`).
  2. A set 2+ reps under the range bottom lowers the load ~2.5% per missing rep (≥ 1 increment, ≤ 20%) — next session and mid-session. Coaching default from rep-max tables (neighbouring rep maxes are roughly 2–3% of 1RM apart); a hypothesis, tune in `program.ts`.
  3. Finish shows a read-back first. A done log of the current cycle can be reopened (`editing`), which undoes its applied review/report changes and clears the report, like delete does.
  4. Reorder by long-press/drag in a reorder mode with Save; Story 7's per-card Up/Down move into that mode.
  5. Treadmill speed is logged in the machine's own scale; Philip projects mph (km/h exact, levels linear and labelled an estimate).
  6. Voice: supersedes D-020's "bossy" tone — dominant but charming and persuasive, never scolds; no sexual content (unchanged guardrail). Error, safety, delete and backup copy stay plain.
- **Consequences:** optional fields only, no Dexie bump, `schemaVersion` 1. Initial JS 170.9 KB gzip (D-030 budget 172). No new dependencies.
- **Date:** 2026-11-11 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-027-qa-batch`

## D-033 — QA batch 2026-11-13 (photo details, feedback undo, everyday meals, weigh-in reaction, load awareness, plan restructuring)
- **Context:** Six owner observations (OBS-D9A254, OBS-18D928, OBS-A0308B, OBS-3037F2, OBS-41CEBE, OBS-369BCA).
- **Decision:**
  1. **Photo details (OBS-D9A254):** after choosing a photo, an optional note box ("I only ate half of the rice"); nothing goes to Gemini until Add details or Just judge it. The note is appended to the photo prompt fenced as data (`foodPhotoPrompt`, ≤ 500 chars), also carried into the Claude handoff, and shown in the review's notes.
  2. **Feedback undo/redo (OBS-18D928):** pure `textHistory.ts` inside the QA module (typing bursts within 1 s = one step; a dictation run = one step), Undo/Redo buttons plus Cmd/Ctrl+Z.
  3. **Everyday meals (OBS-A0308B):** a saved meal can be "my usual {meal}" (`SavedMeal.everyday`, optional, non-indexed, one per meal). The meal log offers it while that meal is empty; logging still goes through Review for small adjustments. No Dexie bump; backup field optional, `schemaVersion` 1.
  4. **Weigh-in reaction (OBS-3037F2):** after logging weight, Progress shows Philip's take (`lib/weighIn.ts`, local math only): recalculates the active calculated plan with the 7-day average (else latest) weight and offers "Update my targets" when calories move ≥ 50 kcal or protein ≥ 5 g; never when the calculator flags review; manual plans untouched. The refreshed plan stores `lineStartKg`/`lineStartDate` so the weight line (and ahead/behind) does not restart. A pre-filled "Ask Philip" hands the AI follow-up to `#/ask` (sent only on Send). Safety rules in `targets.ts` unchanged.
  5. **Load awareness (OBS-41CEBE):** the rule engine already keeps loads per exercise (confirmed in tests); Gemini prompts now carry each exercise's load kind (barbell / dumbbells per hand / machine-cable / bodyweight), today's swaps, and a rule never to compare loads across exercises. QA prompt builder gets "Share screenshots" (Web Share / download) because prompts are text and can't carry images.
  6. **Plan restructuring (OBS-369BCA):** new report proposal `order` (a day's accessory order; main lift stays first), validated, applied with Apply, recorded in `reviewApplied.orders` and undone on delete/reopen unless reordered since. The prompt shows every day's order and tells Philip to restructure (order + swap + sets) when the lifter names a priority, not just add rest.
- **Consequences:** D-030 initial JS budget 172 → 174 KB gzip (172.6 KB: new strings and the meal-log offer are in the first bundle). No new dependencies, no Dexie bump, `schemaVersion` 1.
- **Date:** 2026-11-13 · **By:** Ryan (owner) · **Status:** Implemented, not yet committed

## D-034 — Story 11: goal reached → next goal → Philip's plan; Philip in the cloud
- **Context:** Owner (2026-11-13): when the goal is reached or passed, Philip pops up, asks for the next goal (default: the same change again, e.g. "+2 kg, hold 15%"), reads workouts and food, proposes adjustments; owner reviews, taps Yes, it applies. Owner: the numbers must never be "based on nothing", Philip must decide, and the flow must always end in a decision; extra setup is fine. Spec: `docs/stories/STORY_11_NEXT_GOAL.md`.
- **Decision:**
  1. **Goal check** (`lib/goal/goalCheck.ts`, pure): 7-day average (2+ weigh-ins) reaching the cycle goal = reached; cut also by a fresh BF reading (≤ 14 days, since cycle start); passing a bulk's BF ceiling is *off track*, never reached; off track also for stalled (day 21+, < 25% of planned pace) and too fast (day 14+, > 1.5× pace; maintain drifting > 0.25%/wk). Once per cycle (and reason) via `META.goalPrompts`.
  2. **Pop-up**: a lazy `GoalWatcher` opens the goal sheet the moment an event appears (after a weigh-in or on open), never over another sheet, the tour or an open workout. Home's dialog line keeps the reminder ("Next goal") until it's answered.
  3. **Reached → the cycle ends early** (owner): last cycle's TM progression from what was logged (a lift with no key set holds; shared `lib/training/nextCycle.ts` with the briefing), next block, new goal. No forced deload: at most 3 build weeks of the old cycle + 3 new = within common two-cycle practice (coaching default). **Off track** keeps the cycle and its goal (food, cardio, days and swaps change now) unless the owner picks a new goal (= restart).
  4. **Next goal**: Same again (last change over the same 4 weeks, same BF line; preselected), Philip's pick (Story 5 default; switches phase at the BF ceiling, at ≥ 20% or at the long-term target), Set my own. All through `checkUserGoal` + `targets.ts` (safety rules unchanged).
  5. **Two layers**: the engine computes each lever's range (calories from the calculator and the maintenance measured from the owner's intake vs weight change, ±150 kcal, ≤ ±400 from the formula, floor/ceiling from `SAFETY`; protein 1.6–2.2 g/kg; cardio minutes per phase; days; Appendix A swaps). Philip (Gemini, or Claude by paste) picks every value with a reason; out-of-range values are capped and shown; a reply missing a lever is rejected, never filled with defaults.
  6. **Philip in the cloud**: `POST /coach` on the existing Worker (Bearer `COACH_TOKEN`, Gemini key as Worker secret `GEMINI_API_KEY`, free model chain `GEMINI_MODELS`). When every free model is rate limited, the goal request is queued in a `CoachQueue` Durable Object and retried by alarm (5/15/30 min, then hourly, up to 24 h) with a push when ready; the answer is handed over once and deleted (48 h max). Bodies are never logged. Every coaching call (report, chat, check-in, Ask, treadmill) goes cloud-first when paired, else the device key. **Ask Philip in Claude** (copy prompt, paste reply) is always offered.
  7. Apply is one transaction; **Undo** for 24 h (for a restart, only until the new cycle has a logged session). Target plans and TM history stay append-only.
  8. Strings for the sheet, goal history and cloud settings live in a lazy pack `src/i18n/goal.ts` (first step of "split en.ts"); same no-emoji test.
- **Reason:** owner request; numbers from his own data, decisions by Philip, safety rules unchanged, zero added cost (Cloudflare and Gemini free tiers).
- **Alternatives:** Gemini deciding freely (no guarantees on numbers); engine-only template when Gemini is unavailable (owner rejected: "not based on nothing, Philip decides"); a paid Gemini tier (cost); syncing the database to the cloud so the Worker could analyse on its own (privacy, D1 setup, more code).
- **Consequences:** Dexie **v6** (`planChanges`, additive); optional `CycleRecord.{cardioMin, reachedAt, endedEarly}` and `Profile.bodyFatDate`; backup gains optional `training.planChanges` (Undo data dropped on restore); `schemaVersion` stays 1. CLAUDE.md "No backend" now has one exception: the owner's own Worker (push + coach proxy). D-030 initial JS budget 174 → **176 KB** gzip (174.5 KB: the goal check on Home). No new dependencies.
- **Date:** 2026-11-13 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-028-next-goal`

## D-035 — Story 12: Re-plan with Philip on demand, goal dates, your time, 60-minute sessions
- **Context:** Owner, 2026-11-13: ask Philip for a fresh plan at any time; set a deadline for a goal with a date suggested by Philip; choose days a week and minutes for lifting and cardio; sessions of 60 minutes, not 45; version in Settings; slide between days; copy a food to today.
- **Decision:**
  1. **On-demand re-plan reuses the goal sheet** in a third mode (`manual`). `PlanChange.event/reason` gain `'manual'`. Keep this goal (preselected) continues the cycle; a new goal restarts it under Story 11's rules. No new storage.
  2. **Manual plans are quiet:** never a Home reminder, and they never resolve a pending reached / off-track event.
  3. **7-day note** after a recent plan is a coaching default in one constant (`REPLAN_RULES.recentDays`), never a block.
  4. **Goal date:** a goal is a weight and a date. Philip suggests the date from the phase's default pace (4–26 weeks); the owner may pick 2–26 weeks. The date sets the pace; `lib/targets.ts` safety rules are unchanged. A goal can span cycles (the briefing carries it on).
  5. **Your time** (owner chose "3–5 days, same 4-lift rotation"): the cycle stays 16 sessions, its calendar length follows the days. Lifting minutes are the session budget (default 60, replaces D-025's 45). Cardio minutes are a ceiling; extra room is used only on a cut. Nutrition changes only when the calculator's answer changes with training days.
  6. Version shown in Settings is `package.json`'s, `0.<story>.<build>`; Story 12 = 0.12.1.
  7. **Macros by phase and carb days (0.12.2):** protein bands cut 1.8–2.2, bulk/maintain 1.6–2.0 g/kg (Helms 2014; Iraki 2019); fat stays on the app's safety floor in every phase and carbs take the rest. Plans Philip writes split carbs by training day (+10% of kcal on training days, given back on rest days; same week), on by default with a switch. Labelled as supporting training quality, not fat loss.
- **Reason:** owner requests; reuse over forks; numbers from the calculator and his data, never invented.
- **Alternatives:** a separate re-plan screen (duplicate flow); a new split for 3 or 5 days (new program design, deferred); crediting calories per training minute (no data in the app to support it).
- **Consequences:** D-025's "exactly 4 days" and "45 minutes" become defaults (4 days, 60 minutes). Optional fields: `GoalChoice/CycleGoalSnapshot.{weeks, deadline}`, `TrainingProgram.availability`. No Dexie bump; backup `schemaVersion` 1. Swipe actions are 216 px wide. First-screen JS 175.7 / 176 KB: the next story needs the "split en.ts" work or a budget decision.
- **Date:** 2026-11-13 · **By:** Ryan (owner) · **Status:** Implemented on `feat/T-029-replan`

## D-036 — QA batch 2026-11-13 #2: Philip coaches bulk or cut, edit any log, Strength dots, top-left quick bar, Settings in groups (0.12.4)
- **Context:** Six owner observations captured 2026-11-13 22:22–22:28 (OBS-FF441B, OBS-59DEFD, OBS-1F8106, OBS-7E209B, OBS-C856D1, OBS-46BCAD).
- **Decision:**
  1. **OBS-FF441B — no 0% plans from Philip.** `coachPhase()` (`lib/training/cycleGoal.ts`) always picks bulk or cut, with a reason: BF ≥ 20% → cut; a cut at the long-term BF target → lean bulk; a running bulk/cut continues; after maintain or with no phase, BF more than 1 point over the long-term target or over 15% (`LEAN_BULK_MAX_BF`, coaching default for men) → cut, otherwise bulk; no BF reading → bulk. A bulk at its BF ceiling now gets a short cut instead of a maintain cycle (**changes D-034 §4**). The briefing preselects Philip's pick (was the Targets goal) and shows why; the goal sheet opens on Philip's pick whenever the running goal is Maintain. A cut's default rate now learns from last cycle like a bulk's (±0.1%/wk). Maintain stays selectable by the owner.
  2. **OBS-59DEFD — no time limit on editing a log.** Logs from finished cycles reopen too (**changes D-028 §3** for edit only). Their review already set later TMs, so nothing is undone and their review/report stay; the summary skips Philip's review for them. Delete stays current-cycle only.
  3. **OBS-1F8106 — Strength dots.** Per lift: red = 1RMs the owner entered (setup, calibration, re-test: TM ÷ 0.9), blue = best estimated 1RM of each Monday–Sunday week from logged main-lift sets (Epley, ≤ 10 reps, unchanged), on a date axis, with a legend and a one-paragraph explanation.
  4. **OBS-7E209B — no voice box in Philip's capture form** (`transcription: null` in `qaFeedback.config.ts`; the iPhone keyboard's dictation covers it). The module keeps voice for other apps; with voice off it shows no hint.
  5. **OBS-C856D1 — top-left quick bar** on every screen (`components/QuickBar.tsx`): kg ⇄ lb (the same setting as Settings › Units › Weight, `profile.unitPrefs.weight`; training loads keep the plate unit) and a bug icon that opens QA & Feedback on Capture. Sticky, click-through strip; 44 px hit areas.
  6. **OBS-46BCAD — Settings in groups.** Targets stays open; Training · Philip & AI (photo analysis, cloud, memory) · Units, help & feedback · Your data (backup, delete all) are collapsible `<details>` panels, closed until tapped and remembered while the app runs (`lib/settingsGroups.ts`). "Add a Gemini key" links open Philip & AI; Back up now opens Your data.
- **Reason:** owner requests, in his words; numbers stay derived from his data; safety rules in `lib/targets.ts` unchanged.
- **Alternatives:** keep maintain as a pick but explain it (owner: "does not make sense"); unlock delete for past cycles too (would rewrite TMs that later cycles already used); store the exact entered 1RM (a schema field for ≤ 0.3 kg); a floating pill over content (collides with back buttons and date nav).
- **Consequences:** No Dexie or backup change. D-030 initial JS budget 176 → **177 KB** gzip (176.6 KB). e2e: `expandSettings`/`openSettings` helpers; Philip's QA voice e2e tests replaced by one "no voice box" test (the adapter keeps its unit tests).
- **Date:** 2026-11-13 · **By:** Ryan (owner observations) · **Status:** Implemented, 0.12.4

## D-037 — Story 14: goal choices that work; Philip the educator with evidence labels (0.14.1)
- **Context:** Two owner observations, 2026-11-14: OBS-0327E3 ("Keep this goal, Philip's plan, and set my own aren't working… develop the user journey for each and optimize") and OBS-92D8DB ("not sure when Philip is suggesting my workout plan based on science or not… the difference between bulking and cutting… not just a planner, but an educator"). Spec: `docs/stories/STORY_14.md`.
- **Decision:**
  1. **Root cause fixed:** with no way to answer (no cloud pairing, no Gemini key), a plan request is marked failed instead of staying waiting. The sheet had read "waiting" as in flight: the three choices, the phase and the date were disabled, Ask hidden, and it said "offline".
  2. **A request belongs to one goal:** the goal sheet's choices are never locked by an open request (only a new goal during an open workout). Picking another goal or date brings Ask back; asking dismisses the old request. Status lines, Copy prompt and paste apply to the goal on screen. Once the owner edits step 2, a plan for another goal doesn't take over the screen. A ready plan has **Change the goal** / **Back to Philip's plan**.
  3. **Each choice explains itself** in one line (same goal, same cycle / starts a new cycle today), and a disabled Ask says why ("Type your goal weight first.").
  4. **Evidence labels, three levels:** Research-backed (a meta-analysis, systematic review or position stand supports the direction; sources named), Reasonable practice (consistent with evidence, exact number untested), Philip's default (a number the app chose). Words plus a border style, never color alone.
  5. **Why this plan** is static and built from the engine's constants (works offline, no AI, can't drift). Sources only from `SOURCES` in `lib/learn/whyPlan.ts` (nine, each checked). Where a cut and a bulk don't differ (main lifts, exercise choice, training-day carbs), it says so.
  6. **Philip's plans teach:** the goal-plan prompt asks for a teaching "why" and a `basis` per lever; missing or unknown = practice, never a rejection. Ask Philip's prompt says to separate research, practice and his own judgment and never to invent studies. Ask has a "Bulk vs cut training" chip and a "Why this plan" chip.
- **Reason:** owner observations; the bug and the lesson both come from the app's own rules, and nothing new is claimed beyond what the sources support.
- **Alternatives:** keep the lock and add a Cancel request button (one more step for a bug); AI-written explanations (could invent studies, needs a key and a connection); a separate learn screen (the sheet opens from where he plans).
- **Consequences:** No Dexie or backup change; optional `GoalProposalRecord.basis`. `PHASE_ACCESSORY` exported from `session.ts` so the lesson reads the builder's numbers. First-screen JS 176.8 / 177 KB (budget unchanged). Engine numbers unchanged; two open questions for the owner in the spec.
- **Date:** 2026-11-14 · **By:** Ryan (owner observations) · **Status:** Implemented, 0.14.1

## D-038 — Story 15: Update goals (now → target → Philip's plan → tick + Others → confirm), cycle kept (0.15.1)
- **Context:** Owner, 2026-11-14: plan changes shouldn't only follow a weigh-in. He wants Progress › Goals › Update goals: current weight and body fat (unchanged or new), target weight and body fat, Generate plan; Philip estimates the date and proposes calories, P/F/C % with gym-day carbs, weights/reps/sets and days a week; he ticks points and writes in Others; Philip refines until there's no note, then confirms and the app renews every nutrition and training goal. Spec: `docs/stories/STORY_15.md`.
- **Decision:**
  1. **One flow for manual plans:** Update goals replaces the manual "Re-plan" everywhere (Progress › Goals, Workout › Plan, Ask Philip, the weigh-in hand-off). Goal events (reached, off track) keep the goal sheet.
  2. **The cycle keeps going** (owner's choice): Apply replaces the cycle's goal and phase in place; food changes today, training from the next session. No restart, so an open workout doesn't block it.
  3. **The date is estimated, not picked:** from the calories that apply, by energy balance (~7,700 kcal/kg, a rough average) against maintenance (measured from his logs when reliable, else the calculator's TDEE). The calorie range is the phase's safe weekly pace either side of maintenance, so "earlier" moves calories and the safety bounds hold.
  4. **New levers, Update goals only:** fat (floor to 35% of kcal; carbs fill the rest; shown as P/F/C % and grams), the gym-day carb switch, 3–5 training days, accessory sets (2–5) and reps (5–20). Out-of-range wishes are capped and shown.
  5. **Refining:** a note sends the first prompt, his last plan, KEPT/UNTICKED per point and the note (fenced as his words) back to Philip; the last plan stays until the revision arrives. No note → the final plan of ticked points → "Yes, confirm".
  6. **No connection → the app's formula draft** (calculator numbers at the default pace, training unchanged, marked as the app's); notes then go through Claude by paste (owner's choice).
- **Reason:** owner ask; the estimate keeps the date honest and inside the safety rules; keeping the cycle avoids resetting a wave mid-block.
- **Alternatives:** a date he picks (Story 12) with calories following (dropped: he asked Philip to estimate it); restart the cycle (owner chose keep); block without AI (owner chose the draft).
- **Consequences:** No Dexie or backup change (optional fields). A manual plan now changes the cycle's goal (story12 unit test updated). Five e2e tests for the retired sheet removed; `story15.spec.ts` replaces them. First-screen JS 176.9 / 177 KB; precache 1188 / 1200 KB (watch it).
- **Date:** 2026-11-14 · **By:** Ryan (owner ask, three answers) · **Status:** Implemented, 0.15.1


## D-039 — Story 16: Philip's Playbook as the source of truth, sane loads, notes that matter, strength on track (0.16.1)
- **Context:** Owner, 2026-11-14. Philip prescribed 85 lb per hand on walking lunges (more in total than the lifter's own body weight) and only cut ~10% when pushed back; workout notes were saved without feedback and read only by Gemini; hypertrophy needs per-exercise last week / this week and an e1RM goal with a date. Ryan wrote the playbook (`docs/philip/PLAYBOOK.md`, fact-checked). Spec: `docs/stories/STORY_16_PLAYBOOK.md`.
- **Decision:**
  1. **Playbook as code:** every rule number lives in `src/lib/playbook/rules.ts` by PB ID; targets, carb days, cycle goals, Update goals, start loads read from it; a unit test fails on stray literals of the changed values or any flat-% load nudge. Prompts carry a compact summary (`playbook/prompt.ts`); outside-playbook advice must start with "Outside my core playbook:" (`outside: true` in the reply; the app adds the label if Philip forgets).
  2. **Rule changes (owner-approved):** cut line 18% BF (m) / 24% (f), below it any phase without a flag, a bulk at or above it gets a mini-cut warning (never a block); Philip's own default below the line: bulk ≤ 12%, maintain/recomp between (replaces OBS-FF441B's "never maintain"), under 1 year of lifting → recomp. Rate bands by training age (new optional `profile.trainingYears`, asked once, Settings › Training) and BF; calories = rate × kg × 7,700 ÷ 7. Protein bulk 1.6–2.0 / cut 2.0–2.4 g/kg (LBM above 25% BF). Fat floor max(0.6 g/kg, 20%), flat fat 25% kcal inside ≤ 1.0 g/kg. Carb cycling: gym days fat to the floor, rest days fat 1.0 g/kg and carbs −30%, gym days solved so the week equals the flat plan. Guardrails: loss cap 1% (1.25% above BMI 35), energy availability warning under 30 kcal/kg LBM.
  3. **Today's plan follows the rules:** on the first launch of 0.16.1 (install with a plan or program) the current plan is re-checked — same goal and phase, fewest changes, PB IDs per change — appended effective today, applied automatically with Undo for 24 h (`db/playbookRepo.ts`, META `playbookUpdate`, device-only). Manual plans are left alone; a high BF only suggests a cut.
  4. **Plausibility check (PB-8.4)** on every load Philip shows (session builder, report and Update goals proposals, check-in options, chat text): anchor = own e1RM unless it's above 1.75× the ratio-table e1RM (then treated as a logging slip), else the ratio table × the Big-4 1RM; per-hand body-weight cap for dumbbells; ±15% band. Outside → rebuilt and labelled "Corrected" with a one-line reason; he can keep the old number. Adjustments are RIR math (too heavy = +2 RIR, a big miss re-derived from what he lifted); every flat-% nudge and the ±20% bounds are gone. One-time sweep over stored next orders, listed in the sheet.
  5. **Notes:** exercise and session notes save on blur/Enter ("Saved"), show in the read-back, calendar log and edit, go to the report prompt and the brief; rule signals (pain → PB-7.4 safety line + lighter/swap proposal; too heavy/light → pushback weight; machine taken → swap; else acknowledged) work with or without Gemini; proposals are yes/no (`ReviewChange` next/swap, undone when the log is deleted).
  6. **Strength on track:** e1RM = Epley with RIR, reps + RIR ≤ 12, per hand. Each Big-4 target comes from the cycle plan (TM step per cycle as e1RM, weekly to the deadline, flat on a cut). Progress is measured set by set against the order (achieved ÷ ordered e1RM), so waves, deloads and block changes don't fake a stall; the combined strength date = all Big 4 projected (average of the last ≤ 6 sessions, ≥ 3 needed) to their targets. Exercise card: last week / this week as weight × reps × sets and e1RM vs plan. Lighter than planned → the summary states the date change (or "barely"); the calendar has a strength-date marker separate from the goal flower; the body-weight goal date is untouched.
  7. **Budgets:** the check-in engine left the first-screen bundle (repo imports `adjustedTm`/`MAX_REST_BONUS_SEC` from `program.ts`), Philip's report is its own chunk, Story 16 strings are a lazy pack (`i18n/playbook.ts`). First-screen JS 175.1 KB; **precache budget 1200 → 1260 KB (owner, 2026-11-15)**.
- **Reason:** owner ask and playbook; numbers Philip states must be explainable and plausible.
- **Alternatives:** absolute e1RM trend for the date (dropped: block changes and conservative RIR labels made it swing and go "off"); trusting own logs always (that is how the lunge happened).
- **Consequences:** no Dexie version change; optional fields (`profile.trainingYears`, `Prescribed.corrected`, `WorkoutSession.note/noteSavedAt`, `SessionExercise.noteSavedAt`) in backups with `schemaVersion` 1. Several unit/e2e expectations updated for the new bands. Diet break, maintenance bridge, missed-week re-entry, overshoot spreading, alcohol and steps stay advice-only.
- **Date:** 2026-11-14/15 · **By:** Ryan (owner ask, answers in the spec, precache budget) · **Status:** Implemented, 0.16.1


## D-040 — Story 17: food follows the real gym days, playbook TDEE, treadmill read, bodyweight progression, lift-day swaps, today's line (0.17.1)
- **Context:** Owner, 2026-11-17: today's targets looked off; QA batch OBS-F17324, A4F4B9, 0E95EF, E73C29, 4DC2DF; and a "today's line" on Home (N-2/N-3). Step 0 found 2,326 kcal was a correct rest-day number and three real bugs (carb days frozen to weekdays; PB-2.2 never coded; fat not moving on three carb-day paths). Spec: `docs/stories/STORY_17_QA_BATCH.md`.
- **Decision:**
  1. **Gym days are derived, not stored**: this week's gym dates = planned dates (one-week move first) ∪ days with a workout logged or running; carb-day plans re-solve gym days for the actual count so the week equals the flat plan; weeks before the current one keep their stored weekday numbers; manual plans untouched.
  2. **One-week move** (`program.weekDays`) from the calendar day box; Settings › Training days stays the permanent change and clears it.
  3. **PB-2.2 in code** (`PB_TDEE`, two movement answers; general table only under 3 lifting days) and a one-time 0.17.1 re-check like Story 16's (META `tdeeUpdate`, Undo 24 h).
  4. **Treadmill read:** Philip describes the machine's dials; the app computes incline % and mph itself and range-checks them; dials saved on the treadmill.
  5. **PB-4.8 bodyweight progression:** reps → a set (max 4) → his yes to +2.5 kg; a logged weight within 15% of body weight reads as body weight; e1RM uses body weight + added load.
  6. **Lift-day swaps:** `program.weekSwap` (this week) / `program.dayRotation` (from now on); wave positions and the 16 sessions unchanged.
  7. **Today's line (PB-6.4):** lazy two-card carousel on Home; plan vs actual on the same axes with an on-track band, trend over noise (7-day average), no dual axes, small multiples for the lifts, BF uncertainty visible, status always in words. Lifts use Story 16's plan-relative e1RM and 3% band.
  8. **Budget:** precache 1260 → **1300 KB (owner, 2026-11-17)**; first-screen JS 176.8 / 177 KB.
- **Reason:** owner asks; numbers must follow what he actually does and stay explainable.
- **Alternatives:** writing a new plan row on every day change (dropped: derived targets do it without writes and keep history); a 2.5% 1RM band (kept Story 16's 3% so Home and the card agree).
- **Consequences:** optional fields only (`program.weekDays/dayRotation/weekSwap`, `treadmill.incline`, `CardioLog.inclineSetting`, `Prescribed.bw`), parsed in backups, `schemaVersion` 1. Some unit expectations updated for PB-2.2 and Bug C.
- **Date:** 2026-11-17 · **By:** Ryan (owner asks, chart choices, budget) · **Status:** Implemented, 0.17.1


## D-041 — Story 18: Strength-only Home line, Progress groups, Progress estimation, workout CSV export (0.18.1)
- **Context:** Owner, 2026-11-29 (spec `docs/stories/STORY_18.md`): drop the weight/body-fat card from Home, make Progress collapsible like Settings, show every exercise for the next four weeks, and export workouts to Files on the iPhone.
- **Decision:**
  1. **Home:** today's line keeps the Strength card only (static, Goal / 4 wk switch kept). Weight and body fat against the plan stay in Progress › Body.
  2. **Progress groups:** the Settings `<details>` group became `components/CollapsibleGroup.tsx`; Progress has Body · Strength · Goals · Progress estimation. Same rule as Settings (open state kept while the app runs, not stored); Body opens the first time Progress opens in a run, the way Targets sits open on top of Settings.
  3. **One projection:** `lib/training/projection.ts` feeds both the table and the export. Read-only; Philip's orders from `buildSession` + the PB-8.4 load check on `planDates` dates; later sessions assume every order was hit; the next cycle assumes every lift hits (TM + phase step) and is labelled projected. It's an estimate, never stored, and the cycle briefing still decides real TMs.
  4. **Table:** every set incl. warm-ups (`*`), identical consecutive sets merged (`weight × reps × sets`, one set without `× 1`), deload weeks read "deload", Monday-start calendar weeks W1–W4 (W1 = this week), inner horizontal scroll with a sticky name column (Progress is not a no-scroll screen).
  5. **Export:** CSV only (owner), UTF-8 with BOM, CRLF, RFC 4180; share sheet first (Save to Files), download link fallback; "This week" = full week or today onward (his choice); 4 weeks = today to the end of W4. Done sessions export what he lifted.
  6. **Budget:** new code is lazy (estimation, sheet, strings pack `i18n/s18.ts`); first-screen JS 176.9 / 177 KB, precache 1289 / 1300 KB.
- **Reason:** owner asks; one projection so the screen and the file can't disagree.
- **Alternatives:** an .xlsx writer without dependencies (dropped: owner picked CSV); top set only in cells (dropped: owner wants every set); weeks as cycle weeks instead of calendar weeks (dropped: a moved or missed day would shift them).
- **Consequences:** no Dexie or backup change. The Progress tabs are gone (e2e updated). Accessory projections are optimistic by design; the real orders still come from the session screen.
- **Date:** 2026-11-29 · **By:** Ryan (owner asks and answers) · **Status:** Implemented, 0.18.1 (Chromium e2e; WebKit on the Mac pending)


## D-042 — Story 19: QA batch + Time away (0.19.1)
- **Context:** Owner, 2026-11-30: five QA observations (OBS-699DBC, OBS-AC2F9A, OBS-51786D, OBS-07FB96, OBS-87398C), screenshots missing from the QA tool's exported prompts, and a way to tell Philip about time away (vacation) so he rearranges the plan. Plan: Philip project `claude/story-19-kickoff.md`.
- **Decision:**
  1. **QA share bundle:** the prompt builder's primary action is "Share prompt + N screenshots": the prompt as a `.md` file plus every screenshot in one Web Share sheet, files built before the tap; blocked share → downloads plus a plain message. `prompt/files.ts#screenshotNames` gives unique names the prompt lists under each observation. Root cause: the primary Copy carried text only, screenshots needed a separate easy-to-miss tap, the prompt said they weren't part of it, and unnamed images were listed as "unnamed" but shared as `<ref>-n`.
  2. **Swaps always exist (OBS-51786D):** each menu row adds More options (`exercises.ts#MORE`, same movement → same muscles) with at least one `FREE` (no machine) option, three new moves (glute bridge, single-leg glute bridge, dumbbell hip thrust), and "Add my own exercise" (`program.customExercises`; name + load kind; no starting ratio, so "Your pick" first, then double progression on his log). Names reach `t()` through `lib/training/custom.ts`, refreshed by Dexie hooks on the program table.
  3. **Heavier loads count when he says so (OBS-87398C):** a done set 10%+ above the order asks once: "Different machine" (`SessionExercise.otherMachine`: logged, excluded from next orders, the PB-8.4 check, e1RM tracking, last-week lines and the projection; Gemini told it isn't comparable) or "It is real, count it" (`heavyOk`: his log anchors PB-8.4 and the 1.75× outer band no longer caps it). Root cause: PB-8.4 ignored his own e1RM above the outer band and pulled the next order back down.
  4. **kg ⇄ lb (OBS-07FB96):** the top-left switch (0.12.4: body weight only) now also sets the unit of Progress › Strength, the strength goal, Progress estimation and the CSV export. Display only; storage stays metric; the workout screen keeps the plate unit.
  5. **Panel titles (OBS-699DBC):** the "character quotes" were the « » every `.pm-panel-title` drew; they now show only on panels with real tabs (the DESIGN_SYSTEM.md intent).
  6. **Strength charts (OBS-AC2F9A):** min/max scale and first/last date, the entered PR as a red reference line with its dot on it, one legend row, "Est." on the badge (badge, last point and caption read one value), time away shaded. "Proaress" was the active-tab marker covering the g's descender (moved under the label). The quick bar strip gets a solid background so content stops colliding with it. Rejected from the AI-assisted critique: rounded corners, soft shadows, thinner borders (D-022).
  7. **Time away (PB-9.1):** codifies PB §9 with the owner's choices (`PB_BREAK`): ≤7 days = the deload; 8–14 one week at 90 % loads, ~70 % sets; 15–20 at 85 %; 21–28 two weeks ~78 %; >28 also TMs to 90 % (appended). Light activity or training elsewhere = one tier softer. "Were you away?" on Workout after a 5+ day gap with a missed training day (once per gap); Cycle plan › Log a break (ahead or after). Shift everything (Philip's pick: the goal deadline moves by the days away; the sequence-based schedule already pushes sessions) or Keep my dates (sessions inside the break closed as skipped). 24 h Undo. No workout planned inside a break; BREAK on the calendar; the re-entry applies to the session screen and the projection; no off-track nudge on break days; the brief carries the break. Stored as optional `CycleRecord.breaks` / `breakAskDismissed`.
  8. **Budgets:** technique cues moved out of the first screen into a lazy chunk (`i18n/cues.ts`); new copy in lazy packs `i18n/s19.ts`, `i18n/s19away.ts`; the Time away panel is its own chunk. First-screen JS 175.7 / 177 KB. **Precache 1300 → 1330 KB (1318 used) — approved by the owner on 2026-12-01.**
- **Reason:** owner asks; the plan must follow what he can actually do in his gym and his calendar.
- **Alternatives:** filtering swaps by `unavailableEquipment` (never filled in; a guaranteed fallback works without setup); separate weight histories per machine (bigger build, declined); a new "repeat last week" for 15–28 days (the sequence engine doesn't re-run closed sessions; a lighter re-entry week gives the same effect); per-group Philip takeaways on Progress (planned for OBS-699DBC before the « » turned out to be the "quotes"; not built).
- **Consequences:** no Dexie version change; optional fields only (`program.customExercises`, `SessionExercise.otherMachine/heavyOk`, `CycleRecord.breaks/breakAskDismissed`), parsed in backups with `schemaVersion` 1. Story 16's "no flat-% loads" test allows `loadPct` only on the PB-9.1 path.
- **Date:** 2026-11-30 · **By:** Ryan (owner asks and answers) · **Status:** Implemented, 0.19.1 (Chromium e2e 146/147, the known sandbox offline test; WebKit and real iPhone pending)

## D-043 — Story 20: Strength in green, telling Philip about a gap, PB-9.2 and Focus (0.20.1)
- **Context:** Owner, 2026-12-01. Real case: no gym 11/17–11/26, back for four workouts, told Philip only on 12/1 with the deload next. Also: the Big 4 board should read green, and his muscle-priority research (with Claude's review) folded into Philip. Plan: Philip project `claude/story-20-prompt.md`. Owner's answers: the PB-4.9 ranges as proposed, upper chest separate from chest, Focus applies mid-cycle from the next week.
- **Decision:**
  1. **Strength is green:** the Home Strength card (and its empty state) uses `pm-cat-leaf`; the Strength chart's estimated line and dots and the calendar's strength-date dumbbell use `--cat-leaf` (the dumbbell outlined in ink for contrast). Meal log stays red (coral), Workout blue (sky). Existing tokens only.
  2. **Past gaps:** `breaks.ts#pastGaps` finds earlier unexplained gaps in the running cycle (5+ days between workouts with a missed training day, no break touching it, not answered "No"); Workout asks "Looks like you were off … Were you away?" once per gap (`CycleRecord.breakAskDismissedAll`), after today's own check (`gapToAsk`, unchanged). Cycle plan › "Tell Philip about a gap" next to Log a break opens the same Time away panel with the newest gap filled in.
  3. **Already back:** when workouts were logged after the break (`doneSince`), the panel says "N workouts done since you came back, so no lighter week is needed": no re-entry, no TM change, `confessed: { back }` on the break; only Shift is offered (the goal date moves by the days away). Root cause of the Keep my dates bug: for a past break `skippedRefs` closed the *next* sessions in line (the ones he still has to do), because the sequence engine had already moved the missed ones forward. Keep is hidden and ignored for such a break. Food: breaks never feed the gym-day context, so confessed days keep their targets and history (test).
  4. **PB-9.2** (`PB_BREAK.deloadSkip`, `lib/training/deload.ts`): a 5+ day break counts as the deload when the deload comes within 3 training weeks of coming back. Before the deload Philip asks Skip (his pick) / Keep (`views/workout/DeloadAsk.tsx`, lazy). Skip (`db/deloadRepo.ts`) closes the deload sessions as skipped (`WorkoutSession.skipReason: 'deload'`, not shown as missed days) so the usual cycle briefing starts the next cycle; `progressionFor` steps only `deloadCall.stepLifts` (+ sets hit since coming back), the rest repeat (appended). Undo 24 h until the next cycle starts (toast and a line on the briefing). The projection steps the same lifts; the brief says what was decided.
  5. **PB-4.9 Focus** (`lib/training/focusSlots.ts` small and eager: types, the stored menu changes, `focusSlotFor`; `lib/training/focus.ts` lazy: the planner). Settings › Training › Focus: ten groups × Grow more / Grow / Maintain (default Grow = today's menu, no stored setting). Preview: weekly work sets per muscle before/after, how many days, the aim and status, any day over the session budget, and when it starts. Confirm stores `program.focus` = levels + start week + the menu changes for all four blocks; `menuSlot`, `optionsFor`, `moreFor`, `exerciseFor` and `buildSession` read them (registry refreshed by the Dexie hooks, like own exercises). A moved slot has its own pick, swaps, more options and rep range; sticky swaps stay if they are among them; own exercises only in rows that keep their muscle. The Exercise menu tags changed slots; the brief and the post-workout report (prompt line and a line on the card) mention the focus.
  6. **Budgets:** first-screen JS 176.2 / 177 KB (+0.5: the focus lookup the session builder needs); largest lazy chunk 29.1 / 30 KB (WorkoutView); new code in lazy chunks (FocusSettings 10.8 KB raw, DeloadAsk 2.6, s20 strings 3.6). **Precache 1330 → 1355 KB (1348 used) — approved by the owner on 2026-12-01.**
- **Reason:** owner asks; the plan must follow what actually happened, and his priorities, without breaking the Big 4 wave.
- **Alternatives:** a fixed specialization split from the AI answer (replaces the wave, PB-4.4; declined in the review); a fourth accessory slot per day (new slot type through sessions, swaps and backups; the three slots with re-picks and set counts reach the aims in blocks B–D); asking about every past gap at once (one prompt at a time, newest first); undoing a skip after the next cycle started (the briefing also writes targets and the profile; Undo ends there).
- **Consequences:** no Dexie version change; optional fields only (`program.focus`, `CycleRecord.breakAskDismissedAll/deloadCall`, `CycleBreak.confessed`, `WorkoutSession.skipReason`), parsed in backups with `schemaVersion` 1. In block A with legs on Maintain, upper chest and core stay a little short of 14 (only two slots free up: the squat's 3 work sets need one quad slot); the preview says so.
- **Date:** 2026-12-01 · **By:** Ryan (owner asks and answers) · **Status:** Implemented, 0.20.1 (Chromium e2e 146/147, the known sandbox offline test; WebKit and real iPhone pending)


## D-044 — Story 21: Home fit, Strength chart, Goals by goal, Est. 1RM view, custom export, time-driven Focus (0.21.1)
- **Context:** Owner, 2026-12-01: Home scrolled again; the Strength chart's grey line floated apart from his line, the PR had no number, the copy still said "blue dots", and the estimate sat below a PR he lifted weeks ago; Goals showed cycle 1 "In progress" with cycle 2 and the same numbers twice; Progress estimation should also show each lift's estimated 1RM by week; the export should take any past dates; Focus was hard to find, counted one 4-day rotation as "a week" (5 days changed nothing) and was capped by 3 slots a day while time was left. Plan: Philip project `claude/story-21-prompt.md`.
- **Decision:**
  1. **Home fit:** the 393×793 test only ran on a fresh install. New seeded test (Strength board, deload pill, pending goal action) at 375/393/440 px. Fix: the Goal / 4 wk switch drawn flat (32 px, 44 px tap via `::after`), a tighter Strength board, Philip's Home line capped at two lines (`today.css`).
  2. **e1RM with RIR (PB-8.1):** the charts used plain Epley on key sets; now `lib/training/e1rmPoints.ts` (`bestQualifyingE1rm`, `e1rmPoints`): Epley with RIR from the order (`setRir`), + sets, top sets and work sets at RIR ≤ 3 (`PB_LOADS.chartMaxRir`). Past weeks recompute; nothing stored changes. Its own module keeps `loadContext` off the first screen.
  3. **Planned line (PB-8.2):** `strength/e1rm.ts#anchoredLine` starts at the last green point (the PR before any sets) and ends at the cycle target on the goal date; used by the chart and the Est. 1RM view (`views/progress/plannedFor.ts`). The PR line has a value label by its dot (`StrengthPanel#prLabelY`). Copy: green points, red line, grey dashes.
  4. **Goals:** `lib/goal/history.ts#goalGroups` groups cycles in a row with the same goal; cycle Current / Done / Ended early / Reached; goal In progress / past its date / Reached (days early) / Ended / Missed (`GoalHistory.tsx`). Root cause: status ignored whether the cycle was still running.
  5. **Progress estimation:** a Sets | Est. 1RM switch (last choice kept: module variable + `localStorage`, try/catch). Est. 1RM: done weeks his best qualifying set, ahead the Big 4 on the anchored planned line and accessories the best ordered work set as ordered (`projection.ts#orderedE1rm`, `ProjectedExercise.e1rm`), change from the week before; bodyweight and timed "–". Skipped days (not PB-9.2 deload skips) are kept in the projection as `skipped` and show n/a (CSV status "skipped").
  6. **Export:** Custom From/To (`estimateTable.ts#customDates`): back to his first logged workout, up to 8 weeks ahead, swapped dates fixed; `philip-workout-<from>_to_<to>.csv`; W1 = the range's first week.
  7. **Focus (PB-4.9 update, owner-approved):** no fixed exercise count. Extra slots `C1`–`C6` (`exercises.ts#EXTRA_SLOTS`, `FocusSlot.kind: 'added'`, `focusSlots#extraSlotsFor`) added by `focus.ts#planBlock` while the day fits his minutes (planned on untrimmed minutes), only toward aims, per calendar week (`weekFactor` = days ÷ 4), ≤ 10 hard sets a muscle a session, 2–5 sets an exercise; Maintain raised to its floor; `short` reasons. `session.ts` builds extra slots after B (none in the deload; `dropExtra` trim when a day has less time). Live editor (no Preview), time meter, per-day lines, "covered by upper chest", suggestions from re-runs (`suggestFor`: +10 min, +1 day, Grow → Maintain) applied to the draft; confirm also applies days/minutes through `availabilityRepo` (`YourTime#useAvailabilityResult`). Your time re-plans a stored Focus when days or minutes change. Focus is first in Settings › Training and has a card in Cycle plan (`FocusCard`, lazy).
  8. **Budgets:** first-screen JS 176.6 / 177 KB; largest lazy chunk 29.2 / 30 KB; **Precache 1355 → 1380 KB — approved by the owner on 2026-12-01** (first 1370 from a local build at 1369.6 KB; the CI build, which inlines the rest-alert settings `VITE_PUSH_*`, is 1376 KB, so deploys #29–#30 failed the size step; raised again to 1380 with the owner's OK. Measure budgets with those variables set.)
- **Reason:** owner asks; the numbers he trains by must match what he can do and the time he has.
- **Alternatives:** an "Exercises a day: 3–5" setting (owner: time and muscle limits should decide, not a count); anchoring the plan math itself (the goal date's ratio method in `combinedStrengthDate` already reads RIR and the plan; only the drawn line moves); an Excel export (CSV stays, D-041).
- **Consequences:** no Dexie version change; optional data only (focus slots `C1`–`C6` with kind `added`, sessions with those slots; `trainingBackup.ts` accepts them, `schemaVersion` 1). Strength dots move up for past weeks.
- **Date:** 2026-12-01 · **By:** Ryan (owner asks and answers) · **Status:** Implemented, 0.21.1 (Chromium e2e: see the bundle notes; WebKit and real iPhone pending)

### D-044 addendum — 0.21.2 (owner, 2026-12-01)
- **Rest days read as rest days:** `workoutCardState` 'next' carries the planned `date` (`planDates`, one-week moves and time away included). Not today → Home Workout card "Rest day / Next: Day N, Lift · Weekday"; Workout calendar today: Philip "Rest day. Next up: …" and a secondary "Train today anyway: Day N, Lift" (no top-set preview). Reason: after moving a workout a day later, the app still looked like a gym day.
- **Space under the Goal / 4 wk switch** (`.tl-foot` margin `--space-2`); Home still fits 375/393/440 × 793 with the seeded real state.

## D-045 — Story 22: ending an exercise early, no-load core moves, swapping mid-exercise, main lift can move (0.22.1)
- **Context:** QA batch on 0.21.2 (2026-12-03, Philip project Story 22). OBS-C76DE3: he typed "Skip remaining sets. Feeling fatigue." on a hanging knee raise and Philip asked him to drop weight. OBS-70CF9A: the same knee raise was ordered "Bodyweight + 75 lb" and the reps-short rule offered "Drop to 70 lb". OBS-E46BD9: "I'm using the fly machine" got a chat reply but no swap; the swap list said "Sets logged. Skip the rest instead." once a set was done. Owner ask: incline bench before bench press when his arms are tired (upper chest over the bench PR).
- **Root causes (confirmed in code):** (1) a typed note without a flag only reached Gemini; nothing read "stop", and the missed-reps rule (`SessionView#missed`) always offered load. (2) `nextBodyweight` reads the heaviest logged load as added load; his body weight in kg typed into the lb field was stored at under half its value and was outside the 15 % body-weight band, so it became "+ 75 lb", and the check-in offered load changes on a bodyweight move. (3) `swapInSession` refused once a set was done; a machine named in a note had no path to the swap. (4) `order.ts` pinned the main lift first.
- **Decision:**
  1. **"Done for this one"** (`CheckinFlag 'stop'`), and a note read on the phone (`checkin.ts#noteIntent`: stop / machine). Stop → options End this exercise here (Philip's pick), one set fewer, +90 s rest. `TodayChange.endAll` → `endExercise`: typed sets count as done, the rest leave today's orders, `originalPrescription` kept, `endedEarly` shown on the card. End is also last on Too heavy / Out of breath. A missed-reps prompt after a stop note offers ending, not load. Gemini may answer `endExercise`.
  2. **No-load moves** (`ExerciseInfo.noLoad`; PB-4.8 update): no weight field ("Bodyweight"), no load in orders or options, stray old loads ignored on screen and in the next orders; top of the range → "slow lowering" instead of a load offer (`bw: 'top'`). `program.ts#isBodyWeightTyped` reads body weight typed in either unit as body weight for every bodyweight move.
  3. **Swap mid-exercise:** `swapInSession` splits: done sets stay on the first exercise (open sets removed, orders kept), a new entry with `continues: true` right after carries the sets left on the new exercise (same slot). `saveWorkoutSession` matches entries by slot, exercise and `continues`. A note naming a machine opens the swap list with Philip's line.
  4. **Main lift can move (PB-5.4):** `order.ts` no longer pins it; the order is remembered per day as before. `order.ts#mainAfterWork` (a set done on an exercise listed before it) → no TM cut in the day review, short key sets don't count as a cycle miss (`cycleOutcomes`, so deload skip steps too), no "missed" in the summary, e1RM points only when higher than the last one. The main card says so when it is listed after other work.
- **Reason:** owner reports and ask; Nunes et al. 2021 (order affects strength in the first exercises, not hypertrophy).
- **Alternatives:** keep main first and add incline as an extra on bench day (owner: upper chest beats the bench PR); a separate "swap" record type instead of two entries in one slot (more migration for the same result).
- **Consequences:** no Dexie version change; optional fields only (`SessionExercise.endedEarly`, `continues`; flag `stop`), accepted by `trainingBackup.ts`; `schemaVersion` 1. Tests: `lib/training/story22.test.ts`; Story 7 and 10 order tests updated for the movable main lift.
- **Budgets:** first-screen JS 177.0 / 177 KB; largest lazy chunk 28.5 / 30 KB (ReorderList and StartCycleView made lazy); **Precache 1380 → 1390 KB — approved by the owner on 2026-12-04** (1384.9 KB measured with the `VITE_PUSH_*` settings set, as CI does).
- **Date:** 2026-12-04 · **By:** Ryan (owner reports and ask) · **Status:** Implemented, 0.22.1

## D-046 — Story 23: gyms, machines with calibration (PB-8.6), and the workout's end time (0.23.1)
- **Context:** owner (2026-12-06). Two logs read 358 and 238 minutes because he forgot to end them ("I should be able to go back and fill in when I ended"; ask after 2.5 h). Machines differ between his 2–3 gyms and inside one gym (a broken machine); he wants to pick the gym, pick a known machine by its photo or add a new one (photo and/or typed name), and have Philip convert the weight, including across exercises (calf raise on the 45° leg press). Free weights are the same everywhere, so nothing should need re-entering at a new gym.
- **Decision:**
  1. **End time:** `ActualSet.doneAt` (stamped when a set is ticked, cleared when unticked). After 2.5 h (`machines.ts#LEAVE_ASK_MIN`), or opening the app with a session still running, the session screen asks "Still at the gym?": I left at <last set + 5 min (+ logged cardio)> / Pick the time / Still here (`WorkoutSession.stayAck`, asks again 2.5 h later). The finish check shows the end time after a long session and when fixing a log (reopen from the day box), so old logs can be corrected. `machineCalc.ts#suggestedEnd`, `#endFromClock` (a time before the start = after midnight).
  2. **Gyms:** `TrainingProgram.gyms` (name, optional plate unit), `gymId` (last gym = the next workout's default), `WorkoutSession.gymId`. Settings › Training › Gyms (lazy `GymSettings.tsx`, `db/gymSettingsRepo.ts`). A gym chip on the session screen when gyms exist. A gym's plate unit swaps the plate set for barbell rounding (`machines.ts#barAt`). No per-gym equipment list (owner: assume the machine is there, swap when it isn't). No login: local and in backups.
  3. **Machines:** `TrainingProgram.machines` (`Machine`: name, `gymIds`, `exerciseIds`, `ratios`, `photo`), photos as JPEG data URLs (480 px, q 0.7) in `meta` `machinePhoto:<id>` so the program row stays light; `machineLast` remembers the pick per gym and exercise ("Last time here: … Use it again"). Different machine opens the picker: My usual machine, this gym's machines, machines from other gyms (same model, reused 1:1 with their ratio), machines named for other exercises, or New machine (photo and/or name). `SessionExercise.machineId`, `machineRatio`.
  4. **Calibration (PB-8.6):** first time on a machine the undone work sets are ordered at 80 % of the usual load (`PB_LOADS.machineStart`, marked as estimates). The first done set is the feeler set: ratio = e1RM on the machine (reps at the ordered RIR, fewer reps = near failure) ÷ the order's e1RM, clamped to 0.25–4 (`PB_LOADS.machineRatio`). The rest of today is re-ordered at usual × ratio and the ratio is saved on the machine for that exercise. Usual orders are kept in `originalPrescription`; "My usual machine" restores them for undone sets. Cross-exercise swaps keep using the start-weight ratios (PB-8.4), then the same calibration applies.
  5. **Progress:** `sessionLog.ts#forProgress` reads a calibrated machine's sets in usual numbers (÷ ratio) for next orders, the load check anchors, e1RM, Strength strip and the projection; an uncalibrated machine stays out (Story 19 rule). The 45° sled physics proposed in the plan was dropped: the start-weight ratios already convert between exercises, and the feeler set measures the machine itself.
- **Reason:** owner asks; numbers on a machine are only comparable on that machine, and a measured feeler set beats a guessed formula.
- **Alternatives:** per-gym equipment lists (owner: not needed); converting by machine physics from photos (not measurable); keeping every other machine out of progress (owner wants calibrated sets to count).
- **Consequences:** no Dexie version change; optional fields only (program `gyms`, `gymId`, `machines`, `machineLast`; session `gymId`, `stayAck`; exercise `machineId`, `machineRatio`; set `doneAt`) and `machinePhotos` in the training backup block; `schemaVersion` 1. Backups now read and write `meta` for the photos (export and restore transactions include it). Tests: `db/story23.test.ts`, `e2e/story23.spec.ts`.
- **Budgets:** first-screen JS 177.0 / 177 KB (the new code stays off the first screen; PB-8.6 lives inside `PB_LOADS` so the entry export list doesn't grow); largest lazy chunk 29.6 / 30 KB (the machine maths, picker and end-time UI are their own lazy chunk `Story23`); **Precache 1390 → 1410 KB** (1407.9 KB measured with the `VITE_PUSH_*` settings set). The owner approved "about 1405" on 2026-12-06; the last 5 KB need his OK before deploy.
- **Date:** 2026-12-06 · **By:** Ryan (owner asks and answers) · **Status:** Implemented, 0.23.1

## D-046 addendum — Story 23: reminders (rest 10 s early, workout still open, meals not logged) (0.23.2)
- **Context:** owner (2026-12-06): push reminders for (1) 10 s left on a rest, (2) a workout he forgot to end, (3) breakfast, lunch and dinner not logged by 11:00, 14:00 and 20:00, with a second, more aggressive, teasing push an hour later; each with an on/off toggle in Settings, plus whether they vibrate. Answers: "no set ticked for 30 min" is the rule for (2); meal times editable; the same times every day; precache raise of 5–10 KB OK.
- **Decision:**
  1. **Worker:** a `Reminders` Durable Object per device (migration `v3`), routes `PUT/DELETE /reminders`, `POST /reminders/meal`, `PUT /reminders/workout` (`push-worker/src/reminders.js`, pure and tested). It keeps the settings, Philip's lines (sent by the app from `i18n/s23reminders.ts`, so copy stays in the app), meals logged per day and the workout's due time; one alarm for the next due reminder; late reminders (> 20 min) are skipped; a gone subscription stops everything. Payload `type: 'reminder'`.
  2. **Meals logged:** a Dexie `creating` hook on food entries (today, not snacks) registered from the always-mounted `PlaybookWatcher` (`components/reminderHook.ts`), so nothing is added to the first screen. Every app open re-sends the settings (time zone, wording) and the meals already logged today (offline logs).
  3. **Workout still open:** each newly ticked set sends `lastSetAt`; the Worker pushes "Still lifting?" 30 min later; finishing or discarding clears it. The session screen asks "Still at the gym?" at the same moment (`machines.ts#shouldAskLeave`: 2.5 h, or 30 min since the last ticked set).
  4. **Rest:** the rest push now comes 10 s before the end ("10 seconds. Up next: …"; at the end for rests too short for that). The in-app "Time's up" banner and beep stay at the end, plus a short `navigator.vibrate` where supported.
  5. **Always shown:** the service worker now shows every push, also with Philip open (Safari revokes push permission when a push shows nothing; the old rest alert was hidden when the app was visible).
  6. **Settings › Training › Reminders** (lazy `views/ReminderSettings.tsx`): workout, meals, the three times, the follow-up, Sound and vibration (`silent` on every push). Needs rest alerts on (same subscription); turning them off deletes the reminders in the Worker. Device setting in `meta` (`reminders`), not in backups.
- **Reason:** owner asks. Copy: the follow-up teases about the missing log, never about body, weight or appearance (D-020).
- **Limits (say so in the UI):** web apps can't detect leaving the gym (no background location), so (2) is time-based; iOS controls sound and vibration for web-app notifications, and it may ignore `silent` (Settings › Notifications › Philip decides); a meal logged with no signal may still get its reminder (the next app open sends it).
- **Consequences:** no Dexie version change; no backup change. Worker redeploy needed (new Durable Object). Tests: `push-worker/test/reminders.test.js` (7), `src/services/reminders.test.ts` (7, including a contract test against the Worker's validator), `restPush.test.ts` and `story23.test.ts` updated.
- **Budgets:** first-screen JS 177.0 / 177 KB (181,272 B); largest lazy chunk 29.8 / 30 KB; **Precache 1410 → 1420 KB** (1415.8 KB measured with the `VITE_PUSH_*` settings), approved by the owner on 2026-12-06 ("sure" to 5–10 KB).
- **Date:** 2026-12-06 · **By:** Ryan (owner asks and answers) · **Status:** Implemented, 0.23.2

## D-047 — Story 24: V-taper training quality — rest by type, supersets, hard sets, lats and mid back, goal pace, measurements (0.24.1)
- **Context:** owner (2026-12-07/10). Goal: a V-taper (wide shoulders, big chest, small waist). The 2026-12-06 training analysis (`claude/training-optimization-2026-12-06.md` in the Philip project) found the last accessory sets collapsing at a flat 75 s rest, lats getting one vertical pull a week (rows counted as "back"), the chest-height cable fly sitting in an upper-chest slot, and a self-set bulk goal (0.78 %/week) far above his playbook band (0.1–0.2 % at > 3 years) that Update goals reported as "wrong direction". Owner: "all based on your suggestions. develop."
- **Decision:**
  1. **PB-5.6 rest by exercise type** (`PB_REST`, `movers.ts#restFor`): compound accessories 120 s, isolation 90 s, calves and core 60 s; main lifts keep the wave's rest; the deload keeps 60 s. The `restFloor` trim now takes 30 s off accessories (never under 60 s) instead of cutting all to 60 s.
  2. **PB-5.7 supersets** (`PB_SUPERSET`, `movers.ts`): each accessory has a movement pattern (from its menu row, plus a short exception list); neighbouring accessories in his order pair when they share no prime movers or grip; never main lifts, never knee- or hip-dominant work. The session stores `pairWith` on both; the first goes straight to its partner (no rest timer), the round's rest (the longer of the two) runs after the second. "Split pair" (`single`) keeps them apart for the day; a pair whose first exercise lost more than 2 reps from round 1 to round 2 is split for the rest of the cycle (`splitPairs`, from the logs, nothing stored). Reorder and swaps re-pair. The time model pairs the same way (slot order), so Focus planning gets the time back.
  3. **PB-4.10 hard sets** (`PB_HARD`, `sessionLog.ts#dropOffsFor`, `hardReps`, `hardSetCount`): a work set more than 3 reps under the exercise's first work set is filler. One drop-off → next time +30 s rest on that exercise; two in a row → also one set fewer (never under 2). Shown on the card (`Prescribed.dropOff`). Focus shows the last 7 days' hard sets vs sets done per muscle (`focus.ts#hardWeek`).
  4. **Lats and mid back:** the Focus group "back" splits into `lats` (vertical pulls, D4-A1) and `midBack` (rows, D2-A1); in a back row the exercise decides (`muscleOf`). Pools: lats lat pulldown / pull-up / neutral pulldown / single-arm pulldown; mid back machine row first. A stored focus is rewritten once at start-up (`focusMigrate.ts`, from `PlaybookWatcher`) and on restore: back's level → lats; mid back keeps it, except Grow more → Grow; slots by exercise; `replan: true` shows "Open Focus and confirm" until he confirms. Grow more lats = 14–18 sets on 2+ days, so the planner adds a second vertical pull.
  5. **Low-to-high cable fly** (`low-to-high-cable-fly`, upper chest; ratio bench × 0.08). The chest-height `cable-fly` now counts as chest. Upper-chest focus slots that used `cable-fly` switch to it in the same migration.
  6. **Goal pace (PB-2.3):** a pace outside the band now says so ("This pace is 0.78 % a week. My playbook says 0.1–0.2 %…") in Update goals (it said "wrong direction") and the goal sheet; with his own date, "Use <Philip's date> instead". Progress › Goals checks the running goal once (`RateCheck`, `meta` `rateCheck24`): out of band → "Update goals" or "Leave it". Nothing changes without his confirm.
  7. **Measurements:** optional `waistCm`, `shoulderCm` on a weigh-in (30–250 cm); Progress › Body › Measurements shows the latest, the change since the first and the shoulder-to-waist ratio as plain numbers. Philip says nothing about them (D-020).
- **Reason:** owner asks; Singer et al. 2024 (rest > 60 s), Iversen et al. 2021 (antagonist supersets save time), Schoenfeld et al. 2017 (volume dose–response), the owner's logs (drop-offs at 75 s).
- **Alternatives:** keeping one back group with a "2 vertical pulls" rule (less clear in the Focus table); a stored per-exercise rest override (not needed once rest follows type); main lifts in supersets (left out: warm-ups and the + set need full attention); actual-RIR logging (owner: later story).
- **Consequences:** no Dexie version change; optional fields only (`SessionExercise.pairWith`, `single`; `Prescribed.dropOff`; `FocusSetting.replan`; `WeightEntry.waistCm`, `shoulderCm`); backups accept the old `back` group and migrate it; `schemaVersion` 1. `Muscle` loses `back`. Tests: `lib/training/story24.test.ts`, `db/story24.test.ts`, `e2e/story24.spec.ts`; `session.test.ts` maintain band now "within the 60-min budget, no trims" (rests are longer).
- **Budgets:** first-screen JS 177.0 → **174.9 / 177 KB**: 177 strings only lazy screens use (Settings, Progress, Ask Philip, memory, handoff, "What should I eat?") moved from `en.ts` to `i18n/lazyEn.ts`, which registers them with `t()` when a screen that uses them loads (`addStrings`; every user imports it). Largest lazy chunk 29.8 / 30 KB (superset line and drop-off line are the lazy `workout/Story24.tsx`; `SwapDays` is lazy in the Cycle plan). **Precache 1420 → 1435 KB** (1431.3 KB measured with the `VITE_PUSH_*` settings). Approved by the owner 2026-12-10 ("ok to keep limit"; 1424.5 KB on his Mac without the push settings).
- **Date:** 2026-12-10 · **By:** Ryan (owner asks and answers) · **Status:** Implemented, 0.24.1

## D-048 — Story 25: training engine correction — honest main-lift effort, logged RIR, TM progression in every block (0.25.1)
- **Context:** the scientific audit of 2026-12-10 (Philip project doc "Philip scientific audit", sections C1–C3, F items 1–3, G1), approved by the owner, who asked for Story 25 as specified there. Findings confirmed against the code at `118dcce`: Blocks B, C and D ordered "RIR 2" at loads that left about 4–20 reps in reserve (B week 1 at 65 % TM = 58.5 % 1RM × 8); `focus.ts` counted every main-lift work set as a hard set; PB-8.1 e1RM took those labels at face value and read low; `cycleOutcome` only looked at + and top sets, so B and D (no key set) always held the TM; actual RIR was never logged. Story 24 had not touched any of these.
- **Decision:**
  1. **PB-4.11 effort consistency** (`PB_EFFORT`, `estRir`, `shareForRir`, `orderRir`, `isHardRir` in `rules.ts`): every non-+ main-lift order's RIR is derived from its load (Epley reps to failure at share of TM × 0.9, −1 rep per earlier work set, Block D control variants at 90 % of the normal 1RM), 0–5 ("5" = five or more). Corrected tables (`program.ts#FULL`, re-derived from `EFFORT_TARGETS` in the tests): B 0.77/0.79/0.83 TM (RDL …/0.81), C top 0.90/0.95/0.98 (RDL 0.87/0.90/0.92) and back-offs 0.83/0.85/0.87, D 0.73/0.75/0.76. A's loads, + sets and the deload are unchanged; their lighter sets read 5+.
  2. **Phase-in** (`EffortMode`, `CycleRecord.effort`, `effortOf`, `effortForNewCycle`): a cycle stored before Story 25 keeps the Story 5 loads (`legacy`, honest labels); each block's first new cycle goes half way (`phaseIn`, e.g. B week 1 0.71); later cycles run `full`. Set by `repo.startCycle` and the goal-restart path; every `buildSession` caller passes the cycle's table; projections use it for future cycles.
  3. **PB-4.12 logged RIR:** optional `ActualSet.rir` (0–5). The last work set of each exercise (the last done one after "Done for this one") asks "How many more clean reps did you have?" with six 44 px chips, lazy `views/workout/RirAsk.tsx`; a second tap clears it. `sessionLog.ts#exerciseEfforts` gives each done set's RIR and source (`logged` or `estimated` = the order's RIR, never less than the PB-4.11 estimate for main sets); `hardSets` = drop-off rule AND RIR ≤ 4. Used by Focus (`hardWeek`, and the planner and `countWeek` count only hard main-lift sets), e1RM (`e1rmPoints.ts#bestQualifyingSet`, points marked `measured`), the load-check history and the e1RM ratio (`playbook/effort.ts#actualRir`). Old logs are never filled in.
  4. **PB-4.13 progression:** the last work set of B and D is `rated` (`MainSetSpec`/`Prescribed.rated`). `cycleOutcome`: pain → hold; a deciding set short, or logged 2+ RIR harder than ordered (not a + set) → miss; A/C as before; B/D hit with ≥ 2 rated sets carrying a logged RIR, else the new outcome `unrated` (hold). One phase step at most. Re-entry weeks after a break drop `rated` and scale share and RIR with the load (`breaks.ts#applyReentry`). `nextCycle.ts#progressionFor` returns each lift's `outcome` and `fromKg`; the cycle briefing shows them ("Your training max", `i18n/s25.ts`).
  5. **Playbook:** PB-4.11–4.13 added, PB-8.1 and PB-4.10 updated; PB-4.6 and PB-4.7 marked "not automated" (the audit found no code for them; implementing them is outside this story). Gemini's playbook summary carries PB-4.11–4.13 (still under 2,000 characters).
- **Reason:** audit C1–C3; Robinson et al. 2024 (hypertrophy improves closer to failure, strength similar across RIR); Halperin et al. 2022 (RIR self-report within about 1 rep). The rated-set method was the audit's proposed direction and fits the existing outcome model without a new set kind; the alternative (TM from the e1RM trend) would rely on the same estimates this story corrects.
- **Alternatives:** keep the light loads and only relabel them (keeps B and D far from failure: little hypertrophy stimulus from the main lifts); jump straight to the full tables (up to +12 points of TM in one cycle); ask for RIR on every set (more taps mid-workout).
- **Consequences:** no Dexie version change; optional fields only (`ActualSet.rir`, `Prescribed.rated`, `CycleRecord.effort`), all in backups, `schemaVersion` 1. Focus numbers drop for muscles fed by main lifts (A counts 1 squat set for quads instead of 3), so the planner may add accessory sets toward Grow more and Maintain floors. Old e1RM points from light "RIR 2" sets leave the Strength chart. Tests: `lib/training/story25.test.ts` (29), `e2e/story25.spec.ts`; `program.test.ts`, `projection.test.ts`, `db/story20.test.ts` updated for the new tables.
- **Budgets:** first-screen JS 175.7 / 177 KB; largest lazy chunk 29.9 / 30 KB (RirAsk is its own chunk). The story's code added 7.0 KB raw to the precache (1431.4 → 1438.4 KB with the `VITE_PUSH_*` settings, over the 1435 KB limit); the owner declined a raise. Code trims (the selected-chip CSS reuses the segmented rule; one `variantShareOf` instead of two copies) saved 0.1 KB: the rest is needed logic. **Fix: lossless PNG recompression** (oxipng, zopfli, safe chunk strip) of `src/assets/character/philip-poses.png` (88,117 → 25,190 B), `public/icon-512.png` (15,961 → 5,608), `icon-192.png` (5,439 → 4,634) and `apple-touch-icon.png` (3,955 → 2,381): every pixel identical, alpha included (checked by decoding old and new to RGBA and comparing bytes). **Precache 1364.4 / 1435 KB with the push settings (70.6 KB headroom), 1357.6 without; limit unchanged.** Note: `scripts/make-icons.mjs` re-renders the icons uncompressed; re-run oxipng after it, and on any new character art.
- **Budget policy (owner, 2026-12-10):** the precache hard limit stays 1435 KB (not lowered). Verified baseline 1364.4 KB with the push settings (integrated on his Mac at `27a0466`: same number). 1400 KB is an attention threshold: past it, look for waste before adding more; it never fails the build. The JS (175.7/177), CSS (15.4/16) and largest lazy chunk (29.9/30) budgets stay separately enforced and are the tight ones. Risk: `scripts/make-icons.mjs` (sharp) and new character art write uncompressed PNGs; recompress losslessly and re-run `npm run size` after either.
- **Date:** 2026-12-10 · **By:** Ryan (owner approved the audit and the story) · **Status:** Implemented, 0.25.1

## D-049 — Story 26: calorie learning loop — one weight trend, measured maintenance, weekly PB-2.4 calibration (0.26.1)
- **Context:** the scientific audit of 2026-12-10, section G2 (ROADMAP: "trend-based measured maintenance, automated PB-2.4 weekly calibration, one smoothed weight trend"). Found at `5bebde0`: four weight readings (`rollingWeight` 7-day average with 2+, `weighIn` with 3+, `weeklyTrend` 4-week least squares, `todayLine` chart average) that could disagree; `goal/window.ts` measured maintenance as intake − (now − `goal.startKg`) × 7,700 ÷ days, so an estimated start weight (later treated as noise) skewed it; PB-2.4's two-week rule was text only. Owner (2026-12-10): wait for Story 25 to be verified (WebKit 160 passed / 7 skipped, pushed and deployed `5bebde0`), then build with Claude's recommendations, keeping the current macro ratio.
- **Decision:**
  1. **One trend** (`lib/weightTrend.ts`: `weightTrend`, `trendKg`, `trendSlope`, `TREND_RULES`): exponentially weighted linear fit, 28 days, half-life 7 days, Huber 0.5 kg (10 rounds). `rollingWeight` and `weeklyTrend` now delegate to it (one implementation, old names kept for callers); `weightProgress` judges the trend, not the latest reading; `goalEta` uses the trend's slope; `todayLine#weightSeries` plots the trend on each weigh-in day. Copy says "weight trend" instead of "7-day average".
  2. **Measured maintenance** (`goal/maintenance.ts#measuredMaintenance`, `PB_CALIBRATE`): intake − slope × 7,700 over ≤ 28 days; trust rules above. `goalWindow` (Update goals, proposal, Gemini window text) uses it; `WindowInput.skip` drops time away (`request.ts` passes cycle breaks). Philip's brief carries a 28-day measured-maintenance line (`coachBrief` loads 28 days of food).
  3. **Weekly calibration** (`goal/calibrate.ts`: `calibrationCheck`, `shiftKcal`, `shiftOverrides`, `calibratedPlan`; `db/calibrateRepo.ts`: `refreshCalibration`, `answerCalibration`): rules in PLAYBOOK PB-2.4 (update). The offer lives in meta `calibrationOffer`, answers in `calibrationState` (device-only, not in backups; a restore can at worst repeat one offer). `GoalWatcher` refreshes it (`components/calibrationHook.ts`: on open, on return to view, when weigh-ins/food/plans change). Home's dialog line shows it after any goal prompt and not during a workout ("See it" → lazy `CalibrateSheet`). Yes appends a plan: same method, inputs + `source: 'calibrate'`, `calibrationKcal` (running total), `calibration` (week, delta, paces, maintenance), the old plan line kept; carb-day plans re-split with `overridesFor`, other weekday overrides shifted the same way. `weighIn.ts` re-applies `calibrationKcal` on a weight refresh so a weigh-in doesn't undo it. Safety constants in `lib/targets.ts` untouched.
  4. **Macro ratio:** owner said "keep current protein/fat/carb ratio". Implemented as protein unchanged (PB-2.4: never protein; protein is set by g/kg, PB-3) and carbs:fat in their current ratio. Scaling protein too would be one line in `shiftKcal`; not done without the owner asking, since it would break PB-2.4.
- **Reason:** energy balance (weight change ≈ intake − expenditure; 7,700 kcal/kg a rough average); a weighted trend is the standard answer to day-to-day water swings (PB-6.1). Thresholds are practice defaults chosen to act only on persistent, well-logged misses.
- **Budgets:** first-screen JS 175.8/177 (46 lazy-screen strings moved from `en.ts` to `lazyEn.ts` to offset the eager trend code), CSS 15.4/16, largest lazy 29.9/30, **precache 1375.9/1435 KB** with the push settings, 1372.3 without (+11.5 KB over the 1364.4 baseline: the calibration engine, repo and sheet about 10 KB, all lazy, no duplicated code; below the 1400 KB attention threshold, no limit change).
- **Validation (cloud):** unit 794/794 (new: `lib/goal/story26.test.ts`, `db/story26.test.ts`, weigh-in offset, emoji check), typecheck, build, size. Chromium e2e full run at 1 worker: 163 passed, 6 failed, none from this story: `food-logging` "works offline" (known), and `food-logging` "correct a previous day", `food-logging` OBS-A0308B, `story17` AC 1–2 and the `buttons` Settings crawl (Feedback list / Archived: the QA panel takes about 840 ms to open, the crawl waits 300 ms) fail the same way on unmodified Story 25 `5bebde0` in this sandbox on 2026-12-11; `home` 440 px passed on re-run. New `e2e/story26.spec.ts` green. WebKit: owner to run on the Mac.
- **Calibration check timing:** runs 2 s after the app opens (and on return to view / data change) so it never competes with the first taps.
- **Date:** 2026-12-11 · **By:** Ryan (owner approved the audit; Story 26 answers 2026-12-10) · **Status:** Implemented, 0.26.1

## D-050 — Story 27: QA batch on 0.26.1 (0.27.1)
- **Context:** eight QA observations (OBS-999EE1, 62FA80, 3E7166, 7E4681, 5A88D2, 03B5D8, 42E6EF, 6CDF91) plus three owner asks on 2026-12-14 (weigh-in renews the targets, an "Enter yourself" page with suggestions, a readable Big 4 box on Home). The QA tool's "Share prompt + screenshots" had again sent the text only.
- **Decision:**
  1. **QA share (root cause confirmed):** the share files were read from the Inbox selection; archiving after Generate empties it, so the button fell back to "Share prompt". `prompt/shareFiles.ts#loadPromptScreenshots` reads them from `prompt.observationIds`; a screenshot that can't be read shows a plain warning.
  2. **Only real load choices (OBS-6CDF91, 03B5D8):** options are compared as he reads them (`fmtIn`): a "drop" that reads as today's weight (45.36 vs 45.4 kg, both "100 lb"), a duplicate, a wrong-direction or a zero load is gone (`checkin27.ts#usefulLoadOptions`). With no lighter load left, "Too heavy" offers "Stay at {w}, aim for {repMin} reps" and "Swap to an easier exercise" (`lightestOptions`; the rep target stays inside the playbook range).
  3. **"Too heavy" asks the reps (OBS-03B5D8):** the flag opens "How many reps did you get?"; the reps go on the set and the existing PB-8.4 math decides (2+ short → re-derive from the set).
  4. **First-time estimate (OBS-62FA80):** the first work set on an exercise marked `estimate` re-sets the sets left from it, heavier or lighter (`TodayChange.calibrate`: the set is read at its likely RIR, not as near failure); no "Short by N reps". A new machine still calibrates itself (PB-8.6).
  5. **Notes answered at once (OBS-42E6EF):** a note naming the weight he used ("each side 5 lb", "2*5lb") offers that weight for this set's log and the sets left (`noteLoad`, `TodayChange.setKg`); any other note gets an immediate line (Gemini's when set up, else "I answer it in your report"). `db-kickback` is a two-dumbbell exercise now (shown "2 × 5 lb"; reverses a Story 7 test).
  6. **Why line (OBS-3E7166):** the line under an exercise follows the exercise's muscle (`whyLine.ts`, 12 muscles, every library exercise covered), not the day's slot.
  7. **"I need more time" (OBS-5A88D2):** next to OK when rest runs out: +30 s on that exercise's sets left today, `SessionExercise.restMore` counted, and the day review proposes +30 s rest (same item as "Out of breath"). The bar stays 15 s (was 8).
  8. **Notifications (OBS-7E4681):** the app never re-checked the push subscription it made once; when iOS drops or replaces it the Worker gets 404/410 and stops, while Settings still said "on". `services/pushHealth.ts#checkPush` runs on every open (`reminders.ts#healAndResync`): renews a dropped subscription, re-makes one signed for an older VAPID key, stores the result in meta `pushHealth`. Settings › Send a test now says whether the push reached the phone (the service worker posts `push-seen`), and offers Reconnect. Not confirmed against the Worker's logs.
  9. **PB-9.1 at 2 days (owner approved 2026-12-14):** "Were you away?" once the gap is 2+ days with a missed training day (`PB_BREAK.askAfterDays` 2, was 5), also as Philip's Home line with "Tell Philip" (the check loads after the first paint).
  10. **Weigh-in renews the targets:** a weigh-in that moves the targets enough (unchanged rules: 50 kcal or 5 g protein, calculated plans only, never one flagged for review) applies them from today with Undo (Undo appends the previous plan again; plans stay append-only).
  11. **Enter yourself page** (`#/meals/type`, lazy `TypeFoodView`): the text box on top with the keyboard up (`lib/keyboard.ts#primeKeyboard` focuses an invisible field inside the tap; the page's box takes over), suggestions from his own logged foods (most used portion) and saved meals while typing (`lib/foodSuggest.ts`), saved meals and by-hand entry below. Local only.
  12. **Big 4 box:** each mini chart is drawn at its real size (ResizeObserver; the SVG's units are pixels; it was 320 units squeezed into ~90 px with `preserveAspectRatio="none"`). Owner chose smooth lines over pixel steps: faint plan line, bold actual line, one round dot for the latest lift, a thin dashed today line. Numbers stay beside the chart so Home still fits one screen.
- **Consequences:** no Dexie version change; optional fields only (`SessionExercise.restMore`); backup `schemaVersion` 1. New meta `pushHealth` (device only).
- **Budgets:** first-screen JS 176.5/177 KB (175.8 before); CSS 15.6/16; largest lazy chunk 28.7/30 KB (WorkoutView: Story 27's check-in code and words load as `views/workout/story27.ts`, the Cycle plan screen and the cardio card are their own chunks); precache 1393.2 KB without the push settings, 1403.6 with them (placeholder key; 1379.1 before): over the 1400 attention threshold, under the 1435 limit, no raise. The growth is the new code (Story 27 chunk 5.7 KB raw, Enter yourself page 4.1, push check 1.7, workout screens about 6).
- **Date:** 2026-12-14 · **By:** Ryan (owner asks and answers) · **Status:** Implemented, 0.27.1

## D-051 — Story 28: modules, notifications check, own menu, simpler app, Talk to Philip (0.28.1)
- **Context:** owner asks on 2026-12-15: rest alerts and reminders never arrive ("Send a test alert" only says "Rest alerts need a connection."); an iPhone alarm/timer option; a mode where he builds each workout himself; feedback that the app looks overwhelming at the gym; the Home strength numbers are unclear and the line goes flat at the end; "Ask Philip" → "Talk to Philip" with weekly, monthly and long-term insights; and the codebase split into modules first (map: "Philip app map" artifact).
- **Decision:**
  1. **Feature modules:** new code lives in `src/features/<name>/`. Top-level files are the module's public entries; anything in a subfolder (`internal/`) is private. `src/features/features.test.ts` fails on any import that reaches into another feature's subfolder, and checks every feature string pack for emoji (D-023). Phase 1 moved notifications into `features/notifications` and renamed story-named files by what they do (`away.ts`, `gyms.ts`, `checkinWords.ts`, `checkinLoads.ts`, `checkinChunk.ts`, `useCheckinChunk.ts`, `SessionParts.tsx`, `PairLine.tsx`). The mixed per-story string packs (`s17`–`s27`) dissolve as their modules move. Proposed order of the next moves is on the map.
  2. **Check notifications** (Settings › Training › Rest timer): walks the chain one link at a time (build has a Worker, Home Screen app, permission, subscription, Worker reachable, Worker version, origin, VAPID key match, test sent, test arrived) and names the first broken link with its fix. The Worker gains `GET /health` (public facts only: version 28, origin match, start of the public VAPID key, whether the private key is set; any origin may read it). A Worker deployed before Story 28 answers 404 there, which the check reports as "redeploy". The owner's failure ("needs a connection" on every test) is a failed PUT /timer; root cause on his phone to be named by the check. Rest/reminder calls wait 6 s (was 3).
  3. **iPhone timer** (owner: optional, off by default): a web app cannot set Clock alarms or timers, so with the switch on each rest opens the owner's "Philip Rest" Shortcut (`shortcuts://run-shortcut?…&input=text&text=<sec>`, Clock's Start Timer). iPhone switches to Shortcuts for a moment. Setup steps and a 10-second test in Settings.
  4. **My own menu** (`TrainingProgram.mode = 'own'`; Settings › Training › Plan): the Workout screen starts an empty session; he adds exercises (recent first, search the library and his custom exercises); Philip fills each from the last log by double progression (PB-4.5, `nextAccessoryKg`): Big 4 5–8 reps, others 8–12. Rest timer, rest alert and iPhone timer as on the plan. Own sessions have `own: true` and `cycle: 0`: they never move the program's week/day, TMs or a cycle outcome; their work sets count for e1RM (key-set rule skipped), history, calendar and training-day carbs. Philip's plan waits where it stopped. No end-of-workout report for own sessions. The switch is disabled while a workout is open.
  5. **Extra features** (Settings › App; owner: all hidden by default): Home strength board, gyms/machines/treadmill conversion, Focus/estimation table/export, waist and shoulder measurements, calorie check-ins. Off only hides UI; data and engine defaults stay (without the gyms extra, "Different machine" is the plain Story 19 flag). Meta `extras`, device only.
  6. **Strength card:** "Est. 1-rep max, {unit}" next to the title and "Plan X · You Y" on each tile. The chart's plan line is drawn continuous (it was weekly steps joined point to point, so the last part-week drew flat); it still holds at the target after the target date and stays flat on a cut.
  7. **Talk to Philip** (was Ask Philip): Weekly check-in (7 days), Monthly review (30 days), Long-term (since the goal started, up to a year). The app computes food logged days, average kcal and protein against target, protein days at 90%, workouts done against training weekdays, Big 4 e1RM change, weight trend per week against the goal pace; Gemini writes it up by the playbook with exactly three things for next week and a replan flag (shows Update goals). Body data stays out of the prompt when sharing is off. No key: the numbers plus "Copy numbers for Claude". Two more starters: "What is stalling?" and "Before the next cycle".
- **Consequences:** no Dexie version change. Optional fields only (`TrainingProgram.mode`, `WorkoutSession.own`); backups stay `schemaVersion` 1 (cycle 0 accepted only with `own`). New meta keys `extras`, `iphoneTimer` (device only). Worker needs a redeploy (`npm run deploy` in `push-worker/`).
- **Budgets:** first-screen JS 176.7/177 KB, CSS 15.6/16, largest lazy chunk 29.1/30, precache 1427.5/1435 with the push settings: no raise. The new screens are lazy chunks (+42 KB raw, 1445.3 before trimming). Trimmed by no longer precaching the pixel font's accented-letters subset (12.5 KB; English copy never uses it, a typed accent loads it on demand) and the 512 px install icon (5.6 KB; read at install, not offline); the service worker still caches both on first use. `scripts/size-budget.mjs` now sums the service worker's own list.
- **Tests:** unit 846 passed; Worker 25 passed; Chromium e2e: every spec passes except `food-logging › works offline after first load`, which fails the same way on 0.27.1 in this environment (pre-existing; to check on the Mac and a real iPhone). WebKit and a real-iPhone pass still to run. Older e2e specs switch the extras on (`helpers.ts#fresh`); `story28.spec.ts` checks the defaults.
- **Date:** 2026-12-15 · **By:** Ryan (owner asks and answers) · **Status:** Implemented, 0.28.1

## D-052 — Story 29: optimizations from the 0.28.1 code review (0.29.1)
- **Context:** code review of 0.28.1 (`10cf9fd`), 17 findings ranked by the owner on 2026-12-15, built as one story on `story-29-optimizations` (T-036).
- **Decision (by rank):**
  1. **No TM freeze from unrated sets:** FinishCheck lists done rated sets (`Prescribed.rated`) with no RIR (rating optional); `RirAsk` shows as soon as reps are in and a second tap no longer clears it; the cycle briefing lists the ended cycle's rated sets for every lift held as `unrated` and recomputes live (`ratedSets.ts`, writes through `updateWorkoutSession`); `TmReason` gains `'unrated'` (`nextTm`), backups accept it, the brief says such a TM was held, not stalled. `tm.unrated` reworded.
  2. **Training before nutrition:** the briefing takes today's weight in place (`logWeight`); "Food targets later" (on by default with no target plan) skips `addTargetPlan` and stores `targetPlanId: null`.
  3. **Crash safety and updates (M3):** `ErrorBoundary` around the routes and the session screen; `lazyRetry` replaces `React.lazy` (one reload per failed chunk, a flag in sessionStorage cleared by the next chunk that loads — clearing it right after the first render, as briefed, could loop when the failing chunk loads after that render; no reload offline). `modules/qa-feedback` keeps its own `lazy` (portable module, may not import Philip code). The service worker waits; the page sends `SKIP_WAITING` at once with no workout open, else shows "New version ready" with Reload.
  4. **Transactional set saves:** `repo.updateWorkoutSession(id, change)` (one `rw` transaction, frozen orders shared with `saveWorkoutSession`); every partial session edit in `SessionView` is a change function matched by slot + exercise + continues; `SetRow` writes on blur, Done or 400 ms idle. `applyCheckin` (accepting a proposal, a full write by design) is unchanged.
  5. **Bar in the plate unit:** field "Empty bar (lb|kg)", default 45 lb / 20 kg, converted and checked as 5–30 kg with a field error; one helper (`defaultUnit`: lb for en-US, else kg) defaults both setup switches; same field in Settings › Training. The e2e specs that type kg lift numbers switch the lift unit first (`liftsInKg`).
  6. **Philip's brain:** one card at the top of Settings (cloud pairing + the key on this phone, status cloud / this phone / off); the photo section says it uses that key; `coachReady()` / `useCoachReady()` replace the per-screen checks; the four no-key messages (report, treadmill, suggestions, goal) end with "Open Philip's brain" (lands on the card; a module flag, not a URL query, since routes are plain hashes).
  7. **Button labels in prompts:** `REPLAN_LABEL` ("Update goals") in `i18n/labels.ts`, shared by the goal pack and both prompts that name a button (Talk to Philip, check-ins). No other prompt names a button.
  8. **setTm from chat:** Talk to Philip may return `setTm` for lifts the brief lists as "not set yet", only from numbers in the lifter's message; the app validates (known lift, blank today, setup's ranges, the number appears in his message, kg or lb) and computes the TM with setup's own function; a card asks Yes/No, Yes adds a `setup` TM row.
  9. **Days and minutes in setup:** a "Your time" card in setup (days a week, lifting and cardio minutes) saved by `setUpTraining` in the same transaction.
  10. **Off-playbook tag (updates D-039's labelling rule):** replies carry `outside: true`; `splitOutside` strips an old prefix; a small "My take, not from the playbook" tag shows under the bubble. Optional `outside` on chat, report and thread messages and goal proposals; backups keep it (`schemaVersion` 1).
  11. **Strength board for new lifters:** setup writes `{strengthBoard: true}` only when this device has no extras row; the default stays off.
  12. **Wake lock:** `useWakeLock` while a workout is open; Settings › Training "Keep screen on during workouts" (`TrainingProgram.keepScreenOn`, absent = on; in backups).
  13. **Training-first tour:** first step "What brought you here?" (Training / Food, kept in meta `tutorialFocus`); Training: hello, the Workout card, what setup asks and Start (on the Workout card: the Start button only exists after setup), Progress, bye; Food: the tour as before.
  14. **Brief in his unit:** loads in the plate unit with the unit on every value; the prompt asks for his unit and his own numbers.
  15. **Set fields follow outside changes** when not focused; `enterKeyHint="next"`, `autoComplete="off"`; typing spec with `pressSequentially` and `fill` (`e2e/story29.spec.ts`).
  16. **Budget headroom:** 324 strings used only by lazy screens moved from `en.ts` to `lazyEn.ts`; the workout calendar is its own chunk. **Precache (owner approved 2026-12-16, option "shell + workout only"):** the service worker precaches the shell, the entry chunk and its imports, and the workout screen (the chunk holding `SessionView`, its imports and lazy chunks), plus fonts (not latin-ext), images and public files. Other chunks (Settings, Progress, Talk to Philip, Targets, sheets, Enter yourself) are cached by the fetch handler the first time they open online; offline before that, the error boundary says the screen is not saved on this phone yet. `npm run size` counts that list; limit unchanged (D-030).
  17. **Indexed reads:** the brief reads the current and two previous cycles (`[cycle+week+day]`) plus 84 days (`date`, for own-menu sessions); the gym-day context reads the last week; Your time counts open workouts by `status`. Full reads stay where history is the point: backup, calendar and strength views, insights (need the latest e1RM before the period), goal planning, playbook sweep, breaks and deload (on-demand, planners take full lists).
- **Consequences:** no Dexie version change, no new dependency, no file deleted, `lib/targets.ts` untouched, backup `schemaVersion` 1 (optional fields only: `keepScreenOn`, `outside`, `reportOutside`, TM reason `unrated`). New meta `tutorialFocus` (device only).
- **Budgets (with the push settings):** first-screen JS 176.7 → 173.8 / 177 KB; CSS 15.6 → 15.7 / 16; largest lazy chunk 29.1 → 26.1 / 30; precache 1427.4 → 1041.0 / 1435 (all code, as precached before: 1452.9, +25.5 KB for this story's code).
- **Tests (cloud clone):** unit 879 passed (93 files; new `db/story29.test.ts`, `lib/coach/story29.test.ts`, `lib/lazyRetry.test.ts`, `lib/wakeLock.test.ts`, additions to `story25`, `tutorial`, `playbook`, `insights`, `story9` tests); typecheck clean; Chromium e2e: 180 passed, 2 failed, both failing the same way on unmodified `10cf9fd` in this sandbox (`food-logging` "works offline after first load", `story17` "AC 1–2"). WebKit could not run here; owner to run `--project=webkit-iphone` on the Mac.
- **Date:** 2026-12-16 · **By:** Ryan (owner scope 2026-12-15; precache option 2026-12-16) · **Status:** Implemented, 0.29.1

## D-052 addendum — 0.29.2 (2026-12-17): no second reload when the page is leaving
WebKit e2e found that a reload or navigation cancels in-flight lazy chunks, and `lazyRetry` read the cancellation as a deploy and reloaded again (two loads of `/`, "Frame load interrupted"; ~30 flaky specs in a full run). `lazyRetry` now marks the page as leaving on `beforeunload`/`pagehide` (cleared on `pageshow`); a chunk that fails then neither reloads nor errors, so the one reload stays for a real deploy. Also: `e2e/story17.spec.ts` setUp unticks "Food targets later" (item 2 default), which its AC 1–2 needs.

## D-053 — Story 30: lighter docs, smaller files, honest strength estimates (0.30.1)
Owner, 2026-12-16 to 12-19.
1. **Token diet:** every session reads only the short `CLAUDE.md`; the rest is read on demand (table in CLAUDE.md). `DECISIONS_INDEX.md` lists every decision in one line; finished tasks and the long roadmap moved to `docs/archive/2026-12-16/`; big docs carry a "Reading this file" line. End-of-story doc updates stay short (one ROADMAP row, one index line).
2. **Smaller files, no behaviour change:** `views/workout/SessionView.tsx` (68 KB) → shell + `views/workout/session/` (StartScreen, LiveSession, Finish, shared); `lib/training/trainingBackup.ts` (39 KB) → re-export of `lib/training/backup/` (io, check, program, sessions, parse). Every moved declaration byte-identical; bundle sizes unchanged (chunks within 0.1 KB). The QA prompt reads only the ARCHITECTURE sections it needs.
3. **Honest e1RM (PB-8.1, Story 30 row):** the RDL line dipped after full sessions because (a) the deload's last set, logged "5+", counted as a real test (62.5 × 5 → 83 kg), and (b) a logged RIR on set 4 of 4 was read as a fresh set (~8 % low). Now a logged RIR gets +1 per earlier straight set (cap 3; cutoff on the raw reps + RIR), a logged 5+ counts only when it raises the line, and a deload never lowers it. Training max, loads and the Home tile were never affected. The Strength caption says "Latest week's estimate". `practice`.

## D-054 — Story 31: record chart, several photos, QA order, unit switch, Talk to Philip fixes (0.31.1)
Owner, 2026-12-19 to 12-20. Prompt: Project doc `claude/story-31-prompt.md`.
1. **Record chart (PB-8.7, new):** the Strength charts plot a record line, not weekly estimates. It starts at the entered PR and only climbs while he trains: each trained week + the research rate for his training age (Latella et al. 2024: ~10 % in year one, ~1.1 %/yr after) × the share of planned work sets done; energy balance doesn't change it (Murphy & Koehler 2022; resistance-trained surplus trial 2023). A hard set (logged RIR ≤ 2 or a + set) above the line lifts it; a jump over 5 % (test–retest noise, JSCR 2022) waits for a second session within 21 days. It drops only with a named reason: two sessions in a row whose measured sets (logged RIR or short reps) are > 5 % below, > 21 days without the lift then −2 %/week (McMaster et al. 2013), or a lower logged PR. Red = setup PR, green = a PR he logged (new Progress › Strength › Log a PR, stored as `program.loggedPrs`, optional in backups), grey = Philip's estimate. A logged PR never changes the TM unless he says yes to "Use it for my training max?" (a re-test row). Constants: `PB_STRENGTH` in `rules.ts`. Why: light sets ("Leave 5+") can't show a max, so the old weekly estimates sat under the PR and dipped (owner: a PR can't go down without a reason). `research` per constant.
2. **Fixes found in the code:** squat/bench lost their dots because a "5+" only counted above the last point and a logged RIR hid the other sets (Story 30), so a Block A week had none; RDL/OHP lows came from a "0" tapped on a "Leave 5+" set (invisible chip state, OBS-7402B7) and a fatigue match that needed the exact kg (lb rounding 72.2 / 72.7). Now: the chip shows its selected state and "Logged: …", a logged RIR ≥ 4 harder than ordered is flagged as a slip and is no evidence, and straight sets match within 2.5 % (`PB_LOADS.sameLoadShare`).
3. **When did you start lifting?** (replaces the three year bands): years ago or a date (a date asks "That would be X years ago. Is that correct?"). Stored as `profile.trainingStart` plus the derived `trainingYears`; old answers keep working (band value + time since setup for the chart). Every PB-2.3 reader goes through `profileYears`; `lib/targets.ts` constants untouched.
4. **Several photos for one meal** (up to `PHOTO_MAX` 6): a swipeable carousel with a description under each photo; Add details sends all photos and descriptions in one Gemini request as one meal (`analyzeFoodPhotos`), then the usual Review. One photo keeps the old flow.
5. **QA Inbox:** the archive question comes only after the share sheet succeeds (not at Generate); cancel or leaving archives nothing; "Archive these (N)" stays on the prompt screen.
6. **kg/lb switch in a workout:** the top-left switch is the workout's unit, read live (it was copied once when the session opened). Choosing a gym sets the switch to the gym's unit; flipping it at a gym saves that unit to the gym (assumption, owner can change). Start screen follows it too.
7. **Talk to Philip:** the brief has "Today so far" (kcal and macros vs today's target, what's left) and says when the goal deadline has passed (OBS-466B8D); the button is always named "Update goals" (old replies said "Re-plan with Philip"); replies are kept whole up to 1,200 characters and cut only at a sentence end (OBS-DF7381, was a hard 800-character slice).
8. **Progress › Body** starts collapsed like the other groups.

### D-054 addendum — Story 31.2 (0.31.2)
Owner, 2026-12-20, after reading his backup.
1. **Record line follows earned training-max steps (PB-8.7):** a TM "cycle" step that went up (PB-4.13 hit) lifts the line to the 1RM it implies (TM ÷ 0.9) and counts as training for the time-away rule. The research weekly rate stays between steps. Chart zoomed to his own range (headroom 12 % of the range, at least 1 kg; was at least 5 % of the value).
2. **Strength date from the record lines:** each lift's date = when its record reaches the cycle target at the planned pace; the combined date is the latest. Shown at the top of Progress › Strength and on each chart; the separate Strength goal card left the Strength group (Goals keeps a compact version on the same numbers); the calendar marker uses the same date. "Not enough sessions" is gone: every lift has a record from its PR.
3. **Cycle 1 stored with 0 training maxes** (it started before setup's calibration): `useCycles` reads missing TMs from tmHistory (`withCycleTms`). Fixes "–" in Training max by cycle and the cycle-1 sessions missing from the strength date.
4. **Unrated fallback (PB-4.13):** without 2 logged reps-left answers, 2 deciding sets done at full target reps count as a hit (short reps are a miss as before). The rated set says "This answer helps decide your next training max" until answered.
5. **Protein on a bulk: 2.0 g/kg** (top of the 1.6–2.0 range; Morton et al. 2018 plateau ~1.6). Settings › Targets has an (i) explaining protein, fat, carbs and gym/rest days. Applies from the next plan refresh (weigh-in or Update goals).
6. **Gemini on blocked networks:** a photo request that can't reach Google (Hong Kong eSIM: Gemini isn't offered there; Safari reports "Load failed") is retried once through the Worker's new token-checked `POST /food` relay, which calls Google with the Worker's key; `[placement] mode = "smart"` lets Cloudflare run it near Google. The error text names the likely cause. **Needs a Worker deploy.**
7. **Impossible goal paces are blocked:** a typed goal faster than 2 × the band's fastest rate (`PB_RATE_BLOCK`) is an error, not a warning (a far too fast bulk had pushed calories far too high).
8. **Deload in blue:** deload days on the calendar use the workout blue; a deload session's header says "Deload".
9. **Lats volume:** not changed in code. His stored Focus predates the Story 24 lats/mid-back split (`replan: true`); re-confirming Focus gives lats about 14 sets a week in Block B on 4 days (planner checked on his data).

## D-055 — Story 32: past training import, time fit, Low battery, "Didn't feel it here", pain line (0.32.1)
Owner, 2026-12-21: import the whole training sheet he kept since 2024 ("All"), decide the PR question from his recent performance, and add everything that helps him get to the gym (tired, no time, wrong muscle, shoulder soreness, yawning on squats) in the same story.
1. **Import past training (Settings › Backup):** a CSV (`type,date,name,exerciseId,lift,kg,reps,perHand,assist`; `set` and `pr` rows) converted from his Google Sheet outside the app. Preview (workouts, sets, dates, tested 1RMs, names kept as they are), Yes / Cancel; Remove takes it out. Stored in `meta` `historyImport` (`ImportedHistory`), **history only**: it never feeds cycles, the training max, adherence, the calendar, the record line or his next orders. Backed up as optional `training.history` (schemaVersion stays 1).
2. **PRs (owner: "you decide based on recent performance"):** his app numbers in Nov–Dec 2026 are about 88–92 % of the sheet's tested bests, so the record line keeps starting at the Nov 7 setup PRs. Tested 1RMs show as a faint "All-time best" line per lift while the record is below it, plus Progress › Strength › Past training (best estimate per year, tested 1RMs). Training start stays as entered (he lifted 5+ years; the sheet is what he kept).
3. **PB-5.8 time fit:** "How long do you have?" on the start screen (Full plan / 30 / 45 / 60 / 90 below the full length / Low battery). His pace = median of (last ticked set − start) ÷ Philip's estimate over his last 10 done sessions (3+ needed; 0.8–2.0). His data: about 1.46. Trim order: main lift never; Maintain, then Grow, then Grow more accessories, each cut to 2 sets before being dropped. Low battery = 35 min, main lift + his top Focus accessory; it is a normal done session (`WorkoutSession.fit`). Minimum dose: Bickel 2011, Spiering 2021, Iversen 2021.
4. **"Didn't feel it here"** on accessory cards (`SessionExercise.feltOff`): the fix for the slot's muscle (upper chest: 30° bench, shoulder blades, lower to the top of the chest, elbows about 45°, lighter; low-to-high cable fly first or a machine incline), Show swaps, Undo; the next start screen repeats the fix under that exercise.
5. **Pain (PB-7.4, `PB_PAIN`):** pain logged on the same exercise in 2 of its last 3 sessions → a plain line on the start screen: swap it (accessories) or keep the load easy (main lifts), stop at sharp or joint pain, see a physiotherapist.
6. **Cues:** squat breathing between reps (yawning), incline press setup, OHP pain stop.
7. Fix: restore kept `restMore` (Story 27) only from Story 32 on (it was dropped before).
8. Not changed: Philip's time model constants, Focus planning (still on Philip's minutes), Home's minutes line.

## D-056 — Story 33: QA batch on 0.32.1 (0.33.1)
Owner, 2026-12-21/22, from 7 captured observations plus two asks in chat. Two observations were already fixed on 0.32.1 (OBS-D24D12 the meal-log Gemini fallback, OBS-055EF6 the deload tag) and were archived, not rebuilt.
1. **Reps left asked as a ladder (OBS-31490F, PB-4.12 update).** "It's very hard to imagine how many clean sets I can do more... is there a tip?" There is no tip that works, so the six chips are gone: one yes/no at a time ("Could you have done one more clean rep?", "And 2 more?") reaches the same stored 0–5. Nothing downstream changed. `RirAsk` is one lazy component; "Change it" re-asks.
2. **Calibration set (new PB-4.14).** A ladder still only records a guess, so every 4 weeks one main lift's last set is taken to the real end and the gap against the order's implied failure point is reported in the summary. Marked `SessionExercise.rirTest` at finish; the set counts toward progression like any other logged set (a very high-rep test can overestimate his max).
3. **Treadmill measured, not guessed (OBS-AEAF05).** "This function is wrong... Philip is supposed to switch the numbers to actual speed in mph and slope by %." The AI read was passing his console numbers straight back ("your machine already shows incline in %, so I kept it"). Now the cardio card can take the machine's own distance over the minutes walked, which is the one number a treadmill can prove, and stores a `speedRatio` on that machine (`Treadmill.calibration`). Every later projection uses it and the line says "measured on this machine"; a re-read of the same machine keeps it. Incline is unchanged: he has no way to measure grade, so it stays the dial model.
4. **Carrying a logged weight (OBS-098875).** A set logged off the order with sets still open asks "Same weight for the rest?" (owner chose asking over silent carry-forward). Yes fills only the untouched later work sets, today only; No is remembered for that weight. The "Different machine" exclusion from progression is untouched.
5. **Correction vs double progression (OBS-31567E).** Owner first asked that a correction never move weight and reps together. Reading the code showed the premise was wrong: the card put `lastWeekLine` (**what he did**) next to `thisWeekLine` (**what Philip orders**) under identical labels, so any week he came in under the rep range read as "Philip raised everything". The engine was left alone; the lines now say "Last week you did:" / "This week I order:" and, when his result differed from its order, the order is shown beside it. If his ordered reps really do step up with a correction, the engine rule is still open.
6. **QA inbox editor (OBS-57F592).** "Currently only can edit title" was also wrong: every structured field already saved and reached the prompt. The one thing that can't change is `originalText`, by design. The correction box moved under the words it corrects and the prompt heading now reads "Correction or extra detail the user added later". Making the original words editable would reverse a module invariant, so it waits for the owner.
7. **Settings regrouped (owner ask).** Philip's brain (with the cloud pairing and the key) moved into Philip & AI; Daily nutrition targets into a new collapsible "Meal log"; "Training" renamed "Workout" everywhere it is named. Nothing is open on landing now. `focusSettingsCard('brain')` opens its group so "Open Philip's brain" still lands on the card.
8. **Line through the boxes (owner ask).** Not a stray decoration: `.input-date`'s iOS normalisation (`min-width: 0`, `appearance: none`) was missing on the newer date and time inputs, so the native control kept its intrinsic width, overflowed the panel and the panel's own border cut through it. The rule is now keyed off `[type='date']` / `[type='time']` so it can't be missed again.
9. **Budgets.** The workout chunk went 1.6 KB over its 30 KB limit, so the new strings and panels were split into their own chunks (`s33rir`/`s33cardio`/`s33session`, `views/workout/Story33.tsx`, `lib/training/rirGap.ts`) rather than raising the budget. It now sits at exactly 30.0/30 — no headroom; the next workout change has to trim first or ask for a raise.

## D-057 — Story 34: Sharper Philip, portraits drawn to size, same budget (0.34.1)
Owner, 2026-12-22. The T-018 art was a high-res illustration squashed to 72x128/64x64, so the face was both small and smudged; D-024's 11-pose atlas is retired.
1. **Portraits drawn at their final framing.** The owner generated 8 head-and-shoulders portraits in the pixel style and the app no longer crops anything: `framing`, the per-pose `bust` boxes and the full-body cells are gone. `assets/character/philip-portraits.png` is 1024x112, 8 cells of 128x112, 39 colours, hard alpha (no semi-transparent pixels), **24.4 KB — 210 B smaller than the 11-cell sheet it replaces**, so the precache is unchanged. 57 colours cost 3.8 KB more for no visible difference at this size; 32 flattened the skin shading.
2. **Density 2.** `ATLAS.density` divides the cell: `scale` 1 is the 64x56 dialog box every screen already used, so no layout moved, with 2 art pixels per CSS pixel (about 1.5x the old face detail in the same space). The tour uses `scale` 2 (128x112, narrower than the old 140x252 body).
3. **Poses.** 8 kept: wave, cross-smug, point-up, flex, cross-unimpressed, phone, point-down-smirk, fist-pump. `COACH_POSE` is unchanged. The three tour-only poses map onto neighbours: hair-flick -> cross-smug, point-down-warm -> point-down-smirk, point-down-cheer -> flex.
4. **Tour.** `TutorialOverlay` shows the portrait instead of the standing figure; `.pm-tour-portrait` gained `align-self: end` and a small negative bottom margin, since it is no longer tall enough to set the row's height.
5. **Not changed.** `DialogBar`, every call site's box, the talking bob (one CSS pixel at `scale` 1), `COACH_POSE` and the tour's steps, text and timing.
6. **Closes T-018** (Philip art v2/v3 native high-res sprites), on hold since Story 6.
7. **Validation.** Unit 945/945, typecheck, build, size. Budgets: first-screen JS 174.6/177, CSS 15.8/16, largest lazy chunk **26.3/30**, precache **1099/1435**.
8. **Budget trim (owner asked 2026-12-23).** The two stories together had pushed the workout chunk to exactly 30.0/30 with no headroom. `Finish.tsx` (the finish check and the summary, about 16.5 KB of source) is only reached at the end of a session, so `SessionView` and `LiveSession` now load it lazily and it is its own chunk: **30.0 → 26.3 KB**, precache 1117.8 → 1099 KB. It stays available offline because the precache splitter already follows the session chunk's dynamic imports. The dead `export { finishRows }` re-export in `SessionView` (kept in Story 30 for importers that no longer exist) is gone — it was what held the static link.

### Story 34.1 — the 12 Chromium failures, fixed in the same commit
The first run of Story 34 showed 177 passed, 12 failed. A stashed tree at 0.33.1 failed the same 12 with identical numbers (Home 157/157/136 px), at 1 worker and at 5, so none of them came from the art. They had been accepted as "known failing" since Story 26 without a named cause. All 12 are now fixed, 8 causes in total. The work was done against a throwaway copy of the repo in Claude's own workspace (`npm ci`, its own Chromium) so each cause could be found and verified without a run on the Mac for every attempt; CPU throttling reproduced some of the slower-machine races.

**Four app defects (all user-visible, none test-only):**
1. **The service worker never served anything it precached (`sw-template.js`).** The preview server answers with `Vary: Origin`, and a module import from the page carries a different `Origin` header than the request stored at install, so `caches.match(req)` matched nothing and every chunk fell through to the network. `{ ignoreVary: true }` on both matches. Until now the precache was decorative and the app could not start offline.
2. **A cold offline start blanked the app (`App.tsx`, `ErrorBoundary.tsx`).** `GoalWatcher`'s chunk failed to load and the error passed the tab-level boundary up to the React root. The watchers are background-only, so they now sit in an `ErrorBoundary where="background"` that renders null on an error.
3. **Two settings were lost to a reload (`App.tsx`, `BackupReminder.tsx`).** Tour Skip and the backup snooze hid their dialog on React state and let the Dexie write run unawaited. Both now persist first and hide second — skipping the tour and closing the app immediately used to bring the tour back.
4. **Two forms were editable before their record arrived (`EntrySheet.tsx`, `photo/ReviewSheet.tsx`).** Edit food rendered empty fields over a live query that had not answered, so anything typed in that window was overwritten; the "my usual breakfast" tick rendered unchecked for the same reason, so a tap in that window was read against the wrong state and inverted on save. Both now wait for the record.
5. **Precache (owner approved 2026-12-22):** "Enter yourself" (`TypeFoodView`) and the two watchers join the list. Story 27 moved Enter yourself to its own page, which had quietly put the core food flow outside the precache.

**Four test defects (the specs, not the app):**
6. `home.spec` measured `scrollHeight` the instant the tab changed; Home's cards come from live queries. It now waits for the Meal log card to read the target before measuring.
7. The `buttons.spec` dead-button crawl allowed a flat 300 ms for a view to render; the QA inbox lists read Dexie first. It now polls up to 1.5 s and stops as soon as the screen changes — same definition of dead.
8. `story17.spec` read `targetPlans` the moment `setUp` returned and got zero rows (the failure read as "cannot read inputsSnapshot of undefined", which sent earlier readers after the wrong thing). It now polls for the row.
9. `qa-feedback.spec`'s `capture()` waited for `/Saved “/`, which stays on screen from the previous capture, so the wait passed instantly against a stale notice and the next capture clicked Save while the button still read "Saving…". It now waits for the notice naming its own text.

**One more, found by the first green run (2026-12-23):** `perf.spec` "cold start paints within budget" reported `fcpMs: -1`. Not a slow paint — the entry was missing. `toBeVisible()` only means the element has a box; the `first-contentful-paint` entry can reach the performance timeline a moment later, and the test read it once. It now waits for the entry (PerformanceObserver, `buffered: true`, 5 s cap) and still fails if it never arrives. Chromium 189/189 after this.

**Validation of the whole commit (2026-12-23).** Unit 945/945, typecheck, build, size. Chromium (1 worker) 189/189. WebKit on the Mac (5 workers) 181 passed, 7 skipped, 1 failed — `story29` crash safety, which passes on its own at 1 worker; the reload plus a fresh chunk fetch loses the 5 s wait under five parallel workers. Known and not a regression (ROADMAP records the same shape for other long specs). The 7 skips are the Chromium-only perf tests and the service-worker ones, which `webkit-iphone` blocks by config.

**Rule from this (applies to every later story):** a story that leaves a failing spec records the failure *and its named cause* in its decision entry, or fixes it. "Known failing" with no cause is how these drifted for eight stories.


## D-058 — Story 35: Body fat by method, the full tape, Philip breaks the frame

**Owner, 2026-12-23.** Two asks in one story: he could log only body weight, and Philip's portrait sat below his own line.

### Body fat and the tape
`WeightEntry` gains five optional fields — `bodyFatPct`, `bodyFatSource` (`scale` | `calipers` | `dexa` | `guess`), `chestCm`, `upperArmCm`, `thighCm` — joining Story 24's `waistCm` and `shoulderCm`. All optional, so Dexie stays at v6 with no migration and backup `schemaVersion` stays 1 (`lib/backup.ts` validates each field only when present; older files import unchanged and older builds ignore the new ones). Ranges: body fat reuses `BODY_FAT_RANGE` (3–60); shoulders, chest and waist reuse `MEASURE_CM` (30–250); `ARM_CM` 15–80 and `THIGH_CM` 30–120 are new. `TAPE_FIELDS` in `db/types.ts` is the single list the form, the panel and the validator all iterate, so a sixth site is one row.

**The profile's body fat is an average, not the last reading** (`lib/bodyFat.ts`). `currentBodyFat` takes the newest reading's source and means the newest up to three readings *from that source*. Every method is noisy day to day, and a scale, a caliper pinch and a DEXA scan do not measure the same thing, so blending them would move the owner's targets for no physical reason. Switching method therefore starts a fresh average and the first reading of a new method takes effect at once. `repo.logWeight` writes that average into `profile.bodyFatPct` (plus `bodyFatDate`) inside the same transaction that already syncs `profile.weightKg`, and only when the logged date is the newest — so `targets.ts` (Katch–McArdle), `weighIn.ts`, `replan.ts` and `cycleGoal.ts` pick it up with no change of their own. The manual field in Settings › Targets still writes the profile directly and still wins until the next reading replaces it, exactly as a manual weight behaves.

Body fat is visible in the weigh-in form by default; the five tape sites stay behind `extras.measurements` (D-051). The source picker defaults to the last method used, read off the newest entry that carries one, so nothing extra is stored to remember it. Progress › Body gains a Body fat panel: what the targets are using, the latest reading with its method, the change since the first, and the readings list. Numbers only — Philip does not comment on the body (D-020).

### Philip stands in his own box
The portrait was still laid out for the pre-v3 full-body sprite: `align-self: end` with a negative bottom margin. With the art v3 head-and-shoulders portraits (D-057) that put his face 16 px below the line on a one-row box and 52 px below it on a box with an action button. He is now drawn at **2x (128×112)**, out of flow, shoulders on the bottom frame, so his head breaks above the top edge — the owner's "pops out rather than floating". The name plate moves right because at 2x he covers the left corner.

That only holds while the box stays shorter than he is, which drove the rest:
- **The box is capped at two rows** (`lib/dialogPages.ts`, `DIALOG_ROWS`). Three rows makes the box 120 px, taller than the 112 px portrait, and the pop-out disappears — measured, not guessed. The owner chose two rows over three for that reason.
- **A longer line is paged, and every cut lands between sentences.** `paginate` packs whole sentences into pages; a sentence too long for the cap on its own keeps its own page and the box grows for it, so Philip sits inside the frame there. The first build split such a sentence between words and produced pages reading "weigh-in." and "189 g." on their own — breaking a clause to protect a visual effect is the wrong trade, so the word-splitting fallback is gone. The pages joined by single spaces give the text back, so paging can never drop what Philip said. Measuring is injected (`fits`), which keeps the module pure and lets `useDialogPages` re-page on width and Dynamic Type changes without the measurement feeding back into its own observer.
- **The whole box is "tap to continue"** while a page follows, with the caret back in the bottom-right. D-022 removed that caret because on a static line it read as "tap to continue"; here it means exactly that, so it returns. It blinks 8 times and then rests: an endless blink is idle CPU on Home and `perf.spec` budgets infinite animations at zero (found by the first e2e run, below). The paged paragraph is the accessible text as well, and the caret is a real button in the accessibility tree, so a screen reader advances the box the same way everyone else does.
- **The action button hangs on the bottom frame**, out of flow. In flow it added 32 px and pushed the box past the portrait. It renders on **every** page at `z-index: 2`, above the full-box tap layer at `z-index: 1`: tapping the button fires the action, tapping anywhere else advances. The first draft showed it only on the last page, which hid "Tell Philip" and "See it" behind a page the owner had not reached — two specs caught it (below). Its face is painted 28 px tall inside a 44 px box (the two `.btn` layers are inset vertically), so it looks smaller as the owner asked while the touch target stays at `--touch` (D-022).
- Toasts opt out (`unpaged`): they dismiss themselves, so a half-read toast would lose text. A bar given markup rather than a string is left whole, since paging needs plain text.

**Known limit:** a *single* box can only ever be two rows — screens that pass markup instead of a string (none today in a portrait bar) would not page. And Philip pops above the frame, so a bar with an action needs about 12 px of clearance beneath it and the portrait overlaps roughly 38 px above; both were checked on the screens that use one.

### First e2e run (owner's Mac, 2026-12-23): 8 Chromium / 6 WebKit failures, all fixed
Playwright's browsers cannot be installed in the cloud sandbox, so the first full run was the owner's. Recorded here with causes, per the rule set at the end of D-057. Three were app defects in this story, three were specs this story made stale, and none were pre-existing.

**App defects (fixed):**
1. **`perf.spec` "Home is quiet when idle"** — `pm-caret@pm-dialog-caret`. Home's line now pages, so the caret ran forever and broke the zero-infinite-animations budget. The blink is finite (8) in the base rule, which also calms the tour's caret.
2. **`story11` "Tell Philip" and `story26` "See it" (3 specs)** — the action only rendered on the last page, so an action the owner needs was unreachable until he tapped through. It now renders on every page above the tap layer (see above). This was a real usability bug, not a test artefact.
3. **`story21` (WebKit) strict-mode violation on "Rest day. Next up…"** — the `.visually-hidden` copy of the full line meant every `getByText` on Philip's line matched twice. Dropping the duplicate fixed it and simplified the accessible story rather than complicating it.

**Specs this story made stale (updated):**
4. **`story18`** — `getByRole('heading', { name: 'Body' })` is not exact, so the new "Body fat" panel heading made it ambiguous. The spec now asks for `exact: true`, which is what it meant.
5. **`story28`** — the extras switch was renamed from "Waist and shoulder measurements" to "Tape measurements" (it now covers five sites). Spec updated.
6. **`story35` (own spec)** — it typed into "Weight (kg)", but a US-English locale starts the body-weight switch on **lb** (a known issue listed in `CLAUDE.md`). The spec now matches `/^Weight \(/`. The second run then showed the deeper half of the same mistake: 77.7 was a *kilogram* value typed into a pound field, and `WEIGHT_LOG_RANGE` is 35–300 kg, i.e. 78–660 lb, so the form refused it ("Must be at least 78") and nothing was ever logged. The spec now uses 170, which is valid in both units.

### Second e2e run (2026-12-24): what paging really costs
Removing the `.visually-hidden` copy of the full line revealed what the first run had masked: that hidden copy was satisfying every assertion on Philip's full text, so the truncation caused by paging was invisible to the suite. With it gone, six specs assert on text that now sits on page 2.

Measured against the real strings and the real CSS, at the Home bar (text column ~229 px) and inside a panel such as "Philip's take" (~181 px, because the panel's own padding eats into it):

| line | Home | in a panel |
|---|---|---|
| `weighIn.fits` | 2 pages | 2 pages |
| `weighIn.noPlan` | 1 page | 1 page |
| `weighIn.auto` | 2 pages | 2 pages |
| `home.line.calib` | 1 page | 2 pages |
| `cal.line.restDay` | 2 pages | 3 pages |
| `session.startLine` | 2 pages | 2 pages |

Dropping the word-split fixed four of the six failures on its own, because the first sentence of each line is now a whole page and the assertions read it. The rest are genuinely multi-sentence lines whose second sentence needs a tap — `weighIn.auto` ("Updated from today: …"), `session.startLine` ("Give me 60 minutes…"), the Update goals line and the weekly calorie sheet. **That is the designed behaviour, not a defect.** The owner was shown the table above and chose to accept it (2026-12-24): Philip's longer lines cost a tap, and the handheld feel stays consistent everywhere. The width is the real driver: Philip at 2x takes 128 of 393 px, and inside a panel the column is about 181 px, roughly 16 characters a row.

**`readPhilip(scope)` in `e2e/helpers.ts`** is how a spec now asserts on what Philip said rather than on what fits one page: it taps through every page of the first dialog bar in `scope` and returns the whole line. `obs-nov13`, `story12`, `story15` and `story26` use it. The box resets to page 1 whenever its text changes, so one call per message; there is no way back from the last page, which is the app's behaviour and not a limitation of the helper. Any future spec asserting on a line of Philip's with more than one sentence should use it instead of `toContainText`.

**Third run (2026-12-24), 5 Chromium / 3 WebKit, all fixed.** Three causes, none in the app:
- **Reading a box that still held the previous message.** `readPhilip` read page 1 the instant after the click, got the old text, and its first tap then landed on the *new* message's page 2 — `obs-nov13` returned "Change nothing, keep stacking days." and `story15` returned the intro line glued to page 2 of the plan. The helper now takes `startsWith`, the new message's first page, and waits for it before tapping. Callers that replace a message on screen pass it.
- **`story21`'s rest-day line pages on Home too.** The Home bar is narrower than the measurement assumed, so page 1 is just "Rest day." It now reads through the helper like the others.
- **Two mistakes in this story's own spec.** `fmtNum` is `maximumFractionDigits`, so the panel reads "15 %", not "15.0 %" — the expectation was wrong, not the app. And the second weigh-in never landed: the form clears its fields after the save resolves, so filling the next reading before that wiped it, and Chromium lost the race while WebKit won it. The spec now waits for the field to clear between logs.

**Fourth run (2026-12-24): green.** Chromium no failures; WebKit 187 passed, 7 skipped (the Chromium-only perf and service-worker specs that `webkit-iphone` blocks by config), 0 failed. No spec is left failing, so nothing is carried as "known failing" out of this story — the rule set at the end of D-057 holds.

**Worth carrying forward.** Four runs were needed, and every defect after the first came from paging changing what is on screen rather than from the body-fat work. Two lessons for the next story that touches `DialogBar`: an assertion on Philip's copy is an assertion on *a page*, so use `readPhilip`; and a hidden duplicate of visible text (the `.visually-hidden` copy in the first build) hides real breakage from the suite — the specs passed for two runs on text no user could see.

**Budget (measured, no raise):** initial JS 174.6 → 175.6 / 177 KB, initial CSS 15.8 → **15.9 / 16 KB**, largest lazy chunk 26.3 / 30, precache 1099 → 1102.3 / 1435. The CSS number is exact: 16,218 of 16,384 bytes, **166 bytes of headroom**. It reached the limit twice during this story and was pulled back both times by trimming (`flex`/`align-self` on `.pm-dialog-caret`, now dead; the `--pm-face-inset` custom property, used twice and cheaper inlined; `z-index`/`margin` made redundant by the base `.pm-dialog-action` rule). **The next CSS addition has to trim first or raise `initialCssGzKb`, which needs the owner's approval** (Story 25 budget policy).


## D-059 — Story 36: QA batch on 0.35.1 (0.36.1)

Five observations from the 2026-12-23/24 batch, all five root causes confirmed in the code and four of them confirmed again by his screenshots. The import of his 2024–2026 body data (OBS-1F810A) and the goal-body countdown, photo goal body and silhouette (OBS-8C73DF) are **not** in this version; they are the next pass.

**OBS-10BEA6 — the choice that was never recorded.** He picked "Keep this goal" on the "Off the plan" sheet (body fat above the goal's ceiling) and found nothing to press, so Home went on saying the same thing. The cause is not the sheet but what clears the line: `useGoalState().pending` only drops an event once a `planChanges` row for that cycle and reason reaches `applied` or `dismissed` (`isResolved`). "Keep this goal" was only a `mode` feeding the plan request — a real decision with nothing written down. `keepPlan` writes that row. Worth carrying forward: **a choice the owner makes in a sheet has to leave a record, or the thing that nagged him will nag him again.**

**OBS-909AD2 — the diagnosis the code suggested was wrong.** Reading `startIphoneTimer` first suggested an installed PWA dropping a custom-scheme navigation, which would have meant rewriting the call as an anchor click. His screenshot showed Shortcuts open, with its own alert: "Could not find the shortcut Philip Rest." The scheme works; the shortcut was not on the phone under that name, and his Shortcuts app is in Chinese. So the fix is the name, not the navigation. Worth carrying forward: **a screenshot of the failure beat a careful reading of the code.**

**OBS-E5DD54 — Story 35's overhang met a card.** The action hanging below the dialog's bottom frame (D-058) is right on Home, where the box stands alone. Inside `.today-card` the box is flush with the card's bottom edge and the next card paints a solid background with no stacking context between them, so "WHAT DO I EAT?" was sliced in half. Fixed with a stacking context and a shorter hang rather than more height, because Home and Meal log must fit 393×793.

**OBS-FFB4E1 — "doesn't look intuitive" meant "I don't know how to use it".** Two empty boxes labelled "Years ago" and "Or a date" with a greyed Save said nothing about what to do. He asked for two buttons: enter by date, or enter the number of years, then the matching field. Tenths are accepted on years. The current value also showed "Since 12/24" because `fmtDate(..., 'short')` has no year — it reads as the 24th of this month. It now carries the year and the years-ago figure.

**OBS-C790AE — the countdown lived only on the screen.** `restEnds` and `restDur` were component state, so leaving `#/workout` unmounted them. The push alert is scheduled on the Worker, which is why the alert still came while the bar was gone — a good reminder that two things people read as one feature can fail apart. Now stored in `META.restTimer` and read once on mount.

**Validation (on a Linux copy of the repo, his `node_modules` untouched):** unit **978/978**, typecheck, build, size. Playwright is still the Mac's: Chromium and WebKit pending.

**Budget, no raise:** initial JS **175.5 / 177** (unchanged), initial CSS **15.9 / 16** (the two CSS rules fit inside the 166 bytes of headroom D-058 left), largest lazy chunk 26.3 → **26.5 / 30**, precache 1102.3 → **1103.3 / 1435**.

### D-059 addendum — Story 36.2: import past body data (0.36.2)

OBS-1F810A. His three years of scale readings go in as **real weigh-ins**, his choice, so the charts, the weight trend and the per-source body-fat average treat them like any other reading.

**The paste is read as he wrote it.** `features/body-import/parseBody.ts` is pure and tested against a made-up log in the same format: a year on its own line sets the year beneath it; `增肌期` / `減脂期` mark the block; a labelled row is read **by label**, because the order changes along the way (one row puts muscle before body fat, the next the other way round); a bare row is read by position (weight, body fat, muscle, BMR, body age, visceral); a line like `熱量攝取降到2500` is a note, not a reading. `肌肉量` and `骨骼肌` are the same reading under two names, as he confirmed, and `內臟轉換` is the visceral level. Nothing is guessed: a row that cannot be read is counted and skipped, and a value outside its range is dropped on its own without taking the row with it.

**The one judgement call** is a row that has five numbers instead of six. The last one is read as a body age at 20 or more and as a visceral level below it — so a `9` lands as a visceral level and the body age stays empty. The row is marked `assumed`, and the preview names the date so he can check it. This is a rule about magnitudes, not knowledge of what he meant.

**New fields.** `musclePct`, `bmrKcal`, `bodyAge`, `visceralLevel` on `WeightEntry`, all optional, with `SCALE_FIELDS` as the one list the form, the Body panel, the backup validator and the import iterate — the shape Story 35 set with `TAPE_FIELDS`. Dexie stays v6, backup `schemaVersion` stays 1. They are offered on any weigh-in behind the Extra features switch: **weight is still the only required field, body fat included.** They are stored and shown, never fed to a plan — `targets.ts` keeps Katch–McArdle, so the scale's own BMR and body age are reference, not inputs.

**Days he has already weighed in on are his.** The preview counts the clashes (his 12/15, 12/21 and 12/23 rows) and leaves those days alone unless he ticks replace. The import keeps a receipt of the days it wrote, so Remove takes out exactly those and nothing he logged himself.

**Past blocks** (Progress › Body, lazy) reads the blocks saved at import — a stored weigh-in carries no phase, so the blocks are what the paste said, not something read back out. Each line is weeks, kg, kg a week, and what body fat and muscle did. Numbers only.

Unit **987/987**, typecheck, build, size. Budget unchanged bar the new lazy code: JS 175.6/177, CSS 15.9/16, largest lazy 26.5/30, precache 1103.6/1435. **No raise.**

### D-059 addendum 2 — Story 36.3: the goal-body countdown (0.36.3)

First of the three OBS-8C73DF features; the photo goal body and the silhouette are still to come.

**The mapping is the whole decision.** He asked how many days until he reaches his goal body, "by assuming the weight I would need to be able to lift at that body level". No research turns a body composition into an absolute lift, so nothing here is read off a population table. Strength tracks lean mass, and across people it scales with lean mass to a power well under 1 — a heavier lifter lifts more in total and less for each kilogram he carries. `PB_GOAL_BODY.leanExponent` is 2/3, the value geometric scaling gives and the one used for allometric strength comparisons. The lift expected at the goal body is therefore **the lift he has now, scaled by the lean-mass ratio raised to 2/3** — his own trend, not someone else's table. Equal lean mass gives back the same number, and +5 % lean mass asks for about +3.3 %, not +5 %.

**The date comes off the line the charts already draw** (`plannedAt`, PB-8.2), so the countdown agrees with what he sees above it. A cut holds the line flat, which gives no date rather than a made-up one, and anything past two years reads the same way.

**Nothing is guessed.** `goalBodyRow` returns null when any of the five numbers it needs is missing — current record, current weight, current body fat, goal weight, goal body-fat line — so the panel is simply absent rather than filled with assumptions. Lean mass needs a body-fat reading, which is exactly what Story 35 and the import now make easy to have.

Shown in Progress › Strength as a collapsible panel under the combined strength date, reusing the existing `strength-how` and `pm-rows` styles: **no new CSS**. The panel says in its own words that it is a model of his trend, not a promise.

Unit **993/993**, typecheck, build, size. JS 175.6 → **175.7 / 177**, CSS **15.9 / 16** unchanged, largest lazy 26.5/30, precache 1103.6/1435. **No raise.**

### D-059 addendum 3 — Story 36.4: the faceless figure (0.36.4)

Second of the three OBS-8C73DF features. He asked for "the expected 3D look of my body (no face, like a mannequin)" from the numbers he enters.

**A real 3D render would need a 3D library, which the zero-runtime-dependency invariant rules out.** What fits is front and side drawn as SVG, which is also what the numbers can honestly support: a schematic, not a prediction. Where a body carries its mass is individual and no formula knows that, so the figure says what the three numbers say and the panel states that in its own words.

**The two numbers behind every width** are the indexes body composition is actually compared with across heights: FFMI (lean kg ÷ height m²) and FMI (fat kg ÷ height m²). Lean drives the shoulders, chest and limbs; fat drives the waist and the side-on depth. Both are read as a distance from the middle of the usual range, so the same build at 170 cm and 190 cm draws the same figure — which is the point of an index, and is one of the tests.

**Drawing decisions.** Every part is a filled path with an ink outline. The first attempt stroked the arms and legs in ink, which drew them as black slabs over the torso, and its side view was a rectangle rather than a profile; both were rebuilt before anything was committed. The square shoulders were kept — they sit with the handheld look (D-022) better than soft curves. Everything is clamped, so an impossible reading still draws a body. The goal body is drawn beside the current one at the same height, so only the widths differ.

**No new CSS:** the figure is SVG attributes and two inline flex rules, so the 16 KB stylesheet budget is untouched.

Unit **998/998**, typecheck, build, size. JS **175.7 / 177**, CSS **15.9 / 16**, largest lazy 26.5/30, precache 1103.6/1435. **No raise.**


### D-059 addendum 4 — Stories 36.5 to 36.7: rendered mannequins, and corrections (0.36.7)

**The figure is a picture now, not a formula (36.5, owner 2026-12-25).** Procedural SVG anatomy never read as a body. Progress › Body draws one SVG frame: dotted backdrop and ground shadow, the figure, then optional dashed rings with callouts. The figure is a pre-rendered clay mannequin picked by `renderPick` on a 4 × 4 grid of FFMI and FMI, with the neighbouring bucket faded over it (at most half) on whichever axis is further from a bucket centre. Muscle % and visceral level from the latest weigh-in move the pick by at most one index point and do nothing when absent. **They had not existed before this:** the plan said `silhouette.ts` already had them, which was wrong; they were only in a scratch preview. `silhouetteOf` is unchanged.

**The 0.36.4 schematic is the fallback** while a render loads, and when it is missing or fails. The build lists the files that exist (`__BODY_RENDERS__`), so a missing one is never requested. Renders are outside the precache; the service worker keeps each after its first view.

**A callout shows centimetres only for what he measured** (chest, waist). A ring on a mannequin is not a measurement of him.

**The renders (36.7)** come from `scripts/body-renders.py` (Blender + MPFB; checklist in `docs/BODY_RENDERS.md`). FFMI sets the muscle; the weight is solved until the mesh's own volume matches the bucket's mass at the density its body fat implies. The ring positions are measured on each mesh and written to `renderRings.ts`. 16 files, about 190 KB in total.

**Corrections to 36.1 and 36.2 (36.6):**
- **OBS-E5DD54 was not fixed in 0.36.1.** The cause given above (the next card painting over the button, cured with `z-index`) is wrong. `.pm-hero` is chamfered with `clip-path`, which cuts off anything outside the card whatever its `z-index`. The button now sits inside the box, which grows 12 px. e2e covers it.
- **The import dropped two readings without saying so.** It split labelled rows on commas; 6/15/2024 has none before 體脂 and 8/10/2024 has a full stop. Values are now found by label. All 59 rows of his paste read in full, except what he did not write down.
- **Import with "replace", then Remove, deleted his own weigh-ins.** Replaced entries are kept with the import and put back.
- The svg `height="auto"` console error in the 0.36.4 figure.
- Two specs (`story16` AC 5, `story33` date inputs) still used the start-lifting form from before 0.36.1.

**Chromium e2e does run in the cloud workspace** (Playwright 1.63 is installed there); only WebKit needs the Mac. The four 36.x versions before this were committed without any e2e run, and that is how these got through.

Budget, no raise: JS 175.7 / 177, CSS 15.9 / 16, largest lazy 26.5 / 30, precache 1103.6 / 1435.

## D-060 — Story 37: Philip shows his working (0.37.1 - 0.37.4)

**Owner's question, 2026-12-25:** "why isn't this moving?" — and, separately, "are we jumping too much per week?" Both were answered by building a read-only trace and running it over a real log rather than by reasoning about the code.

### What the trace found

- **The training max was never stuck.** The one closed cycle had stepped every lift, recorded correctly with no mismatch.
- **Going harder than ordered was scored as a miss.** On the legacy loads every deciding set is ordered at RIR 5. A set done for every ordered rep with 0 logged left was read by PB-4.13 as the load being heavier than planned and called the cycle a miss. A cycle with no logged answers hit: logging honestly was being punished.
- **"Unrated" was a deploy artefact.** Sessions freeze their prescription when they start and Story 25 deployed mid-cycle-2, so some lifts carried the rated flag on one session of three and could never reach `minRated`. Nothing was missing but the flag — the agreed fix (derive a missing RIR from the load) would have loosened an evidence standard for no reason, and was dropped.
- **The flat PR line is the growth model.** At a long training age the rate is 1.1 %/year, a few hundredths of a kg a week, and points round to 0.1 kg. The only visible moves are the TM steps, each worth many weeks of modelled drift.
- **No evidence from the bar at all.** The record line can go without a hard-set point for a long time, because evidence needs a logged RIR of 2 or less and most sets carry no answer. With `loggedPrs` empty there are no green points either.
- **The escalator and the growth model disagreed many times over.** Flat increments are a percentage of a lift's own size: light lifts stepped by a far larger share a cycle than heavy ones, against 1.1 %/year modelled. The lifts with the largest share are the first to stop making their reps.

### Rules changed (see PLAYBOOK.md, Story 37 additions)

PB-4.13 correction, PB-4.15 (banked percentage step), PB-4.16 (pre-flag deciding set), PB-8.7 correction (floored decay), PB-9.3 (off-track quiet period), PB-9.4 (keep-the-goal lever with the `BODY_FAT_TARGET` floor), PB-5.9 (rest from the tick stamps), PB-10.1 (keeping the record).

`tmHistory` is untouched: the bank rides on a new optional `bankKg`.

### Also in this story

- **"Why isn't this moving?"** (`views/learn/WhyStuckSheet.tsx`, sheet `whyStuck`): the training max cycle by cycle with earnings and bank, every record point with the `why` the line already stored but never showed, the evidence gap, the strength date, the pace numbers and his real rest. Behind the new `diagnostics` switch in Extra features, and reachable from the strength-date line.
- **The drift line that would not clear:** `offtrack/stalled` fired and was answered; `offtrack/bfCeiling` fired two days later with the same Home line. Abandoned manual requests had also sat `ready`. Both fixed; each off-track reason now says what it is.
- **The dismissal audit:** the calorie check-in, the gap confession and the backup nudge were already correct; `gapToAsk` compared only the newest answer and ignored `breakAskDismissedAll`, which is now fixed.
- **`linesFor` reads the live training maxes** at the view call sites (owner, 2026-12-25), so the planned target follows a deliberate plan revision as the record line already did. A no-op where there is no `adjust` row.
- **Addition 4 needed no fix:** the pace check already reads the 28-day trend and the per-source body-fat average.
- **The mannequin is centred** (the renders put the body at x 50 and reserve the rest for ring callouts; with the rings off the window now crops to the 100 units around it), and has an explorer: two scroll pickers over weight (BMI 16-40 for his height) and body fat (3-45 %), with "Use these as my goal". `scripts/body-renders.py` is widened to the 25-state grid he chose, but `FFMI_BUCKETS` / `FMI_BUCKETS` stay at 16 **until the nine renders are checked in** — a bucket with no file falls back to the 0.36.4 schematic he rejected.

### Validation

Typecheck, unit **1099/1099**, build and size clean. Budgets, no raise: first-screen JS **176.8/177** (Home pulling the Story 37 strings and the backup reader took it to 180.6; trimmed by splitting `backupRead.ts` out and moving three lines into the eager pack), CSS 15.9/16 untouched, largest lazy 26.5/30, precache 1107.7/1435. **Playwright browsers cannot be downloaded in this workspace (the network allowlist blocks the CDN), so Chromium as well as WebKit is owed on the Mac**, and the Story 37 e2e specs are still to be written.

## D-061 — Story 37: what the device runs found (0.37.5)

Three defects, all real, none caught by 1110 unit tests or by Chromium. Each needed a real WebKit
run on the owner's phone profile, and each had shipped unnoticed in an earlier story.

**1. Home asked one question and offered another.** The away question ("N days without a workout.
Were you away?") appeared above an **Export backup** button, because the backup nudge outranked
`awayDays` in the action branch but not in the line branch. Both branches now share one order: goal,
calorie check-in, away, backup. Any future line added to Home adds to **both** lists, in the same
place, or they drift apart again.

**2. Every exercise card was an unnamed region in WebKit.** The card took its accessible name from
`aria-labelledby` into its heading; when a swap menu exists that heading holds a button and an icon
rather than text, and WebKit computed the name once, got nothing, and cached it. VoiceOver users had
no card labels on the workout screen. The section now carries `aria-label` with the exercise name.
**A region's name should be a literal string, not the result of traversing what a heading contains.**

**3. A feature switch was read before it existed.** `useMeta` answers `undefined` while the row
loads, and `readExtras` turns that into every switch off, so "nothing switched on" and "not read yet"
are the same answer. Tapped in that window, "Different machine" took the no-gyms branch and silently
flagged `otherMachine` on the session instead of opening the picker — a write to his log, from a
button that says something else. `useExtrasState` returns the switches **and** whether the row has
been read, from one `useMeta`, so they cannot disagree for a render; the control is disabled until
the answer is known.

> **The rule this leaves:** never branch on a feature switch without knowing whether it has been
> read. A control that waits is honest; a control that quietly does the other thing is not. Two
> reads of one key are two live queries and can disagree — take both values from a single read.

**Also 0.37.5:** `SlowPart` replaces `<Suspense fallback={null}>` on the three boundaries a control
opens (machine picker, carry-the-weight ask, feel box). A stalled chunk used to leave the button
reading pressed with nothing under it — no panel, no error, no way back. It now shows nothing for
600 ms (so a normal load never flashes), then says the part is still loading, then offers the reload.
Whole-view boundaries keep `fallback={null}`: you do not reach those by pressing something.

**And a process note, recorded because it cost real time.** `npm run size` reads whatever is in
`dist/`, so it prints green against a **stale** build when `vite build` has just failed. Read the
build's exit code first; the size table after it proves nothing on its own.

## D-062 — Story 38: "Clean history, proven on the phone" (0.37.6)

**Part A, the history purge, is done and live.** An unscoped `git add -A` during Story 37 had
committed about 21 MB of working files into a public repo, including a CSV of the owner's own
training history. The repo was rewritten and force-pushed: 164 commits, the purged paths added by
nothing, `.git` down to about 4.8 MB, and the 86 commit hashes the docs cite repointed in the same
push. Only `main` survived the rewrite; the other branches were dropped. A force push unlinks the
old objects rather than deleting them, so GitHub Support can purge them on request if that matters.
The old working clone keeps the pre-purge history and must never push: its push URL is set to
DISABLED on purpose.

**Part B, device verification, ran 2026-12-26: 14 of 17 confirmed**, including the Different machine
race, which opens the picker instead of silently flagging the session. Two checks need conditions that
did not exist on the day (a backup nudge cannot appear straight after a backup; the rest report only
appears at Finish), and the VoiceOver card names turned out to be covered by `e2e/calendar.spec.ts:36`
on `webkit-iphone`, which selects a card by its accessible name. Details and the two defects deferred
to 0.37.7 are in docs/ROADMAP.md.

### What the review found

Two outside reviews of 0.37.5 (one adversarial code review, one as a first-time user). Every point
was tested against the real code before it was believed; three reproduced with failing tests.

- **The bank was wiped by a plan revision.** `bankFor` took the newest row for a lift by `createdAt`
  alone, while the weight beside it came from `tmsForCycle`, which bounds on `effectiveCycle` and
  tie-breaks on `id`. `adjust` and `undo` rows are written without a bank, so the newest row read as
  empty. Fixed both ways: `bankFor` takes the cycle and reads it the way the weight is read, and both
  write paths carry the bank forward. An undo keeps the bank rather than rewinding it; an exact
  pre-close bank would have to be stored on the undo row.
- **The bank could hold a step it had earned.** One `if` paid a single step and kept the remainder,
  so a ground-out cycle followed by a clean one on a heavy lower lift deferred an earned increase by
  a whole cycle -- the complaint the trace exists to answer. It now pays out every whole step the
  bank covers, in exact tenths.
- **`PB_BACKUP.afterImport` had never fired.** `backupUrgency` branched on `importedSince`; nothing
  ever set it. Now wired at all three places history arrives from outside (body-data import,
  past-training CSV, restore), each stamping `META.lastImportAt`. The restore writes it after its
  transaction, so the stamp reads as now and not as whatever the restored `meta` carried.
- **A backup could look healthy while missing whole tables.** `readBackup` counted the arrays a file
  happened to hold. It now reports missing sections, pinned by a test against what `createBackup`
  writes; and the check survives a reload, because the export records what the file turned out to
  hold instead of keeping it in React state alone.

Declined, deliberately: three choices on "keep this goal" (the settled behaviour is that the weight
and date stay and the body-fat target moves), removing the body explorer, and moving the deload guard
in `ratedOrders` (real ordering fragility, unreachable by construction). Still unwired: the second
half of `PB_BACKUP.afterImport`, a cycle closing.

Points that did not survive checking: the `reached` wildcard in `isResolved` runs the opposite way to
the claim and is scoped to one cycle; `nextTm`'s hit branch ignores `missedLastCycle` too, so nothing
regressed; and `restCutSec` is written, in `LiveSession.tsx`.

### What the copy now says (0.37.6, second pass)

Three review points were about what the app says rather than what it does.

- **"Why isn't this moving?" opened with the arithmetic instead of the answer.** The cycle rows carried
  every figure and the reader had to add the bank up himself. A summary now sits above them, from a pure
  `summariseTm` (`lib/diagnose/tmSummary.ts`) over the same trace: where the training max stands and how
  many closed cycles it has held, why the newest closed cycle did what it did, what a step costs against
  what is banked, and how many more clean cycles cover the rest -- at `earnsIfHitKg`, a new projection on
  `TmCycleTrace` of what one clean cycle earns from that cycle's training max. **No review date is
  projected.** A `CycleRecord` carries `startedAt` and nothing else; there is no cycle end date anywhere
  in the record, so the summary says the decision is made when the cycle closes and stops there.
- **Nothing said the bank was safe.** It now does, which is only honest since the fix above: a cycle he
  misses keeps the bank, and so does a plan revision.
- **The explorer called every figure "Now".** Scrolled anywhere at all, a stock mannequin carried an
  exact pair of numbers under the label "Now". It now reads "Where you are now" only at his own numbers
  and "Trying" elsewhere, marks his own stop on both scrolls -- and only when that stop really is his,
  because `snap` clamps and a mark on the end of the travel would point at a number he is not at --
  repeats his current pair while he is away from it, and opens by calling itself a rough guide rather
  than a prediction.

Also: the Story 36 pack was never covered by the D-023 emoji test. It is now.

> **The rule this leaves.** A test figure invented to look plausible will look plausible because it
> is one of his real numbers. The first Story 38 test reached for training maxes and hit several, in
> the very story whose purpose was getting his records out of a public repo. The branch was squashed
> before anything was pushed. Sweep bare numbers, not only ones with a unit attached.

## D-063 — Story 39: "a Merge that keeps what you have, every field back from a backup, no fit that was never checked, Is this right? before a bad weigh-in, one reader for every amount you type" (0.39.1 – 0.39.5)

Four outside checks of 0.37.5 arrived together on 2026-12-26: saving, backup, restore and import;
food logging; goals and numbers; workouts. Eighty-five points. The owner set the story number, chose
five sub-versions by area, and kept 0.37.7 (the two items his phone found in Story 38) as a story of
its own. **0.38 is skipped** — Story 38 shipped inside the 0.37 line as 0.37.6, so the versions were a
story behind; they agree again from 0.39.

Built in the chat session on `story-39`. All eighty-five points are in.

### Two structural fixes come first

Story 38 pinned the backup's *sections* to what `createBackup` writes. This story pins its *fields*:

- **A round trip over every optional field of the stored training types** (`story39roundtrip.test.ts`).
  Every fixture is typed `Required<T>`, so adding an optional field to `TmRecord`, `ActualSet`,
  `SessionExercise`, `WorkoutSession`, `CycleRecord`, `CycleBreak`, `FocusSetting`, `TrainingProgram`
  or the rest stops the file compiling until the fixture names it — and the round trip then fails until
  the reader names it too. It earned this four times inside the story itself: `WorkoutSession.editedAt`,
  `CycleBreak.pendingTmPct`, the two new `undo` fields and `SessionExercise.partId` each broke the
  build before a reader could silently drop them. That is the S-A3 defect caught four times in the
  story that fixed its first two instances.
- **One list of what a Replace clears from `meta`**, with a test asserting every `META` key sits on
  exactly one of clears / keeps / its own restorer, so a new key forces the decision.

### What the reviews got wrong

Every point was checked against the code before it was believed. Five did not survive as written:

- **G-A3 cannot be fixed by weighting.** Huber reweighting was already there and could never have
  caught this: with 80, 80.1, 80.2 and then 88, a steep line passes close to all four points, so no
  reading looks like an outlier and the trend came out at 87.7 kg calling itself solid. Distance from
  the line is the wrong question; agreement is the right one. A reading more than `outlierKg` (2.5) from
  the median of the rest now waits `outlierConfirmDays` (4) for a second reading within 2.5 kg of it.
  Two readings that agree are a real change, however large. The recency rule still counts every
  reading, so a typo can never leave him with no trend at all.
- **G-A5 as written would have broken Story 35.** "Keep the newer value" means a typed figure beats a
  real measurement. The rule built is narrower: only a weigh-in carrying a reading of its own may move
  the profile's body fat. A plain weigh-in no longer overwrites a figure typed in Update goals; a real
  new reading still wins, which is what Story 35 intends and what its spec asserts.
- **F-A6 reproduces, but not as described.** "1,250" was read as 1.25, not 1. `parseAmount` (new,
  `lib/amount.ts`) is now the one reader for both the typed text box and the model's reply: a comma
  between digits is a thousands separator when exactly three digits follow and a decimal point
  otherwise, a slash is a fraction, and "1,5 kg" still works.
- **W-C1's obvious implementation is wrong**, and three existing specs said so. Re-asking about any
  dismissed gap at eight days re-asked immediately and broke all three. They were right: one "No" on
  an already-long gap is his final answer. The entitlement to a second ask is recorded when a *short*
  gap is dismissed, and spent when it is used.
- **S-A1 is one regex nobody updated.** The focus-slot reader eight lines away already accepted
  C1–C6; only `customExercise` named A1, A2 and B, so one own exercise in a Focus slot failed the whole
  import with "bad row". Both lists are now built from `BASE_SLOTS` and `EXTRA_SLOTS`.

### What the data-loss points actually were

A Merge onto a phone with no program took the Replace branch and cleared five tables — the exact state
Reset program leaves behind. `bankKg` (PB-4.15) and `restCutSec` (PB-5.9) were written into every
backup and dropped by every restore since Story 37. A first run writes a profile row, so "is there a
profile?" was always yes and a Merge onto a new phone left it blank. "Remove imported readings" deleted
a day he had weighed in on again and put the import's old reading back over it. A Replace left the
import receipt, the goal prompts, a rest timer and the calibration rows behind. Reset program took the
logged PRs, own exercises, gyms, machines and the calibrated treadmill with it, none of which describe
a plan. `sw-template.js` cached any navigation response as the app shell, so a 503 became the offline
app, while the line below it already guarded `res.ok`.

### The display and wording points (0.39.5)

Most are copy, but four of them turned out to have logic underneath:

- **G-A2 — "still fit" was a claim, not a check.** With a thin `inputsSnapshot` the review could not
  recalculate at all, and the one line left for that case said the targets still fit this weight.
  `WeighInReview.unchecked` now marks the case where nothing was compared, and Philip says so and
  points at Targets. Plans approved before this story land there, which is why the wording matters.
- **G-B9 — too fast against what.** The nudge fired at 1.5x the *planned* pace, and Philip sets a
  deliberately modest pace, so beating it by half earned a telling-off for a pace the app itself would
  have been happy to set. It now also has to be outside the playbook's band for the phase. A cut and a
  hold get their own wording too: on a cut, coming off fast costs muscle and has nothing to do with the
  fat gain the old line talked about.
- **G-B8 — "Saved" when nothing happened.** A plan with an earlier start date than one already on file
  goes into the history and changes nothing he eats by. `planShadowing` names the plan still running,
  and the toast says so rather than just "saved".
- **W-B2 — the time stamp, not just the timer.** Ticking a set while fixing an old log wrote today's
  clock into `doneAt` on a lift done days ago, which is what `restActual` reads to measure real rest
  and what the machine calculators read to find the newest session. `doneStamp` writes no stamp while
  editing, and keeps an existing one so a later edit to the weight never moves it.

The rest are what they look like: the "Is this right?" prompt in front of a far-off weigh-in (G-A3),
the reason a weigh-in moved the calories (G-B10), the trend weight the weight log judged from (G-B11),
the offer to put the targets back after deleting the weigh-in that moved them (G-B5), the start and
goal weight beside the date and no rows that change nothing (G-B12), "Estimated best" for the number
Philip works out between re-tests (G-B14), a visible selected state on his options (W-B10), both
time-away outcomes and the first workout back's top set without tapping (W-B11), a word on the
"Enter yourself" arrow (F-B16), and "Your usual for breakfast" with the calories-follow-the-weight
line in the review list (F-B17).

### The browser runs, and what three rounds of them cost

Three rounds on the Mac. The first found seventeen failures, all of them specs that
named a string this story renamed, plus `backup.spec.ts` asking for a Merge-or-Replace radio that S-A4
removes when the phone is empty, and `buttons.spec.ts`'s `ALLOW` entry keyed on the CSV button's old
label. Those are updated here.

The second run left five, and **one of them was the app**: G-A3 skipped its own check when the newest
weigh-in was on the date being written, so retyping today's 89.8 as 86 went straight in -- the same
mistyped number the point is about, moving the trend exactly as far. The guard had been written as "a
different day from the last one", which quietly excused the correction case; it now measures against the
newest weigh-in on or before the date, today's own included, since the value being replaced is the right
thing to compare with (`farOffFrom`). The other four were specs again: three tapped "Send" on the
Enter-yourself page, where F-B16 put a word on the arrow, and one unticked a cardio row that G-B12 no
longer draws because its minutes do not change.

That is the second time in this story a guard written as "only on a different day" turned out to excuse
the very case the point was about. The first was W-B8's open session.

The third left one, and it was mine again: the comment I had just written claiming the old
"no incline walk in the final plan" assertion still held. It did not, and I had not run it. The final
plan is the whole plan, not a list of changes, so the unchanged cardio is still in it; unticking that
row used to drop the line from the wording, while the end state was identical either way, because
applying 15 min over 15 min does nothing. After that, green: Chromium 201 and WebKit 195, with the
7 WebKit skips it always has.

**W-B4's Worker is deployed** (`philip-push`, version `a88e643e`). The rest timer was deleted before
the send, so the retry its own thrown 5xx asks for found nothing and a push service having a bad minute
swallowed the alert. `RestTimer` now sends through `this.push`, as `Reminders` already did, so a test
can stand in for the service.

> **The second rule this leaves.** Of the twenty-three e2e failures across three rounds, twenty-two
> were specs this story had made stale and one was a real defect in a fix from the same story. The
> defect was in a guard written as "only on a different day", which excused the very case the point was
> about -- the second time in one story that shape slipped through (W-B8's open session was the first).
> Twice more, a *comment* asserted a behaviour that had not been run. Code gets tested; the sentence
> above it does not, and that is where a wrong claim now survives.

> **The rule this leaves.** A spec written from the outside describes the symptom, not the cause. Five
> of these eighty-five named a fix that was wrong, and two of those would have broken behaviour an
> existing test was protecting. Check the point against the code before writing the fix, and when an
> existing spec disagrees with a new one, find out which is right before changing either.

## D-064 — Story 40: "group headers that answer, one door for why, Your data in three tiers, the card's actions behind one row" (0.40.1 – 0.40.5)

Structure, not correctness. The owner asked for a tree of every user scenario — the functions behind
it, the steps he goes through, and the pain point it solves — and then for what to simplify, build and
delete from it. The tree and the plan are in the Philip project (`claude/story-40-plan.md`). Nine
routes, twelve sheet kinds and six extras switches; a reachability sweep over all 135 `.tsx` found only
`main.tsx` unreferenced, so nothing here was dead code. Every item was duplicated **surface**.

Cut from `story-39`, not from `main`: Story 39 was committed and unmerged, so branching off `main`
would have dropped sixteen commits.

### What shipped

- **0.40.1 — Settings and Progress structure.** `CollapsibleGroup` takes a `summary` string rendered in
  the header, open or closed. It sits outside the `lazy` gate on purpose: a summary inside it would be
  exactly the text a closed group cannot show. Strength and Progress estimation get none, because their
  numbers live in their lazy chunks and a header line may not pull one in. Settings › Your data went
  from thirteen flat controls to three tiers — back up and restore always, "Bring in past data" as its
  own block, and the checks and numbers behind the `diagnostics` switch. Extra features promoted to its
  own group at the top; "App" split into Units and Help & feedback. One plate unit. Keep screen on
  removed with its hook and `lib/wakeLock.ts`, confirmed by the owner as a Story 29 addition that
  contradicted his November decision; `keepScreenOn` stays in the stored types and the backup reader so
  older backups still import.
- **0.40.2 — one door for why.** `whyPlan` and `whyStuck` become one `why` kind with the two sections as
  tabs; the bodies are unchanged and render bare inside the shared modal. Six entry points repointed.
- **0.40.3 — the session card and Home.** `ExerciseCard`'s swap, different machine, skip and note sit
  behind "More". Set entry, tick and rest stay primary, and **"Hurts" stays in the open**: it is the
  PB-7.4 safety path, and a tap to find it is a tap too many when something has gone wrong mid-set.
  The Meal-log backup pop-up is deleted — Home has owned the one nudge since Story 38 and backs up
  itself, so a modal on another screen asking the same thing was the second nag `homeSlot` exists to
  prevent. "Usual meals" capped at two.
- **0.40.4 — what the WebKit run caught.** Three real defects among fifteen failures: the App group
  still calling itself "Units, help & feedback" after Help & feedback left it; the export confirmation,
  withdrawn because Story 38's own lesson is that two controls reading "Back up now" must behave alike;
  and Re-test having lost the ability to type a tested max in the other unit.
- **0.40.5 — optimization.** `scripts/size-budget.mjs` counted **one** entry file, which is honest only
  while the build emits exactly one. React, react-dom and Dexie are now their own chunk, so a deploy
  re-downloads 71.6 KB instead of 173; first load is 171.5 KB across the two, 1.5 KB *below* the single
  chunk. Fifteen dead CSS rules. One `mmss`, in `training/restActual.ts` rather than `lib/format`,
  which the first screen loads.

### Four plan items were dropped once the code contradicted them

Recorded here rather than quietly skipped, because the plan is in the project and will be read again:

1. **`BasisTag` is not a fourth explainer** — eleven lines, the evidence label rendered inside the other
   sheets.
2. **"Five doors into fix-the-plan" was two** — `GoalSheet` and `UpdateGoalsSheet` already share one
   sheet kind; `ReplanButton` and `RateCheck` are buttons that open it.
3. **Folding the calorie check into the goal sheet** was dropped. Its stated purpose, "the direct fix
   for the Story 37 C1 class", is not real: C1 was one goal reason failing to cover another, and Story
   37 fixed it (`story37c1.test.ts`, `story37dismiss.test.ts`). The goal code holds no reference to
   calibration. The two are separate subsystems with their state in different places — calibration
   snoozes in device-only meta, goal prompts live in backed-up `planChanges`. Merging them to fix a
   fixed bug is a regression with nothing behind it.
4. **Backup health out of `homeSlot` into a strip** was dropped. Its premise — that backup displaces
   coaching — is wrong: `homeSlot` already orders backup **last**, so it only takes the line when the
   goal, the calorie check-in and the gap are all quiet. A strip would spend Home's fixed 393x793
   height on a problem that is not occurring.

**S8**, moving adherence to the extras switches, was withdrawn before building: extras are device-only
and excluded from backups, so the setting would not survive a restore.

### The lesson worth keeping

Twelve of the fifteen WebKit failures were specs asserting the shape this story changed, and they were
missed the same way each time: the build grepped for the **components** it touched but not for the
**roles and accessible names** the specs reach them by. Four specs forced kg through the deleted
Settings weight control and not one of them had "units" in its name. For the next structural story,
grep the accessible names first.

### Budgets, no raise

Baseline measured on `story-39` itself, because the kickoff's table was stale: JS 173.6, CSS 15.8,
largest lazy 28.7, precache 1115.7. After Story 40: **JS 171.5/177, CSS 15.5/16, largest lazy 28.5/30,
precache 1110.3/1435.** Deleting the backup pop-up (component, rule, eight first-screen strings, dead
CSS) paid for the structural work; the vendor split and the CSS cull paid the rest. New strings went
straight to `i18n/lazyEn.ts`, so `en.ts` did not grow. Vite's 500 KB raw warning is gone, which closes
the item owed since Story 37.

## D-065 - Story 42: the checks, cut to the shortest (0.42.1)

**Problem.** The verification round, not the work, was the long part of a story. Measured on the Mac
first, before changing anything: unit 6.9 s (1261 tests), build 9.2 s (`tsc -b` 7.6 s, `vite build`
1.5 s), WebKit e2e 4:41 on 5 workers. The run ended 183 passed, 7 skipped, **11 failed - and not one
of the 11 was an assertion**: nine were `browserContext.close: ENOENT` on
`test-results/.playwright-artifacts-*` traces and zips, two were `page.goto: Could not connect to the
server`.

**Cause.** Nothing in `e2e/` or `scripts/` writes or clears `test-results`, so the interference came
from outside the run. The working clone was `~/Desktop/philip`, and `~/Desktop` is an iCloud "Desktop
& Documents" sync root (confirmed: `~/Library/Mobile Documents/com~apple~CloudDocs/Desktop` exists and
is populated). iCloud was moving Playwright's artifact files while Playwright wrote them. The same
sync explains the two lost connections to the preview server, and the "pre-existing flake" recorded
since Story 37. A 4:41 suite that ends in 11 red lines costs 9:22.

**Decisions.**

1. **The clone moves off the sync root**, `~/Desktop/philip` to `~/dev/philip`. Chosen over the
   surgical fix (`outputDir: '/tmp/...'`), which would have left `dist/`, rewritten on every build,
   and `node_modules/` syncing, and would have to be remembered for every future spec that writes a
   file. GitHub is the backup; iCloud was never doing that job. `~/Desktop/philip-v0.1` - the
   pre-purge history and the 49 local-only branches - is not moved and keeps its DISABLED push URL.
2. **`trace: 'on-first-retry'` with `retries: 1`,** in place of `retain-on-failure`. Recording 201
   traces to keep 11 is the wrong trade, and a retry is far cheaper than re-running the suite.
3. **`fullyParallel: true`, `workers: '75%'`.** `false` parallelised files only, so the button crawls
   (74 and 41 buttons) and the long sessions ran internally serial and set the length of the run.
   `perf.spec.ts` is pinned `mode: 'serial'`: its CPU-per-idle-second budgets are meaningless while
   other workers load the machine.
4. **One build, one preview server.** `webServer.command` drops `npm run build`; `npm run verify`
   builds once and runs both projects in one invocation. Before, each `--project` run rebuilt and
   booted a server of its own.
5. **`typecheck` is `tsc -b`,** not `tsc -b --noEmit`: the flag on the command line defeated the
   `.tsbuildinfo` reuse (8.7 s cold, 8.7 s again with nothing changed), and `noEmit` is already in
   `tsconfig.app.json`. It is also dropped from the end-of-story sequence, where `npm run build`
   runs `tsc -b` anyway - the duplicate was 7.6 s of every round.
6. **Three gates instead of one end-of-story run** (`CLAUDE.md`): A per edit, B per sub-version
   (`verify:smoke`: build, size, unit, and 14 `@smoke` e2e tests on WebKit), C before a merge or push
   only (`verify`: all 402). The `@smoke` set is tagged with Playwright's `{ tag: '@smoke' }`, so no
   test title changed: Home, the meal log round trip, offline, a full workout session, e1RM, the
   calendar, the backup round trip, the 393x793 Home fit, the record line, QA capture, and the
   targets calculator.

**Not done.** The unit setup cost: `fake-indexeddb/auto` loads into all 133 files and is 17 s on a
Linux box, but only 3.8 s of the Mac's 6.9 s, so splitting it buys nothing where the work happens.
**Held in reserve** if gate C misses its target: a cheaper `fresh()` (an `addInitScript` in place of
goto, delete the database, reload, and two tour clicks, 123 times) and the 25 `page.waitForTimeout`
calls, each of them dead time paid twice.

**Risk accepted.** Parallel tests inside a file can expose an order dependence a serial run hid. The
first full run after the change is the shakedown; anything that surfaces gets pinned serial by file,
not papered over with a timeout. No runtime dependency, no app-code change, budgets untouched.

**Measured after the change (the same Mac, 2026-12-31).** Gate B `npm run verify:smoke`: **23.7 s**
total, of which 14.9 s is e2e - 12 passed, 1 skipped, 1 flaky. Gate C `npm run verify`: **6:02** total
for build, size, 1261 unit tests and all 402 e2e across both projects - **394 passed, 7 skipped, 1
flaky, 0 failed, and no `ENOENT` of any kind**. Against the round it replaces (4:41 + 3:39 of e2e
alone, two builds, the unit suite, and the re-run the eleven phantom failures forced) that is about ten
minutes down to six, and the per-sub-version check is 23.7 s instead of all of it.

**Two real flakes surfaced, and were fixed rather than left to the retry.** A retry that hides a race
is a worse state than a red run.

- `story21.spec.ts:127` read the planned line's `x1`/`y1` once, before the chart had settled. Now
  inside `expect(...).toPass({ timeout: 5_000 })`, so it polls the drawn values.
- `buttons.spec.ts:157` reported "Workout session > Set 3: mark done" dead. The crawl waits up to
  1500 ms for the page fingerprint to change after a tap; a Dexie write plus a re-render exceeds that
  under parallel load. Raised to 3000 ms - a button that does change is not slowed by it, only a
  genuinely dead one waits the whole window. Story 34.1 had already raised this window once, for the
  same reason on a slower machine.

**And `workers` went from `'75%'` to `'100%'`.** The run reported `356.90s user 71.13s system 118% cpu
6:02.53 total`: averaged over the run only about 1.2 cores were busy, so the suite is wait-bound, not
CPU-bound, and three quarters of the machine was left idle. If memory allows, a fixed count above the
core count is the next thing to try, since each worker spends most of its time waiting.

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

## D-066 - 0.42.3 fix: the training max tracks measured strength (PB-9.2, PB-4.12 and PB-4.9 updates, PB-4.17, PB-4.18)

**Problem (owner, 2027-01-02).** "I don't get why the system isn't assigning me heavier, or at least weights
matching my PR." His backup showed squat and bench held at 140 / 92.5 when cycle 3 started on Dec 26, after a
cycle 2 he finished with every rep (squat 105 x 6 at 2 left, bench 72.5 x 6 at 4 left on Dec 20-21).

**Causes, from his backup and the code.**

1. **The skipped deload held them (PB-9.2).** He was away Dec 10-14 and took "Skip the deload". On skip, only
   the lifts whose deciding sets *since the break* hit get the step (`stepLiftsSince`). In Block B the deciding
   set is the rated last set, and `cycleOutcome` calls a stretch a hit only with 2 of them. With one session per
   lift left before the deload, squat and bench read `unrated` - too few sets to rate on their own, not a miss -
   and repeated their TM. Only RDL (two sessions after the break) stepped. Replaying his backup through
   `progressionFor` reproduces the stored rows exactly.
2. **Nothing could raise a TM but the cycle step.** The day review only proposed cuts ("you struggled", "you
   missed"); an "easy" flag got a note. The only ways up were the PB-4.15 step (about 2.5 % a cycle) and
   Settings > Re-test. A TM set low, or held, stayed low however he lifted.
3. **Smaller, found on the way:** `applyReview`, `applyCoachProposals` and the log-delete undo wrote TM rows
   without `bankKg`, and `bankFor` reads the newest row, so any of them emptied the bank Story 38 protects.

**What his own logs say.** His measured sets in Phillip (his logged RIR, PB-8.1 with fatigue) top out near
squat 147 and bench 100 (Dec 28-30). 90 % of those is about 132 / 90: his TMs are already at or a little above
what he has shown Phillip. The gap he feels is to his imported PRs (squat 160 in June, bench 110 in July 2026),
which are five to six months old, from before two breaks. Cycle 3 week 1 is also the phase-in week
(top set at 4 left), which is light by design. The calibration set on Dec 28 and Dec 30 was logged at 5 and 3
reps left, so it did not measure his max.

**Decisions.**

1. **PB-9.2 update.** After a skipped deload, a lift steps when its deciding sets since the break hit, *or* when
   they are `unrated` (at least one done at full reps, too few to rate alone) *and* the whole cycle hit. A miss
   or pain after the break, or anywhere in the cycle, still holds it, and a lift with nothing logged since the
   break still holds. For his cycle 2 that gives squat 142.5 (bank 1.0) and bench 92.5 with 2.3 kg banked toward
   its next step; OHP still holds (5 of 7 on Dec 17). Rows already written are not rewritten (tmHistory is
   append-only); his next cycle start uses the new rule.
2. **PB-4.17 (new): measured sets can raise the TM, on his OK.** After a session, the day review proposes a
   higher TM when two sessions in the last 42 days (after the latest break) support it. Evidence is only what he
   measured: sets with his logged RIR, read with `e1rmLogged` ("5+" as the floor it is), and a + set he beat
   without an answer, read as taken to failure. Sets without his answer are left out on purpose: an estimate
   from the order returns the TM it was built from. The proposal is 90 % (`PB_WAVE.tmShare`) of the *weaker* of
   his two best sessions, rounded down, at most 5 % above the TM, and only when that is a full 2.5 kg step. It
   never fires on a day he missed or flagged a struggle, needs the reviewed session to carry evidence itself,
   and is applied as an `adjust` row (so deleting the log undoes it).
3. **Imported history and entered PRs are not evidence.** A best from months ago says nothing about today, and
   the brief for this fix asked for no jump from an old PR alone. They stay on the record chart as context.
4. **Every TM row keeps the bank.** `bankFor` moved to `progress.ts` beside `tmsForCycle` (re-exported from
   `nextCycle.ts`) so the data layer can read it without the briefing code; review, coach and undo rows carry it.

5. **PB-4.12 update: the top and + sets are asked too.** He is asked "How many more clean reps?" on the main
   lift's top set (Block C) and + set (Block A) as well as the last work set. In Block C the last set is a
   light back-off, and a "5+" there is only a floor, so PB-4.17 had nothing to read; the top set is the set
   that decides the TM anyway. One extra answer per main lift. In Block A the + set already is the last set.
6. **PB-4.18 (new): regaining goes faster, bounded by what he shows.** (Owner, 2027-01-02: his tested maxes in
   his sheet, squat 160 on Jun 30 2026 and bench 110 on Jul 30 2026, and "regaining is faster than building".)
   While a TM sits under 90 % of a tested 1RM from the last 365 days, imported or entered, one PB-4.17
   proposal may move it 7.5 % instead of 5 %. The peak only lifts the cap; the measured sets still decide.
   **Not done, on purpose:** setting a TM from the old PR with a detraining discount. His measured sets
   (about squat 147, bench 100) say he is roughly 8 to 9 % under those peaks; TMs from the peaks (144 / 99)
   would put the Block C week-3 bench top set at 95 x 2 "with 3 left" on a lift whose max is near 100, i.e. a
   set at or near failure ordered as easy, then a miss, then the PB-4.13 cut. A detraining model would be a
   guess where his own logs are a measurement. RDL and OHP TMs (104, 52) already imply his old bests.

7. **PB-4.9 update: side delts and upper chest get the sets Focus promised.** (Owner, 2027-01-02: "check if
   Philip is on track with ensuring I get enough from delts and upper chest".) His focus has shoulders and upper
   chest on Grow more since cycle 2 week 2, yet he logged 3 to 9 lateral-raise sets a week (Nov 9 to Dec 28) and
   did every set that was planned: the plan itself was light. **Causes:** (a) the overhead press counted in full
   toward "shoulders", whose pool is all lateral raises, so four press sets stood in for side-delt work and the
   Block C plan stopped at 10 raise sets on 2 days; (b) the planner counted main-lift hard sets on the full
   table, while a block's first cycle runs the phase-in table, where most main sets are ordered at 5+ left.
   **Fix:** the press counts half (`PB_FOCUS.pressShare`, in the planner, `countWeek` and `hardWeek`); plans are
   counted on the phase-in table; `FocusSetting.planner` (2) marks which planner made a plan, and a focus from
   planner 1 is marked `replan` with its own line in Settings (Open Focus and confirm). Nothing re-plans his
   menu by itself. **His plan after a confirm** (70 min, 4 days): 13 to 14 lateral-raise sets a week on 3 days,
   and 14 upper-chest sets on 3 days, with incline work straight after bench on bench day (his day order already
   does that), every day inside 70 min. Upper chest was already on target in the Block C plan (14), and he did
   9 of it by Dec 30 with the Wednesday incline press still to come. Story 21's "5 days x 60 min meets every
   aim" no longer holds for a five-muscle Grow more plan (B and D fall short on time); it does at 65 min, and
   the test says so. The single cable-raise pain on Dec 17 did not repeat (Dec 23 was logged "easy"), so the
   pool is unchanged and PB-7.4's pain line still covers it.

8. **Sanity checks on what he types, and on goals (owner, 2027-01-02: "add them to same pull request").** Each was
   checked against his backup and the code first; three claims did not hold up and are left alone.
   - **A rep count far above the order** (`setCheck.ts#repsTypo`): more than twice the top of the order and 10
     over it, never a + set or a timed set. The Nov 27 squat warm-up ordered at 5 and logged at 54 now gets
     "54 reps? I ordered 5." with a "Make it 5" button. It never reached his e1RM (warm-ups are left out
     everywhere, and PB-8.1 drops sets past 12 reps + RIR: his squat line tops out at 146.9, not 189), so this
     is about a clean log, and nothing is changed without his tap.
   - **An accessory set at under half its order** (`muchLighter`) gets Story 19's question ("different machine,
     or count it"), as a set 10 % heavier already did. Walking lunge on Nov 14 (38.6 ordered, 15.9 to 20.4
     done) went unasked. The rear-delt fly pair (Dec 3, Dec 20) was already marked "Different machine" by him,
     so it never moved his orders or tracking.
   - **A timer left running** (`machines.ts#loggedMinutes`): a log over `LEAVE_ASK_MIN` with no stamped set (only
     logs from before Story 23 can be like that: Dec 2, 358 min; Dec 5, 238 min) reads as unknown in the average
     session length, the calendar, Philip's brief and the coach prompt. Time fit already used set stamps, and
     the "When did you leave?" check has covered new logs since Dec 6.
   - **A goal carried into the next cycle** (`deadline.ts#continuation`) kept its end weight and date whatever
     pace they left: cycle 1 took 78.6 to 80 kg in one week (1.85 % a week) without a word. The calories were
     already capped by `lib/targets.ts#resolveRate`; now the goal's date moves out to the same caps
     (`PB_GUARD.maxGainPct` 0.5, `maxLossPct` 1.0, unchanged), keeping his end weight.
   - **Finishing a day with nothing ticked** now says so on the check screen, with "skip the day" named as the
     other way (Nov 6 was saved done with no sets). It is a note, not a block.
   - **Not changed:** the body-fat start (cycle 3's goal starts from 16.4 %, his Dec 23 reading; 14 % on cycles 1
     and 2 is what he weighed in at then, and 14 % is his own body-fat line, not a start); the four calorie plans
     on Dec 1 (each one followed an edit of his: activity "active" to "sedentary", 5 to 4 training days); and
     the rear-delt fly (already handled by "Different machine").

**Owner approval needed.** PB-9.2 was owner-approved on 2026-12-01; decision 1 refines it, and decision 2 is a
new coaching rule. Both are in a draft PR for his review. **Not changed:** `schemaVersion`, Dexie versions,
dependencies, `lib/targets.ts`, the Worker. `breakRepo` re-entry rows still write no bank (left as it was:
a reset is meant to start over; worth a look).

**Verification (cloud clone, `npm ci` on the owner's yes, 2027-01-02).** `npm run typecheck` clean; unit
**1303 / 1303** (42 new in `src/lib/training/d066.test.ts`, `d066focus.test.ts`, `d066checks.test.ts` and
`src/db/d066.test.ts`; Story 21's two 60-minute tests moved to 65 and the Story 39 round trip carries `planner`);
`npm run build` and `npm run size` pass (initial JS 171.6 / 177, CSS 15.5 / 16, largest lazy 28.6 / 30,
precache 1115.6 / 1435).
**Owner's first `npm run verify` (Mac, 2027-01-02, Pacific time)** failed 2 of 1303, both tests that were
already on `main` and fail there too on a US clock: `story39goals` and `story31` built their fixtures with
`Date.UTC(...)`, which is the previous day west of Greenwich, while the code rightly reads dates on the local
clock (`toYmd`). Only the fixtures changed, to local times; the suite now passes with `TZ` set to
Los Angeles, Chicago, New York, Taipei, Kiritimati and UTC. No user-facing behaviour was wrong.
**Not run:** e2e - Playwright's browser download is not reachable from the cloud sandbox. Gate B/C
(`npm run verify:smoke`, then `npm run verify`) on the Mac before merge; `story25.spec.ts` and
`story29.spec.ts` cover the reps-left ask in Block A, where nothing changes.


## D-067 - 0.42.4: the app icon is Philip (Flex)

**Decision (owner, 2027-01-02).** The orange P-and-ring icon is replaced by Philip himself: the `flex` pose from
`philip-portraits.png`, unscaled, on the deck slate (`--color-deck`) with faint scanlines and a mint
(`--color-dialog-speaker`) spotlight ringed in label teal (`--color-label`). Ryan picked it from three options
(Flex, a mint P with Philip, and a name-plate lockup).

- Masters: `docs/brand/philip-icon-master-128.png` (128 x 128, one art pixel per icon pixel) and
  `docs/brand/philip-icon-maskable-master-160.png` (the same art with 16 px of slate around it, bottom-aligned,
  so Android's round crop keeps the head and fist).
- `icon-512.png` is the master at 4x, pixel-exact; `icon-192.png`, `apple-touch-icon.png` (180) and the 64 px
  PNG inside `favicon.svg` are smooth downscales of the 8x master, since 1.5x and 1.4x can't stay pixel-exact.
  All are palette PNGs (41 to 96 colours).
- The manifest's maskable entry is now `icon-maskable-480.png` (the 160 master at 3x) instead of reusing
  `icon-512.png`.
- `scripts/make-icons.mjs` no longer matches the icons and says not to run it.
- Size: precached public files grow from about 7.5 KB to about 25 KB (icon-192, apple-touch-icon, favicon.svg);
  far under the 1435 KB precache limit. Run `npm run size` to confirm.
## D-068 - 0.42.5 fix: the body figure shows body fat (owner, 2027-01-02)

**Why.** The owner: the figure "seems quite similar between different body fats", and asked for abs, muscle
lines and a white skin tone. The cause is the grid: `renderPick` picks one of 16 renders by FFMI and FMI, so
at his lean mass 8, 10 and 12 % all draw `l21-f02`, and 14 to 18 % all draw `l21-f04`. The renders are
also smooth clay with no definition, and MPFB's mesh has none to give.

**What.** No new renders and no new dependency. Two layers in `BodyFigure.tsx`, SVG attributes only:
- **Skin.** An `feComponentTransfer` tone map turns the grey clay into a light skin tone, keeping the
  renders' own shading (`DEF_DRAW.skin`).
- **Definition** (`lib/body/definition.ts`). Soft shadow lines and lights drawn over the render from the
  body fat % itself: pec line and cleft, linea alba, three ab crossings and the outer ab edge, V-lines and the
  near flank's oblique edge and serratus, fading in as body fat drops (lower abs and V-lines by about 14 %,
  upper abs by about 19 %, the pec line by about 26 %); more lean mass draws them deeper. Past about 20 % a
  belly fold, a crease above the near hip and a chest fold come in; the navel shows at every level. Drawing
  choices, as body-fat charts place them, not a measurement.
- **Placement.** Every render shares one camera (30 degree turn, 8 degrees down), so the torso is read as an
  ellipse at each height from the render's own rings; a point on its front lands at
  `cx + a s cos30 + b sqrt(1 - s^2) sin30`, with the depth ratio growing with fat. Checked against the one
  visible landmark, the navel on `l17-f09` (unit test).
- **Arms and legs** (owner, same day). `scripts/body-limbs.py` measures each limb's edges on every render
  (`renderLimbs.ts`, generated like `renderRings.ts`; a limb hidden against the torso borrows the other
  one's width). A limb is read as a round section turned 30 degrees, so a line `alpha` degrees around it
  lands at `(1 + sin(phi + 30)) / 2` across it; parts turned away are dropped. Deltoid edge, either side of
  the biceps, forearm, outer quad, teardrop, sartorius, knee, inner calf and shin. Limbs keep lines to a
  higher body fat than the abs.
- **Shading, waist, veins** (owner chose all five follow-ups). Lights are stronger and the pec line has a
  broad shadow under it, so muscles read as raised; a shadow down both flanks narrows the waist as he leans
  out; thin blue-grey veins on the forearms, biceps and lower abs below about 10 %. Everything is masked by
  the render's own silhouette, so nothing spills onto the backdrop.
- **Now to goal slider.** With a goal, a slider under the figures morphs the Now figure towards the goal's
  weight and body fat ("On the way", "At your goal"); the scale's readings and tape numbers apply only at Now.
- **Side view** (owner, same day). `body-renders.py --view side` renders the same 16 builds in profile,
  facing right, with the forearms let down so they don't hide the belly (`body-side-*.webp`, about 8 KB
  each, outside the precache like the rest). Made with the `bpy` 5.3.1 module from PyPI and MPFB 2.0.19's
  source folder as a user extension. `body-limbs.py` measures each profile's back and front edge
  (`RENDER_SIDE`), and `sideShapes` places the chest, ab, V, vein, belly, hip, delt, quad and calf lines by
  depth in from those edges. A "Side view" switch swaps both figures; rings are front-only, so their switch
  hides while it is on.
- Only over a loaded render; the schematic fallback is unchanged. The render outline still steps between the
  16 bodies; the face stays a blank egg (D-059: faceless on purpose).

## D-069 - 0.42.6: scale readings from Apple Health, through the Worker (owner, 2027-01-02)

**Why.** The owner bought an Omron KRD-703T body composition scale, which syncs to the OMRON connect app,
and asked for its readings to flow into Philip. The scale sends only to OMRON connect (its manual), OMRON
connect writes to Apple Health, and Omron's data APIs are for registered business partners (Partner API,
US and Europe; OMRON connect Create). A web app cannot read Apple Health, and iOS Safari has no Web
Bluetooth. So the only way in is an iPhone Shortcut, which can read Health samples.

**What.** Offered two routes; the owner picked the automatic one.
- **Shortcut** (`docs/SCALE_SHORTCUT.md`): an automation runs when OMRON connect is closed, finds the newest
  Weight and Body Fat Percentage samples, and POSTs them with their ISO 8601 times to `POST /scale` on the
  Worker, with the same Bearer token as Philip in the cloud.
- **Worker:** a `ScaleInbox` Durable Object (migration v4) keeps one reading per day (date, kg, body fat %,
  when it was measured, when it arrived), dropped after 30 days, 60 days' readings at most. The Shortcut sends no Origin,
  so `POST /scale` is let in on the token alone; `GET /scale` and `POST /scale/ack` keep the Origin check.
  A repeat of the same reading keeps its place, so closing the scale app again does not hand it over twice.
- **App:** `features/scale-sync`. `ScaleWatcher` (background, lazy) pulls on open, on coming back into view
  and on going online (30 s apart at most), writes each day through `logWeight` with `bodyFatSource: 'scale'`,
  shows one toast, and acknowledges what it handled. A day he weighed in on after the scale measured stays
  his (the newer wins), which also stops a repeat from undoing a correction. Settings › Your data › Scale
  from Apple Health copies the address and the token for the Shortcut and can check now.
- Apple Health has no types for muscle %, visceral level, BMR or body age, so those stay in OMRON connect.

**Alternatives.** One tap with nothing leaving the phone (the Shortcut copies the reading, a Paste from
scale button in Philip): the owner chose automatic. A Shortcut opening a Philip URL with the numbers: it
opens Safari, whose storage is not the Home Screen app's. Omron's API: partners only.

**Consequences.** This changes D-034's "no body data on the Worker": date, weight and body fat now wait there
until the app picks them up (deleted on ack, 30 days at most, never logged). The owner redeploys the Worker
once (`cd push-worker && npm run deploy`; migration v4). `WORKER_VERSION` 29, `/health` lists `scale`. No new
dependencies, no schema change, backup unchanged (they are ordinary weigh-ins).
