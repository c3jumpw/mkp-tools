-- =========================================================================
-- office_gate_withdraw — an ask that needs no answer any more can be taken back
-- =========================================================================
-- PURPOSE  On 2026-12-28 MK said yes to two asks whose fix was already live,
--          because a waiting ask could only run out by itself. Now a waiting
--          ask can be set to expired before its time, when a note says why.
--          Taking an ask back is never a yes and never a no: nothing else in
--          the gate's rules changes, and only a yes from MK lets a bot go on.
-- APPLY    As the named migration "office_gate_withdraw", only after MK says
--          yes. Replaces office_gates_guard() from office_hanger.
-- VERSION HISTORY
--   v1  2026-12-28  Initial version.
-- =========================================================================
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
  if old.state = 'waiting' and new.state = 'expired' then
    if old.expires_at > now() and trim(coalesce(new.note, '')) = '' then
      raise exception 'To take an ask back before it runs out, say why in its note.' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if old.state = 'approved' and new.state = 'used' then new.used_at := now(); return new; end if;
  raise exception 'The gate does not go from % to %.', old.state, new.state using errcode = 'check_violation';
end;
$$;
revoke all on function public.office_gates_guard() from public, anon, authenticated;
