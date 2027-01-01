<!--
  README.md — Office MKP
  VERSION HISTORY
    v1  2026-12-10  Initial version.
    v2  2026-12-10  Address moved to mkp-office.mkcworkspace.com.
    v3  2026-12-10  Mission Control wired in; Claude-only rule for plan data.
    v4  2026-12-10  Recorder with pause, resume and delete; key check at start.
    v5  2026-12-10  App icon; Office / Team layouts; person sheet with ⋯ menu and tabs.
    v6  2026-12-10  Checks and balances: second-assistant review, read-back, Checks board.
    v7  2026-12-10  Staff sync: bring in existing assistants, home lists, playbooks; transitions.
    v8  2026-12-10  Operations: CRM accounts by Sloane, Reports, Team checklists, Activity, access.
    v9  2026-12-11  MKC Core: lists read from Core's copy when OFFICE_CORE_KEY is set.
    v10 2026-12-11  Team hub: Chief of Staff seat, role templates, Grok platform, live feed, Directives.
    v11 2026-12-11  Bot loop: bot-to-bot directives, coach and bot creator seats, the Grok bridge.
    v12 2026-12-11  The browser desk for Grok (api/desk.js), supervisor keys, review events.
    v13 2026-12-12  Run sheet on the org chart; member popups and pending badges in the Office view.
    v14 2026-12-12  Renamed Office MKP; faster start; long caching for vendor/ and icons/.
    v15 2026-12-12  Activity hub, office_runs and office_jobs (office_activity_hub).
    v16 2026-12-12  Latest discussion on each bot's card; the end-of-chat recap rule.
    v17 2026-12-12  Waiting on you from everywhere, once each; request intake and office_routes.
    v18 2026-12-12  A Talk button on every popup, beside Open desk.
    v19 2026-12-12  Each bot's Claude Duet channel in its own field, office_staff.chat_link.
    v20 2026-12-12  Front row of peers under MK; desks that grow with the team; office_staff.waits_on.
    v21 2026-12-15  The Hanger: finds, briefs, the approval gate and the trail (office_hanger); four Hanger tools.
    v22 2026-12-15  The Grok kit on each bot's page; log_run through the Hanger (office_bridge_run).
    v23 2026-12-15  The rule book in the Hanger (office_rules): everyone's, each team's and each bot's rules.
    v24 2026-12-15  The team contract on MKC Core: routing map and office_log_run, no ClickUp Run Log.
    v25 2026-12-15  Needs you: one inbox for every question and approval; an item's activity; answers in sync with Claude Duet (office_needs_you, MKC Core sql/025).
    v26 2026-12-15  World: a third layout, a top-down pixel office (world.js) with the asset standard in WORLD.md.
    v27 2026-12-15  World: lighting by the hour, team rugs, the plaque, filing drawers, the Hanger's lamp; lighter drawing.
    v28 2026-12-15  World: room signs, the minimap (Map button), names over walkers, the walk marker, a typing text box.
    v29 2026-12-15  World: a talk with each bot, the Start menu, My look, live speech bubbles, the run board screen.
    v30 2026-12-15  World: the wall ticker, run counts in a talk, the tool shelf, cones on desks being built, MK's spot kept.
    v31 2026-12-18  World: full screen with the sheet beside it, keys to walk, run, open and zoom, and a Controls page.
    v32 2026-12-19  Office 3.0 phase 0: Pia and Sloane may have a profile row in office_staff (migration office_lead_rows); Sloane is Executive Director.
    v33 2026-12-19  Office 3.0 phase 1: the Scorecard tile and office_scorecard (migration office_scorecard).
    v34 2026-12-19  Office 3.0 phase 3: the Action book in the Hanger, office_action_book and office_dispatch (migration office_playbook).
    v35 2026-12-20  Tools: a Tools tile and sheet with shortcuts to every MKP and JTG tool, and kiosks for them in the World; office lights on by default; a friendlier text box.
    v36 2026-12-20  World art pass 1: people 16 by 24 with larger heads and faces, round badges, a lighter floor (world.js v8, WORLD.md v8).
    v37 2026-12-20  World art passes 2 and 3 (furniture, shadows, daylight, rugs, the run card), the bots' pixel faces on the Office and Team layouts, chunkier cards; the action book's starter rows match what is live (world.js v9, app.js v40, app.css v27, WORLD.md v9).
    v38 2026-12-22  In sync: Pia's and Sloane's sweeps in the Activity hub, office_sources and office_sweeps (migration office_sweeps). Item descriptions show their Markdown.
    v39 2026-12-23  Question cards with choices to tap, Yes and No on approvals, and the new asking rules in playbooks.
    v40 2026-12-23  Mail day: page Pia and answer Needs you as a stack of cards (app.js v43, world.js v10, app.css v30; no database change).
    v41 2026-12-24  The daily sync and two boardrooms (app.js v44, world.js v11, app.css v31, WORLD.md v11; migration office_meetings).
    v42 2026-12-24  The CRM is in MKC Core: no old CRM app, no accounts made in ClickUp (app.js v45).
    v43 2026-12-26  The library: AI chats on labeled shelves and a Studies tab for My PD (app.js v46, world.js v12, app.css v32, WORLD.md v12; migration office_library).
    v44 2026-12-26  Tools can also come from the routing map: a row of kind tool-<key> (app.js v47).
    v45 2026-12-26  The library's phone layout: an opened chat fits the screen (app.js v48, app.css v33).
    v46 2026-12-28  The building: a floor for each kind of work, a lift, the Building sheet, In test (app.js v49, world.js v13, app.css v34, WORLD.md v13; migration office_floors).
    v47 2026-12-28  A bot whose runs fail says so in red beside its state, which now reads Active (app.js v50, app.css v35).
    v48 2026-12-28  A quick lift ride between floors on both layouts, and all floors at once (app.js v51, world.js v14, app.css v36, WORLD.md v14).
    v49 2026-12-28  MK answers the gate's asks in MKC Core too (migration office_gate_core, MKC Core sql/055); an ask says where it was answered (app.js v52).
    v50 2026-12-28  Sloane looks things up while you talk; message bubbles keep their full height; a conversation opens at its newest message and keeps its order (app.js v53, app.css v37, api/_look.js v1, api/_lib.js v9, api/turn.js v6, api/clickup.js v10).
    v51 2026-12-28  Do it: Sloane puts a change on a card in the chat, and MK's tap makes it (app.js v54, app.css v38, api/_propose.js v1, api/turn.js v7, api/recap.js v5, api/review.js v3).
    v52 2026-12-28  A waiting ask can be taken back with a reason (migration office_gate_withdraw, app.js v55).
    v53 2027-01-01  A chat in the library can carry its client, and MKC Core lists it on that client's page (migration office_library_clients).
