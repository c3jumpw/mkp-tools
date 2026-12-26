-- =========================================================================
-- office_library — MK's AI chats in one library, and the study shelf
-- =========================================================================
-- PURPOSE  MK, Dec 25: one place to find every AI chat (Claude, a second
--          Claude account, Perplexity, ChatGPT), sorted on labeled shelves,
--          with the ones that went quiet with work left shown first, and a
--          note MK can leave on any of them. office_library_chats holds one
--          row per chat: its title, link and a line about it, never what was
--          said in it. office_library_labels are the shelves.
--          office_library_notes are MK's notes. office_study_shelf() lists
--          what is in My PD (read only, nothing copied) for the Studies tab.
-- APPLY    As the named migration "office_library", only after MK approves.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(), anon
--          revoked. A sweep never deletes, never undoes what MK set by hand,
--          and never files text that looks like a password or a key. A chat
--          about a private matter is filed with a plain title and private on.
--          Library data goes to Claude models only: no Grok bot, bridge or
--          Hanger function reads these tables.
-- VERSION HISTORY
--   v1  2026-12-26  Initial version.
-- =========================================================================

create table if not exists public.office_library_labels (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  color       integer not null default 1 check (color between 1 and 8),
  sort        integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists office_library_labels_name on public.office_library_labels (user_id, lower(btrim(name)));
alter table public.office_library_labels enable row level security;
drop policy if exists "own rows" on public.office_library_labels;
create policy "own rows" on public.office_library_labels for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_library_labels from anon;

create table if not exists public.office_library_chats (
  id               bigint generated always as identity primary key,
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source           text not null check (source in ('claude', 'claude_second', 'perplexity', 'chatgpt', 'other')),
  external_id      text not null check (char_length(external_id) between 1 and 200),
  link             text not null default '' check (link = '' or (link ~ '^https://' and char_length(link) <= 500)),
  title            text not null check (char_length(btrim(title)) between 1 and 200),
  project          text not null default '' check (char_length(project) <= 120),
  label_id         bigint references public.office_library_labels(id) on delete set null,
  summary          text not null default '' check (char_length(summary) <= 300),
  open_work        text not null default '' check (char_length(open_work) <= 300),
  status           text not null default 'reference' check (status in ('active', 'done', 'reference')),
  private          boolean not null default false,
  pinned           boolean not null default false,
  hidden           boolean not null default false,
  started_at       timestamptz,
  last_activity_at timestamptz,
  last_read_at     timestamptz,
  read_depth       text not null default 'title' check (read_depth in ('title', 'latest', 'full')),
  set_by_me        text[] not null default '{}' check (set_by_me <@ array['title', 'project', 'label', 'status', 'summary', 'open_work', 'private']),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, source, external_id)
);
create index if not exists office_library_chats_recent on public.office_library_chats (user_id, last_activity_at desc);
create index if not exists office_library_chats_label on public.office_library_chats (label_id);
alter table public.office_library_chats enable row level security;
drop policy if exists "own rows" on public.office_library_chats;
create policy "own rows" on public.office_library_chats for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_library_chats from anon;

