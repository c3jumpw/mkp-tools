<!--
  README.md — Mission Control
  VERSION HISTORY
    v1  2026-12-04  Initial version.
    v2  2026-12-25  App v3: the coach and check-ins, big goals, weeks, notes,
                    Score, weekly review.
    v3  2026-12-25  App v4: notifications, I'm stuck, check-in history.
    v4  2026-12-25  App v5: original notes, locked in the database.
    v5  2026-12-25  App v6: the coach quotes notes.
-->
# Mission Control

A private, phone-first app for one person's 90-day plan: big goals with
milestones and daily steps, a coach who runs a two-minute check-in every
morning and evening, raw notes, a weekly review, daily habits in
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
| `js/views.js` | HTML for Plan, Hero, Quests, Money, sign-in, tabs |
| `js/notelogic.js` | Pure rules for notes: order, filters, folding, sources |
| `js/noteviews.js` | HTML for Notes: Sort, Original notes, notes on a goal |
| `js/coach.js` | The coach's rules: what he says, the check-in steps, next rep, patterns |
| `js/coachviews.js` | HTML for the Coach screen, check-ins and drill timer |
| `js/coachapp.js` | Runs check-ins, saves answers, reads aloud, drill clock |
| `js/nudges.js` | Which notifications exist and what each says; also used by the sender |
| `js/push.js` | Turns notifications on and off for this device |
| `js/alertviews.js`, `js/alertapp.js` | The Alerts screen and its taps |
| `supabase/mission-push/` | The sender (Supabase Edge Function); not served by Vercel |
| `js/icons.js` | Icon set (Lucide 1.96.0, ISC) and the coach's drawing |
| `js/goallogic.js` | Pure rules for goals: progress, status color, audit, 80/20, what changed, filters |
| `js/goalviews.js` | HTML for Drills, Goals, Score |
| `js/goalapp.js` | Taps, forms and saves for goals, weeks, notes, checklists |
| `js/app.js` | Start-up, taps, forms, sheets |
| `js/changelog.js` | Release notes for What's new and the change log |
| `sw.js` | Service worker: network-first app shell |
| `manifest.webmanifest`, `icons/` | Home-screen install |
| `vendor/fonts/` | Archivo 6.0.0 variable font (SIL Open Font License, included) |
| `vendor/supabase-2.119.2.js` | supabase-js browser build, pinned and bundled |

## Database

All tables live in `public` with a `mission_` prefix, beside PingPath
(`pingpath_`), Circuit Book (`cb_`) and My PD (`pdl_`). Every row has
`user_id` (defaults to `auth.uid()`); row-level security lets an account
read and write only its own rows, and `anon` has no access.

| Table | Holds |
|---|---|
| `mission_profile` | One row per account: current `wave`, `settings` (subscriber price, purchase cool-off, accountability person, creed, reading moments, reusable checklists), `plan` (the 90-day plan JSON) |
| `mission_routine` | Habits and info rows: time, weekdays, stat, XP, wave, floor |
| `mission_days` | One row per day: `done` (routine id to `full` or `floor`; also `g:<goal>:<step>`, `c:<list>:<item>`, `m:am`, `m:pm`), `top4` (may carry `g` goal and `f` focus), `note`, `blocks` (recovery time), `checkin` (`am` and `pm` answers; shape in `js/coach.js`) |
| `mission_goals` | Big goals: one-sentence statement, short nickname, space (MKP, MKC), area, horizon (3m, 1y, 3y), status, deadline, how it's measured, what to give up, obstacles with plans, milestones with chunks, daily steps, story |
| `mission_weeks` | One row per week (its Monday): `priorities` and the weekly `review` |
| `mission_notes` | Raw dated notes: unsorted, in_plan, archived; optional goal; `source` (duet, claude_chat, dayforge, notion, app), `time_known`, `original` |
| `mission_quests` | Goals with theme, phase (now, next, later), stat, steps JSON, done |
| `mission_bills` | Bills and subscriptions: amount, frequency, due day/month, bucket, split, paid periods |
| `mission_debts`, `mission_debt_payments` | Balances and each payment logged |
| `mission_purchases` | Purchase queue: status queue, approved, bought, dropped; optional level unlock |
| `mission_metrics` | Monthly numbers: credit score, weight, subscribers, monthly income |
| `mission_push_subs` | Phones signed up for notifications |
| `mission_push_log` | One row per nudge per day, so nothing goes out twice |
| `mission_coach_log` | Notes Claude writes after check-ins and reviews |

