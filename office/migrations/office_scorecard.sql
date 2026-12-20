-- =========================================================================
-- office_scorecard — the JTG Friday scorecard
-- =========================================================================
-- PURPOSE  Office 3.0, phase 1. Five Friday numbers tell MK whether JTG is
--          working: leads added (target 25), follow-ups sent (all that were
--          due), deals moved a stage (target 3), posts out (target 3) and
--          invoices paid (all that were due), plus one office number: items
--          MK approved without edits, which feeds the autonomy ladder.
--          Reese logs the sales numbers after her Friday CRM report; Sloane
--          logs the rest in the Friday wrap and opens the wrap with all six.
--          The office shows them on the Scorecard tile, week by week.
-- DATA     One row per week (the Friday it closes, New York time) and metric.
--          A number nobody could count stays empty (value null) and says why
--          in source. Logging again the same week replaces the number.
-- APPLY    As the named migration "office_scorecard", only after MK approves.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(),
--          anon revoked (office/CLAUDE.md rule 4). Counts only: no names,
--          amounts or message text.
-- VERSION HISTORY
--   v1  2026-12-19  Initial version.
-- =========================================================================

create table if not exists public.office_scorecard (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week        date not null check (extract(isodow from week) = 5),
  metric      text not null check (metric in ('leads_added', 'followups_sent', 'deals_moved', 'posts_out', 'invoices_paid', 'approved_unedited')),
  value       integer check (value is null or value between 0 and 100000),
  due         integer check (due is null or due between 0 and 100000),
  source      text not null default '' check (char_length(source) <= 240),
  bot         text not null check (bot ~ '^[a-z0-9_]{2,24}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, week, metric)
);
create index if not exists office_scorecard_user on public.office_scorecard (user_id, week desc);
alter table public.office_scorecard enable row level security;
drop policy if exists "own rows" on public.office_scorecard;
create policy "own rows" on public.office_scorecard for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_scorecard from anon;

/**
 * A bot logs one scorecard number: the week is the Friday it closes (any date is moved to the Friday
 * on or after it), the value may be null when it could not be counted, and source says where it came
 * from. Logging the same week and metric again replaces it. Returns the stored row.
 */
create or replace function public.office_log_score(p_user uuid, p_bot text, p_week date, p_metric text,
  p_value integer default null, p_due integer default null, p_source text default '')
returns public.office_scorecard
language plpgsql
set search_path to ''
as $$
declare
  wk date := p_week + ((5 - extract(isodow from p_week)::int + 7) % 7);
  r public.office_scorecard;
begin
  insert into public.office_scorecard (user_id, week, metric, value, due, source, bot)
  values (p_user, wk, lower(trim(p_metric)), p_value, p_due, left(coalesce(p_source, ''), 240), lower(trim(p_bot)))
  on conflict (user_id, week, metric) do update set value = excluded.value, due = excluded.due,
    source = excluded.source, bot = excluded.bot, updated_at = now()
  returning * into r;
  return r;
end;
$$;
revoke all on function public.office_log_score(uuid, text, date, text, integer, integer, text) from public, anon;
