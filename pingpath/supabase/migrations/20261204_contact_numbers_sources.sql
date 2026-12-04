-- PingPath 1.6.0: any number of labeled numbers per contact, where each
-- contact came from, review flags for new/incomplete contacts, and a merge
-- that keeps tags, blasts, dates and history.

alter table public.pingpath_contacts
  add column if not exists phones jsonb not null default '[]'::jsonb,
  add column if not exists source text not null default 'manual',
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_ok text[] not null default '{}',
  add column if not exists not_in_latest_list boolean not null default false,
  add column if not exists external_id text;

alter table public.pingpath_contacts drop constraint if exists pingpath_contacts_source_check;
alter table public.pingpath_contacts add constraint pingpath_contacts_source_check
  check (source in ('manual', 'import', 'icloud'));

comment on column public.pingpath_contacts.phones is 'All numbers, in order: [{label, number}]. The first is the main number. phone/phone2/phone2_label mirror the first two (kept in step by a trigger).';
comment on column public.pingpath_contacts.source is 'Where the contact came from: manual (added in PingPath), import (a file), icloud (iPhone sync).';
comment on column public.pingpath_contacts.reviewed_at is 'When the contact was last looked over in Contacts > Review. Null = new.';
comment on column public.pingpath_contacts.review_ok is 'Review issues the person marked as fine, so they are not raised again.';
comment on column public.pingpath_contacts.not_in_latest_list is 'True when the most recent import or sync did not include this contact.';
comment on column public.pingpath_contacts.external_id is 'Identifier in the source address book (iCloud), for sync.';

create or replace function public.pingpath_norm_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select case when length(d) = 11 and left(d, 1) = '1' then substr(d, 2) else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x
$$;

create or replace function public.pingpath_contacts_sync_phones() returns trigger
language plpgsql set search_path = '' as $$
declare
  arr jsonb := '[]'::jsonb;
  rest jsonb;
begin
  if tg_op = 'INSERT' then
    if coalesce(jsonb_array_length(new.phones), 0) = 0 then
      if coalesce(btrim(new.phone), '') <> '' then
        arr := arr || jsonb_build_array(jsonb_build_object('label', '', 'number', btrim(new.phone)));
      end if;
      if coalesce(btrim(new.phone2), '') <> '' then
        arr := arr || jsonb_build_array(jsonb_build_object('label', coalesce(new.phone2_label, ''), 'number', btrim(new.phone2)));
      end if;
      new.phones := arr;
    end if;
  elsif new.phones is not distinct from old.phones
        and (new.phone is distinct from old.phone
             or new.phone2 is distinct from old.phone2
             or new.phone2_label is distinct from old.phone2_label) then
    -- A screen that only knows two numbers changed them: rebuild, keep the rest.
    select coalesce(jsonb_agg(e order by i), '[]'::jsonb) into rest
      from jsonb_array_elements(old.phones) with ordinality as t(e, i) where i > 2;
    if coalesce(btrim(new.phone), '') <> '' then
      arr := arr || jsonb_build_array(jsonb_build_object('label', coalesce(old.phones -> 0 ->> 'label', ''), 'number', btrim(new.phone)));
    end if;
    if coalesce(btrim(new.phone2), '') <> '' then
      arr := arr || jsonb_build_array(jsonb_build_object('label', coalesce(new.phone2_label, ''), 'number', btrim(new.phone2)));
    end if;
    new.phones := arr || rest;
  end if;
  new.phone := nullif(new.phones -> 0 ->> 'number', '');
  new.phone2 := nullif(new.phones -> 1 ->> 'number', '');
  new.phone2_label := case when new.phones -> 1 is null then null else nullif(new.phones -> 1 ->> 'label', '') end;
  return new;
end $$;

drop trigger if exists pingpath_contacts_phones on public.pingpath_contacts;
create trigger pingpath_contacts_phones before insert or update on public.pingpath_contacts
  for each row execute function public.pingpath_contacts_sync_phones();

