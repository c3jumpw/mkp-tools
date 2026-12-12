-- =========================================================================
-- office_activity_hub — every bot run in one place, logged without a model
-- =========================================================================
-- PURPOSE  Makes Office MKP the hub for all agent activity.
--          1. office_runs: one row per bot run (what ran, how it ended, how
--             many things wait on MK, what it changed). Filled two ways, both
--             without spending a model turn on bookkeeping:
--             a. a trigger on office_events turns a bot's start and done/fail
--                events into a run row (bots that still log event by event);
--             b. office_log_run(): one call at the end of a run writes the run
--                row and every event of the run (drafts, flags, acks, done) in
--                a single statement. This replaces 5 to 25 separate inserts.
--          2. office_jobs: the expected schedule as data (bot, job, days, time,
--             the routine that runs it, the channel it lives in, a connector
--             it still needs). A job is expected only from its created_at
--             on. Lets the database tell a missed run from a quiet day, with
--             no scheduler and no model.
--          3. office_run_board(): every expected run in a date range with its
--             state (upcoming, due, ok, nothing, failed, skipped, running,
--             stalled, reported, blocked, missed), computed when read.
--          4. office_bot_health(): one row per bot: last activity, runs, misses
--             and fails in 7 days, and a state (ok, quiet, missing, failing,
--             silent, idle, building, paused). Rowan's brief reads this in one
--             call instead of working it out from the raw feed.
-- APPLY    As the named migration "office_activity_hub", only after MK approves.
--          Until it exists the office builds the same views from office_events
--          and each bot's Schedule line, so nothing breaks before or after.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(),
--          anon revoked on every table and function (office/CLAUDE.md rule 4).
--          Functions run as the caller (security invoker), so row security
--          decides what each caller sees; only the events trigger runs as
--          its owner, and it only writes run rows for the event's own user.
--          No personal data here: the schedule rows are added separately.
-- VERSION HISTORY
--   v1  2026-12-12  Initial version. office_log_run() finishes a run opened by a
--                   start event instead of adding a second one.
-- =========================================================================

-- ---------- 1. runs ----------
create table if not exists public.office_runs (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bot         text not null check (bot ~ '^[a-z0-9_]{2,24}$'),
  job         text not null default '' check (char_length(job) <= 80),
  status      text not null check (status = any (array['running', 'ok', 'nothing', 'failed', 'skipped'])),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  summary     text not null default '' check (char_length(summary) <= 240),
  waiting     smallint not null default 0 check (waiting between 0 and 999),
  changed     smallint not null default 0 check (changed between 0 and 999),
  source      text not null default 'bot' check (source = any (array['bot', 'events', 'system'])),
  routine     text not null default '' check (char_length(routine) <= 40)
);
create index if not exists office_runs_user_started on public.office_runs (user_id, started_at desc);
create index if not exists office_runs_user_bot_started on public.office_runs (user_id, bot, started_at desc);
alter table public.office_runs enable row level security;
drop policy if exists "own rows" on public.office_runs;
create policy "own rows" on public.office_runs for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_runs from anon;

-- ---------- 2. the expected schedule ----------
create table if not exists public.office_jobs (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bot         text not null check (bot ~ '^[a-z0-9_]{2,24}$'),
  job         text not null check (char_length(job) between 1 and 80),
  what        text not null default '' check (char_length(what) <= 120),
  days        smallint[] not null default '{}' check (days <@ array[0,1,2,3,4,5,6]::smallint[]),
  month_day   smallint check (month_day between 1 and 31),
  at          time not null,
  tz          text not null default 'America/New_York' check (char_length(tz) <= 40),
  grace_min   smallint not null default 180 check (grace_min between 15 and 720),
  routine     text not null default '' check (char_length(routine) <= 40),
  channel     text not null default '' check (char_length(channel) <= 60),
  needs       text not null default '' check (char_length(needs) <= 40),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (cardinality(days) > 0 or month_day is not null)
);
create unique index if not exists office_jobs_slot on public.office_jobs (user_id, bot, job, at, month_day, days);
alter table public.office_jobs enable row level security;
drop policy if exists "own rows" on public.office_jobs;
create policy "own rows" on public.office_jobs for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_jobs from anon;

-- ---------- 3. events become runs, with no model involved ----------
/**
 * After an event: a start opens a run; a done or fail closes the newest open run of that bot
 * from the last 8 hours (the same job first), or records a finished run when there was no start.
 * Acks and directive results are not runs. office_log_run() switches this off for its own rows.
 */
