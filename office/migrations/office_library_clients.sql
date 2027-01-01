-- =========================================================================
-- office_library_clients — which client a chat in the library is about
-- =========================================================================
-- PURPOSE  MK, Jan 1 2027: open a client in MKC Core and see every AI chat
--          about them, as easily as their files. The library stays the one
--          place the chats are kept. A chat gets one tag: the record in MKC
--          Core it belongs to (an account, contact, deal or lead). MKC Core
--          lists the tagged chats on that record; nothing is copied there.
-- HOW      Two columns on office_library_chats, no new table. Three
--          functions for MKC Core's server, which use the door it already
--          has (office_core_door, migration office_gate_core).
-- WHO SEES  MKC Core's managers and super admins, and only chats that carry
--          a tag: title, link, one line, dates. Never a personal or a hidden
--          chat, never MK's notes or the work left. No client sees any of it.
-- A NEW CHAT GETS ITS CLIENT  in one of three ways:
--          1. in MKC Core, by its link;
--          2. at the sweep, when it opens with "Client: Name (Core ref X)",
--             the line MKC Core's New Claude Chat button writes;
--          3. at the sweep, when every other chat of its project already
--             carries the same client.
--          What a person set is never changed by a sweep.
-- APPLY    As the named migration "office_library_clients", after
--          office_library and office_gate_core, only after MK approves.
-- VERSION HISTORY
--   v1  2027-01-01  Initial version. Applied Jan 1, after MK said yes.
-- =========================================================================

alter table public.office_library_chats
  add column if not exists client_ref  text not null default '' check (client_ref ~ '^[A-Za-z0-9:_-]{0,80}$'),
  add column if not exists client_name text not null default '' check (char_length(client_name) <= 200);
create index if not exists office_library_chats_client on public.office_library_chats (user_id, client_ref) where client_ref <> '';

-- What MK set by hand can now be the client too.
alter table public.office_library_chats drop constraint if exists office_library_chats_set_by_me_check;
alter table public.office_library_chats add constraint office_library_chats_set_by_me_check
  check (set_by_me <@ array['title', 'project', 'label', 'status', 'summary', 'open_work', 'private', 'client']);

/** The client every other chat of a project carries, or nothing when they differ, one has none, or there is no project. */
create or replace function public.office_library_project_client(p_user uuid, p_project text, p_except bigint default null)
returns table (ref text, name text) language sql stable set search_path to '' as $$
  select min(c.client_ref), min(c.client_name) from public.office_library_chats c
   where c.user_id = p_user and btrim(coalesce(p_project, '')) <> '' and lower(btrim(c.project)) = lower(btrim(p_project))
     and not c.private and c.id is distinct from p_except
  having count(*) > 0 and min(c.client_ref) = max(c.client_ref) and min(c.client_ref) <> '';
$$;
revoke all on function public.office_library_project_client(uuid, text, bigint) from public, anon;
grant execute on function public.office_library_project_client(uuid, text, bigint) to authenticated;

/**
 * As in office_library, and a row may also carry client (a record's id in MKC Core) and client_name. A chat added with
 * no client takes its project's, when every other chat of that project has the same one.
 */
