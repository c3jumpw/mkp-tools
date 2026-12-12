-- =========================================================================
-- office_task_routing — where a request to a bot goes, kept in one table
-- =========================================================================
-- PURPOSE  The routing map every bot reads when MK asks it for something:
--          which kinds of request become an item in the task system, and
--          where each kind goes (a list, the bot's home list, a tag). Bots
--          read it with one query at the start of a session, so their
--          playbooks name kinds of request, never list ids.
--          The same table holds the marker for "waiting on MK" (route kind
--          waiting), which the office reads to show those items.
-- SWAPPING THE TASK SYSTEM
--          ClickUp is the task system today. Moving to MKC Core means
--          changing these rows (system, target_kind, target_id) and the one
--          adapter in the office (api/clickup.js), not every bot's playbook.
-- APPLY    As the named migration "office_task_routing". The rows are added
--          separately (they name MK's lists), not in this file.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(),
--          anon revoked (office/CLAUDE.md rule 4). No personal data here.
-- VERSION HISTORY
--   v1  2026-12-12  Initial version.
-- =========================================================================

create table if not exists public.office_routes (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null check (kind ~ '^[a-z0-9-]{2,40}$'),
  label       text not null check (char_length(label) between 1 and 80),
  make_item   boolean not null default true,
  system      text not null default 'clickup' check (system = any (array['clickup', 'core'])),
  target_kind text not null check (target_kind = any (array['list', 'home', 'tag', 'playbook', 'none'])),
  target_id   text not null default '' check (target_id ~ '^[A-Za-z0-9_-]{0,40}$'),
  target_name text not null default '' check (char_length(target_name) <= 120),
  how         text not null default '' check (char_length(how) <= 300),
  sort        smallint not null default 100,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);
create unique index if not exists office_routes_user_kind on public.office_routes (user_id, kind);
alter table public.office_routes enable row level security;
drop policy if exists "own rows" on public.office_routes;
create policy "own rows" on public.office_routes for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_routes from anon;
grant select, insert, update, delete on public.office_routes to authenticated;

-- Chat recaps reach the office live (the hub's Latest discussion and Waiting on you), like runs.
-- Realtime keeps row-level security, so each member still sees only their own rows.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'office_conversations') then
    alter publication supabase_realtime add table public.office_conversations;
  end if;
end $$;
