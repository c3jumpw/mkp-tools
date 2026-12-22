-- =========================================================================
-- office_sweeps — who checked what, and up to when
-- =========================================================================
-- PURPOSE  MK, Dec 22: between Pia and Sloane, everything done in the MKC and
--          MKP is checked and put in the right place through the day, and both
--          know all of it. The work is split in two lanes: 'work' (Sloane) and
--          'personal' (Pia). office_sources lists every place to check, its
--          lane and how. office_sweeps holds one row per sweep: the time it
--          covers (each starts where the lane's last one ended, so nothing
--          falls between two runs), what was reached or not, and what was
--          filed, handed over or left. Each lead reads the other's sweep
--          first. The Activity hub shows both as "In sync".
-- APPLY    As the named migration "office_sweeps", only after MK approves.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(), anon
--          revoked. Summaries are counts and plain words: no personal details.
-- VERSION HISTORY
--   v1  2026-12-22  Initial version.
-- =========================================================================

create table if not exists public.office_sources (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key         text not null check (key ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  lane        text not null check (lane in ('work', 'personal')),
  name        text not null check (char_length(name) between 1 and 80),
  how         text not null default '' check (char_length(how) <= 600),
  max_hours   integer not null default 24 check (max_hours between 1 and 720),
  sort        integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, key)
);
alter table public.office_sources enable row level security;
drop policy if exists "own rows" on public.office_sources;
create policy "own rows" on public.office_sources for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_sources from anon;

create table if not exists public.office_sweeps (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bot         text not null check (bot ~ '^[a-z0-9_]{2,24}$'),
  lane        text not null check (lane in ('work', 'personal')),
  from_at     timestamptz not null,
  to_at       timestamptz not null,
  sources     jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  seen        integer not null default 0 check (seen >= 0),
  filed       integer not null default 0 check (filed >= 0),
  handed      integer not null default 0 check (handed >= 0),
  gaps        integer not null default 0 check (gaps >= 0),
  summary     text not null default '' check (char_length(summary) <= 600),
  created_at  timestamptz not null default now(),
  check (to_at >= from_at)
);
create index if not exists office_sweeps_lane on public.office_sweeps (user_id, lane, to_at desc);
alter table public.office_sweeps enable row level security;
drop policy if exists "own rows" on public.office_sweeps;
create policy "own rows" on public.office_sweeps for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_sweeps from anon;

/**
 * Start a sweep: since when, the lane's sources, the other lane's last sweep, and everything the
 * office itself recorded since then (runs, flags, failures, drafts, chats, directives, gate asks).
 */
create or replace function public.office_sweep_start(p_user uuid, p_lane text)
returns jsonb language plpgsql stable set search_path to '' as $$
declare since timestamptz; u uuid := p_user;
begin
  if p_lane not in ('work', 'personal') then raise exception 'office: the lane is work or personal'; end if;
  select max(to_at) into since from public.office_sweeps where user_id = u and lane = p_lane;
  since := greatest(coalesce(since, now() - interval '24 hours'), now() - interval '7 days');
  return jsonb_build_object(
    'since', since, 'now', now(), 'lane', p_lane,
    'sources', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'name', name, 'how', how) order by sort) from public.office_sources where user_id = u and active and lane = p_lane), '[]'::jsonb),
    'other_lane', (select to_jsonb(s) - 'user_id' from public.office_sweeps s where s.user_id = u and s.lane <> p_lane order by s.to_at desc limit 1),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('bot', bot, 'job', job, 'status', status, 'waiting', waiting, 'said', left(summary, 200)) order by started_at)
              from public.office_runs where user_id = u and coalesce(finished_at, started_at) > since), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(x.j) from (select jsonb_build_object('bot', bot, 'kind', kind, 'job', job, 'what', left(what, 160)) j
              from public.office_events where user_id = u and at > since and kind in ('flag', 'fail', 'draft') order by at desc limit 60) x), '[]'::jsonb),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('with', assistant, 'title', title, 'status', status, 'source', source, 'link', link))
              from public.office_conversations where user_id = u and updated_at > since), '[]'::jsonb),
    'directives_open', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'from', from_who, 'to', audience, 'body', left(body, 200)) order by created_at)
              from public.office_directives where user_id = u and state = 'open'), '[]'::jsonb),
    'gate_waiting', (select count(*) from public.office_gates where user_id = u and state = 'waiting'));
end $$;

/**
 * End a sweep. The window starts where the lane's last sweep ended. p_sources lists what was looked
 * at: [{"key":"jtg","ok":true,"n":3}, {"key":"clickup-ja","ok":false,"note":"no access"}]. A key that
 * is not a source of this lane is refused, so nothing is claimed that is not on the list.
 */
create or replace function public.office_log_sweep(p_user uuid, p_bot text, p_lane text, p_sources jsonb,
  p_seen integer default 0, p_filed integer default 0, p_handed integer default 0, p_gaps integer default 0,
  p_summary text default '', p_to timestamptz default now())
returns public.office_sweeps language plpgsql set search_path to '' as $$
declare s public.office_sweeps; since timestamptz; bad text; upto timestamptz := least(coalesce(p_to, now()), now());
begin
  select string_agg(coalesce(x ->> 'key', '?'), ', ') into bad from jsonb_array_elements(coalesce(p_sources, '[]'::jsonb)) x
    where not exists (select 1 from public.office_sources o where o.user_id = p_user and o.lane = p_lane and o.key = x ->> 'key');
  if bad is not null then raise exception 'office: not a source of the % lane: %', p_lane, bad; end if;
  select max(to_at) into since from public.office_sweeps where user_id = p_user and lane = p_lane;
  since := least(coalesce(since, upto - interval '24 hours'), upto);
  insert into public.office_sweeps (user_id, bot, lane, from_at, to_at, sources, seen, filed, handed, gaps, summary)
  values (p_user, lower(trim(p_bot)), p_lane, since, upto, coalesce(p_sources, '[]'::jsonb), coalesce(p_seen, 0), coalesce(p_filed, 0),
          coalesce(p_handed, 0), coalesce(p_gaps, 0), left(coalesce(p_summary, ''), 600))
  returning * into s;
  return s;
end $$;
revoke all on function public.office_sweep_start(uuid, text) from public, anon;
revoke all on function public.office_log_sweep(uuid, text, text, jsonb, integer, integer, integer, integer, text, timestamptz) from public, anon;
