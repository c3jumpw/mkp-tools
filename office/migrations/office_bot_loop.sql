-- =========================================================================
-- office_bot_loop — bots directing each other, and the Grok bridge keys
-- =========================================================================
-- PURPOSE  Phase 2 of the digital team blueprint.
--          1. Bot-to-bot directives. office_directives already lets from_who be
--             a bot code; this adds a reply chain (parent_id, hops) and guard
--             rails in the database: no bot directs itself, a chain stops after
--             three hand-offs, and one bot posts at most 30 directives a day.
--          2. The Grok bridge. office_bot_keys holds one revocable key per bot,
--             stored only as a SHA-256 fingerprint. Three functions let the
--             bridge (office/api/bridge.js) and the browser desk
--             (office/api/desk.js) read that one bot's profile and open
--             directives, write that one bot's events and, for a key with the
--             review scope, read the team's recent events and send a directive.
--          3. A new event kind, review, for a supervisor's verdict on a job.
-- APPLY    As the named migration "office_bot_loop", only after MK approves.
--          Until it is applied the office hides the bridge-key controls and the
--          bridge route answers 503.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(),
--          anon revoked on every table (office/CLAUDE.md rule 4). The two
--          bridge functions are the only things anon may call, and each needs
--          a valid, unrevoked key for a bot that is not paused, owned by a
--          current office member. No personal data here.
-- VERSION HISTORY
--   v1  2026-12-11  Initial version.
--   v2  2026-12-11  Key scope (own or review), the profile and team feed for the
--                   browser desk, a review event kind, directives from a reviewer.
-- =========================================================================

-- 1. Reply chains on directives.
alter table public.office_directives
  add column if not exists parent_id bigint references public.office_directives(id) on delete set null,
  add column if not exists hops smallint not null default 0 check (hops between 0 and 3);
create index if not exists office_directives_user_from on public.office_directives (user_id, from_who, created_at desc);

/** Guard rails for every new directive: chain depth, no self-direction, a daily cap per bot. */
create or replace function public.office_directives_guard()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  parent_hops smallint;
  sent_today  integer;
begin
  if new.audience = new.from_who then
    raise exception 'A bot cannot send a directive to itself.' using errcode = 'check_violation';
  end if;
  new.hops := 0;
  if new.parent_id is not null then
    select d.hops into parent_hops from public.office_directives d
     where d.id = new.parent_id and d.user_id = new.user_id;
    if parent_hops is null then
      raise exception 'The directive this answers was not found.' using errcode = 'foreign_key_violation';
    end if;
    if parent_hops >= 3 then
      raise exception 'This chain of hand-offs is three deep. Flag it for a person instead.' using errcode = 'check_violation';
    end if;
    new.hops := parent_hops + 1;
  end if;
  if new.from_who <> 'mk' then
    select count(*) into sent_today from public.office_directives d
     where d.user_id = new.user_id and d.from_who = new.from_who and d.created_at > now() - interval '1 day';
    if sent_today >= 30 then
      raise exception 'This bot has sent 30 directives today. Flag it for a person instead.' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.office_directives_guard() from public, anon, authenticated;
drop trigger if exists office_directives_guard on public.office_directives;
create trigger office_directives_guard before insert on public.office_directives
  for each row execute function public.office_directives_guard();

-- 2. A supervisor's verdict on a job is its own kind of event.
alter table public.office_events drop constraint if exists office_events_kind_check;
alter table public.office_events add constraint office_events_kind_check
  check (kind = any (array['start', 'step', 'draft', 'done', 'fail', 'flag', 'ack', 'review']));

-- 3. Bridge keys: one row per key, the key itself is never stored.
create table if not exists public.office_bot_keys (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bot          text not null check (bot ~ '^[a-z0-9_]{2,24}$'),
  key_hash     text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  key_hint     text not null default '' check (char_length(key_hint) <= 8),
  scope        text not null default 'own' check (scope in ('own', 'review')),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);
alter table public.office_bot_keys add column if not exists scope text not null default 'own' check (scope in ('own', 'review'));
create unique index if not exists office_bot_keys_one_live on public.office_bot_keys (user_id, bot) where revoked_at is null;
alter table public.office_bot_keys enable row level security;
drop policy if exists "own rows" on public.office_bot_keys;
create policy "own rows" on public.office_bot_keys for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_bot_keys from anon;

/**
 * Internal: which bot a bridge key belongs to. Null unless the key is well formed, live, its bot is on
 * the team and not paused, and its owner is still an office member. Stamps last_used_at.
 */
drop function if exists public.office_bridge_key(text);
create function public.office_bridge_key(p_key text)
returns table (key_id bigint, owner uuid, bot text, reports_to text, scope text)
language plpgsql
security definer
set search_path to ''
as $$
declare
  h text;
begin
  if p_key is null or p_key !~ '^mkpb_[A-Za-z0-9]{40}$' then
    return;
  end if;
  h := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  return query
    update public.office_bot_keys k set last_used_at = now()
      from public.office_staff s
     where k.key_hash = h and k.revoked_at is null
       and s.user_id = k.user_id and s.code = k.bot and s.status <> 'paused'
       and exists (select 1 from public.office_members m where m.user_id = k.user_id)
    returning k.id, k.user_id, k.bot, s.reports_to, k.scope;