create or replace function public.office_library_save(p_user uuid, p_rows jsonb)
returns jsonb language plpgsql set search_path to '' as $$
declare x jsonb; c public.office_library_chats; lid bigint; lname text; cref text; cname text; added integer := 0; updated integer := 0; refused jsonb := '[]'::jsonb; n integer := 0;
begin
  if jsonb_typeof(coalesce(p_rows, 'null'::jsonb)) <> 'array' then raise exception 'office: the rows are a list'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'office: at most 1000 rows in one call'; end if;
  for x in select value from jsonb_array_elements(p_rows) loop
    n := n + 1;
    begin
      lid := null; lname := left(btrim(coalesce(x ->> 'label', '')), 40);
      if lname <> '' then
        select id into lid from public.office_library_labels where user_id = p_user and lower(btrim(name)) = lower(lname);
        if lid is null then
          insert into public.office_library_labels (user_id, name, color, sort)
            select p_user, lname, 1 + (count(*) % 8)::integer, coalesce(max(sort), 0) + 10 from public.office_library_labels where user_id = p_user
            returning id into lid;
        end if;
      end if;
      cref := btrim(coalesce(x ->> 'client', '')); cname := left(btrim(coalesce(x ->> 'client_name', '')), 200);
      c := null;
      select * into c from public.office_library_chats where user_id = p_user and source = x ->> 'source' and external_id = x ->> 'external_id' for update;
      if c.id is null then
        if cref = '' and not coalesce((x ->> 'private')::boolean, false) then
          select p.ref, p.name into cref, cname from public.office_library_project_client(p_user, x ->> 'project') p;
        end if;
        insert into public.office_library_chats (user_id, source, external_id, link, title, project, label_id, summary, open_work, status, private,
            started_at, last_activity_at, last_read_at, read_depth, client_ref, client_name)
          values (p_user, x ->> 'source', x ->> 'external_id', coalesce(x ->> 'link', ''), left(btrim(x ->> 'title'), 200), left(coalesce(x ->> 'project', ''), 120), lid,
            left(coalesce(x ->> 'summary', ''), 300), left(coalesce(x ->> 'open_work', ''), 300), coalesce(x ->> 'status', 'reference'), coalesce((x ->> 'private')::boolean, false),
            (x ->> 'started_at')::timestamptz, (x ->> 'last_activity_at')::timestamptz, now(), coalesce(x ->> 'read_depth', 'title'), coalesce(cref, ''), coalesce(cname, ''));
        added := added + 1;
      else
        update public.office_library_chats t set
          link      = coalesce(nullif(x ->> 'link', ''), t.link),
          title     = case when 'title' = any (t.set_by_me) then t.title else coalesce(nullif(left(btrim(x ->> 'title'), 200), ''), t.title) end,
          project   = case when 'project' = any (t.set_by_me) or not x ? 'project' then t.project else left(coalesce(x ->> 'project', ''), 120) end,
          label_id  = case when 'label' = any (t.set_by_me) then t.label_id else coalesce(lid, t.label_id) end,
          summary   = case when 'summary' = any (t.set_by_me) or not x ? 'summary' then t.summary else left(coalesce(x ->> 'summary', ''), 300) end,
          open_work = case when 'open_work' = any (t.set_by_me) or not x ? 'open_work' then t.open_work else left(coalesce(x ->> 'open_work', ''), 300) end,
          status    = case when 'status' = any (t.set_by_me) then t.status else coalesce(x ->> 'status', t.status) end,
          private   = case when 'private' = any (t.set_by_me) then t.private else t.private or coalesce((x ->> 'private')::boolean, false) end,
          client_ref  = case when 'client' = any (t.set_by_me) or cref = '' then t.client_ref else cref end,
          client_name = case when 'client' = any (t.set_by_me) or cref = '' then t.client_name else cname end,
          started_at = coalesce(t.started_at, (x ->> 'started_at')::timestamptz),
          last_activity_at = greatest(t.last_activity_at, (x ->> 'last_activity_at')::timestamptz),
          last_read_at = now(), read_depth = coalesce(x ->> 'read_depth', t.read_depth)
        where t.id = c.id;
        updated := updated + 1;
      end if;
    exception when others then
      refused := refused || jsonb_build_object('row', n, 'why', left(sqlerrm, 160));
    end;
  end loop;
  return jsonb_build_object('added', added, 'updated', updated, 'refused', refused);
end $$;
revoke all on function public.office_library_save(uuid, jsonb) from public, anon;
grant execute on function public.office_library_save(uuid, jsonb) to authenticated;

/** As in office_library, and how a sweep tells a chat's client, with the clients already in use. */
create or replace function public.office_library_due(p_user uuid)
returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object(
    'last_sweep', (select max(last_read_at) from public.office_library_chats where user_id = p_user),
    'clients_how', 'A chat whose first message opens with "Client: Name (Core ref X)" is about that record in MKC Core: save it with client X and client_name Name. Otherwise leave client out; a new chat takes its project''s client by itself.',
    'clients', coalesce((select jsonb_agg(x.j order by x.j ->> 'name') from (select jsonb_build_object('client', client_ref, 'name', max(client_name), 'projects', jsonb_agg(distinct project) filter (where project <> '')) j
              from public.office_library_chats where user_id = p_user and client_ref <> '' and not private group by client_ref) x), '[]'::jsonb),
    'chats', coalesce((select jsonb_agg(x.j) from (select jsonb_build_object('id', id, 'source', source, 'external_id', external_id, 'link', link, 'title', title,
                'status', status, 'open_work', open_work, 'last_activity_at', last_activity_at, 'last_read_at', last_read_at) j
              from public.office_library_chats where user_id = p_user and not hidden and not private and (status = 'active' or last_activity_at > now() - interval '14 days')
              order by last_activity_at desc nulls last limit 150) x), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'chat_id', n.chat_id, 'title', case when c.private then 'Personal chat' else c.title end, 'link', c.link, 'note', n.body, 'at', n.created_at) order by n.created_at)
              from public.office_library_notes n join public.office_library_chats c on c.id = n.chat_id
              where n.user_id = p_user and n.for_pia and n.status = 'waiting'), '[]'::jsonb));
$$;
revoke all on function public.office_library_due(uuid) from public, anon;
grant execute on function public.office_library_due(uuid) to authenticated;

-- ---------- for MKC Core's server, through the door it already has ----------

