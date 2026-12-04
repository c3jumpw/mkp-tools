<!--
  README.md — Mission Control
  VERSION HISTORY
    v1  2026-12-04  Initial version.
-->
# Mission Control

A private, phone-first app for one person's 90-day plan: daily habits in
waves, a Top 4 for each day, quests, money (bills, purchases, debts), and an
RPG layer of stats, XP and levels. Claude reads the same data for daily
check-ins and the Sunday review, and writes notes back to the coach log.

- **Address:** https://mission.mkcworkspace.com
- **Hosting:** Vercel project `mkp-tools-mission` (team "C3's projects"),
  Git-linked to `c3jumpw/mkp-tools`, root directory `mission`, framework
  Other, no build step.
- **Data:** Supabase project `mkp-tools` (`gnhrdsndmjswkmcmoamr`), tables
  `mission_*`. Sign-in is the shared mkp-tools account (same email and
  password as PingPath and Circuit Book).

## Files

| File | Job |
|---|---|
| `index.html` | App shell: command bar, tabs, view, sheet, toast |
| `css/app.css` | All styles, light and dark |
| `js/config.js` | Supabase address and publishable key, stats, themes, XP rules |
| `js/logic.js` | Pure rules: dates, held days, streak, waves, XP, bill due dates, weekly line |
| `js/store.js` | Sign-in, loading, saving, local cache |
| `js/views.js` | HTML for Today, Plan, Hero, Quests, Money, sign-in |
| `js/app.js` | Start-up, taps, forms, sheets |
| `js/changelog.js` | Release notes for What's new and the change log |
| `sw.js` | Service worker: network-first app shell |
| `manifest.webmanifest`, `icons/` | Home-screen install |
| `vendor/supabase-2.119.2.js` | supabase-js browser build, pinned and bundled |

## Database

All tables live in `public` with a `mission_` prefix, beside PingPath
(`pingpath_`), Circuit Book (`cb_`) and My PD (`pdl_`). Every row has
`user_id` (defaults to `auth.uid()`); row-level security lets an account
read and write only its own rows, and `anon` has no access.

| Table | Holds |
|---|---|
| `mission_profile` | One row per account: current `wave`, `settings` (subscriber price, purchase cool-off, accountability person), `plan` (the 90-day plan JSON) |
| `mission_routine` | Habits and info rows: time, weekdays, stat, XP, wave, floor |
| `mission_days` | One row per day: `done` (routine id to `full` or `floor`), `top4`, `note` |
| `mission_quests` | Goals with theme, phase (now, next, later), stat, steps JSON, done |
| `mission_bills` | Bills and subscriptions: amount, frequency, due day/month, bucket, split, paid periods |
| `mission_debts`, `mission_debt_payments` | Balances and each payment logged |
| `mission_purchases` | Purchase queue: status queue, approved, bought, dropped; optional level unlock |
| `mission_metrics` | Monthly numbers: credit score, weight, subscribers, monthly income |
| `mission_coach_log` | Notes Claude writes after check-ins and reviews |

The schema was applied as the migration `mission_init_schema`.

**No personal data in this folder.** The repo is public. The owner's plan,
habits, quests and money exist only in the database; Claude loads and edits
them through Supabase, never through code.

## Rules of the game

- A **held day**: every active habit was done in full or at its floor.
- **Streak**: held days back from today; an unfinished today doesn't break it.
- **Waves**: habits carry a wave number. The next wave can start on or after
  its date once 10 of the last 14 days are held. The owner starts it.
- **XP**: full habit = its XP, floor = 60%, Top 4 item = 20, quest step = 10,
  finished quest = 50. Overall level = 1 + floor(sqrt(XP / 90)); stat level
  uses 30.

## Run it locally

Any static server: `python3 -m http.server -d mission 8080`, then open
http://localhost:8080. Sign-in talks to the real Supabase project.
