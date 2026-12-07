<!--
  README.md — how My PD (pdl/) is put together and published
  VERSION HISTORY
    v1  2026-11-22  Created when the app moved to c3jumpw/mkp-tools: what lives where,
                    hosting on Vercel, updating, the change log, rebuilding the guide.
    v2  2026-12-07  System map for technical admins (system.html, system-map.json) and
                    the technical-admin code.
    v3  2026-12-07  The relay's code moved into this repo (pdl-relay/) with a deploy workflow.
-->

# My PD — Personal Development Library

A private, phone-first library of personal development audio, video and documents.
It also has a Vault for words, topics and ideas, a built-in picture guide,
What's new notes shown by role, and a System map for technical admins.

**Address:** https://mypd.mkcworkspace.com

## What lives where

| Thing | Where |
|---|---|
| The app (`index.html`), the guide (`guide.html`), the change log (`changelog.json`) | this folder, `c3jumpw/mkp-tools/pdl` |
| The System map page (`system.html`) and its data (`system-map.json`) | this folder |
| The library: media, covers, summaries, transcripts, collections, Trash | `c1jumpw/mkp-tools/pdl/media` (stays there) |
| Saves, uploads, large-file streaming, Vault and AI calls | Cloudflare Worker `pdl-relay`; holds the GitHub token and the Supabase and Gemini keys. Its code is in `pdl-relay/` at the top of this repo, and GitHub Actions deploys it (see `pdl-relay/README.md`) |
| Vault entries and attachments | Supabase, reached only through the relay |
| Old address `c1jumpw.github.io/mkp-tools/pdl/` | `c1jumpw/mkp-tools/pdl/index.html`, a small page that forwards here |

The app reads the library straight from GitHub (API, raw and jsDelivr) with no keys. Every write goes through the relay. `OWNER`, `REPO` and `MEDIA_PATH` at the top of `index.html` point at the library, not at this repo.

## Hosting (Vercel)

- Vercel project **mkp-tools-mypd** (team c3-jumpw), Git-linked to `c3jumpw/mkp-tools`, root directory `pdl`, framework *Other*, no build step. Pushing to `main` publishes in about a minute.
- Domain `mypd.mkcworkspace.com`: a `CNAME` record named `mypd` in GoDaddy DNS points at Vercel.
- `.vercelignore` keeps `README.md`, `CLAUDE.md` and `guide-src/` off the website.

## Updating the app

1. Change the files here.
2. In the same commit, add a release to `changelog.json` (see below and `CLAUDE.md`).
3. If a screen changed, rebuild the guide (`guide-src/README.md`).
4. Push to `main`. Check https://mypd.mkcworkspace.com after a minute.

## Change log and What's new

`changelog.json` is the permanent history. It also drives two things:
- The **What's new** sheet in the app. "everyone" items show after unlocking. "admin" items show on devices that use Organize, or the first time Organize is switched on.
- The **Change log** chapter in the guide (`guide.html#changelog`).

Releases are kept oldest first. Each release has a `version` (YYYY.MM.DD, `-2` for a second release that day), a `date`, a `title`, a `summary`, `versions` (file versions), `repo` and `commits`, plus items. Each item has a `type` (new, improved, fixed or changed), an `audience` (everyone or admin), a `title`, a `text` and an optional guide `link`.

Releases up to 2026.10.10 were rebuilt from the history of `pdl/index.html` in `c1jumpw/mkp-tools`.

## System map (technical admins)

`system.html` draws `system-map.json`: every part of My PD (hosting, the app, the relay's
routes, the library, Supabase, Gemini) and how they connect, with live checks that colour
each part. Open it in the app with Organize on (🛠 System map, under 📖 Guide) or at
https://mypd.mkcworkspace.com/system.html.

- **Technical-admin code.** The page asks for it once per device. It's a soft lock like
  the passcode: the site is public, so the map holds names and routes, never secrets.
  Only a salted SHA-256 of the code is stored (`TECH_HASH` in `system.html`). To change
  the code, run
  `python3 -c "import hashlib;print(hashlib.sha256(b'mypd-tech-v1:NEWCODE').hexdigest())"`,
  put the result in `TECH_HASH`, and add a change log release. Every device then asks again.
- **Live checks** only read: the site's change log, the old address, the relay's
  `/health` (owner, repo, branch, allowed folders, Vault and AI settings), the Vault
  through the relay, jsDelivr and the GitHub API. The relay address, app key and library
  location come from `index.html`, so they're set in one place.
- **Updating the map.** Edit `system-map.json` (its `schema` field explains each field)
  whenever a service, route, setting, table or host changes. The page's **Update this
  map with AI** section gives a copy-and-paste prompt for an assistant, and can preview
  a pasted map and download it as `system-map.json`.
- **Exports.** Download HTML (map, checks, parts, notes, prompt and the map's data in one
  file) or Download PDF (the map on page one, then the details).
- **Test.** `guide-src/systemmap_test.py` runs the page and the app's button offline:
  `python3 guide-src/systemmap_test.py . /tmp/pd-sm` (add `TECH_CODE=…` to test the gate).

## Rebuilding the guide

The guide's screenshots come from the real app running against a sample library. Every network call is answered locally, so nothing touches the real repo or relay. See `guide-src/README.md`.