create table if not exists public.office_library_notes (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  chat_id     bigint not null references public.office_library_chats(id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  status      text not null default 'waiting' check (status in ('waiting', 'picked_up', 'done')),
  answer      text not null default '' check (char_length(answer) <= 2000),
  for_pia     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists office_library_notes_chat on public.office_library_notes (chat_id, created_at desc);
create index if not exists office_library_notes_mine on public.office_library_notes (user_id, status);
alter table public.office_library_notes enable row level security;
drop policy if exists "own rows" on public.office_library_notes;
create policy "own rows" on public.office_library_notes for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_library_notes from anon;

/** Text that looks like it holds a password, a key, a token or a card number. Those are never filed. */
create or replace function public.office_library_secret(p_text text)
returns boolean language sql immutable set search_path to '' as $$
  select coalesce(p_text, '') ~* (
    '(-----BEGIN|\msk-[a-z0-9_-]{12,}|\msk_(live|test)_[a-z0-9]{8,}|\m(ghp|gho|ghs|github_pat)_[a-z0-9_]{16,}|\mxox[abprs]-[a-z0-9-]{8,}|\mAKIA[0-9A-Z]{12,}|\mAIza[0-9a-z_-]{20,}'
    || '|\meyJ[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}|\mpk_[0-9]+_[a-z0-9]{16,}|\m(password|passcode|passwd|api[ _-]?key|secret|token)\M\s*(is|=|:)\s*\S*[0-9!@#$%^&*]\S*|\m([0-9]{4}[ -]){3}[0-9]{4}\M)');
$$;
revoke all on function public.office_library_secret(text) from public, anon, authenticated;

/** Every write: a row points only at its owner's own label or chat, nothing that looks like a secret is kept, and updated_at moves by itself. */
create or replace function public.office_library_guard()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  if tg_table_name = 'office_library_chats' then
    if new.label_id is not null and not exists (select 1 from public.office_library_labels l where l.id = new.label_id and l.user_id = new.user_id) then
      raise exception 'office: that label is not yours'; end if;
    if public.office_library_secret(concat_ws(' ', new.title, new.project, new.summary, new.open_work)) then
      raise exception 'office: this looks like it holds a password or a key'; end if;
  elsif tg_table_name = 'office_library_notes' then
    if not exists (select 1 from public.office_library_chats c where c.id = new.chat_id and c.user_id = new.user_id) then
      raise exception 'office: that chat is not yours'; end if;
    if public.office_library_secret(concat_ws(' ', new.body, new.answer)) then
      raise exception 'office: this looks like it holds a password or a key'; end if;
  end if;
  return new;
end $$;
revoke all on function public.office_library_guard() from public, anon, authenticated;
drop trigger if exists office_library_guard on public.office_library_labels;
create trigger office_library_guard before update on public.office_library_labels for each row execute function public.office_library_guard();
drop trigger if exists office_library_guard on public.office_library_chats;
create trigger office_library_guard before insert or update on public.office_library_chats for each row execute function public.office_library_guard();
drop trigger if exists office_library_guard on public.office_library_notes;
create trigger office_library_guard before insert or update on public.office_library_notes for each row execute function public.office_library_guard();

/**
 * File many chats at once: p_rows is a list of {source, external_id, link, title, project, label, summary, open_work,
 * status, private, started_at, last_activity_at, read_depth}. A known chat is updated, a new one is added, a new label
 * name makes a new shelf. A field MK set by hand (set_by_me) is never changed, a field left out stays as it was, and
 * nothing is ever deleted. A row that is broken or looks like it holds a password or a key is refused, not filed.
 */
create or replace function public.office_library_save(p_user uuid, p_rows jsonb)
returns jsonb language plpgsql set search_path to '' as $$
declare x jsonb; c public.office_library_chats; lid bigint; lname text; added integer := 0; updated integer := 0; refused jsonb := '[]'::jsonb; n integer := 0;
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
      c := null;
      select * into c from public.office_library_chats where user_id = p_user and source = x ->> 'source' and external_id = x ->> 'external_id' for update;
      if c.id is null then
        insert into public.office_library_chats (user_id, source, external_id, link, title, project, label_id, summary, open_work, status, private,
            started_at, last_activity_at, last_read_at, read_depth)
          values (p_user, x ->> 'source', x ->> 'external_id', coalesce(x ->> 'link', ''), left(btrim(x ->> 'title'), 200), left(coalesce(x ->> 'project', ''), 120), lid,
            left(coalesce(x ->> 'summary', ''), 300), left(coalesce(x ->> 'open_work', ''), 300), coalesce(x ->> 'status', 'reference'), coalesce((x ->> 'private')::boolean, false),
            (x ->> 'started_at')::timestamptz, (x ->> 'last_activity_at')::timestamptz, now(), coalesce(x ->> 'read_depth', 'title'));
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

/** What a sweep should look at again: chats still in use or moved in the last 14 days, and MK's notes that wait for Pia. */
create or replace function public.office_library_due(p_user uuid)
returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object(
    'last_sweep', (select max(last_read_at) from public.office_library_chats where user_id = p_user),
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

/**
 * The study shelf, read from My PD's own tables, which have no policies: this function is the only way the office sees
 * them, it answers office members only, and it gives titles, counts and dates. It never gives a lesson's text, a
 * question, an answer or a personal note. A My PD table that is not there gives an empty list, never an error.
 */
create or replace function public.office_study_shelf()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare courses jsonb := '[]'::jsonb; topics jsonb := '[]'::jsonb; words jsonb := '[]'::jsonb; ideas jsonb := '[]'::jsonb;
begin
  if not coalesce(public.office_is_member(), false) then return null; end if;
  if to_regclass('public.pdl_study_courses') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'provider', c.provider, 'exam_date', c.exam_date,
          'lessons', (select count(*) from public.pdl_study_lectures l where l.course_id = c.id),
          'questions', (select count(*) from public.pdl_study_questions q where q.course_id = c.id),
          'answered', coalesce(a.answered, 0), 'correct', coalesce(a.correct, 0), 'last_studied', a.last_at)
          order by a.last_at desc nulls last, c.title), '[]'::jsonb)
      from public.pdl_study_courses c
      left join lateral (select count(*) as answered, count(*) filter (where w.is_correct) as correct, max(coalesce(w.answered_at, t.started_at)) as last_at
        from public.pdl_study_attempts t join public.pdl_study_answers w on w.attempt_id = t.id where t.course_id = c.id) a on true $q$ into courses;
  end if;
  if to_regclass('public.pdl_topics') is not null then
    execute $q$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', topic, 'subject', subject, 'at', created_at) order by created_at desc), '[]'::jsonb) from public.pdl_topics $q$ into topics;
  end if;
  if to_regclass('public.pdl_vocabulary') is not null then
    execute $q$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', term, 'subject', coalesce(nullif(subject, ''), language), 'at', created_at) order by created_at desc), '[]'::jsonb) from public.pdl_vocabulary $q$ into words;
  end if;
  if to_regclass('public.pdl_ideas') is not null then
    execute $q$ select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', coalesce(nullif(title, ''), 'Untitled idea'), 'subject', subject, 'at', created_at) order by created_at desc), '[]'::jsonb) from public.pdl_ideas $q$ into ideas;
  end if;
  return jsonb_build_object('courses', courses, 'topics', topics, 'words', words, 'ideas', ideas);
end $$;
revoke all on function public.office_study_shelf() from public, anon;
grant execute on function public.office_study_shelf() to authenticated;
