-- =========================================================================
-- office_gate_core — MK answers the gate's asks in MKC Core
-- =========================================================================
-- PURPOSE  One place to answer everything (MK, 2026-12-28). MKC Core shows
--          MK's questions already; with this it also shows what bots ask at
--          the gate (go-lives, access, anything hard to undo) and writes
--          MK's yes or no back here, with answer_source 'core'.
-- HOW      Two functions for MKC Core's server and nobody else: read the
--          asks still waiting, and answer one. Each needs the door's key,
--          compared by its SHA-256 fingerprint. The key itself is made and
--          kept in MKC Core's vault (its sql/055) and is never shown to a
--          person, a bot or this file.
-- WHO      MKC Core asks only when MK is signed in there as MK. The rules of
--          the gate stay in office_gates_guard: one decision, only while
--          waiting, only before the ask expires, no rewriting. What cannot
--          be undone needs a second yes (p_sure). The trail writes the
--          decision as it does for the office's own screen.
-- NOT A BOT DOOR  No bridge, desk or Hanger key opens these functions, and
--          the door's key opens nothing else (office/CLAUDE.md rule 2d).
-- APPLY    As the named migration "office_gate_core", only after MK says
--          yes. Then put the fingerprint in, from MKC Core's
--          core.office_gate_print():
--            insert into public.office_core_door (user_id, key_hash)
--            values ('<MK''s user id>', '<fingerprint>');
--          Until then both functions answer that the door is closed.
-- TO UNDO  update public.office_core_door set revoked_at = now();
-- VERSION HISTORY
--   v1  2026-12-28  Initial version.
-- =========================================================================

-- 1. The door: whose asks it opens, and the key's fingerprint. No policy on purpose: no browser or bot reads it.
create table if not exists public.office_core_door (
  user_id      uuid not null references auth.users(id) on delete cascade,
  key_hash     text not null primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);
alter table public.office_core_door enable row level security;
revoke all on public.office_core_door from public, anon, authenticated;

-- 2. Where an answer was given can now be MKC Core.
alter table public.office_gates drop constraint if exists office_gates_answer_source_check;
alter table public.office_gates add constraint office_gates_answer_source_check
  check (answer_source is null or answer_source in ('office', 'duet', 'core'));

/** Internal: whose door a key opens. Null unless the key is right, the door is open and its owner is still an office member. */
create or replace function public.office_core_owner(p_key text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
begin
  if p_key is null or p_key !~ '^mkcg_[0-9a-f]{64}$' then return null; end if;
  update public.office_core_door d set last_used_at = now()
   where d.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex') and d.revoked_at is null
     and exists (select 1 from public.office_members m where m.user_id = d.user_id)
  returning d.user_id into who;
  return who;
end $$;
revoke all on function public.office_core_owner(text) from public, anon, authenticated;

/** The asks waiting for MK, soonest to expire first. */
create or replace function public.office_core_gates(p_key text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.office_core_owner(p_key);
begin
  if who is null then raise exception 'gate: this door is closed' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', g.id, 'bot', g.bot, 'name', coalesce(s.name, upper(g.bot)), 'title', coalesce(s.title, ''), 'job', g.job,
      'action', g.action, 'target', g.target, 'detail', g.detail, 'proof', g.proof, 'risk', g.risk, 'note', g.note,
      'created_at', g.created_at, 'expires_at', g.expires_at) order by g.expires_at, g.id)
    from public.office_gates g
    left join public.office_staff s on s.user_id = g.user_id and s.code = g.bot
    where g.user_id = who and g.state = 'waiting' and g.expires_at > now()), '[]'::jsonb);
end $$;
revoke all on function public.office_core_gates(text) from public, authenticated;
grant execute on function public.office_core_gates(text) to anon;

/**
 * MK's yes or no, given in MKC Core. Every refusal says why in a word, so MKC Core can tell MK:
 * gone, decided (with the answer it has), expired, sure (hard to undo: ask once more).
 */
create or replace function public.office_core_gate_answer(p_key text, p_gate bigint, p_decision text, p_note text default '', p_sure boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.office_core_owner(p_key);
  g record;
begin
  if who is null then raise exception 'gate: this door is closed' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('approved', 'denied') then raise exception 'gate: the decision is approved or denied'; end if;
  select * into g from public.office_gates where id = p_gate and user_id = who for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if g.state <> 'waiting' then return jsonb_build_object('ok', false, 'why', case when g.state = 'expired' then 'expired' else 'decided' end, 'state', g.state, 'source', g.answer_source); end if;
  if g.expires_at <= now() then return jsonb_build_object('ok', false, 'why', 'expired'); end if;
  if p_decision = 'approved' and g.risk = 'high' and not coalesce(p_sure, false) then return jsonb_build_object('ok', false, 'why', 'sure'); end if;
  update public.office_gates set state = p_decision, note = left(trim(coalesce(p_note, '')), 300), answer_source = 'core' where id = g.id;
  return jsonb_build_object('ok', true, 'id', g.id, 'bot', g.bot, 'state', p_decision);
end $$;
revoke all on function public.office_core_gate_answer(text, bigint, text, text, boolean) from public, authenticated;
grant execute on function public.office_core_gate_answer(text, bigint, text, text, boolean) to anon;