-->
# Office MKP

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

## The building

The office is a building with a floor for each kind of work: Lobby and
operations, Revenue, Attention and media, Client delivery, and Tech. The floors
are rows in `office_floors`, not code.

- **Who sits where.** `office_staff.floor` names a member's floor. When it is
  empty the office takes the first floor (lowest level) one of whose `words` is
  in the member's title, else the lobby. Pia and Sloane always sit in the lobby.
  The team is read again with every refresh (90 seconds), so a new row gets its
  desk without a reload or a code change.
- **Desks.** A floor shows open desks up to its `desks` number, always one at
  least, and adds rows as it fills. An open desk opens the hiring desk with that
  floor chosen.
- **Moving.** In the World: the floor buttons over the screen, the lift, PageUp
  and PageDown, or Start, Floors. In the Office layout: the same buttons. The
  Team layout groups the cards by floor. The device remembers the floor. The ride
  takes under a second and never holds up a tap; under reduced motion there is none.
- **All floors at once.** The All button beside the floors (C in the World) shows
  the building cut open: every floor, who sits there, how each one stands and what
  waits on MK. A tap on a floor or a person goes there; All again or Escape goes back.
- **How someone stands.** Active, In test, Being built or Paused, in words on
  every card and by the nameplate's color in the World. In test is
  `office_staff.in_test`: the member drafts and saves only. Paused wins over it.
  A red mark beside it (Failing, Missed a run, Gone quiet) means its runs need a look.
- **What runs them.** Claude, Grok or another tool, from `platform`: a chip on
  the cards, a C, G or T on the desk.
- **The Building sheet** (the Building tile, a floor's board, the lift) lists
  every floor from the top down with who sits there and how many desks are open.
- **A new floor** is one row with look `plain`. The looks `revenue`, `media`,
  `delivery` and `tech` choose what stands in the front room; `lobby` is the
  floor with the offices, boardrooms, records room, front desk and library.

## Layout

Three layouts, switched at the top and remembered on each device:

- **Office**: an illustrated room. The front row holds the leads side by
  side: Pia and Sloane (Operations Director; Rowan, the chief of staff, was
  merged into her on 2026-12-14). They are peers: each
  reports to MK, and everyone else reports to one of them. Under each lead
  is their team's pod, one desk per member in rows of three, with the empty
  chair (hiring) in the next free slot of the smallest pod. The pods are drawn
  from `office_staff` by `reports_to`, so a new hire gets a desk under its
  manager by itself; the room grows taller as rows are added and MK's desk,
  with the to-do pad and the in-tray, moves down under the longest pod. The
  wall holds the Mission Control whiteboard, the hub light, the Team log clock,
  the org chart and the head count. Every object opens its part of the office.
  On a wide screen the room and the open sheet sit side by side.
- **Team**: cards for the three leads, the team strip (grouped by lead) and
  the list tiles.
- **World**: a top-down pixel office in the style of an old handheld game,
  drawn in code by `world.js` (original art; the standard is `WORLD.md`).
  Pia's office, Sloane's office, the small and the large boardroom sit along the top; the
  open floor has a desk with a nameplate for every bot, each team in its
  own columns on a rug with its lead's name (Pia's on the left), and a
  spare desk (Help wanted, the hiring desk); the
  records room (email accounts filing cabinets and the phones), MK's desk
  with the Needs you tray and the Hanger's bay door are along the bottom.
  Each bot's pose comes from live data: typing when it reported in the
  last 15 minutes, a red x when it is failing or missed a run, an amber !
  when something of its own waits on MK, asleep when paused and during
  quiet hours (midnight to 6 am Eastern), see-through while it is still
  being built. Light follows the Eastern hour: daylight, then dusk and night
  lit by the ceiling lamps, working monitors, screens and MK's desk lamp;
  in quiet hours the lamps go off. The Hanger's lamp blinks while asks wait
  at the gate, and a filing drawer slides out while a bot files. Bots get up for the work their tools
  imply (the filing cabinets for Gmail, the phones for Quo, the server rack
  for the technical assistant, the large boardroom's screen for Fathom, Mission Control for Pia's
  team), report to their lead's desk when a run finishes, take a draft to
  MK's tray, and walk to each other's desks when one sends the other a
  directive. MK walks with a tap, the pad or the arrow keys; A (or Enter)
  opens whatever MK faces, B shows Needs you. A room's name slides in as
  MK enters it, a marker shows where he is headed, and walking bots carry
  their names. The Map button (top right of the screen, remembered on the
  device) shows the whole floor in the corner with everyone's state; tap it
  to walk there. Sloane walks to the large boardroom's screen when a run starts.
  December brings a holiday tree; winter puts snow on the windows.
  A (or a tap) on a bot opens a little talk in the text box: its state,
  last line, what waits on MK and its next run, with Open desk, Chat (its
  Claude channel, or a written conversation here) and Close. Start (or M)
  opens the menu: Needs you, Go to a person, every list, My look (MK's
  skin, hair, style and shirt, kept on the device) and the map. When a bot
  starts, finishes, drafts or fails, it says so in a pixel bubble for a
  few seconds; a sign slides in when something new needs MK. The
  large boardroom's screen shows today's run board, one square per run, and its
  text box counts what is done, due, to come and missed. Seated bots blink.
  The ticker on the corridor wall turns every 5 seconds through what waits
  on MK, the next run, today's runs done and bots that need a look. A talk
  also says where the bot runs and its runs today and this week. The team
  chart gives the head count, the server rack the week's runs, and the tool
  shelf in Pia's office the tools the team uses. A desk still being built
  carries a cone. MK starts where he last stood on the device; a sign marks
  the day every run is done. A hidden list gives keyboard
  and screen-reader users every person and place. The world moves only
  while it is on screen and the tab is visible; under reduced motion it
  draws still frames and moves are instant. It draws about 30 frames a
  second while someone walks, about 8 otherwise, and none when scrolled out
  of view. On a wide screen it sits beside the open sheet. On a desktop the
  Full screen button (or F) fills the screen with the World and the sheet;
  arrows or WASD walk and keep walking while held, Shift runs, Enter opens,
  B shows Needs you, 1 to 4 pick a talk's choice, M, G and N open the menu,
  Go to and the map, P pages Pia for Mail day, + and - zoom, and ? lists every key. F or Escape
  leaves. A quiet Controls link beside Start says what every button, tap
  and key does.

The **Org chart** hangs on the wall and is also a tile in the Team layout.
It draws MK on top, the three leads side by side on one row under him, then
each lead's team as its own tree, all from `office_staff` (who reports to
whom, where each one runs, and who is still being built), so a new hire
shows up on its own. A member that waits on MK says so in plain words on
its card (`office_staff.waits_on`, also on its popup and its Setup tab, and
editable in Edit profile). Tap anyone to open their desk. Its last
line counts the seats and the floors, and opens the Building sheet.

