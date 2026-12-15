-- =========================================================================
-- office_bridge_run — a bot outside Claude logs a whole run, as Claude bots do
-- =========================================================================
-- PURPOSE  Claude bots end every run with one office_log_run() call, which
--          writes the feed lines and the run together, so the Activity hub
--          tells a done run from a missed one. Bots on Grok Bot or OpenBot
--          reach the office only through the Hanger connector with their
--          bridge key, and until now could only write single events: their
--          runs never counted. office_bridge_run() gives them the same call:
--          it checks the key and hands the run to office_log_run() for that
--          key's bot, marked with routine 'hanger' so the office can show
--          which runs came through the Hanger (the Grok pilot's comparison).
-- APPLY    As the named migration "office_bridge_run", only after MK approves.
--          Until then the connector's log_run tool answers that it is not
--          open yet and the bot logs with log_activity as before.
-- RULES    Security definer, the only new function anon may call, and only
--          with a live key for a bot that is not paused (office_bridge_key).
--          At most 40 runs a bot a day. Nothing else changes.
-- VERSION HISTORY
--   v1  2026-12-15  Initial version.
-- =========================================================================

create or replace function public.office_bridge_run(
  p_key text, p_job text, p_status text, p_summary text,
  p_waiting integer, p_changed integer, p_items jsonb, p_started timestamptz
)
returns json
language plpgsql
security definer
set search_path to ''
as $$
declare
  k record;
  n integer;
  rid bigint;
begin
  select * into k from public.office_bridge_key(p_key);
  if k.bot is null then raise exception 'Bridge key not accepted.' using errcode = 'insufficient_privilege'; end if;
  select count(*) into n from public.office_runs r where r.user_id = k.owner and r.bot = k.bot and r.started_at > now() - interval '1 day';
  if n >= 40 then raise exception 'This bot has logged 40 runs today.' using errcode = 'check_violation'; end if;
  rid := public.office_log_run(k.owner, k.bot, left(coalesce(p_job, ''), 80), p_status, p_summary,
                               least(greatest(coalesce(p_waiting, 0), 0), 999), least(greatest(coalesce(p_changed, 0), 0), 999),
                               coalesce(p_items, '[]'::jsonb), case when p_started > now() - interval '8 hours' and p_started <= now() then p_started end, 'hanger');
  return json_build_object('run', rid, 'bot', k.bot, 'status', p_status);
end;
$$;
revoke all on function public.office_bridge_run(text, text, text, text, integer, integer, jsonb, timestamptz) from public;
grant execute on function public.office_bridge_run(text, text, text, text, integer, integer, jsonb, timestamptz) to anon, authenticated;
