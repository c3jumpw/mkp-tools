-- =========================================================================
-- office_meetings — the daily sync: what Pia and Sloane bring, and whether MK came
-- =========================================================================
-- PURPOSE  MK, Dec 24: Pia and Sloane meet once a weekday in the small
--          boardroom, and MK is asked to join when it starts. One row per day.
--          Each lead writes her own lines during a run she already has (Pia at
--          5:50 am, Sloane at 7:39 am), so the sync costs no extra run. The
--          office shows the lines as cards; joining or passing is saved here.
-- TIME     office_settings.data.sync: { "at": "08:15" } in Eastern time, or
--          { "off": true }. MK sets it in the Activity hub. Weekdays only.
-- PHONE    office_sync_note() returns the words, link and time for a phone
--          notification. It names no task, person or amount: a lock screen may
--          show it. MKC Core sends it (jtg-tools core.office_call), not this.
-- APPLY    As the named migration "office_meetings", only after MK approves.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(), anon
--          revoked.
-- VERSION HISTORY
--   v1  2026-12-24  Initial version.
-- =========================================================================

create table if not exists public.office_meetings (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null default 'daily-sync' check (kind in ('daily-sync')),
  day         date not null,
  at          timestamptz not null,
  agenda      jsonb not null default '{}'::jsonb check (jsonb_typeof(agenda) = 'object'),
  needs       integer not null default 0 check (needs >= 0),
  joined_at   timestamptz,
  skipped_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, kind, day)
);
alter table public.office_meetings enable row level security;
drop policy if exists "own rows" on public.office_meetings;
create policy "own rows" on public.office_meetings for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_meetings from anon;

/**
 * One lead's lines for today's sync: one to four short lines, the newest set replacing her last. p_needs is how many
 * things wait on MK, when she knows. Returns { "held": false, "why": … } on a weekend or when the sync is off, else
 * { "held": true, "at": …, "needs": n, "push": { "title", "body", "url", "at" } } for the phone notification.
 */
create or replace function public.office_sync_note(p_user uuid, p_bot text, p_lines text[], p_needs integer default null)
returns jsonb language plpgsql set search_path to '' as $$
declare cfg jsonb; hm text; d date := (now() at time zone 'America/New_York')::date; starts timestamptz; m public.office_meetings; lines jsonb; who text := lower(trim(p_bot));
begin
  if who not in ('pa', 'ea') then raise exception 'office: the daily sync is Pia''s and Sloane''s'; end if;
  select data -> 'sync' into cfg from public.office_settings where user_id = p_user;
  if coalesce((cfg ->> 'off')::boolean, false) then return jsonb_build_object('held', false, 'why', 'The daily sync is off'); end if;
  if extract(isodow from d) > 5 then return jsonb_build_object('held', false, 'why', 'No sync on weekends'); end if;
  select coalesce(jsonb_agg(left(trim(x), 220) order by n), '[]'::jsonb) into lines from unnest(p_lines) with ordinality t(x, n) where trim(coalesce(x, '')) <> '' and n <= 4;
  if jsonb_array_length(lines) = 0 then raise exception 'office: give one to four lines'; end if;
  hm := case when coalesce(cfg ->> 'at', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then cfg ->> 'at' else '08:15' end;
  starts := (d + hm::time) at time zone 'America/New_York';
  insert into public.office_meetings as o (user_id, kind, day, at, agenda, needs)
  values (p_user, 'daily-sync', d, starts, jsonb_build_object(who, lines), greatest(coalesce(p_needs, 0), 0))
  on conflict (user_id, kind, day) do update set at = excluded.at, agenda = o.agenda || excluded.agenda,
    needs = case when p_needs is null then o.needs else excluded.needs end, updated_at = now()
  returning * into m;
  return jsonb_build_object('held', true, 'at', m.at, 'needs', m.needs, 'push', jsonb_build_object(
    'title', 'Pia and Sloane are in the small boardroom',
    'body', case m.needs when 0 then 'Nothing waits on you.' when 1 then '1 thing for you.' else m.needs || ' things for you.' end || ' Join the daily sync?',
    'url', 'https://mkp-office.mkcworkspace.com/#sync', 'at', m.at));
end $$;
revoke all on function public.office_sync_note(uuid, text, text[], integer) from public, anon;
