-- =========================================================================
-- office_playbook — the action book and the dispatch labels
-- =========================================================================
-- PURPOSE  Office 3.0, phase 3. The rule book says how the team behaves; the
--          action book says who does what. One row per action: its owner,
--          the fallback owner, the channel, the mode (the bot does it, the
--          bot drafts and MK sends, a builder chat does it, or MK only), how
--          it is done, and four flags MK asked for on Dec 17: needs a login,
--          uses sensitive data, needs MK's desktop on, can run unattended.
--          Every bot and Duet looks an action up before doing it, so "who
--          sends a message to an existing client?" has one answer.
--          office_dispatch is the label lookup Duet sorts intake with: the
--          label goes on the MKC Core item as a tag (core.office_file's
--          p_tags), and says who runs it and where it is filed.
-- APPLY    As the named migration "office_playbook", only after MK approves.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(),
--          anon revoked (office/CLAUDE.md rule 4). No personal data: actions
--          and roles only. Bots never change these tables; a change is MK's,
--          on Sloane's proposal. No yes here widens the house rules.
-- VERSION HISTORY
--   v1  2026-12-19  Initial version.
-- =========================================================================

create table if not exists public.office_action_book (
  id            bigint generated always as identity primary key,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  action        text not null check (action ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  area          text not null default 'control' check (area in ('messages', 'leads', 'sales', 'content', 'delivery', 'money', 'control', 'personal', 'systems', 'limits')),
  title         text not null check (char_length(title) between 1 and 120),
  owner         text not null check (owner ~ '^[a-z0-9_]{2,24}$'),
  fallback      text check (fallback is null or fallback ~ '^[a-z0-9_]{2,24}$'),
  channel       text not null default '' check (char_length(channel) <= 80),
  mode          text not null default 'drafts' check (mode in ('does', 'drafts', 'builder', 'mk')),
  how           text not null default '' check (char_length(how) <= 1200),
  needs_login   boolean not null default false,
  sensitive     boolean not null default false,
  needs_desktop boolean not null default false,
  unattended    boolean not null default true,
  label         text check (label is null or label ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  sort          integer not null default 0,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, action)
);
create index if not exists office_action_book_user on public.office_action_book (user_id, active, owner, sort);
alter table public.office_action_book enable row level security;
drop policy if exists "own rows" on public.office_action_book;
create policy "own rows" on public.office_action_book for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_action_book from anon;
drop trigger if exists office_action_book_touch on public.office_action_book;
create trigger office_action_book_touch before update on public.office_action_book
  for each row execute function public.office_rules_touch();

create table if not exists public.office_dispatch (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label       text not null check (label ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  runs_it     text not null check (char_length(runs_it) between 1 and 80),
  owner       text check (owner is null or owner ~ '^[a-z0-9_]{2,24}$'),
  files_to    text not null default '' check (char_length(files_to) <= 120),
  sort        integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, label)
);
alter table public.office_dispatch enable row level security;
drop policy if exists "own rows" on public.office_dispatch;
create policy "own rows" on public.office_dispatch for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_dispatch from anon;
drop trigger if exists office_dispatch_touch on public.office_dispatch;
create trigger office_dispatch_touch before update on public.office_dispatch
  for each row execute function public.office_rules_touch();
