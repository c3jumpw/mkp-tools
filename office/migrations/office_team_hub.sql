-- =========================================================================
-- office_team_hub — the hub's live events, directives, and the Grok platform
-- =========================================================================
-- PURPOSE  Phase 1 of the digital team blueprint. Adds two tables the office
--          reads live, and lets a registry row say a bot runs on Grok.
--          office_events      one row per thing a bot does (start, step, draft,
--                             done, fail, flag, ack). The office floor listens
--                             to inserts through Supabase Realtime.
--          office_directives  updates MK (or the Chief of Staff) posts to one
--                             bot, one desk or everyone. A bot reads its open
--                             ones at the start of a run and acknowledges each
--                             with an 'ack' event.
-- APPLY    As the named migration "office_team_hub", only after MK approves.
--          Until it is applied the office hides every hub feature.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(),
--          anon revoked (office/CLAUDE.md rule 4). No personal data here.
-- VERSION HISTORY
--   v1  2026-12-11  Initial version.
-- =========================================================================

-- 1. Bots may run on Grok.
alter table public.office_staff drop constraint if exists office_staff_platform_check;
alter table public.office_staff add constraint office_staff_platform_check
  check (platform = any (array['claude_scheduled', 'claude_chat', 'office_app', 'outside_tool', 'grok']));

-- 2. Live events.
create table if not exists public.office_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bot        text not null check (bot ~ '^[a-z0-9_]{2,24}$'),
  kind       text not null check (kind = any (array['start', 'step', 'draft', 'done', 'fail', 'flag', 'ack'])),
  job        text not null default '' check (char_length(job) <= 80),
  what       text not null check (char_length(what) between 1 and 200),
  entity     text not null default '' check (char_length(entity) <= 60),
  link       text not null default '' check (char_length(link) <= 40),
  at         timestamptz not null default now()
);
create index if not exists office_events_user_at on public.office_events (user_id, at desc);
create index if not exists office_events_user_bot_at on public.office_events (user_id, bot, at desc);
alter table public.office_events enable row level security;
create policy "own rows" on public.office_events for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_events from anon;

-- 3. Directives.
create table if not exists public.office_directives (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  audience   text not null check (audience ~ '^(all|team:(pa|ea|cos)|[a-z0-9_]{2,24})$'),
  body       text not null check (char_length(body) between 1 and 600),
  from_who   text not null default 'mk' check (from_who ~ '^[a-z0-9_]{2,24}$'),
  state      text not null default 'open' check (state = any (array['open', 'closed'])),
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);
create index if not exists office_directives_user_state on public.office_directives (user_id, state, created_at desc);
alter table public.office_directives enable row level security;
create policy "own rows" on public.office_directives for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_directives from anon;

-- 4. Live updates on the office floor.
alter publication supabase_realtime add table public.office_events;
