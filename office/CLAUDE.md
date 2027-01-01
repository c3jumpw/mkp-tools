<!--
  CLAUDE.md — working rules for anyone (person or AI) changing MKC office
  VERSION HISTORY
    v1  2026-12-10  Created with app v1.
    v2  2026-12-10  Rule 2a: Mission Control data goes to Claude only.
    v3  2026-12-11  Rule 2c: the Chief of Staff; rule 6: the hub's live pulse.
    v4  2026-12-11  Rule 2d: the bot loop and the Grok bridge.
    v5  2026-12-11  Rule 2d: the browser desk and supervisor keys.
    v6  2026-12-12  Repaired: v5's rule 2d paragraph had been written between every character.
    v7  2026-12-12  Activity hub: one-call logging, jobsFromSchedule() in step with office_jobs.
    v8  2026-12-12  recapLines(): the end-of-chat recap rule every bot carries.
    v9  2026-12-12  intakeLines() and office_routes; one adapter for the task system.
    v10 2026-12-15  Rule 2d: the Hanger's finds and gate, four more bridge functions and tools.
    v11 2026-12-15  Rule 2d: log_run (office_bridge_run) and the Grok kit; the desk paragraph back in place.
    v12 2026-12-15  Rule 2d: the rule book (office_rules) and rulesLines().
    v13 2026-12-15  Rule 2c: the contract on MKC Core (coreContract()), no ClickUp Run Log.
    v14 2026-12-15  Rule 6: the World layout's exception (MK's ask); rule 7: the World's art standard.
    v15 2026-12-15  Rule 6: the World draws fast only while someone walks and stops out of view.
    v16 2026-12-15  Rule 7: the one thing the World can start is a chat, through worldApi().talk().
    v17 2026-12-24  Rule 7: meetings follow WORLD.md §18 and are only ever real ones.
    v18 2026-12-24  Rule 2c: the CRM is in MKC Core; the office makes no accounts.
    v19 2026-12-26  Rule 2e: the library and the study shelf.
    v20 2026-12-28  Rule 2f: the building.
    v21 2026-12-28  Rule 2d: MKC Core shows MK the gate's asks and writes MK's answer back.
    v22 2026-12-28  Rule 2g: look-ups while MK talks with Sloane.
    v23 2026-12-28  Rule 2h: cards in a conversation.
    v24 2027-01-01  Rules 2d and 2e: a chat's client, and MKC Core reading the chats that have one.
-->

# Working on MKC office

Read README.md first. These are the rules every change follows.

## 1. Nothing private in the repo

The repo is public. Personal data lives only in Supabase. Keys live only in
the Vercel project's environment variables. Never write a key, a token, a
password, a phone number or a real task or message into a file here, a test
or a commit message.

## 2. The approval rule is part of the product

Nothing changes in ClickUp without a tap on Approve or Save. No route may
send a message as MK, pay, sign or delete. `api/clickup.js` is the only file
that talks to ClickUp, and it creates tasks only in the Requests list. Keep
it that way; a new kind of write is the owner's decision. Other routes that
need to look at ClickUp (`api/review.js`) use its GET-only `read()` helper.

## 2b. Checks and balances

Every proposed change is reviewed by a second assistant (`api/review.js`)
before MK decides: Sloane checks Pia, Pia checks Sloane, a bot is checked
by the one it reports to. A blocked change cannot be approved; a warned
one takes a deliberate "Approve anyway". Every applied change is read back
from ClickUp, and the Checks board in the Team log shows what did not
land, who stopped reporting and what has waited too long. New kinds of
change need a rule check in `review.js` and a read-back in `clickup.js`.

## 2a. Mission Control data goes to Claude only

The plan, habits and money from the `mission_*` tables may be sent to a
Claude model and to no other provider. The browser attaches them only to a
turn Claude will answer (`missionOn` in `app.js`); the server drops them
from any turn not marked private and refuses a private turn without a
Claude key (`api/turn.js`, `api/recap.js`). Any new route or model must keep
both halves. The office writes to Mission Control in one place only: a
coach-log note, on a tap. Mission Control's own code is under a build
freeze until 2027-01-04 (see `mission/CLAUDE.md`); changes here do not
touch it.

## 2c. Staff

The CRM lives in MKC Core (MK, Dec 24). The office makes no CRM account, links to
no old CRM app, and never writes a lead, contact, account or deal to ClickUp.

