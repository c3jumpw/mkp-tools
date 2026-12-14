-- office_staff_retired (2026-12-14): a member can leave the team without its row being deleted.
-- A retired row keeps its name on past log lines; the office leaves it off the team, room and org chart.
-- Then: Rowan (code cos) merges into Sloane, and the bots that reported to him report to Sloane.
alter table public.office_staff drop constraint if exists office_staff_status_check;
alter table public.office_staff add constraint office_staff_status_check
  check (status = any (array['building', 'active', 'paused', 'retired']));

update public.office_staff set reports_to = 'ea', updated_at = now()
  where user_id = 'c7e1f620-8a80-49b9-aed9-ffc3fcdb3a64' and reports_to = 'cos';
update public.office_staff set status = 'retired', updated_at = now()
  where user_id = 'c7e1f620-8a80-49b9-aed9-ffc3fcdb3a64' and code = 'cos';