-- Backfill without touching updated_at: numbers into the list, where each contact came from.
alter table public.pingpath_contacts disable trigger pingpath_contacts_touch;
update public.pingpath_contacts c set
  phones = (
    select coalesce(jsonb_agg(x order by o), '[]'::jsonb) from (
      select 1 as o, jsonb_build_object('label', '', 'number', btrim(c.phone)) as x where coalesce(btrim(c.phone), '') <> ''
      union all
      select 2, jsonb_build_object('label', coalesce(c.phone2_label, ''), 'number', btrim(c.phone2)) where coalesce(btrim(c.phone2), '') <> ''
    ) n),
  source = case when date_trunc('minute', c.created_at) = timestamptz '2026-09-20 00:13:00+00' then 'import' else 'manual' end,
  reviewed_at = now()
where jsonb_array_length(c.phones) = 0;
alter table public.pingpath_contacts enable trigger pingpath_contacts_touch;

create index if not exists pingpath_contacts_phones_gin on public.pingpath_contacts using gin (phones jsonb_path_ops);

-- Merge contacts into one, keeping everything attached to them.
create or replace function public.pingpath_merge_contacts(keep_id uuid, drop_ids uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  d uuid;
  k public.pingpath_contacts;
  x public.pingpath_contacts;
  ec record;
  keep_ec uuid;
begin
  select * into k from public.pingpath_contacts where id = keep_id;
  if not found then raise exception 'Contact to keep was not found'; end if;
  foreach d in array coalesce(drop_ids, '{}'::uuid[]) loop
    continue when d = keep_id;
    select * into x from public.pingpath_contacts where id = d;
    continue when not found;
    k.phones := k.phones || coalesce((
      select jsonb_agg(e order by i) from jsonb_array_elements(x.phones) with ordinality t(e, i)
      where public.pingpath_norm_phone(e ->> 'number') <> ''
        and public.pingpath_norm_phone(e ->> 'number') not in (
          select public.pingpath_norm_phone(e2 ->> 'number') from jsonb_array_elements(k.phones) e2)
    ), '[]'::jsonb);
    update public.pingpath_contacts set
      phones = k.phones,
      nickname = coalesce(nullif(nickname, ''), x.nickname),
      email = coalesce(nullif(email, ''), x.email),
      instagram_handle = coalesce(nullif(instagram_handle, ''), x.instagram_handle),
      tiktok_handle = coalesce(nullif(tiktok_handle, ''), x.tiktok_handle),
      notes = case
        when coalesce(x.notes, '') = '' or position(x.notes in coalesce(notes, '')) > 0 then notes
        when coalesce(notes, '') = '' then x.notes
        else notes || E'\n' || x.notes end,
      status = case when x.status = 'do_not_contact' then 'do_not_contact' else status end
    where id = keep_id;
    insert into public.pingpath_contact_tags (contact_id, tag_id)
      select keep_id, tag_id from public.pingpath_contact_tags where contact_id = d
      on conflict do nothing;
    update public.pingpath_occasions set contact_id = keep_id where contact_id = d;
    update public.pingpath_activity_log set contact_id = keep_id where contact_id = d;
    for ec in select * from public.pingpath_event_contacts where contact_id = d loop
      keep_ec := null;
      select id into keep_ec from public.pingpath_event_contacts where event_id = ec.event_id and contact_id = keep_id;
      if keep_ec is null then
        update public.pingpath_event_contacts set contact_id = keep_id where id = ec.id;
      else
        update public.pingpath_send_log s set event_contact_id = keep_ec
          where s.event_contact_id = ec.id
            and not exists (select 1 from public.pingpath_send_log s2 where s2.event_contact_id = keep_ec and s2.step_number = s.step_number);
        update public.pingpath_event_contacts set
          current_step = greatest(current_step, ec.current_step),
          responded = responded or ec.responded,
          last_sent_at = greatest(last_sent_at, ec.last_sent_at),
          last_channel_sent = coalesce(last_channel_sent, ec.last_channel_sent)
        where id = keep_ec;
        delete from public.pingpath_event_contacts where id = ec.id;
      end if;
    end loop;
    delete from public.pingpath_contacts where id = d;
  end loop;
end $$;
