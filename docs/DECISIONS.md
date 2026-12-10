# Decision log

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
- **Date:** 2026-11-02 · **By:** Ryan (owner) · **Status:** Accepted — shipped (`0cdd351`); Take photo removed by D-022

### D-018 — Units switch and 1-month target on the Targets page
- **Decision:** A metric ⇄ imperial switch lives in the calculator (still also in Settings › Units); switching converts typed values. Lose/Gain shows a 1-month target weight at the default safe pace with a “Use it” button. `SAFETY` is unchanged.
- **Reason:** Owner feedback (2026-11-02).
- **Alternatives:** Units only in Settings; free-form target weight only.
- **Consequences:** Suggestion uses `resolveRate()`; no new safety rules.
- **Date:** 2026-11-02 · **By:** Ryan (owner) · **Status:** Accepted — shipped (`0cdd351`)

### D-019 — Gemini 3+ uses the default temperature
- **Decision:** Omit `temperature` for Gemini 3 and later; keep 0.2 for older models. Suggestions retry once on an unreadable reply; errors show the raw message.
- **Reason:** Google advises keeping Gemini 3 at the default temperature; low values can make replies loop and get cut off. Owner reported “What should I eat?” not working.
- **Alternatives:** Keep 0.2 everywhere.
- **Consequences:** Gemini 3 numbers may vary a little more between calls; the review step still applies (D-006). Root cause of the owner's failure unconfirmed until live-key test (T-004).
- **Date:** 2026-11-02 · **By:** Owner feedback round session · **Status:** Accepted — shipped (`0cdd351`)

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
