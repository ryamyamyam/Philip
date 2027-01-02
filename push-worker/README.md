# Philip rest alerts: push Worker (Story 6 §8.2, T-022)

A tiny Cloudflare Worker that sends the "Time's up." notification when a rest timer ends, even with the iPhone locked. An installed iPhone web app can't schedule its own notification; a server has to send the push.

- One Durable Object per device (named by a hash of its push endpoint). It holds at most one pending timer and sets an **alarm** at the rest end. The alarm sends one Web Push.
- It stores only the push subscription and that timer. There is no account, and no food or lift data. Since 0.42.6 it also holds scale readings (date, weight, body fat) until the app picks them up; see the end of this file.
- There are no runtime dependencies. VAPID and the payload encryption use WebCrypto (`src/webpush.js`).
- It runs on Cloudflare's free plan: Workers plus SQLite-backed Durable Objects.
  - A rest timer costs about 2–3 requests (PUT, the alarm, sometimes a DELETE), so a busy workout day is a few hundred requests.
  - Free-plan quotas when this was written (verify on the Cloudflare pricing page before you rely on them): 100,000 Worker requests a day, plus a separate daily Durable Objects allowance.

## API (called by the app)

| Method | Path | Body | Effect |
|---|---|---|---|
| `PUT` | `/timer` | `{ subscription, fireAt, title, body }` | Replaces this device's pending timer. `fireAt` must be within 15 minutes. |
| `DELETE` | `/timer` | `{ endpoint }` | Cancels it. |
| `GET` | `/health` | — | Story 28: public facts for the app's "Check notifications" (version, routes, origin match, start of the public VAPID key, private key set). Any origin may read it. |

**Guards:**
- Only `ALLOWED_ORIGIN` may call the Worker (CORS plus an Origin check).
- Only Apple, Google, Mozilla and Microsoft push endpoints are accepted.
- Text is capped at 120 characters.
- Each device gets 120 requests an hour.
- Requests over 4 KB are refused.

**After Story 28:** redeploy once (`cd push-worker && npm run deploy`) so the app's check finds `/health`.

## One-time setup (owner)

1. **Create a free account** at <https://dash.cloudflare.com/sign-up>. The Workers free plan is enough; no card is needed.
2. **Log in from this folder:**
   ```sh
   cd push-worker
   npx wrangler@4 login
   ```
3. **Make the VAPID keys** (once):
   ```sh
   npm run keys
   ```
   It prints `VAPID_PUBLIC_KEY=…` and `VAPID_PRIVATE_KEY=…`. Keep the private key secret. Don't commit it or paste it into chat.
4. **Edit `wrangler.toml`.** Set `ALLOWED_ORIGIN` to your GitHub Pages origin, for example `https://yourname.github.io` (no path), and `VAPID_SUBJECT` to your Pages URL.
5. **Deploy and set the secrets:**
   ```sh
   npx wrangler@4 deploy
   npx wrangler@4 secret put VAPID_PUBLIC_KEY    # paste the public key
   npx wrangler@4 secret put VAPID_PRIVATE_KEY   # paste the private key
   ```
   Wrangler prints the Worker URL, for example `https://philip-push.<you>.workers.dev`.
6. **Tell the app where the Worker is.** These values are public. In the GitHub repo, go to Settings › Secrets and variables › Actions › **Variables** and add:
   - `VITE_PUSH_URL` = the Worker URL;
   - `VITE_PUSH_VAPID_KEY` = the public key.

   The Pages build passes them to Vite (wired in T-021). Until they're set, Settings › Training › Rest alerts stays hidden.

## Philip in the cloud (Story 11, D-034)

The same Worker can hold your Gemini key and answer Philip's coaching requests, so the phone needs only a pairing token. When every free model is rate limited, a goal-plan request is queued (a `CoachQueue` Durable Object), retried by alarm (5, 15, 30 minutes, then hourly, up to 24 hours) and you get a push ("Philip has your plan.") when it's ready.

| Method | Path | Body | Effect |
|---|---|---|---|
| `POST` | `/coach` | `{ prompt, queue, subscription }` | Tries `GEMINI_MODELS` in order. 200 `{text, model}`; 202 `{jobId}` when queued; 429 when limited and not queued. |
| `GET` | `/coach/job?id=` | — | `{status: waiting \| done \| failed}`. A finished answer is handed over once, then deleted. |
| `GET` | `/coach/ping` | — | Checks the token (no Gemini call). |