The schema was applied as the migration `mission_init_schema`. Goals, weeks,
notes, recovery blocks and check-ins came with `mission_goals_weeks_notes`.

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
  uses 30. Goal step = 10, reading the manifesto = 5, milestone = 25, goal
  reached = 150.
- **Goal color**: progress compared with time used. Within 5 points green, 15
  yellow, 30 orange, beyond that red. Late milestones are never green. The
  owner can set the color by hand.

## The coach

Rule-based: every line comes from the owner's own record (days logged, goals,
obstacles and the plans written for them). It is not a live AI. The check-ins
with Claude are, and their newest note shows on the Coach screen. Opening
`https://mission.mkcworkspace.com/#checkin` starts whichever check-in is due,
so a message can link straight into it. Tone: direct, never insulting. A miss
gets logged and answered with a next move.

Color has two jobs that never mix: identity (`c-*`, what a thing belongs to)
and status (`h-*`, green to red, always with a word beside it).

## Original notes

Notes brought in from elsewhere are the owner's exact words. The migration
`mission_notes_originals` added `source`, `time_known` and `original`, and the
trigger `mission_notes_lock`: when `original` is true, the text, date, time,
source, owner and the flag itself can't change, and the row can't be deleted
or truncated. State, goal and area can. Notes typed in the app are saved with
source `app` and `original` false, so typos can be fixed.

- A daily routine outside this repo adds notes and spots duplicates by
  `created_at`. Never change `created_at`, and keep the column defaults: it
  relies on them (`duet`, time known, original).
- One goal per note (`goal_id`). A daily step, milestone or weekly priority
  made from a note also carries the note's id as `note`.
- Deleting the owner's login would delete the notes with it, so the lock stops
  that too. Removing an original on purpose takes a migration and the owner's
  yes.

## Notifications

Off until the owner turns them on in Alerts. On iPhone the app must be opened
from its Home Screen icon (iOS 16.4 or later).

- `pg_cron` runs `mission_push_tick()` every 5 minutes. It looks for a nudge
  inside its 20-minute window, in the owner's own time zone, that hasn't been
  handled today, and only then calls the `mission-push` function.
- The function decides what to say with `js/nudges.js`, or stays quiet, and
  sends to every phone. Dead phones are forgotten.
- The signing key and the schedule's password live in Supabase Vault. Neither
  is in this repo, and signed-in accounts can't read them.
- Choices: `settings.push = { tz, show, n: { kind: { on, at } } }`. The
  default times appear twice, in `js/nudges.js` and `mission_push_tick()`:
  change both.
- After changing `nudges.js`, `coach.js`, `notelogic.js`, `goallogic.js`, `logic.js` or
  `config.js`, rebuild and redeploy the function (steps in its header).
- Migrations: `mission_push_notifications`, `mission_push_removed_phones`.

Links a message can carry: `#checkin`, `#review`, or any tab name.

## How the coach uses notes

Still rule-based: he quotes, he never rewords or guesses. The rules are in
`js/notelogic.js`, and they look at the last 7 days of notes that aren't
archived.

- Morning: the newest linked note for each big goal, as an exact quote, with
  one question. Then one unsorted note with no goal: a goal, a step, or leave it.
- Evening: up to 3 lines that read like to-dos (list items, and sentences with
  "need to" or "have to"). Picked ones go on tomorrow's Top 4.
- Each answer is kept in `mission_days.checkin` (`notes`, `ideas`), so nothing
  is asked twice. A note is skipped for the day when today's daily entry in
  `mission_coach_log` repeats five of its words in a row.
- The morning alert may name the day of the note, never its text.

## Run it locally

Any static server: `python3 -m http.server -d mission 8080`, then open
http://localhost:8080. Sign-in talks to the real Supabase project.
