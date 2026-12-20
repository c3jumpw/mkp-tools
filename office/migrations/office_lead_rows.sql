-- Office 3.0, phase 0: Pia (pa) and Sloane (ea) may each have one profile row in office_staff, so their
-- duties, checklist, playbook and tools live in the registry like every bot's. Their seats stay built in
-- (app.js v36 merges the row into the seat; it never adds a second desk). Every other code keeps its
-- pattern; office_staff_user_id_code_key still allows one row per code.
alter table public.office_staff drop constraint if exists office_staff_code_check;
alter table public.office_staff add constraint office_staff_code_check check (code ~ '^[a-z0-9_]{2,24}$');

-- Bot health counted Pia and Sloane from fixed lines. With a row they would count twice, so the fixed
-- lines now stand in only when a lead has no row.
create or replace function public.office_bot_health(p_user uuid default null::uuid)
 returns table(bot text, name text, reg_status text, last_at timestamp with time zone, last_summary text, expected_7d integer, runs_7d integer, ok_7d integer, nothing_7d integer, failed_7d integer, missed_7d integer, waiting_now integer, state text)
 language sql
 stable
 set search_path to 'public'
as $function$
  with u as (select coalesce(p_user, auth.uid()) as uid),
  today as (select (now() at time zone 'America/New_York')::date as d),
  board as (select b.* from today, office_run_board(today.d - 7, today.d, (select uid from u)) b where b.due_at <= now()),
  bots as (
    select s.code as bot, s.name, s.status as reg_status from office_staff s, u where s.user_id = u.uid
    union all
    select l.code, l.name, 'active' from (values ('pa', 'Pia'), ('ea', 'Sloane')) as l(code, name), u
    where not exists (select 1 from office_staff s where s.user_id = u.uid and s.code = l.code)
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
$function$;
