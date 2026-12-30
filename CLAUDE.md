# Philip — working notes for Claude

Every Claude Code session on Philip reads **this file only** at the start. Everything else is read on demand (table below). The repo and these docs are the only shared memory; the code is the source of truth. If a doc contradicts the code, tell Ryan (owner) and fix the doc only when he says so. The previous long version is in `docs/archive/2026-12-16/CLAUDE.md`.

## Startup
1. `git status` and `git branch --show-current`. Never start on a dirty tree you don't own.
2. Find the task: the kickoff prompt Ryan pasted, else `docs/TASK_ASSIGNMENTS.md`. No task → ask Ryan (trivial fixes excepted).
3. State your scope in one or two lines, then start.

## Read on demand (never all of it)
| Your task touches | Read |
|---|---|
| UI or styling | `docs/DESIGN_SYSTEM.md` |
| Data model, backup, routing, sheets, AI, a module's internals | `docs/ARCHITECTURE.md`: only the sections you need (`grep -n '^##' docs/ARCHITECTURE.md`) |
| Nutrition or training numbers | `src/lib/playbook/rules.ts`; `docs/philip/PLAYBOOK.md` by section |
| Something that might reverse a past choice | `docs/DECISIONS_INDEX.md`, then that entry in `docs/DECISIONS.md` |
| Shared files, file ownership, git rules | `docs/DEVELOPMENT_RULES.md` (§2 lists the shared files) |
| Test strategy, Definition of Done | `docs/QA_STRATEGY.md` |
| Current state and what's next | `docs/ROADMAP.md` (short) |
| Several sessions at once | `docs/AGENT_ROLES.md`, `docs/DEVELOPMENT_WORKFLOW.md` |
| The QA & Feedback module | `src/modules/qa-feedback/README.md` |

**Reading big files:** never read `DECISIONS.md`, `ARCHITECTURE.md` or `PLAYBOOK.md` whole. For source files over ~30 KB (`views/workout/SessionView.tsx`, `views/workout/ExerciseCard.tsx`, `lib/training/trainingBackup.ts`, `views/TargetsView.tsx`), `grep -n` for the function and read only that range.

## Stack & constraints
- React 19 + TypeScript (strict) + Vite 7, plain CSS with tokens, Dexie 4 (IndexedDB) + `useLiveQuery`.
- No backend, no auth, no paid services; single user, single device; GitHub Pages. One exception (D-028, D-034): the owner's free Cloudflare Worker in `push-worker/` (rest alerts, Philip in the cloud).
- Gemini is optional; the app stays fully usable without it. Never commit API keys (key lives in `profile.geminiKey` or the Worker secret `GEMINI_API_KEY`).
- Never hardcode or seed the owner's body stats.

## Owner approval required (ask Ryan first)
Changing safety rules in `src/lib/targets.ts` · bumping backup `schemaVersion` (stays 1) · deleting files · adding or upgrading dependencies · reversing anything in DECISIONS.md.

## Conventions
- Strings: `src/i18n/en.ts` via `t()`; lazy-screen strings in `src/i18n/lazyEn.ts`; packs `goal.ts` (`tg()`), `learn.ts` (`tl()`); feature strings inside the feature. Dates/numbers via `src/lib/format.ts`.
- Dates are local `YYYY-MM-DD` (`src/lib/date.ts`); never `toISOString()` for dates. Metric storage; daily totals computed, never stored.
- Target plans and `tmHistory` are append-only.
- Data access through `src/db/repo.ts`; calculations in `src/lib/*`; Gemini only in `src/services/foodAnalysis/gemini.ts`. AI results are never saved without the review sheet.
- Playbook numbers live only in `src/lib/playbook/rules.ts` (cited by PB ID). Advice outside it is labelled "Outside my core playbook:".
- No `any`, no suppressed TS errors, small components, no UI libraries.
- UI (D-022): tokens only (`src/styles/tokens.css`), reuse `src/components/`, pixel font ≥15px, one slate button face, `pm-` classes, tabular numerals (`.num`), touch targets ≥44px, labels wrap. Home and Meal log fit 393×793 without scrolling.
- Copy: Philip's voice (charming, direct, campy coach, never scolds, short; D-020, D-032). Errors, data loss, delete/replace, safety, pain and backup text stay plain. Never comment on body, weight or appearance; nothing sexual. **No emoji in copy** (D-023, enforced by `src/i18n/en.test.ts`).
- Feature modules (D-051): new features go in `src/features/<name>/`; top-level files are public, subfolders private (`src/features/features.test.ts`).
- `src/modules/qa-feedback/` never imports Philip code; its strings live in `ui/strings.ts`, its styles use `qa-` classes; wiring in `src/qaFeedback.config.ts`.