The org chart also carries the **run sheet**: every member's runs for a day
(today by default, or any of the next six), with the time, what the run does
and whether it reported (a Run Log entry or a live event within three hours of
the start). Each member's next run shows on its card, and the wall label names
the next run in the office. It is read from each member's Schedule line
(Edit profile), written like "Weekdays at 7:39 am for the morning brief;
Fridays at 1:10 pm for the report; builds when asked". Pia's and Sloane's
shared routine is written in `app.js`.

In the Office view, tapping Pia, Sloane or a bot's frame opens a **popup**:
its face, then one message bubble per item waiting on MK (changes to approve,
recap questions, Daily Sync items, and its drafts, flags and failures from the
hub). Each bubble can be acted on (answer in place, open the recap, open in
ClickUp or on the desk) or skipped. A red **badge** above each one counts
those items. Skipping is remembered on that device for three weeks and never
removes the item from the member's Requests tab. Beside **Open desk**, a **Talk** button
starts a talk in one tap: it opens the member's chat in Claude when one is
set (as the desk does), otherwise it opens the desk and starts a talk there.

A team member's sheet leads with the Plus (or the open conversation).
Model, timer and spoken replies sit behind ⋯; a dot on ⋯ means a temporary
model switch is running. Requests, projects, runs, history and the job
description are tabs (a recruited bot also has Setup, with its build
prompt).

Transitions are short and calm: the sheet glides in when a new part of the
office opens, tabs and menus fade in, new messages slide in, and buttons and
office objects respond to a press. All of it is off when the device asks for
reduced motion.

## Environment variables (Vercel project settings; never in this repo)

| Name | Needed | What it turns on |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Voice (hearing what was said) and the Gemini models |
| `CLICKUP_TOKEN` | Optional | Task lists in the office, and approved updates applied straight away |
| `OFFICE_CORE_KEY` | Optional | Reads the lists from MKC Core's copy instead of ClickUp, and sends approved changes through Core. The same value (32 characters or more) goes on Frontrow Manager (`jtg-tools-frontrow-manager`). CRM accounts and the second assistant's checks still use `CLICKUP_TOKEN` |
| `MKC_CORE_URL` | Optional | MKC Core's address, if it ever moves from https://frontrow-manager.mkcworkspace.com |
| `ANTHROPIC_API_KEY` | Optional | Claude Sonnet and Opus in each team member's model menu, and Mission Control for Pia and Sloane |
| `GEMINI_MODEL`, `GEMINI_MODEL_FAST`, `GEMINI_MODEL_PRO` | Optional | Override the Gemini model behind each level |

After adding or changing one, redeploy the project.

## Files

| File | Job |
|---|---|
| `index.html` | Shell: sign-in gate, people, team, lists, the sheet |
| `app.css` | All styles, light and dark |
| `app.js` | Everything the browser does: sign-in, conversations, voice, recap deck, hiring desk |
| `world.js` | The World layout: map, code-drawn people and objects, live moods, the pad; reads only what `app.js` hands it |
| `WORLD.md` | The standard for the World's art: grid, palette, poses, frames, timing, emotes and the sprite spec |
| `api/_lib.js` | Sign-in check, JSON replies, Gemini and Claude behind one interface |
| `api/config.js` | What is switched on (models, voice, ClickUp); never returns a key |
| `api/health.js` | Whether each provider accepts its key, checked when the office opens |
| `api/turn.js` | One conversation turn, typed or spoken |
| `api/_look.js` | Sloane's look-ups during a conversation: a fixed list, all of them reading only |
| `api/_propose.js` | Checks a change Sloane proposes during a conversation and describes it for the card; changes nothing |
| `api/recap.js` | Turns a finished conversation into the slide recap |
| `api/clickup.js` | The only door to ClickUp: team lists, one item, approved changes, each read back after it is made |
| `api/_crm.js` | The old CRM's list and field ids, kept only to check account proposals made before Dec 24, 2026 |
| `api/review.js` | The second assistant's check of proposed changes (reads ClickUp through `clickup.js`, never writes) |
| `api/bridge.js` | The JSON door for outside tools: with its own bridge key in a header or POST body, a bot reads its desk and writes its events (and, with a supervisor key, asks a teammate) |
| `api/desk.js` | The browser door for Grok bots: `/api/desk?k=<key>` is a script-free page with the bot's profile, playbook, open directives and, for a supervisor, the team's last two days; links and forms on it log events and ask teammates |
| `api/_bridge.js` | Shared by the two doors: the database call, the key shape, event kinds and field limits |
| `vendor/supabase-2.119.2.js` | Supabase client, same copy Mission Control uses |

## Database

All tables are in `public`, prefixed `office_`, with the "own rows" policy
and `anon` revoked. Migrations: `office_app_tables`, `office_staff_registry`,
`office_actions_review`, `office_staff_sync`, `office_ops_v2`, `office_team_hub`,
`office_bot_loop`, `office_activity_hub`, `office_staff_retired`, `office_hanger`, `office_bridge_run`, `office_rules`, `office_needs_you`, and (once approved) `office_lead_rows`, which lets Pia (`pa`) and Sloane (`ea`) each keep one profile row in `office_staff`: the row fills in their built-in seats and never adds a desk, and `office_bot_health()` counts them once. `office_scorecard` (once approved) holds the JTG Friday scorecard: one row per week (the Friday it closes) and metric (`leads_added`, `followups_sent`, `deals_moved`, `posts_out`, `invoices_paid`, `approved_unedited`), with the value, what was due, the source in one line and the bot that logged it; bots write it with `office_log_score()`, and the Scorecard tile reads it with Sloane's midday sweeps (their `waiting` count is Needs you at noon). `office_action_book` (once approved, migration `office_playbook`) is the action book: one row per action with its `owner` and `fallback` (a bot's code, or `mk`, `duet`, `builder`), `channel`, `mode` (`does`, `drafts`, `builder`, `mk`), `how`, four flags (`needs_login`, `sensitive`, `needs_desktop`, `unattended`) and its dispatch `label`; `office_dispatch` is the label lookup (label, who runs it, where it is filed). MK keeps both in the Hanger's Action book; bots read them and never change them. The label goes on the MKC Core item as a tag (`core.office_file`'s `p_tags`, jtg-tools `frontrow-manager/sql/029`). `office_sources` and `office_sweeps` (once approved, migration `office_sweeps`) keep the two leads in step: a source is one place to check, with its `lane` (`work` for Sloane, `personal` for Pia), `how`, and `max_hours` it may go unchecked; a sweep is one check of a lane. `office_sweep_start(user, lane)` gives the time since the lane's last sweep, its sources, what the office recorded since then and the other lead's last sweep; `office_log_sweep()` closes it, and refuses a source that is not on the lane's list. MKC Core's side of the feed is `core.office_changes(since, lane)` (jtg-tools `frontrow-manager/sql/035`). `office_meetings` (once approved, migration `office_meetings`) holds the daily sync: one row per weekday with its time, each lead's lines (`agenda`, keyed `pa` and `ea`), how many things waited on MK, and when he joined or passed; the leads write it with `office_sync_note()`, and the time comes from `office_settings` (`data.sync`). Bots read `office_sources` and never change it. `office_library_labels`, `office_library_chats` and `office_library_notes` (migration `office_library`) hold the library; see The library. `office_floors`, `office_staff.floor` and `office_staff.in_test` (migration `office_floors`) hold the building; see The building. `office_core_door` (once approved, migration `office_gate_core`) holds one fingerprint: the key MKC Core's server uses to read the asks waiting at the gate and write MK's answer (`office_core_gates()`, `office_core_gate_answer()`, `answer_source` `core`). The key is made and kept in MKC Core's vault and no person sees it. Their SQL is kept in `migrations/` for
review before it is applied.