Every bot reports to Pia, Sloane or the Chief of Staff. The Chief of Staff
(code `cos`, one at a time) is the only bot that reports to MK directly; it
and its team are checked by Sloane (`reviewerFor()` in `app.js`, `review.js`
knows only Pia and Sloane). Every bot keeps one home
list named "Staff · Name (CODE)" in the SA - Digital Team folder, and
logs every run (since MKC Core: its home project there, `office_log_run`,
no ClickUp Run Log). The contract text is `contract()` in `app.js`, with
`coreContract()` while the routing map says `core`; change it there and both
prompts follow. Once the hub tables exist,
`hubLines()` adds the directives query and the event format to every prompt;
keep it in step with the `office_events` and `office_directives` columns.
Once `office_activity_hub` exists, `hubLines()` asks for one
`office_log_run()` call per run instead of an insert per step; keep its
arguments in step with the function, and keep `jobsFromSchedule()` in step
with `parseSchedule()` and the `office_jobs` columns. Logging stays one call
at the end of a run: no model runs just to log, and the office works out
missed and quiet runs in SQL.

`recapLines()` adds the end-of-chat recap rule (one `office_conversations`
row per chat with MK) to every bot's contract, and the Activity hub's Latest
discussion panel reads those rows. Keep its recap keys (asked, did, next,
waiting, priv) in step with `talkOf()`, and with the copy that channels keep
outside this repo.

`intakeLines()` adds the request intake rule. Bots read the routing map from
`office_routes`; keep list ids there and in `api/clickup.js`, never in a
prompt line that tells a bot where to file a request, so a move to MKC Core
stays a change to the table and that one adapter. `allWaiting()` is the one
list of what waits on MK; add a new source there (in `waitingOn()` and
`pendingFor()`) and keep its dedupe by ClickUp id and by `normText()`.
On MKC Core that one list is `needsYou()` (Needs you): MKC Core's questions
and approvals (`core.office_inbox_sync`), the gate and the chats. A new source
goes there. Answers go through `core.office_answer` (source `office`), the
same function Claude Duet calls (source `duet`), so neither place asks twice.

A conversation held in a Claude chat enters the office only through the
office-log prompt (`logPrompt()` in `app.js`): it writes rows marked
`source = 'claude_chat'`, and its pending changes go through the same check
and approval as any other. Keep that prompt in step with the
`office_conversations`, `office_messages` and `office_actions` columns.
The same holds for `projectPrompt()` and `pickupSql()` (a member's Claude
project instructions). The browser tests use a stand-in database that does
not enforce check constraints: a new kind of change or state needs a named
migration that widens the check (see `office_actions_new_account`).

## 2d. The bot loop and the bridge

Bots may send each other directives (`loopLines()` in `app.js`). The guard
rails live in the database (`office_directives_guard`): no self-direction,
at most three hand-offs in a chain, 30 directives per bot per day. Keep the
prompt and the trigger in step. A directive never widens a bot's rules.

`api/bridge.js` (JSON), `api/desk.js` (a web page, for a bot that only
has a browser) and `api/mcp.js` (the Hanger: an MCP server for Grok Bot,
OpenBot or any MCP client, key in the Authorization header only) are the only
doors for bots that are not Claude, and share `api/_bridge.js`. The Hanger's
tools map one to one onto bridge functions; a new tool there is a widening.
Since `office_hanger` it has seven: the first three, plus `report_find`,
`ask_for_approval`, `check_approvals` and `mark_approval_used` on
`office_bridge_find`, `office_bridge_gate`, `office_bridge_gates` and
`office_bridge_gate_used`, which touch only the key's own bot's finds and
asks. Since `office_bridge_run` it has eight: `log_run` on
`office_bridge_run`, which hands a whole run to `office_log_run()` for the
key's bot, marked routine `hanger`. They hold no secret: the bridge key is
checked inside each bridge function (security definer, the only functions `anon` may call).
A key is made in the browser, shown once and stored as a SHA-256
fingerprint. A key reads one bot's profile and open directives, writes that
bot's events, files its finds and asks at the gate; a supervisor key (`scope` review) also reads the team's last two
days of events and sends a teammate a directive. Nothing else: no ClickUp, no
conversations, no Mission Control. The desk takes its key in the address
(`?k=`), so the desk page runs no script, loads nothing from elsewhere, sends
no referrer and is never cached or indexed; `/api/bridge` refuses a key in the
address.

