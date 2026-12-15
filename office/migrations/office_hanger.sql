-- =========================================================================
-- office_hanger — finds, the approval gate and the trail
-- =========================================================================
-- PURPOSE  The Hanger: one place where the digital team's work moves through
--          six steps, every step on the record.
--            1. Finds come in: a scout bot files something worth a look
--               (office_finds).
--            2. MK picks one, or dismisses it.
--            3. The pick becomes a brief: a directive to the worker MK chose
--               (office_find_pick, one call, so a find and its brief never
--               part).
--            4. The worker does the job and logs it as usual (office_events,
--               job directive-<id>).
--            5. The gate: before anything that changes the world (publish,
--               send a draft out, change a live site or record), the bot asks
--               and waits (office_gates). MK approves or denies, with a note.
--               A yes is for one use: the bot marks it used when done, and a
--               waiting ask expires after three days.
--            6. The trail: every find, pick, ask, decision and use writes one
--               line to office_events, so the live feed and the hub show it.
--          Bots outside Claude reach the Hanger with their bridge key through
--          four new functions (office_bridge_find, office_bridge_gate,
--          office_bridge_gates, office_bridge_gate_used), used by the Hanger
--          connector (office/api/mcp.js). Claude bots write to the tables with
--          their own SQL (contract lines in hangerLines(), office/app.js).
-- APPLY    As the named migration "office_hanger", only after MK approves.
--          Until it is applied the office shows the Hanger as "not set up" and
--          the connector's new tools answer that the Hanger is not open yet.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(),
--          anon revoked on every table (office/CLAUDE.md rule 4). The bridge
--          functions are security definer, need a live key for a bot that is
--          not paused, and touch only that bot's own finds and gates. Nothing
--          here sends, pays, signs or deletes. No personal data here.
-- VERSION HISTORY
--   v1  2026-12-15  Initial version.
-- =========================================================================