/** The chats tagged with any of these records, newest first. Never a personal or a hidden one. */
create or replace function public.office_core_client_chats(p_key text, p_refs text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid := public.office_core_owner(p_key);
begin
  if who is null then raise exception 'library: this door is closed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x.j) from (
    select jsonb_build_object('id', c.id, 'source', c.source, 'title', c.title, 'link', c.link, 'summary', c.summary, 'status', c.status,
        'client', c.client_ref, 'client_name', c.client_name, 'at', coalesce(c.last_activity_at, c.created_at)) j
      from public.office_library_chats c
     where c.user_id = who and c.client_ref <> '' and c.client_ref = any (p_refs[1:100]) and not c.private and not c.hidden
     order by coalesce(c.last_activity_at, c.created_at) desc, c.id desc limit 200) x), '[]'::jsonb);
end $$;
revoke all on function public.office_core_client_chats(text, text[]) from public, authenticated;
grant execute on function public.office_core_client_chats(text, text[]) to anon;

/**
 * Tag a chat with a record, by the chat's link. One the library has is tagged; a new one is added and needs a title.
 * Refusals say why in a word: title (new, give it one), private (personal or hidden), taken (has another client; p_move
 * moves it), secret (the text looks like a password or a key).
 */
create or replace function public.office_core_client_chat_add(p_key text, p_client text, p_client_name text, p_source text, p_external_id text, p_link text,
  p_title text default '', p_summary text default '', p_move boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := public.office_core_owner(p_key);
  c public.office_library_chats;
  nid bigint;
begin
  if who is null then raise exception 'library: this door is closed' using errcode = '42501'; end if;
  if coalesce(p_client, '') !~ '^[A-Za-z0-9:_-]{1,80}$' then raise exception 'library: which client?'; end if;
  if public.office_library_secret(concat_ws(' ', p_title, p_summary)) then return jsonb_build_object('ok', false, 'why', 'secret'); end if;
  select * into c from public.office_library_chats where user_id = who and source = p_source and external_id = p_external_id for update;
  if c.id is not null then
    if c.private or c.hidden then return jsonb_build_object('ok', false, 'why', 'private'); end if;
    if c.client_ref not in ('', p_client) and not coalesce(p_move, false) then return jsonb_build_object('ok', false, 'why', 'taken', 'client_name', c.client_name); end if;
    update public.office_library_chats t set client_ref = p_client, client_name = left(btrim(coalesce(p_client_name, '')), 200),
        summary = coalesce(nullif(left(btrim(coalesce(p_summary, '')), 300), ''), t.summary),
        set_by_me = (select array_agg(distinct v) from unnest(t.set_by_me || case when btrim(coalesce(p_summary, '')) <> '' then array['client', 'summary'] else array['client'] end) v)
      where t.id = c.id;
    return jsonb_build_object('ok', true, 'id', c.id, 'title', c.title, 'new', false);
  end if;
  if btrim(coalesce(p_title, '')) = '' then return jsonb_build_object('ok', false, 'why', 'title'); end if;
  insert into public.office_library_chats (user_id, source, external_id, link, title, summary, status, last_activity_at, client_ref, client_name, set_by_me, label_id)
    values (who, p_source, p_external_id, p_link, left(btrim(p_title), 200), left(btrim(coalesce(p_summary, '')), 300), 'active', now(), p_client, left(btrim(coalesce(p_client_name, '')), 200),
      case when btrim(coalesce(p_summary, '')) <> '' then array['title', 'client', 'summary'] else array['title', 'client'] end,
      (select l.id from public.office_library_labels l where l.user_id = who and lower(btrim(l.name)) = 'client work' limit 1))
    returning id into nid;
  return jsonb_build_object('ok', true, 'id', nid, 'title', left(btrim(p_title), 200), 'new', true);
end $$;
revoke all on function public.office_core_client_chat_add(text, text, text, text, text, text, text, text, boolean) from public, authenticated;
grant execute on function public.office_core_client_chat_add(text, text, text, text, text, text, text, text, boolean) to anon;

/** Take a chat off a record. It stays in the library, and no sweep puts the client back. */
create or replace function public.office_core_client_chat_remove(p_key text, p_id bigint, p_client text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid := public.office_core_owner(p_key);
begin
  if who is null then raise exception 'library: this door is closed' using errcode = '42501'; end if;
  update public.office_library_chats t set client_ref = '', client_name = '', set_by_me = (select array_agg(distinct v) from unnest(t.set_by_me || array['client']) v)
    where t.id = p_id and t.user_id = who and t.client_ref = p_client and not t.private and not t.hidden;
  return jsonb_build_object('ok', found);
end $$;
revoke all on function public.office_core_client_chat_remove(text, bigint, text) from public, authenticated;
grant execute on function public.office_core_client_chat_remove(text, bigint, text) to anon;