**Guards:** `Authorization: Bearer <COACH_TOKEN>` on every `/coach` route (constant-time check), the same Origin check, prompts ≤ 40,000 characters, 60 coach requests an hour. Prompts and replies are **never logged**; a queued one is deleted when fetched, after 48 hours at most. On Gemini's free tier, Google may use prompts to improve its products.

**One-time setup (owner):**
1. Make a pairing token (any 32+ random characters), for example `openssl rand -hex 24`.
2. From this folder:
   ```sh
   npx wrangler@4 secret put GEMINI_API_KEY   # paste your Gemini key
   npx wrangler@4 secret put COACH_TOKEN      # paste the token
   npx wrangler@4 deploy                      # adds the CoachQueue object (migration v2)
   ```
3. Check `GEMINI_MODELS` in `wrangler.toml` against the models your free key can call (the app lists them in Settings › Gemini) and redeploy if you change it.
4. In the app: Settings › **Philip in the cloud** › paste the token › **Pair**. Turn on Rest alerts (Settings › Training) if you want the "plan is ready" push.

Unpair in the same place. The key saved on the phone (Settings › Gemini) still works as a backup.

## Rotating the keys

Run `npm run keys` again. Put the new pair as Worker secrets, update `VITE_PUSH_VAPID_KEY`, and redeploy Pages. Old subscriptions stop working, so turn Rest alerts off and on again in the app.

## Tests

```sh
cd push-worker && npm test
```

The tests use Node's built-in test runner and nothing else:
- the encrypted payload decrypts on the subscriber side (RFC 8291);
- the VAPID JWT verifies (RFC 8292);
- PUT, replace and DELETE work on a fake Durable Object;
- the alarm sends exactly one push;
- the guards hold.

`npx wrangler@4 deploy --dry-run` checks the config and bundle.

## Reminders (Story 23, D-046 addendum)

One `Reminders` Durable Object per device (named by the endpoint hash, like the rest timer). It keeps the app's reminder settings and Philip's lines, which of breakfast, lunch and dinner were logged on each of the last few days, and when the "workout still open" reminder is due. No food or lift data. One alarm: the next due reminder.

| Method | Path | Body | Effect |
|---|---|---|---|
| `PUT` | `/reminders` | `{ subscription, tz, silent, meals: { on, nag, times, lines }, workout: { on, line } }` | Saves the settings (the app sends them on every open, so a new time zone or wording arrives). |
| `POST` | `/reminders/meal` | `{ endpoint, date, meal }` | Breakfast, lunch or dinner was logged that day: its reminders don't fire. |
| `PUT` | `/reminders/workout` | `{ endpoint, lastSetAt }` | "Still lifting?" 30 min after the last ticked set; `null` clears it. |
| `DELETE` | `/reminders` | `{ endpoint }` | Forgets everything (rest alerts turned off). |

- **Meals:** at each meal's time (default 11:00, 14:00, 20:00 in the phone's time zone) if it isn't logged, and again an hour later if it still isn't (when the follow-up is on). A reminder found more than 20 minutes late is skipped, not sent late.
- **Silent:** `silent: true` asks for no sound or vibration; iOS may still follow its own Settings › Notifications.
- **Gone subscription** (404/410 from the push service): the object forgets the settings until the app sends them again.
- **Cost:** about 6 alarms a day plus a few requests per logged meal and workout set, well inside the free plan.

### Deploy after Story 23

The Worker needs a redeploy for the new Durable Object (migration `v3`); no new secrets:

```sh
cd push-worker
npx wrangler@4 deploy
```

## Scale from Apple Health (0.42.6, D-069)

An iPhone Shortcut reads the scale's newest weight and body fat from Apple Health and sends them here; the
app picks them up when it opens. Setup on the phone: `docs/SCALE_SHORTCUT.md`.

| Method | Path | Body | Effect |
|---|---|---|---|
| `POST` | `/scale` | `{ date, weight, weightUnit?, bodyFat?, bodyFatDate? }` | From the Shortcut (no Origin needed). Keeps that day's reading; a repeat of the same one is ignored. |
| `GET` | `/scale` | — | From the app: `{ readings: [{ date, weightKg, bodyFatPct, measuredAt, at }] }`. |
| `POST` | `/scale/ack` | `{ readings: [{ date, at }] }` | From the app: deletes the readings it wrote (only when `at` matches). |

**Guards:** Bearer `COACH_TOKEN` on every route; the Origin check on GET and ack; bodies over 2 KB refused;
30 Shortcut posts an hour. It stores only date, weight, body fat and two times, at most 30 days, never logged.

**After 0.42.6:** redeploy once (`cd push-worker && npm run deploy`). That adds the `ScaleInbox` object (migration v4).