| Table | Holds |
|---|---|
| `office_members` | Who may use the app. The server functions refuse anyone else. |
| `office_conversations` | One row per conversation; `recap` is filled when it is finished |
| `office_messages` | The transcript, turn by turn |
| `office_actions` | Updates proposed from a conversation: pending, queued, done, failed or skipped; the second assistant's `review`; `verified_at` or `verify_note` from the read-back; `detail` for structured changes (a CRM account's fields, then its id and link) |
| `office_settings` | Which model each team member is on and until when; voice replies on or off |
| `office_staff` | The team registry: every bot, where it runs, its tools, schedule and rules, who it reports to, its `playbook`, its ClickUp `home_list_id`, whether it was hired here or onboarded (`source`), its `checklist`, and the client CRM account its work is recorded on (`client_account_id`, `client_name`). `reports_to` is `pa`, `ea`, `cos` (the Chief of Staff) or, for the Chief of Staff alone, `mk`. `platform` may be `grok` after `office_team_hub` |
| `office_events` | The hub's live feed (after `office_team_hub`): one short line per thing a bot does (`kind` start, step, draft, done, fail, flag, ack, or after `office_bot_loop` review), with its job, an entity code and an office task id. Realtime is on, so the office shows each one as it arrives |
| `office_directives` | Updates MK posts to one bot, one team (`team:pa`, `team:ea`, `team:cos`) or `all`, and (after `office_bot_loop`) updates bots post to each other: `from_who` is the sender, `parent_id` the directive it passes on, `hops` how deep the chain is. Open until closed; a bot marks one read with an `ack` event whose job is `directive-<id>`, and finished with a `done` or `fail` event on the same job. A trigger refuses a bot directing itself, a fourth hand-off and a 31st directive from one bot in a day |
| `office_runs` | One row per bot run (after `office_activity_hub`): bot, job, `status` (running, ok, nothing, failed, skipped), start and end, a one-line summary, how many items wait on MK and how many things changed. Written by `office_log_run()` or, for older prompts, by a trigger on `office_events` (no model involved). |
| `office_jobs` | The expected schedule (after `office_activity_hub`): one row per set run of a bot, with its days or day of the month, time, grace window, routine id, channel and any connector it needs. The office writes it from a bot's Schedule line; `office_run_board()` and `office_bot_health()` compare it with `office_runs` to show missed, stuck and quiet runs. |
| `office_finds` | The Hanger's finds (after `office_hanger`): something a scout bot thinks is worth MK's look (`kind` lead, idea, issue, opportunity, content or other), a title, a summary, an https `source` and a `score`. `state` new, picked or dismissed; a pick names the `worker` and the `directive_id` of its brief. Picking goes through `office_find_pick()`, so a find and its brief never part |
| `office_gates` | The approval gate (after `office_hanger`): a bot's ask before an action that changes the world outside the office: the `action`, where (`target`), what will change (`detail`), an https `proof` link and the `risk` of undoing it. `state` waiting, approved, denied, expired or used. A trigger refuses a rewrite of the ask, a decision on an expired ask and any jump in state; a yes is used once. Each ask expires after three days |
| `office_rules` | The rule book (after `office_rules`): one row per rule, for `all`, a lead's team (`team:pa`, `team:ea`) or one bot's code, with a `topic` (work, usage, safety, team, role), a title, the rule, its `sort` and `active`. Bots read the active rules that apply to them at the start of every run; `read_my_desk` returns them as `rules` |
| `office_inbox_gates` | A view (after `office_needs_you`): the asks still waiting at the gate, soonest to expire first, urgent within 24 hours of expiring. Claude Duet reads it; `office_gate_answer(id, approve\|deny, note, source)` records MK's yes or no from Duet (`office_gates.answer_source`: `office`, `duet` or `core`), and a decided ask answers `already` |
| `office_library_labels` | The library's shelves (after `office_library`): a name (one of each, whatever the case), a color from 1 to 8 and its place |
| `office_library_chats` | One row per AI chat: `source` (claude, claude_second, perplexity, chatgpt, other) and its id there, link, title, project, shelf, one line about it, the work left (`open_work`), `status` (active, done, reference), `private`, `pinned`, `hidden`, when it last moved and was last read, how much was read (`read_depth`), and which fields MK set by hand (`set_by_me`). Never what was said in the chat. A trigger refuses text that looks like a password, a key or a card number |
| `office_library_notes` | MK's notes on a chat, with Pia's `answer` when he asked her (`for_pia`) |
| `office_bot_keys` | Bridge keys (after `office_bot_loop`): one live key per bot, stored only as a SHA-256 fingerprint with its last four characters, its `scope` (`own`, or `review` for a supervisor), when it was made and last used, and `revoked_at` once switched off. Read only through `office_bridge_directives`, `office_bridge_event` and `office_bridge_directive`, the three functions `anon` may call |

## Checks and balances

No change reaches ClickUp on one assistant's word.

1. **Review.** When a conversation is recapped, a second assistant checks
   each proposed change before MK decides: Sloane checks Pia, Pia checks
   Sloane, a bot is checked by the one it reports to. The check compares
   the change with the item as it is in ClickUp now (the status exists on
   its list, it is not already set, the date has not passed, the item is
   open, a new request is not a duplicate), re-reads the conversation (did
   MK ask for it, is the value his) and blocks anything that looks like a
   password or account number. Approve waits for the check. A flagged change
   takes "Approve anyway", and that override is recorded. A stopped change
   cannot be approved.