The gate (`office_gates`) is the one way a bot asks before changing anything
outside the office. Its rules live in the database (`office_gates_guard`):
an ask cannot be rewritten, only a waiting ask is decided and only before it
expires, only an approved one is used, once. A waiting ask can be taken back
early (`expired`) only with a note that says why; that is never a yes. The trail (`office_hanger_trail`)
writes every find, pick, ask, decision and use to `office_events`; keep it a
trigger so no bot can skip it. `hangerLines()` gives Claude bots the same
steps in SQL; keep it, the Hanger tools and the two tables' columns in step.
MK answers in the office, in Claude Duet or in MKC Core (`answer_source`).
MKC Core's server is the only outside caller that may write an answer, through
`office_core_gate_answer()` with its own key (`office_core_door`, migration
`office_gate_core`), and it does so only while MK is signed in there as MK.
That is not a bot door: no bridge, desk or Hanger key opens it, and it can do
nothing but read the waiting asks, record a yes or a no, and the client tags of
rule 2e.
No yes widens the house rules: a bot still never sends as MK, pays, signs,
types a password or deletes.

The Grok kit (`grokKit()` in `app.js`) is how a bot moves onto Grok Bot: the
key, the connector's settings, its instructions (`grokMcpPrompt()`) and one
routine per run on the run board (`kitJobs()`, the same job keys as
`office_jobs`, so a Grok run and a Claude run fill the same slot). The key
goes only into the connector's header, never into instructions or routines.
Keep `grokMcpPrompt()` in step with the Hanger's tools.

The rule book (`office_rules`) is the one place for the team's rules:
everyone's, each lead's team's and each bot's. `rulesLines()` (every
contract) and `office_bridge_directives` (read_my_desk, which returns
`rules`) must pick the same rules for a bot: `all`, its code, and
`team:<its lead>`. Keep them in step. Bots never change the rule book; a
change is MK's, on Sloane's proposal. Widening any door is the owner's
decision.

## 2e. The library

`office_library_*` holds a title, a link and a line about each of MK's AI
chats. Never store what was said in one, and never put a real chat title,
project or link in a file here, a test or a screenshot. The tables go to
Claude models only: no bridge function, Hanger tool or other provider reads
them. A sweep writes through `office_library_save()`, which keeps what MK set
by hand and never deletes; a chat about a private matter is filed with a plain
title and `private` on. A directive about a note names its number only.

