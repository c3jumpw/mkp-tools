-- =========================================================================
-- office_needs_you — Claude Duet's side of Needs you, for the Hanger's gate
-- =========================================================================
-- PURPOSE  Needs you is one inbox: MKC Core's questions and approvals
--          (core.office_inbox_sync and core.office_answer, MKC Core sql/025)
--          and the asks waiting at the Hanger's gate, which live here.
--          Claude Duet's routine (Pia's channel) reads both and records MK's
--          answer where the question lives. For the gate:
--            office_inbox_gates      the asks still waiting, soonest to expire
--                                    first; urgent within 24 hours of expiring
--            office_gate_answer(id, approve|deny, note, source)
--                                    MK's yes or no from Duet (source 'duet');
--                                    a decided ask comes back { already: true },
--                                    so Duet stops asking. The guard
--                                    (office_gates_guard) still refuses an
--                                    expired ask and stamps decided_at, and
--                                    the trail still writes the decision.
-- APPLY    As the named migration "office_needs_you", only after MK approves.
-- RULES    office_ prefix; anon revoked; the view runs with the reader's
--          rights (security_invoker), so the "own rows" policy holds. The
--          function is for the service role only (Claude's SQL), never for
--          the browser or the bridge: the office decides in its own screen,
--          and no bot door gains a way to approve (office/CLAUDE.md rule 2d).
--          No personal data here.
-- VERSION HISTORY
--   v1  2026-12-15  Initial version.
-- =========================================================================

alter table public.office_gates add column if not exists answer_source text;
do $$ begin
  alter table public.office_gates add constraint office_gates_answer_source_check check (answer_source is null or answer_source in ('office', 'duet'));
exception when duplicate_object then null; end $$;

create or replace view public.office_inbox_gates with (security_invoker = true) as
select g.id, g.user_id, g.bot, g.job, g.action as question, g.target as about, g.detail, g.risk,
       g.created_at, g.expires_at,
       round((extract(epoch from now() - g.created_at) / 3600)::numeric, 1) as age_hours,
       (g.expires_at < now() + interval '24 hours') as urgent
from public.office_gates g
where g.state = 'waiting' and g.expires_at > now()
order by g.expires_at;

revoke all on public.office_inbox_gates from anon;
grant select on public.office_inbox_gates to authenticated;

create or replace function public.office_gate_answer(p_gate bigint, p_decision text, p_note text default '', p_source text default 'duet')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g record;
  d text := lower(trim(coalesce(p_decision, '')));
  src text := lower(trim(coalesce(p_source, 'duet')));
begin
  if d in ('approve', 'approved', 'yes') then d := 'approved';
  elsif d in ('deny', 'denied', 'no') then d := 'denied';
  else raise exception 'gate: the decision is approve or deny, not "%"', p_decision;
  end if;
  if src not in ('office', 'duet') then raise exception 'gate: the source is office or duet'; end if;
  select * into g from public.office_gates where id = p_gate for update;
  if not found then raise exception 'gate: there is no ask %', p_gate; end if;
  if g.state <> 'waiting' then
    return jsonb_build_object('ok', false, 'already', true, 'id', g.id, 'state', g.state, 'decided_at', g.decided_at, 'source', g.answer_source);
  end if;
  -- The guard refuses an expired ask and stamps decided_at; the trail writes the decision.
  update public.office_gates set state = d, note = left(coalesce(p_note, ''), 300), answer_source = src where id = p_gate;
  return jsonb_build_object('ok', true, 'id', g.id, 'bot', g.bot, 'state', d, 'source', src);
end $$;

revoke all on function public.office_gate_answer(bigint, text, text, text) from public, anon, authenticated;