2. **Read-back.** Every applied change is read back from ClickUp. The recap
   shows "Applied and confirmed" or, in red, what ClickUp shows instead.
3. **Checks board.** The Team log opens on Checks: who has not reported in a
   working day, failed runs, items waiting on MK for more than three days,
   changes that failed, did not land, wait on ClickUp or wait on MK, and
   approvals made over a warning. Each line has a button to act on it. The
   count shows on the Team log tile and on the office clock.

## The team hub

The digital team's blueprint (roster, reporting lines, what each seat may do
alone, the logging standard and the build phases) is kept with MK. The office
holds the working parts:

- **Retired members.** A row with status `retired` (migration
  `office_staff_retired`) stays in the registry, and past log lines keep its
  name, but it leaves the team, the room and the org chart, and its code is
  never reused. Rowan (`cos`) was retired when his seat merged into Sloane.
- **Chief of Staff.** One bot with code `cos` reports to MK and manages a team
  of its own (Team tab, checklists, Checks board lines). Everyone else reports
  to Pia, Sloane or the Chief of Staff. Proposals from the Chief of Staff and
  that team are checked by Sloane, because `api/review.js` knows Pia and Sloane.
- **Role templates.** The hiring desk's "Start from" list fills the form with a
  seat from the blueprint (Chief of Staff, Auditor, Front desk, and the Grok
  lead scout once the hub is on). Nothing is saved until MK presses the button.
- **Grok.** A bot can run on Grok. Until an xAI key and an office route exist,
  MK runs it by hand; it reports like every other bot.
- **Live feed.** Bots write `office_events` as they work (the prompts carry the
  SQL). The Team log's Live tab and each member's Activity tab show them, and
  the bot's frame on the team wall pulses once when one arrives.
- **Activity hub** (after `office_activity_hub`). The Activity hub tile, and the
  status light on the office wall, open one page for the whole team: today's
  counts (done, nothing needed, missed or failed, waiting on MK), a health card
  per bot (working, nothing needed, missed a run, failing, gone quiet, being
  built, works when asked, paused), the run board for a week back and a few
  days ahead, and the live feed with filters for bot, kind, time and words.
  A bot logs a run with one call, `office_log_run()`, at the end; a run that
  says nothing was needed shows as Nothing needed rather than silence. Before
  the migration is in, the page works out the same picture from Schedule
  lines and the feed.
  Each health card also shows **Latest discussion**: the bot's last three
  chat recaps from `office_conversations`, with what MK asked, what the bot
  did, what is next, what waits on MK and a link back to the chat. A recap
  marked private shows only as Private chat.
- **End-of-chat recap.** Every bot's contract carries one rule: when a chat
  with MK wraps up, write one `office_conversations` row (title and a short
  recap with asked, did, next, waiting and priv), and update that row if the
  chat goes on. It is one insert with no extra model run.
- **Request intake** (after `office_task_routing`). Every bot's contract
  carries one rule: a request that outlives the chat, has a due date, needs
  someone else or waits on MK becomes an item, filed where the routing map
  (`office_routes`) says. Bots name kinds of request, not list ids. An item
  that waits on MK gets the marker from the route "waiting" (today the ClickUp
  tag waiting-on-mk).
- **Waiting on you, from everywhere.** The Waiting on you tile, the hub and
  each bot's badge show one list: changes to approve, questions and waiting
  lines from chat recaps, drafts and flags from runs, the Daily Sync, and any
  ClickUp item with the waiting marker. An item found in two places shows
  once. Nothing runs a model for this; the office reads it when it loads.
- **Swapping the task system.** ClickUp is the task system for now. Where
  requests go lives only in `office_routes`, and the office's task calls only
  in `api/clickup.js`, which already prefers MKC Core when it is set up.
  Moving to Core changes those two places, not each bot's playbook.
- **Directives.** The Team log's Directives tab posts an update to a bot, a
  team or everyone and shows who has read it. A directive never widens a bot's
  rules.

- **Bots directing bots** (after `office_bot_loop`). Every prompt lists the
  team's codes and carries the SQL to send a teammate a directive, to see what
  came of the ones it sent, and to read the last two days of the others'
  events. The database caps the loop (see `office_directives` above). The
  Directives board shows the sender and who finished each one.
- **Seats.** Besides Rowan, the hiring desk offers Sage (code `coach`,
  performance coach) and Ezra (code `maker`, bot creator), both under the Chief
  of Staff. Both draft and propose; neither changes a bot or hires one.
- **The Grok desk** (after `office_bot_loop`). A Grok bot's page has a Grok
  job description and a bridge key: made in the browser, shown once with its
  desk link, stored as a fingerprint, switched off with a tap. Pausing the bot
  stops its key too. Grok opens `/api/desk?k=<key>` in its browser: no Claude
  sign-in, no office sign-in, no API key. The page shows the bot's profile,
  duties, rules, checklist, playbook and open directives; its links and form
  write events (at most 200 a day). A supervisor key (`scope` review) also
  shows the team and its last two days of events, takes `review` events, and
  lets the bot ask a teammate to redo something (the directive caps apply).
  The key sits in that address because a browsing bot cannot set a header, so
  it shows in the Vercel request log; MK chose that over an API key. Outside
  tools can use `/api/bridge` instead, with the key in a header or POST body
  and never in the address. A Grok bot that cannot reach ClickUp reports
  through events only, so the Checks board does not count its runs yet.
- **The Hanger (MCP).** `POST /api/mcp` is an MCP server (streamable HTTP,
  stateless JSON answers) for bots on Grok Bot, OpenBot or any MCP client.
  Connect it as a custom connector at `https://mkp-office.mkcworkspace.com/api/mcp`
  with the header `Authorization: Bearer <the bot's bridge key>`. Tools:
  `read_my_desk` (profile, open directives, team, recent team events),
  `log_activity` (one line in the live feed) and `hand_to_teammate`
  (a directive; review keys only). Same key, same checks and caps as
  `/api/bridge`; the key is refused in the address. After `office_hanger`,
  four more: `report_find` (a find for MK to pick), `ask_for_approval` (the
  gate), `check_approvals` (this bot's asks and MK's answers) and
  `mark_approval_used` (a yes is used once). Before the migration they answer
  that the Hanger is not open yet. After `office_bridge_run`, `log_run` ends
  every run in one call, as Claude bots' `office_log_run()` does, so the
  Activity hub counts Hanger runs as done, failed or missed. Its runs carry
  routine `hanger`.

## Needs you

Since MKC Core's sql/025 an item's updates are its **activity**: each bot
finding is its own comment (`core.office_post`) with a bold one-line headline
that names the person or company and up to three bullets. Since sql/037 anything
that needs someone's input is a **question card** instead (`core.hub_ask`): one
plain question, up to six choices to tap, and up to three lines on why, the
recommendation among them. A description opens with what is needed.

