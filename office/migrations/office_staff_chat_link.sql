-- Office MKP: each bot's Claude chat (its Claude Duet channel or Claude project) gets its own field, so the
-- Talk buttons open the chat while office_staff.link keeps "where it works" (a ClickUp list, a site).
-- Safe to run more than once.
alter table public.office_staff add column if not exists chat_link text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'office_staff_chat_link_check') then
    alter table public.office_staff add constraint office_staff_chat_link_check
      check (chat_link is null or (chat_link ~ '^https://' and length(chat_link) <= 300));
  end if;
end $$;