create or replace function public.office_events_run() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record; st text; w int; parsed int;
begin
  if coalesce(current_setting('office.log_run', true), '') = 'on' then return null; end if;
  if new.job like 'directive-%' then return null; end if;
  if new.kind = 'start' then
    insert into office_runs (user_id, bot, job, status, started_at, summary, source)
    values (new.user_id, new.bot, new.job, 'running', new.at, left(new.what, 240), 'events');
  elsif new.kind in ('done', 'fail') then
    select id, started_at, job into r from office_runs
      where user_id = new.user_id and bot = new.bot and status = 'running'
        and started_at between new.at - interval '8 hours' and new.at
      order by (job = new.job) desc, started_at desc limit 1;
    select count(*) into w from office_events
      where user_id = new.user_id and bot = new.bot and kind in ('draft', 'flag') and job not like 'directive-%'
        and at between coalesce(r.started_at, new.at - interval '10 minutes') and new.at;
    parsed := nullif(substring(new.what from '(\d{1,3})\s+(?:items?\s+|decisions?\s+|questions?\s+|things?\s+)?(?:waiting|wait)'), '')::int;
    w := greatest(w, coalesce(parsed, 0));
    st := case when new.kind = 'fail' then 'failed'
               when w = 0 and new.what ~* '(nothing (needed|to do|due|new|waiting)|no (action|work|change)s? needed|all clear|0 waiting)' then 'nothing'
               else 'ok' end;
    if r.id is not null then
      update office_runs set status = st, finished_at = new.at, summary = left(new.what, 240), waiting = least(w, 999),
        job = case when job = '' then new.job else job end
      where id = r.id;
    else
      insert into office_runs (user_id, bot, job, status, started_at, finished_at, summary, waiting, source)
      values (new.user_id, new.bot, new.job, st, new.at, new.at, left(new.what, 240), least(w, 999), 'events');
    end if;
  end if;
  return null;
end $$;
revoke all on function public.office_events_run() from public, anon, authenticated;
drop trigger if exists office_events_run on public.office_events;
create trigger office_events_run after insert on public.office_events
  for each row execute function public.office_events_run();

-- ---------- 4. one call to log a whole run ----------
/**
 * Log a finished run in one statement: the run row plus its events for the live feed.
 *   p_status  ok | nothing (ran, nothing needed) | failed | skipped (could not run, e.g. a connector is missing)
 *   p_items   up to 12 of {"kind": "draft|flag|step|ack|review|done|fail", "what": "...", "job": "...", "entity": "...", "link": "..."}
 *             ack, done and fail are for directives (job directive-<id>); other items take the run's job when they have none.
 * Returns the run id. Runs as the caller, so row security applies.
 */
create or replace function public.office_log_run(
  p_user uuid, p_bot text, p_job text, p_status text, p_summary text,
  p_waiting int default 0, p_changed int default 0, p_items jsonb default '[]'::jsonb,
  p_started timestamptz default null, p_routine text default ''
) returns bigint
language plpgsql security invoker set search_path = public as $$
declare
  it jsonb; k text; n int := 0; flagged int := 0; rid bigint; t0 timestamptz; open_id bigint; open_at timestamptz;
