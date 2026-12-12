-- What a team member waits on from MK before it can finish setting up or run in full, in plain words.
-- Shown on its popup, desk and org chart card. Empty when nothing waits on MK.
alter table public.office_staff add column if not exists waits_on text;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'office_staff_waits_on_check') then
  alter table public.office_staff add constraint office_staff_waits_on_check
    check (waits_on is null or length(waits_on) <= 240); end if; end $$;
