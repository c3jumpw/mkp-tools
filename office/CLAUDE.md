<!--
  CLAUDE.md — working rules for anyone (person or AI) changing MKC office
  VERSION HISTORY
    v1  2026-12-10  Created with app v1.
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
it that way; a new kind of write is the owner's decision.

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
- Phone width (390px) and desktop, light and dark: no sideways scrolling.
- Signed in: start a written conversation, finish it, page through the
  recap, approve one update, open it again from Past conversations.
- Voice on a real phone in Safari: Talk, speak, Send; the transcript and the
  reply both appear, and the reply is read aloud with Voice replies on.
- Hiring desk: create a profile, copy the build prompt, remove the profile.