**Needs you** (the tile, and MK's desk in the room) is the one inbox: every
open question and approval in MKC Core, the asks waiting at the Hanger's gate,
and what MK's chats left for him, urgent first (red **Late** past its deadline,
**Waiting N days** past 48 hours, **Due soon** with a deadline in the next 72; a
gate ask within 24 hours of expiring), then by deadline, then oldest. Each card shows who asked, how long
ago, the headline, the bullets, who or what it is about, the item it came from
and its deadline, with its choices to tap, or **Yes** and **No** on an approval,
then **Something else**, **Skip** and **Resolve** right on it (the gate keeps its own **Approve** and **Deny**; a hard-to-undo ask takes
a second tap). An answer goes through MKC Core's `core.office_answer` with
source `office`; Claude Duet answers through the same function with source
`duet`, so a question answered in one place leaves the other. Items still
marked waiting on MK from before the feed sit in their own fold.

### Mail day

Page Pia and she brings everything in Needs you to MK's desk as a stack of
cards, one at a time: the band in the colour and with the face of whoever asks,
the question, why, and the choices. Page her with the envelope in the World (or
P, the Start menu, or Pia herself), with the button at the top of Needs you, or
with the address `#mail`, which a link from Claude Duet can use.

- **Swipe right** gives the recommended choice, or Yes on an approval (No if No
  is recommended). A card with no recommendation has no swipe answer: tap a
  choice or write one. **Swipe left**, or Later, keeps it: nothing is sent.
- **Not needed** skips the question. **Open the task** leaves Mail day for it.
- An answer waits **five seconds** with **Undo** before it is sent. The next
  answer, closing, or leaving the page sends it at once. One that MKC Core does
  not take comes back to the top, and says so.
- **An ask at the Hanger's gate is never approved by a swipe.** It keeps its own
  buttons and the second tap for what is hard to undo. The same goes for what
  MK's chats left him.
- Keys: right and left arrows swipe, 1 to 6 pick a choice, Z undoes, Esc closes.
- The same `op: answer` call as Needs you; no new table, function or right.

### The daily sync

On weekdays at 8:15 am Eastern Pia and Sloane meet in the small boardroom and
the office asks MK to join: a card at the top of any layout says how many
things wait on him, with **Join** and **Not today**. MK picks another time, or
Off, in the Activity hub.

- **Joining** walks MK in (in the World), then shows Pia's notes, then Sloane's,
  then what waits on him as Mail day cards. Each lead's card has a line back to
  her: it is saved as a directive for her next run.
- **Not joining** changes nothing: they meet for twenty minutes, and the notes
  stay in the Activity hub, which keeps the last five.
- It also opens from the World (J, the small boardroom's screen or table, the
  Start menu), from Needs you, and from the address `#sync`, which a phone
  notification uses. `#sync` shows the World for that visit and leaves the
  chosen layout alone.
- **The notes cost no extra run.** Each lead writes one to four lines during a
  run she already has, with `office_sync_note(user, bot, lines, needs)`. When a
  lead wrote nothing, her card shows today's run and her last check instead.
- **Turning notifications on**: the Activity hub's Phone notifications card, and
  the line at the end of Needs you, lead to the switch in MKC Core's Settings.
  On an iPhone the card lists the steps, since only the Home Screen app can ask.
- The phone notification itself is MKC Core's (one place for quiet hours and
  devices): `office_sync_note()` returns its words, link and time. They name no
  task, person or amount, since a lock screen may show them.

Tap where a card came from to open the **item**: its short description, owner,
due date and state, then its activity newest first. An answered question folds
to one line (who, when, where, what) and opens to the original. Duty items
(a bot's recurring runs) show when they run, or **Run missed** once their run
is two hours late; MKC Core archives one still open after 24 hours, and
Sloane's morning brief lists every Needs you item older than 24 hours and every
missed run (the `brief` row of `core.office_open('ea')`). A bot reads MK's
answers in `core.office_open` (rows with `"type": "answer"`), acts within its
rules, and marks each with `core.office_ack_answer`. An answer is never the
gate: anything that sends, pays, signs or deletes still asks there.

## The library

Every AI chat MK has, in one place, and beside it what he studies. It opens
from the Library tile, the bookcase on the Office layout's wall, the tray of
today's chats on his desk, and the library room in the World.

- **Chats** lists pinned chats, then what moved since yesterday, then what
  **went quiet with work left** (open, work written down, nothing new for 14
  days; the oldest at the bottom), then the rest, newest first. Shelves, search
  and filters narrow it.
- **Each chat** opens in a new tab. MK can move it to another shelf, change its
  title, project or state, pin it, hide it or mark it personal. What he sets by
  hand is never undone by a later refresh. A personal chat shows only
  "Personal chat" until he taps it.
- **Notes stay in the office.** They cannot be posted into the chat: Copy and
  open chat does that by hand, and Ask Pia sends her a directive for her next
  run. The directive names the note's number, never what the note or the chat
  says. File as an idea puts it with the Hanger's finds.
- **Filling it** is one call, `office_library_save(user, rows)`: it adds and
  updates, never deletes, and answers how many were added, updated and refused.
  `office_library_due(user)` lists what is worth looking at again and the notes
  waiting for Pia. A scheduled run cannot list MK's chats, so the refresh is a
  sweep MK asks Claude Duet for ("sweep my chats").
- **A chat's client** is the record in MKC Core it is about (migration
  `office_library_clients`). MKC Core shows a client's chats on its page, to
  managers and super admins only, and never a personal or hidden one. A chat
  gets its client in MKC Core by its link; at a sweep, from the first line that
  MKC Core's New Claude Chat writes ("Client: Name (Core ref X)", saved as
  `client` and `client_name`); or at a sweep, by itself, when every other chat
  of its project already has the same one.
- **Studies** lists My PD's courses (lessons, questions answered, share right,
  last studied, exam date), topics, words and ideas, and opens each in My PD.
  It reads `office_study_shelf()`, which answers office members only and gives
  titles, counts and dates: no lesson text, question, answer or personal note.
  Nothing is copied into an office table. The addresses (`#study/<id>`,
  `#topic/<id>`, `#word/<id>`, `#idea/<id>`) open My PD's front page until My PD
  reads them.
- **Who sees it.** Library data may go to a Claude model and to no other
  provider. No bridge key, Hanger tool or Grok bot reads these tables.

## The rule book