begin
  if p_status is null or p_status <> all (array['ok', 'nothing', 'failed', 'skipped']) then
    raise exception 'office_log_run: status must be ok, nothing, failed or skipped';
  end if;
  if coalesce(btrim(p_summary), '') = '' then raise exception 'office_log_run: summary is required'; end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'office_log_run: items must be a JSON array'; end if;
  -- A run that wrote a start event already has an open row (made by the trigger): finish that one, not a second.
  select r.id, r.started_at into open_id, open_at from office_runs r
   where r.user_id = p_user and r.bot = p_bot and r.status = 'running' and r.started_at > now() - interval '8 hours'
   order by (r.job = coalesce(p_job, '')) desc, r.started_at desc limit 1;
  t0 := coalesce(p_started, open_at, now());
  perform set_config('office.log_run', 'on', true);
  for it in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    n := n + 1; exit when n > 12;
    k := coalesce(it->>'kind', 'step');
    if k <> all (array['draft', 'flag', 'step', 'ack', 'review', 'done', 'fail']) then k := 'step'; end if;
    -- done and fail inside a run are only for a directive's result (job directive-<id>); the run's own end comes last
    if k in ('done', 'fail') and coalesce(it->>'job', '') not like 'directive-%' then k := 'step'; end if;
    if k in ('draft', 'flag') then flagged := flagged + 1; end if;
    insert into office_events (user_id, bot, kind, job, what, entity, link, at)
    values (p_user, p_bot, k, left(coalesce(nullif(it->>'job', ''), p_job, ''), 80),
            left(coalesce(nullif(btrim(it->>'what'), ''), k), 200), left(coalesce(it->>'entity', ''), 60), left(coalesce(it->>'link', ''), 40),
            least(now(), t0 + make_interval(secs => n)));
  end loop;
  insert into office_events (user_id, bot, kind, job, what)
  values (p_user, p_bot, case when p_status = 'failed' then 'fail' else 'done' end, left(coalesce(p_job, ''), 80), left(btrim(p_summary), 200));
  if open_id is not null then
    update office_runs set job = left(coalesce(p_job, ''), 80), status = p_status, finished_at = now(), summary = left(btrim(p_summary), 240),
           waiting = least(greatest(coalesce(p_waiting, 0), flagged), 999), changed = least(greatest(coalesce(p_changed, 0), 0), 999),
           source = 'bot', routine = left(coalesce(p_routine, ''), 40)
     where id = open_id returning id into rid;
  else
    insert into office_runs (user_id, bot, job, status, started_at, finished_at, summary, waiting, changed, source, routine)
    values (p_user, p_bot, left(coalesce(p_job, ''), 80), p_status, t0, now(), left(btrim(p_summary), 240),
            least(greatest(coalesce(p_waiting, 0), flagged), 999), least(greatest(coalesce(p_changed, 0), 0), 999), 'bot', left(coalesce(p_routine, ''), 40))
    returning id into rid;
  end if;
  perform set_config('office.log_run', 'off', true);
  return rid;
end $$;
revoke all on function public.office_log_run(uuid, text, text, text, text, int, int, jsonb, timestamptz, text) from public, anon;
grant execute on function public.office_log_run(uuid, text, text, text, text, int, int, jsonb, timestamptz, text) to authenticated;

-- ---------- 5. the run board: expected runs and how each went ----------
/**
 * Every expected run between two dates (in each job's own time zone) and its state:
 *   upcoming   not due yet            due      due, inside its grace window, nothing logged yet
 *   ok / nothing / failed / skipped    the run row that answered it
 *   running    started, not finished  stalled  started, past the grace window with no end
 *   reported   events only, no run row (an older prompt)
 *   blocked    nothing logged and the job still needs a connector
 *   missed     past the grace window and nothing logged at all
 */
create or replace function public.office_run_board(p_from date, p_to date, p_user uuid default null)
returns table (day date, bot text, job text, what text, due_at timestamptz, state text, run_id bigint,
               summary text, waiting int, changed int, routine text, channel text, needs text)
language sql stable security invoker set search_path = public as $$
  with u as (select coalesce(p_user, auth.uid()) as uid),
  d as (select g::date as day from generate_series(p_from, least(p_to, p_from + 62), interval '1 day') g),
  slots as (
    select d.day, j.*, ((d.day + j.at) at time zone j.tz) as due
    from office_jobs j cross join d cross join u
    where j.user_id = u.uid and j.active
      and (extract(dow from d.day)::smallint = any (j.days) or j.month_day = extract(day from d.day)::smallint)
      and ((d.day + j.at) at time zone j.tz) >= j.created_at  -- a job is expected only from when it was added
  )
  select s.day, s.bot, s.job, s.what, s.due,
    case
      when r.id is not null then
        case when r.status = 'running' and now() > r.started_at + make_interval(mins => s.grace_min) then 'stalled' else r.status end
      when ev.n > 0 then 'reported'
      when now() < s.due then 'upcoming'
      when s.needs <> '' then 'blocked'
      when now() < s.due + make_interval(mins => s.grace_min) then 'due'
      else 'missed'
    end,
    r.id, coalesce(r.summary, ev.last_what, ''), coalesce(r.waiting, 0)::int, coalesce(r.changed, 0)::int, s.routine, s.channel, s.needs
  from slots s
  left join lateral (
    select x.* from office_runs x
    where x.user_id = s.user_id and x.bot = s.bot
      and x.started_at between s.due - interval '20 minutes' and s.due + make_interval(mins => s.grace_min)
      -- the run of this job, or (for a run that does several jobs) one that began within 30 minutes of the slot
      and (x.job = s.job or position(s.job in x.job) > 0 or abs(extract(epoch from x.started_at - s.due)) <= 1800)
    order by (x.job = s.job or position(s.job in x.job) > 0) desc, abs(extract(epoch from x.started_at - s.due)) limit 1
  ) r on true
  left join lateral (
    select count(*) as n, (array_agg(e.what order by e.at desc))[1] as last_what from office_events e
    where e.user_id = s.user_id and e.bot = s.bot and e.job not like 'directive-%'
      and e.at between s.due - interval '20 minutes' and s.due + make_interval(mins => s.grace_min)
      and (e.job = s.job or position(s.job in e.job) > 0 or abs(extract(epoch from e.at - s.due)) <= 1800)
  ) ev on true
  order by s.due, s.bot, s.job;