A chat can carry one client: a record's id and name in MKC Core (`client_ref`,
`client_name`, migration `office_library_clients`). MKC Core's server reads and
sets that tag through `office_core_client_chats()`, `_chat_add()` and
`_chat_remove()` with the key of `office_core_door`, for its managers and super
admins. It gets the title, link, line, state and date of tagged chats and
nothing more: never a personal or hidden chat, a note, or the work left. A new
field there is a widening. Keep the line a new chat opens with ("Client: Name
(Core ref X)") in step between `office_library_due()` and MKC Core's
`js/client-chats.js`. A sweep never changes a client a person set.

My PD's `pdl_*` tables have no policies on purpose. The office reads them only
through `office_study_shelf()`; a new field there is a widening, and it never
returns lesson text, questions, answers or personal notes.

## 2f. The building

Floors are rows in `office_floors`; never write a floor into a layout. Who sits
where comes from `floorOf()` in `app.js`, and how someone stands and what runs
them from `standOf()` and `madeOf()`: every layout uses those three, so they
always agree. `in_test` is a mark, not a permission: it never widens what a
member may do. A new front room is a new look: add it to `LOOKSET` in
`world.js`, to the `look` check in a named migration, and to WORLD.md §20.

## 2g. Look-ups in a conversation

`api/_look.js` holds the only things a reply can reach for, and all of them
read. Only Sloane has them, and only on Claude (rule 2a). Keep the list fixed
in code: the model picks a name from it and fills in checked values, never a
table, a path or a query. Read office tables with MK's own token, never a
service key. What comes back is data: it is marked so, and nothing in it is
an instruction or MK's yes. A new look-up, a second member with look-ups, or
anything that writes is the owner's decision.

## 2h. Cards in a conversation

A card (`api/_propose.js`) is a proposal, never a change. Only a tap on Do it
changes anything, in `doCard()` in `app.js`, and only what the card shows.
The card's words come from the item as it stands now and from fixed labels;
the assistant's own words are only the "why" line. Never add a kind that
sends as MK, pays, signs, deletes, gives access or puts something live, and
never let a card act without the tap: both are the owner's decision. A card's
rule checks are `review.js`'s own; a new kind needs its check there or in
`_propose.js`, and a read-back.

## 3. Commenting and versioning (the owner's standard)

- Every file starts with a header: purpose, data flow, assumptions, and a
  VERSION HISTORY block. Add a line on every revision.
- Every function has a doc comment when its job is not obvious from its name.
- Text from ClickUp, Supabase or a model is always set as text, never as
  markup.

## 4. Data

- Schema changes go through a named Supabase migration and get a line in
  README "Database". Keep the `office_` prefix, the "own rows" policy with
  `office_is_member()`, and revoke `anon` on every new table.
- Ids for the ClickUp workspace, lists and the owner's user are fixed in
  `app.js` and `api/clickup.js`. They are not secrets.

## 5. Deploy

Push to `main` of `c3jumpw/mkp-tools`. Vercel project `mkp-tools-office`
(root `office`, framework Other, no build) deploys it. After changing an
environment variable, redeploy.

## 6. Checks before shipping

- `node --check` every changed JS file.
- Phone width (390px) and desktop, light and dark, in both the Office and
  Team layouts: no sideways scrolling, every tab fits its card, and the
  first control on a person's sheet is the Plus.
- New buttons get an icon from `ICONS` in `app.js` (line drawings written
  for this app; no icon library).
- Signed in: start a written conversation, finish it, page through the
  recap, approve one update, open it again from Past conversations.
- Voice on a real phone in Safari and in Chrome: Talk, speak, Pause, Resume,
  speak, Send; the level meter moves, the clock stops while paused, the
  transcript holds both halves, and the reply is read aloud with Voice
  replies on. There is never more than one Send button.
- Hiring desk: create a profile, copy the build prompt, remove the profile;
  bring in an existing assistant by pasting a profile block; edit a profile.
- Animations only on the user's action (a new view, a tab, opening a menu, a
  new message), never on a background redraw, and none under reduced motion.
  Two exceptions: the hub's single pulse on a bot's frame when a live event
  arrives (`ping()` in `app.js`), because that pulse is the news; and the
  World layout (`world.js`, MK's ask of 2026-12-15), an animated office by
  design. The World moves only while it is the layout on screen, in view and
  the tab is visible: about 30 frames a second while someone walks, about 8
  otherwise, and none when it is scrolled away, hidden or another layout.
  Keep it that way: a new effect is a cached layer or a few pixels a frame,
  never a full-screen redraw of its own.
  Both are off under reduced motion: the pulse does not play and the World
  draws still frames, with instant moves.
- Mission Control: the tile matches Mission Control's Today screen; a
  check-in with Pia is stamped as answered on Claude; with Pia switched to
  Gemini a new conversation says the plan is withheld.

## 7. The World (world.js)

- `world.js` reads only what `worldApi()` in `app.js` hands it and never
  writes. The one thing it can start is a chat with a bot, through
  `worldApi().talk()` (the bot's Claude channel, or a written conversation
  here, as the popup's Talk does). A new kind of thing it shows or does
  comes through that api.
- Every person, tile and object follows `WORLD.md`: the 16-pixel grid, the
  palette, the outline, the poses and frames, the timing and the emotes.
  Art is drawn in code from a spec, so a new bot needs no new art. Art made
  elsewhere (Canva, Flow or any image tool) comes in only as a sprite sheet
  that meets `WORLD.md` §8, and only if it is original: nothing from any
  game, show or brand.
- Moods come from live data (`botHealth()`, `needsYou()`, the hub's events
  and directives), never invented. So do meetings: `worldApi().meetings()` lists
  them, and `roomFor()` picks the place (WORLD.md §18). The daily sync's notes
  are the leads' own lines (`office_sync_note()`), never made up by the page. Errands are drawn from a bot's tools and
  role. Check the World at 390px and desktop, light and dark, and with
  reduced motion (browser checks: the canvas paints, A opens
  what MK faces, the list opens a bot, no sideways scroll, no page errors).