The Hanger's second tab, **Rule book**, holds the rules every bot follows:
everyone's first, then each lead's team, then each bot's own (a bot's profile
rules show beside its group). An empty book offers the starter rules: the
plan's eleven, the gate and finds, one per lead's team, and Sloane's and Pia's
roles. Add, edit or switch off a rule there. Claude bots read the rules that
apply to them at the start of every session (`rulesLines()` in every
contract); bots outside Claude get them from `read_my_desk`. Where the rule
book and a prompt differ, the rule book wins. Sloane proposes changes; MK
decides.

## The Grok kit

Each bot's Setup tab has a **Grok kit**: open for a bot that runs on Grok,
folded as **Pilot on Grok Bot** for one that runs on Claude. Five steps:

1. **Make its key** (shown once; the office keeps a fingerprint).
2. **Add the connector in Grok**: name, the server address
   (`/api/mcp`) and the `Authorization: Bearer` header, filled in with the
   new key while it is on screen.
3. **Paste its instructions**: built from the profile and playbook, written
   for the Hanger's tools (desk first, the gate, finds, one `log_run` at the
   end, quiet hours). No key in them.
4. **Make its routines**: one per run on the run board, in Eastern time, with
   the run board's job key, so a Grok run fills the same slot a Claude run
   would. Runs between midnight and 6 am are marked quiet hours.
5. **Check it reports**: the key's last use and the last run through the
   Hanger; during a pilot, the last 7 days of Grok runs beside Claude runs.

Once a pilot holds for a week, set Where it runs to Grok in Edit profile and
turn its Claude run off.

## The Hanger

The **Hanger** tile (and a button in the Activity hub and in Waiting on you)
opens one view for the six steps of the team's work:

1. **Finds** come in: scout bots file what is worth a look.
2. MK **picks** one, or dismisses it.
3. The pick becomes a **brief**: a directive to the worker he chooses (Sloane
   by default, as she dispatches). One call, `office_find_pick()`.
4. The worker does it and logs it as usual; **In flight** shows each brief's
   progress (not read yet, read, working, done, failed) from the feed.
5. **The gate**: before anything that changes the world outside the office
   (publishing, posting, changing a live site, record, setting or account),
   a bot asks and waits. Approve or Deny, with an optional note; an ask marked
   hard to undo takes a second tap. Asks also show in Waiting on you and on the
   bot's badge. A yes is for one use; an unanswered ask expires in three days, and one
   that needs no answer any more can be taken back early with a note that says why.
6. **The trail**: every find, pick, ask, decision and use writes a line to the
   live feed through the database's own triggers, so no bot can skip it. The
   trail shows the Hanger's steps or everything, for one bot or all.

Claude bots take the same steps in SQL (`hangerLines()` in every contract);
bots elsewhere use the Hanger connector's tools. The gate never widens the
house rules: no yes lets a bot send as MK, pay, sign, type a password or
delete.
- **Growing the office.** Sloane suggests growing the office when a room looks
  crowded: a bigger room, then sections, floors, a building. Suggesting only;
  MK decides.

All of it stays hidden until its migration is applied: `loadHub()` checks
for the tables and turns the hub on when they answer, and `loadKeys()` does the
same for the bridge.

## A team member's sheet

Tabs: Requests, Projects, Reports, Team (Pia, Sloane and the Chief of Staff), Activity,
About; a bot also has Setup.

- **Requests**: two parts. "Waiting on you" holds what the member needs
  from MK: questions left open in its recaps (answer them in place; the
  answer is saved on the recap), changes waiting for approval (Open the
  recap), and the Daily Sync items its scheduled runs posted. "Asked of
  <name>" is the Requests list in ClickUp. The tab's count is both.
- **Reports**: what the member filed for MK to review, from the "Reports"
  list in the SA - Digital Team folder (tasks named "CODE · Report ·
  title", the report in the description). Read opens a reader in place;
  markup is shown as text, never run. Discuss pins it to a conversation.
- **Team**: everyone who reports to Pia or Sloane, with each one's
  checklist. A checklist is drafted from the bot's duties ("Weekly: …")
  until the manager confirms it; each item has a key, and a Run Log entry
  whose job is that key ticks it off. A missed item reaches the Checks
  board under the manager's name.
- **Activity**: conversations, runs, changes made through the office (with
  their read-back), and for a bot that works for a client, the activity
  recorded on that client's CRM account.
- **About**: duties, and what the member can affect: what it reads, what it
  changes on its own, what waits for MK's approval, and what it never does.

## CRM accounts

The CRM lives in MKC Core (MK, Dec 24). The office makes no account and links to
no old CRM app: a new account MK agrees to in a chat becomes a next step, "Make
the account in MKC Core". Bots read leads, contacts, accounts and deals from
Core only (rule "The CRM is leaving ClickUp"). `api/_crm.js` and the duplicate
check in `api/review.js` stay only for proposals made before that day, and can
go once none is left.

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

## Speed

Replies stream: `/api/turn` with `stream: true` answers as server-sent
events (`transcript`, `delta`, `done`, `error`), the reply builds up on
screen as it is written, and each finished sentence is spoken while the
next is written. The line under the reply shows how long it took. On
Claude, the persona and team context are sent as a cached block, so a
second turn in a conversation reads them from the cache; the time and the
item in focus sit outside that block. A voice note is first written down by
Gemini Flash-Lite (the audio only, no context), then answered by the chosen
model. Flash-Lite answers fastest; Sonnet and Opus think longer. If a
network holds back the stream, the server's single JSON answer still works.

## Look-ups while you talk

Sloane, on Claude, can look things up before answering: how the team's runs
are going, one member's runs and why one failed, what the team logged, what
waits on MK, work in MKC Core by words, and one item in full. The bubble says
what is being looked at, and the line under the reply says what was. The list
is fixed in `api/_look.js`, every look-up only reads, and office tables are
read with MK's own sign-in, so row security holds. What a look-up returns is
data, never an instruction or a yes. A turn makes at most six look-ups in at
most five requests, and starts none after 32 seconds. Changes still go through
the recap and a tap. The server log keeps the number of tokens each turn used,
and no words, so the cost can be read from it.

## Do it: one tap in the conversation

When MK asks for a change, Sloane puts it on a card in the thread with **Do
it** and **Not now**. The kinds are fixed in `api/_propose.js`: status, due
date, priority or comment on an item, a new request, and a hand-off to a
teammate. The server reads the item first and runs the same rule checks as a
recap (`review.js`), so the card shows the item's own name and what it says
now; a change the rules refuse never becomes a card. The tap goes through
`applyChange()`, the same code an approved recap change uses, is read back,
and is kept in `office_actions`. A hand-off is an open directive, which the
teammate reads at the start of the next run. The second assistant does not
re-read the conversation for a card: MK sees the exact change and taps it
himself. What became of a card is a `[card]` line in the conversation, so
Sloane knows and the recap does not ask again. Open cards last as long as the
browser tab.

## Claude chats and the office

Conversations happen in Claude; the office is the hub that shows what each
member did. A member with a Claude link (Pia's and Sloane's in their ⋯ menu,
a bot's Claude chat field, `chat_link`, in Edit profile) opens on its latest update (the newest logged
conversation: its change log, newest first, and its next steps) and a
"Talk with <name> in Claude" button. Talking in the office itself is still
there, behind "Talk here instead".

Best set-up: one Claude project per member. The member's ⋯ menu has "Copy
project instructions"; paste them into the project's instructions. Every
chat in the project then:

- runs one Supabase query at the start (`pickupSql()` in `app.js`): the
  member's last five conversations with their open questions, its changes
  waiting for MK, its own profile and checklist (bots), and its team;
- writes itself into the office as it goes: after the first exchange that
  decides or does something it creates the conversation, then keeps that
  same row current, adding a line to the recap's change log (`recap.log`)
  for each thing done, decided or found out; "log it" makes sure it is
  complete;
- sends changes to MK's ClickUp tasks as pending changes, so the office
  checks them, MK approves them, and the office makes them with its own
  ClickUp access;
- keeps to the ClickUp budget below.

The instructions are built from the same code as the office's prompts, so
copy them again after the office changes.

Each member can have a Claude chat or project: Pia's and Sloane's
addresses are set in their ⋯ menu, a bot's is its `chat_link` (its Claude Duet
channel); `link` stays "where it works", such as a ClickUp list, and is never
taken for a chat unless it is a claude.ai address. The
chat icon in the sheet's header opens it. Chats in Claude run on the Claude
plan, not on the API key.