$$;
revoke all on function public.office_run_board(date, date, uuid) from public, anon;
grant execute on function public.office_run_board(date, date, uuid) to authenticated;

-- ---------- 6. one line per bot ----------
/**
 * Each bot's standing over the last seven days (Pia and Sloane included, as pa and ea):
 *   building / paused   from the registry          idle     no expected runs (works when asked)
 *   silent    expected runs in the last 2 days and no activity of any kind in 48 hours
 *   missing   a run missed in the last 24 hours     failing  its latest run failed
 *   quiet     its latest run found nothing to do    ok       otherwise
 */
create or replace function public.office_bot_health(p_user uuid default null)
returns table (bot text, name text, reg_status text, last_at timestamptz, last_summary text, expected_7d int, runs_7d int,
               ok_7d int, nothing_7d int, failed_7d int, missed_7d int, waiting_now int, state text)
language sql stable security invoker set search_path = public as $$
  with u as (select coalesce(p_user, auth.uid()) as uid),
  today as (select (now() at time zone 'America/New_York')::date as d),
  board as (select b.* from today, office_run_board(today.d - 7, today.d, (select uid from u)) b where b.due_at <= now()),
  bots as (
    select s.code as bot, s.name, s.status as reg_status from office_staff s, u where s.user_id = u.uid
    union all select 'pa', 'Pia', 'active' union all select 'ea', 'Sloane', 'active'
  ),
  last_act as (
    select b.bot, greatest(
      (select max(e.at) from office_events e, u where e.user_id = u.uid and e.bot = b.bot),
      (select max(coalesce(r.finished_at, r.started_at)) from office_runs r, u where r.user_id = u.uid and r.bot = b.bot)) as at
    from bots b
  ),
  last_run as (
    select distinct on (r.bot) r.bot, r.status, r.summary, r.waiting from office_runs r, u
    where r.user_id = u.uid order by r.bot, r.started_at desc
  ),
  agg as (
    select b.bot,
      count(*) filter (where true)::int as expected_7d,
      count(*) filter (where b.state in ('ok', 'nothing', 'failed', 'skipped', 'reported', 'running', 'stalled'))::int as runs_7d,
      count(*) filter (where b.state = 'ok')::int as ok_7d,
      count(*) filter (where b.state = 'nothing')::int as nothing_7d,
      count(*) filter (where b.state in ('failed', 'stalled'))::int as failed_7d,
      count(*) filter (where b.state = 'missed')::int as missed_7d,
      count(*) filter (where b.state = 'missed' and b.due_at > now() - interval '24 hours')::int as missed_24h,
      count(*) filter (where b.due_at > now() - interval '48 hours' and b.state not in ('blocked'))::int as expected_48h
    from board b group by b.bot
  )
  select b.bot, b.name, b.reg_status, la.at, coalesce(lr.summary, ''), coalesce(a.expected_7d, 0), coalesce(a.runs_7d, 0),
    coalesce(a.ok_7d, 0), coalesce(a.nothing_7d, 0), coalesce(a.failed_7d, 0), coalesce(a.missed_7d, 0), coalesce(lr.waiting, 0)::int,
    case
      when b.reg_status = 'paused' then 'paused'
      when coalesce(a.expected_7d, 0) = 0 and b.reg_status = 'building' then 'building'
      when coalesce(a.expected_7d, 0) = 0 then 'idle'
      when coalesce(a.expected_48h, 0) > 0 and (la.at is null or la.at < now() - interval '48 hours') then 'silent'
      when coalesce(a.missed_24h, 0) > 0 then 'missing'
      when lr.status = 'failed' then 'failing'
      when lr.status = 'nothing' then 'quiet'
      else 'ok'
    end
  from bots b
  left join agg a on a.bot = b.bot
  left join last_act la on la.bot = b.bot
  left join last_run lr on lr.bot = b.bot
  order by b.bot;
$$;
revoke all on function public.office_bot_health(uuid) from public, anon;
grant execute on function public.office_bot_health(uuid) to authenticated;

-- ---------- 7. the runs feed is live too ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'office_runs') then
    alter publication supabase_realtime add table public.office_runs;
  end if;
end $$;
