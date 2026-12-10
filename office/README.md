<!--
  README.md — MKC office
  VERSION HISTORY
    v1  2026-12-10  Initial version.
    v2  2026-12-10  Address moved to mkp-office.mkcworkspace.com.
    v3  2026-12-10  Mission Control wired in; Claude-only rule for plan data.
-->
# MKC office

MK's virtual office. Two assistants live here, Pia (personal) and Sloane
(executive), plus any bot recruited at the hiring desk. Tap a team member,
press the plus, then talk or write. Finishing a conversation produces a slide
recap: topics, questions and answers, updates for approval, context still
needed and next steps. Approved updates are applied in ClickUp. Everything is
kept in Supabase so the team remembers it.

- **Address:** https://mkp-office.mkcworkspace.com
- **Hosting:** Vercel project `mkp-tools-office` (team "C3's projects"),
  Git-linked to `c3jumpw/mkp-tools`, root directory `office`, framework
  Other, no build step. Server functions are the files in `api/`.
- **Data:** Supabase project `mkp-tools` (`gnhrdsndmjswkmcmoamr`), tables
  `office_*`. Sign-in is the shared mkp-tools account.

## Environment variables (Vercel project settings; never in this repo)

| Name | Needed | What it turns on |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Voice (hearing what was said) and the Gemini models |
| `CLICKUP_TOKEN` | Optional | Task lists in the office, and approved updates applied straight away |
| `ANTHROPIC_API_KEY` | Optional | Claude Sonnet and Opus in each team member's model menu, and Mission Control for Pia and Sloane |
| `GEMINI_MODEL`, `GEMINI_MODEL_FAST`, `GEMINI_MODEL_PRO` | Optional | Override the Gemini model behind each level |

After adding or changing one, redeploy the project.

## Files

| File | Job |
|---|---|
| `index.html` | Shell: sign-in gate, people, team, lists, the sheet |
| `app.css` | All styles, light and dark |
| `app.js` | Everything the browser does: sign-in, conversations, voice, recap deck, hiring desk |
| `api/_lib.js` | Sign-in check, JSON replies, Gemini and Claude behind one interface |
| `api/config.js` | What is switched on (models, voice, ClickUp); never returns a key |
| `api/turn.js` | One conversation turn, typed or spoken |
| `api/recap.js` | Turns a finished conversation into the slide recap |
| `api/clickup.js` | The only door to ClickUp: team lists, one item, approved changes |
| `vendor/supabase-2.119.2.js` | Supabase client, same copy Mission Control uses |

## Database

All tables are in `public`, prefixed `office_`, with the "own rows" policy
and `anon` revoked. Migrations: `office_app_tables`, `office_staff_registry`.

| Table | Holds |
|---|---|
| `office_members` | Who may use the app. The server functions refuse anyone else. |
| `office_conversations` | One row per conversation; `recap` is filled when it is finished |
| `office_messages` | The transcript, turn by turn |
| `office_actions` | Updates proposed from a conversation: pending, queued, done, failed or skipped |
| `office_settings` | Which model each team member is on and until when; voice replies on or off |
| `office_staff` | The team registry: every recruited bot, where it runs, its tools, schedule and rules |

## Mission Control

The office reads Mission Control's `mission_*` tables under the same
sign-in. The Mission Control tile shows today's habits, Top 4, quests in
play, bills due and the latest coach note. Ticking a habit or changing the
plan still happens in Mission Control (https://mission.mkcworkspace.com).

- **Who sees it.** Pia gets the plan and the money. Sloane gets the plan
  without the money. Recruited bots get neither.
- **Claude only.** The plan is attached to a turn only when Claude is
  answering it. With `ANTHROPIC_API_KEY` set, Claude Sonnet is the default
  for Pia and Sloane. Put one of them on Gemini and the plan is withheld
  for new conversations. A conversation that has already carried the plan
  stays on Claude, and its recap is recalled only to Claude. The server
  enforces this too: `api/turn.js` drops the plan from any turn that is
  not private, and refuses a private turn when no Claude key is set.
- **Voice.** A spoken turn is written down by Gemini, which receives the
  recording and nothing else. Claude then answers with the plan.
- **The one write.** A recap of a check-in or review can carry a coach
  note. It is added to `mission_coach_log` only when the person taps Save.

## How voice works

Talk records from the microphone in the browser, converts it to a small
16 kHz WAV, and sends it to `/api/turn`. Gemini writes down what was said
and, on a Gemini model, answers in the same call. The reply is read aloud by
the device's own voice when "Voice replies" is on. Recordings stop at about
70 seconds. Nothing is recorded unless Talk was tapped.

## The team contract (every bot, wherever it runs)

A bot is on the team when it has a row in `office_staff` and reports its
runs to the ClickUp Run Log as `CODE · job · checked A, B · N waiting · ok`.
That holds for bots built on Claude and for bots built on outside tools. The
hiring desk writes this contract into the build prompt it produces.

## Known limits

- Without `CLICKUP_TOKEN`, approved updates are saved as "queued" and the
  task lists stay empty.
- The assistants answer from the data the office holds. Mail, calendars, the
  CRM and DayForge are not linked to this app yet.
- The assistants cannot tick habits, set the Top 4 or edit quests. Streaks
  are counted over the last 45 days.
- Turn-based voice: tap Talk, speak, tap Send. Hands-free conversation is a
  later step.