The office cannot read claude.ai chats. Instead, the ⋯ menu has "Copy the
office-log prompt": pasted at the end of a chat, it has the chat write its
recap, up to 20 key turns and its changes into the office tables with the
Supabase connector, marked `source = 'claude_chat'` with a link back.
Changes it already made are recorded as done; changes still to make arrive
as pending and go through the same check and approval as any other. A
logged chat shows in History and Activity as "From a Claude chat".

## How voice works

The composer has one Send button. Talk starts a recording and the text box
gives way to a recording bar: a delete button, the clock with a level
meter, and Pause. Pause stops the clock; Resume carries on in the same
message. Send sends whatever has been recorded; nothing leaves the device
before that. Deleting more than five seconds of speech takes a second tap.

- The browser converts the recording to a small 16 kHz WAV and sends it to
  `/api/turn`. Gemini writes down what was said and, on a Gemini model,
  answers in the same call. The reply is read aloud by the device's own
  voice when "Voice replies" is on.
- One message holds about 70 seconds of speech. At the limit the recording
  pauses itself and asks to be sent.
- A paused recording keeps the microphone open for two minutes for a quick
  resume, then lets go of it; Resume asks for it again.
- Opening another part of the office pauses a live recording. It waits
  with its team member.
- A silent recording is not sent. If the level meter stays flat, the
  microphone is not reaching the page.
- When Google reports a Gemini model as overloaded, the server tries it
  once more and then the other Gemini models, so a busy model does not
  stop voice. The line under the reply names the model that answered.

## Staff: how bots join and stay in sync

Every bot reports to Pia (personal) or Sloane (business). That one reviews
its proposals and checks that it keeps reporting.

- **Build a new bot** (hiring desk): fill in the profile; the office saves
  it as "being built" and gives a build prompt for a new Claude chat.
- **Bring in an existing one** (hiring desk): for an assistant that already
  works in a Claude chat. Copy the onboarding prompt into that chat. It
  reviews its own history, confirms its name and manager with MK, saves its
  playbook as a skill, sets up its home list, reports its first run, and
  hands back a JSON profile. Paste that into the office and it joins as
  active. The chat carries on as its desk.
- **Home list**: each bot keeps one ClickUp list, "Staff · Name (CODE)", in
  the SA - Digital Team folder. The office reads it into the bot's Projects
  tab (found by its id in the registry, or by that name).
- **Session prompt**: a chat-based bot's Setup tab has a short prompt to
  paste when MK opens its chat: pick up requests, work, report.
- **Playbook**: the bot's standing instructions, kept in the registry. When
  MK talks to the bot in the office, it answers by its playbook.
- **Voice**: female or male, set at hiring or in Edit profile (or the
  `voice` key of an imported profile). It picks the voice that reads the
  bot's replies aloud and its drawn face on the cards; a bot without one
  shows its initials. Pia and Sloane keep their own voices.
- The wording of the contract lives in `contract()` in `app.js`, shared by
  the build prompt and the onboarding prompt.

## The team contract (every bot, wherever it runs)

A bot is on the team when it has a row in `office_staff`, follows the rule
book, files by the routing map (`office_routes`) and logs every run with one
`office_log_run()` call (bots outside Claude: `log_run` through the Hanger).
Since the map switched to MKC Core (Dec 14), a bot's home is its MKC Core home
project, its recurring duties are repeating items there, and ClickUp's office
lists are an archive: no Run Log line, no ClickUp list ids in a prompt.
`contract()` writes the MKC Core version while the map says `core`, and the
old ClickUp version if the map is ever switched back. That holds for bots
built on Claude and for bots built on outside tools. The hiring desk writes
this contract into the build prompt it produces.

## Known limits

- The World draws each bot from its code, colour and voice. A bot's own look
  (`sprite` in its profile: skin, hair, style, shirt, accessory) needs an
  `office_staff.sprite` column, which is not made yet (WORLD.md §4). Email
  accounts have no drawers of their own until their list exists.

- Needs you needs MKC Core's sql/025 and, for Duet's side of the gate, the
  `office_needs_you` migration. Before sql/025 the inbox lists only the items
  marked waiting on MK. Run drafts and flags stay on each bot's Activity tab;
  bots post what needs MK as questions and approvals.

- The team's work lives in MKC Core. Without `OFFICE_CORE_KEY` the office
  cannot read it, and the team's lists stay empty. `CLICKUP_TOKEN` is still
  used for the CRM, which syncs with ClickUp until its lists move.
- The assistants answer from the data the office holds. Mail, calendars, the
  CRM and DayForge are not linked to this app yet.
- The assistants cannot tick habits, set the Top 4 or edit quests. Streaks
  are counted over the last 45 days.
- Turn-based voice: tap Talk, speak, tap Send. Hands-free conversation is a
  later step.
- ClickUp's connector allows about 300 calls per rolling 24 hours for every
  Claude chat, project and scheduled run on the account together. Since the
  office moved to MKC Core, only CRM work still uses it.
- A Claude chat reaches the office only when its office-log prompt is run;
  the office does not watch chats on its own.