-- 1. Finds.
create table if not exists public.office_finds (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bot          text not null check (bot ~ '^[a-z0-9_]{2,24}$'),
  kind         text not null default 'idea' check (kind in ('lead', 'idea', 'issue', 'opportunity', 'content', 'other')),
  title        text not null check (char_length(title) between 1 and 140),
  summary      text not null default '' check (char_length(summary) <= 1000),
  source       text not null default '' check (source = '' or (source ~ '^https://' and char_length(source) <= 300)),
  score        smallint check (score between 0 and 100),
  state        text not null default 'new' check (state in ('new', 'picked', 'dismissed')),
  worker       text check (worker ~ '^[a-z0-9_]{2,24}$'),
  directive_id bigint references public.office_directives(id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists office_finds_user_state on public.office_finds (user_id, state, created_at desc);
alter table public.office_finds enable row level security;
drop policy if exists "own rows" on public.office_finds;
create policy "own rows" on public.office_finds for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_finds from anon;

-- 2. The gate.
create table if not exists public.office_gates (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bot         text not null check (bot ~ '^[a-z0-9_]{2,24}$'),
  job         text not null default '' check (char_length(job) <= 80),
  action      text not null check (char_length(action) between 1 and 200),
  target      text not null default '' check (char_length(target) <= 120),
  detail      text not null default '' check (char_length(detail) <= 2000),
  proof       text not null default '' check (proof = '' or (proof ~ '^https://' and char_length(proof) <= 300)),
  risk        text not null default 'normal' check (risk in ('low', 'normal', 'high')),
  state       text not null default 'waiting' check (state in ('waiting', 'approved', 'denied', 'expired', 'used')),
  note        text not null default '' check (char_length(note) <= 300),
  decided_at  timestamptz,
  expires_at  timestamptz not null default now() + interval '3 days',
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists office_gates_user_state on public.office_gates (user_id, state, created_at desc);
create index if not exists office_gates_user_bot on public.office_gates (user_id, bot, created_at desc);
alter table public.office_gates enable row level security;
drop policy if exists "own rows" on public.office_gates;
create policy "own rows" on public.office_gates for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_gates from anon;

/**
 * The gate's rules, whoever writes: a new ask starts waiting; only a waiting ask is decided, only an
 * approved one is used, and only before it expires; a decision is stamped. MK decides in the office
 * (approved or denied); a bot marks its own yes used.
 */
create or replace function public.office_gates_guard()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if tg_op = 'INSERT' then
    new.state := 'waiting'; new.decided_at := null; new.used_at := null; new.note := coalesce(new.note, '');
    if new.expires_at is null or new.expires_at > now() + interval '14 days' then new.expires_at := now() + interval '3 days'; end if;
    return new;
  end if;
  if new.user_id <> old.user_id or new.bot <> old.bot or new.action <> old.action or new.target <> old.target
     or new.detail <> old.detail or new.proof <> old.proof or new.risk <> old.risk or new.job <> old.job or new.created_at <> old.created_at then
    raise exception 'An ask at the gate cannot be rewritten; the bot asks again.' using errcode = 'check_violation';
  end if;
  if new.state = old.state then return new; end if;
  if old.state = 'waiting' and new.state in ('approved', 'denied') then
    if old.expires_at <= now() then raise exception 'This ask has expired; the bot must ask again.' using errcode = 'check_violation'; end if;
    new.decided_at := now(); return new;
  end if;
  if old.state = 'waiting' and new.state = 'expired' and old.expires_at <= now() then return new; end if;
  if old.state = 'approved' and new.state = 'used' then new.used_at := now(); return new; end if;
  raise exception 'The gate does not go from % to %.', old.state, new.state using errcode = 'check_violation';
end;
$$;
revoke all on function public.office_gates_guard() from public, anon, authenticated;
drop trigger if exists office_gates_guard on public.office_gates;
create trigger office_gates_guard before insert or update on public.office_gates
  for each row execute function public.office_gates_guard();

-- 3. The trail: one line in office_events for each step.
create or replace function public.office_hanger_trail()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  w text;
  b text;
  j text := '';
begin
  if tg_table_name = 'office_finds' then
    if tg_op = 'INSERT' then
      b := new.bot; w := 'Found: ' || new.title;
    elsif new.state is distinct from old.state and new.state = 'picked' then
      b := coalesce(new.worker, new.bot); w := 'Briefed from find #' || new.id || ': ' || new.title;
      j := case when new.directive_id is null then '' else 'directive-' || new.directive_id end;
    else
      return new;
    end if;
    insert into public.office_events (user_id, bot, kind, job, what, link)
    values (new.user_id, b, 'step', j, left(w, 200), 'find-' || new.id);
    return new;
  end if;
  if tg_op = 'INSERT' then
    w := 'Asked for a yes: ' || new.action;
  elsif new.state is distinct from old.state then
    w := case new.state when 'approved' then 'MK approved: ' when 'denied' then 'MK said no: '
                        when 'used' then 'Did, with the yes: ' when 'expired' then 'Ask expired: ' else '' end || new.action;
  else
    return new;
  end if;
  insert into public.office_events (user_id, bot, kind, job, what, link)
  values (new.user_id, new.bot, case when tg_op = 'UPDATE' and new.state = 'used' then 'done'
                                     when tg_op = 'UPDATE' and new.state in ('approved', 'denied') then 'review' else 'step' end,
          new.job, left(w, 200), 'gate-' || new.id);
  return new;
end;
$$;
revoke all on function public.office_hanger_trail() from public, anon, authenticated;
drop trigger if exists office_finds_trail on public.office_finds;
create trigger office_finds_trail after insert or update on public.office_finds
  for each row execute function public.office_hanger_trail();
drop trigger if exists office_gates_trail on public.office_gates;
create trigger office_gates_trail after insert or update on public.office_gates
  for each row execute function public.office_hanger_trail();

/**
 * Pick a find: one call makes the brief (a directive to the worker) and marks the find picked. Runs as the
 * signed-in member (security invoker), so the "own rows" policies apply.
 */
create or replace function public.office_find_pick(p_find bigint, p_worker text, p_brief text)
returns bigint
language plpgsql
security invoker
set search_path to ''
as $$
declare
  f record;
  d bigint;
begin
  select * into f from public.office_finds where id = p_find for update;
  if not found then raise exception 'No such find.' using errcode = 'no_data_found'; end if;
  if f.state <> 'new' then raise exception 'That find was already decided.' using errcode = 'check_violation'; end if;
  if not exists (select 1 from public.office_staff s where s.user_id = f.user_id and s.code = p_worker and s.status not in ('paused', 'retired')) then
    raise exception 'That worker is not on the team.' using errcode = 'check_violation';
  end if;
  insert into public.office_directives (user_id, audience, body)
  values (f.user_id, p_worker, left(trim(p_brief), 600))
  returning id into d;
  update public.office_finds set state = 'picked', worker = p_worker, directive_id = d, decided_at = now() where id = p_find;
  return d;
end;
$$;
revoke all on function public.office_find_pick(bigint, text, text) from public, anon;
grant execute on function public.office_find_pick(bigint, text, text) to authenticated;

-- 4. The bridge: the same four steps for bots outside Claude, with their key.

/** Bridge find: this key's bot files a find, at most 50 a day. */
create or replace function public.office_bridge_find(p_key text, p_kind text, p_title text, p_summary text, p_source text, p_score integer)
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
  if k.bot is null then raise exception 'Bridge key not accepted.' using errcode = 'insufficient_privilege'; end if;
  select count(*) into n from public.office_finds f where f.user_id = k.owner and f.bot = k.bot and f.created_at > now() - interval '1 day';
  if n >= 50 then raise exception 'This bot has filed 50 finds today.' using errcode = 'check_violation'; end if;
  insert into public.office_finds (user_id, bot, kind, title, summary, source, score)
  values (k.owner, k.bot, coalesce(nullif(p_kind, ''), 'idea'), p_title, coalesce(p_summary, ''), coalesce(p_source, ''), p_score)
  returning id into new_id;
  return json_build_object('id', new_id, 'bot', k.bot, 'state', 'new');
end;
$$;

/** Bridge gate: this key's bot asks MK for a yes before an action that changes the world. At most 20 waiting at once. */
create or replace function public.office_bridge_gate(p_key text, p_action text, p_target text, p_detail text, p_proof text, p_job text, p_risk text)
returns json
language plpgsql
security definer
set search_path to ''
as $$
declare
  k record;
  n integer;
  new_id bigint;
  exp timestamptz;
begin
  select * into k from public.office_bridge_key(p_key);
  if k.bot is null then raise exception 'Bridge key not accepted.' using errcode = 'insufficient_privilege'; end if;
  select count(*) into n from public.office_gates g where g.user_id = k.owner and g.bot = k.bot and g.state = 'waiting' and g.expires_at > now();
  if n >= 20 then raise exception 'This bot already has 20 asks waiting at the gate.' using errcode = 'check_violation'; end if;
  insert into public.office_gates (user_id, bot, job, action, target, detail, proof, risk)
  values (k.owner, k.bot, coalesce(p_job, ''), p_action, coalesce(p_target, ''), coalesce(p_detail, ''), coalesce(p_proof, ''), coalesce(nullif(p_risk, ''), 'normal'))
  returning id, expires_at into new_id, exp;
  return json_build_object('id', new_id, 'state', 'waiting', 'expires_at', exp);
end;
$$;

/** Bridge gates: this key's bot's asks from the last 14 days, newest first; waiting asks past their time show as expired. */
create or replace function public.office_bridge_gates(p_key text)
returns json
language plpgsql
security definer
set search_path to ''
as $$
declare
  k record;
  out json;
begin
  select * into k from public.office_bridge_key(p_key);
  if k.bot is null then raise exception 'Bridge key not accepted.' using errcode = 'insufficient_privilege'; end if;
  update public.office_gates g set state = 'expired'
   where g.user_id = k.owner and g.bot = k.bot and g.state = 'waiting' and g.expires_at <= now();
  select coalesce(json_agg(json_build_object('id', g.id, 'action', g.action, 'target', g.target, 'job', g.job, 'state', g.state,
                                             'note', g.note, 'decided_at', g.decided_at, 'expires_at', g.expires_at, 'used_at', g.used_at)
                           order by g.created_at desc), '[]'::json)
    into out
    from (select * from public.office_gates g
           where g.user_id = k.owner and g.bot = k.bot and g.created_at > now() - interval '14 days'
           order by g.created_at desc limit 50) g;
  return json_build_object('bot', k.bot, 'gates', out);
end;
$$;

/** Bridge gate used: this key's bot reports it did the approved action. A yes is used once. */
create or replace function public.office_bridge_gate_used(p_key text, p_id bigint)
returns json
language plpgsql
security definer
set search_path to ''
as $$
declare
  k record;
  g record;
begin
  select * into k from public.office_bridge_key(p_key);
  if k.bot is null then raise exception 'Bridge key not accepted.' using errcode = 'insufficient_privilege'; end if;
  select * into g from public.office_gates where id = p_id and user_id = k.owner and bot = k.bot for update;
  if not found then raise exception 'No such ask for this bot.' using errcode = 'no_data_found'; end if;
  if g.state <> 'approved' then raise exception 'That ask is %, not approved; do not act on it.', g.state using errcode = 'check_violation'; end if;
  update public.office_gates set state = 'used' where id = p_id;
  return json_build_object('id', p_id, 'state', 'used');
end;
$$;

revoke all on function public.office_bridge_find(text, text, text, text, text, integer) from public;
revoke all on function public.office_bridge_gate(text, text, text, text, text, text, text) from public;
revoke all on function public.office_bridge_gates(text) from public;
revoke all on function public.office_bridge_gate_used(text, bigint) from public;
grant execute on function public.office_bridge_find(text, text, text, text, text, integer) to anon, authenticated;
grant execute on function public.office_bridge_gate(text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.office_bridge_gates(text) to anon, authenticated;
grant execute on function public.office_bridge_gate_used(text, bigint) to anon, authenticated;

-- 5. Live updates for the Hanger view.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.office_gates; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.office_finds; exception when duplicate_object then null; end;
  end if;
end $$;
