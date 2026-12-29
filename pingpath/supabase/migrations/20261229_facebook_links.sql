-- PingPath 1.10.0: a Facebook link on each contact, kept when two are merged.
alter table public.pingpath_contacts add column if not exists facebook_handle text;
comment on column public.pingpath_contacts.facebook_handle is 'Username or number from their Facebook address; src/lib/facebook.ts turns it into a link.';

-- Same as before, plus the facebook_handle line.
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
      facebook_handle = coalesce(nullif(facebook_handle, ''), x.facebook_handle),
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