## Version
`package.json` version = `0.<story>.<build>`, and it must never go backwards - the owner reads it in Settings to confirm a deploy landed. Where a story ships out of order (Story 42 shipped as 0.42.1 before Story 41 was built), the later story takes the next free number above it (Story 41 is 0.43.x). A new story starts at `.1`; a later build of the same story adds one. Bump `package.json` and `package-lock.json` in every story or fix batch that ships.

## Commands and test output (keep it small)
Three gates (Story 42, D-065). Do not run gate C to check a single change.
- **A, every edit:** `npm run typecheck` (plain `tsc -b`, so the build info is reused) and `npx vitest run <changed or related test files> --reporter=dot`.
- **B, every sub-version:** `npm run verify:smoke` - build, size, all unit tests, and the `@smoke` e2e set on WebKit (14 tests, the ones that would catch a broken app).
- **C, before a merge or push only:** `npm run verify` - build once, then all 402 tests across both projects in one run.
- `npm run build` already runs `tsc -b`; do not run `npm run typecheck` beside it in gates B and C.
- `playwright.config.ts` no longer builds in `webServer`, so `npx playwright test` on its own serves whatever is in `dist/`. Build first, or use the `verify` scripts.
- A single spec: `npx playwright test e2e/<spec>.spec.ts --project=webkit-iphone --reporter=line`.
- Pipe long runs through `| tail -40` and report failures only, not passing lists.
- WebKit (`--project=webkit-iphone`) runs on the Mac. `node_modules` is built for macOS: a Linux sandbox needs its own clone and `npm ci`.

## Keeping docs small (end of every story)
- DECISIONS.md: the full entry, plus **one line** in `DECISIONS_INDEX.md`.
- ROADMAP.md: **one table row**. No commit lists, no budget figures.
- ARCHITECTURE.md: update the sections that changed; add a short section only for something new.
- TASK_ASSIGNMENTS.md: the row's status. Move finished tasks to the archive when it grows past a screen.

## Session habits
- One story per session. If asked to start another, suggest `/clear` first.
- Kickoff prompts name files, functions and constants; work from them instead of exploring.
- Use plan mode only for stories that touch several modules.

## Known issues (open)
- Real iPhone not yet verified (T-003): synthetic swipe, offline reload, clipboard, camera, share sheet, Dynamic Type, VoiceOver.
- Live Gemini: only "What should I eat?" confirmed; photo/text analysis, invalid key and rate limit unchecked (T-004).
- QA voice capture is off (OBS-7E209B, D-036); keyboard dictation is the voice path.
- WebKit e2e uses `serviceWorkers: 'block'` (WebKit's `page.route()` misses SW-controlled fetches).
- Story 29 (D-052): the SW precaches only the shell, the entry and the workout screen; other screens cache on first online open and say so plainly offline.
- Story 29: setup's unit switches default to lb on a US-English locale (Playwright too); e2e specs typing kg lifts call `liftsInKg(page)` first.
- SW cache matching doesn't ignore `Vary` (T-006).