end;
$$;
revoke all on function public.office_bridge_key(text) from public, anon, authenticated;

/**
 * Bridge read: this key's bot's own profile and the open directives it has not acknowledged yet.
 * A review-scope key also gets the team roster and the last two days of the team's events.
 */
create or replace function public.office_bridge_directives(p_key text)
returns json
language plpgsql
security definer
set search_path to ''
as $$
declare
  k record;
  dirs json;
  prof json;
  team json := null;
  feed json := null;
begin
  select * into k from public.office_bridge_key(p_key);
  if k.bot is null then
    raise exception 'Bridge key not accepted.' using errcode = 'insufficient_privilege';
  end if;
  select coalesce(json_agg(json_build_object('id', d.id, 'body', d.body, 'from', d.from_who, 'answers', d.parent_id, 'at', d.created_at) order by d.created_at), '[]'::json)
    into dirs
    from public.office_directives d
   where d.user_id = k.owner and d.state = 'open'
     and (d.audience = 'all' or d.audience = k.bot
          or (k.reports_to in ('pa', 'ea', 'cos') and d.audience = 'team:' || k.reports_to)
          or (k.bot = 'cos' and d.audience = 'team:cos'))
     and not exists (select 1 from public.office_events e
                      where e.user_id = d.user_id and e.bot = k.bot and e.kind = 'ack' and e.job = 'directive-' || d.id);
  select json_build_object('name', s.name, 'title', s.title, 'purpose', s.purpose, 'duties', s.duties,
                           'rules', s.rules, 'schedule', s.schedule, 'playbook', s.playbook,
                           'checklist', s.checklist, 'reports_to', s.reports_to)
    into prof
    from public.office_staff s where s.user_id = k.owner and s.code = k.bot;
  if k.scope = 'review' then
    select coalesce(json_agg(json_build_object('code', s.code, 'name', s.name, 'title', s.title, 'status', s.status, 'reports_to', s.reports_to) order by s.code), '[]'::json)
      into team
      from public.office_staff s where s.user_id = k.owner;
    select coalesce(json_agg(x order by x.at desc), '[]'::json) into feed
      from (select e.id, e.bot, e.kind, e.job, e.what, e.entity, e.at
              from public.office_events e
             where e.user_id = k.owner and e.at > now() - interval '2 days'
             order by e.at desc limit 120) x;
  end if;
  return json_build_object('bot', k.bot, 'scope', k.scope, 'profile', prof, 'directives', dirs, 'team', team, 'events', feed);
end;
$$;

/** Bridge write: one event for this key's bot, at most 200 a day. */
create or replace function public.office_bridge_event(p_key text, p_kind text, p_job text, p_what text, p_entity text, p_link text)
returns json
language plpgsql
security definer
set search_path to ''
as $$
declare
  k record;
  n integer;
  new_id bigint;
begin
  select * into k from public.office_bridge_key(p_key);
  if k.bot is null then
    raise exception 'Bridge key not accepted.' using errcode = 'insufficient_privilege';
  end if;
  select count(*) into n from public.office_events e
   where e.user_id = k.owner and e.bot = k.bot and e.at > now() - interval '1 day';
  if n >= 200 then
    raise exception 'This bot has written 200 events today.' using errcode = 'check_violation';
  end if;
  insert into public.office_events (user_id, bot, kind, job, what, entity, link)
  values (k.owner, k.bot, p_kind, coalesce(p_job, ''), p_what, coalesce(p_entity, ''), coalesce(p_link, ''))
  returning id into new_id;
  return json_build_object('id', new_id, 'bot', k.bot);
end;
$$;

/**
 * Bridge directive: a review-scope key's bot asks a teammate to redo or follow up on something.
 * Only to a bot on the team (not to all, a team, or itself); the guard trigger keeps the chain and daily caps.
 */
create or replace function public.office_bridge_directive(p_key text, p_to text, p_body text, p_parent bigint)
returns json
language plpgsql
security definer
set search_path to ''
as $$
declare
  k record;
  new_id bigint;
begin
  select * into k from public.office_bridge_key(p_key);
  if k.bot is null then
    raise exception 'Bridge key not accepted.' using errcode = 'insufficient_privilege';
  end if;
  if k.scope <> 'review' then
    raise exception 'This key can only log its own work.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.office_staff s where s.user_id = k.owner and s.code = p_to and s.status <> 'paused') then
    raise exception 'That teammate is not on the team.' using errcode = 'check_violation';
  end if;
  insert into public.office_directives (user_id, audience, body, from_who, parent_id)
  values (k.owner, p_to, p_body, k.bot, p_parent)
  returning id into new_id;
  return json_build_object('id', new_id, 'to', p_to, 'from', k.bot);
end;
$$;

revoke all on function public.office_bridge_directives(text) from public;
revoke all on function public.office_bridge_event(text, text, text, text, text, text) from public;
revoke all on function public.office_bridge_directive(text, text, text, bigint) from public;
grant execute on function public.office_bridge_directives(text) to anon, authenticated;
grant execute on function public.office_bridge_event(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.office_bridge_directive(text, text, text, bigint) to anon, authenticated;
