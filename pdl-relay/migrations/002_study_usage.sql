-- 002_study_usage.sql — daily AI usage counter for the relay's limits (Supabase project mkp-tools).
-- Applied 2026-12-07 as migration "pdl_study_buddy_v2_usage". Re-runnable.
-- The app key is public, so the relay counts AI work per UTC day before calling Gemini.

create table if not exists public.pdl_study_usage (
  day   date not null,
  kind  text not null check (kind in ('generate','starter','explain')),
  n     int  not null default 0,
  primary key (day, kind)
);
alter table public.pdl_study_usage enable row level security;
revoke all on public.pdl_study_usage from anon, authenticated;

-- Adds p_n to today's count for p_kind if that stays within p_limit.
-- Returns the new count, or null when the request would go over the limit (nothing is added).
create or replace function public.pdl_study_bump_usage(p_kind text, p_n int, p_limit int)
returns int
language sql
security invoker
set search_path = public
as $$
  insert into public.pdl_study_usage as u (day, kind, n)
  select (now() at time zone 'utc')::date, p_kind, p_n
   where p_n <= p_limit
  on conflict (day, kind) do update set n = u.n + excluded.n
   where u.n + excluded.n <= p_limit
  returning n;
$$;
revoke all on function public.pdl_study_bump_usage(text, int, int) from public, anon, authenticated;
grant execute on function public.pdl_study_bump_usage(text, int, int) to service_role;
