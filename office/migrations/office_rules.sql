-- =========================================================================
-- office_rules — the Hanger's rule book
-- =========================================================================
-- PURPOSE  One place for the rules every bot follows, wherever it runs:
--          rules for everyone (audience 'all'), for a lead's team
--          ('team:pa', 'team:ea') and for one bot (its code). MK keeps them
--          in the Hanger's Rule book; Sloane proposes changes. Bots read the
--          rules that apply to them at the start of every run: Claude bots
--          with their own SQL (hangerLines() in office/app.js), bots outside
--          Claude through read_my_desk, which now returns them as 'rules'.
--          Where the rule book and a bot's prompt differ, the rule book wins.
--          A bot's own profile rules (office_staff.rules) stay where they are.
-- APPLY    As the named migration "office_rules", only after MK approves.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(),
--          anon revoked (office/CLAUDE.md rule 4). The one function changed,
--          office_bridge_directives, keeps every key it had and adds two.
--          No personal data here; the starter rules are added from the app.
-- VERSION HISTORY
--   v1  2026-12-15  Initial version.
-- =========================================================================

create table if not exists public.office_rules (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  audience    text not null default 'all' check (audience ~ '^(all|team:(pa|ea|cos)|[a-z0-9_]{2,24})$'),
  topic       text not null default 'work' check (topic in ('work', 'usage', 'safety', 'team', 'role')),
  title       text not null check (char_length(title) between 1 and 80),
  body        text not null check (char_length(body) between 1 and 600),
  sort        integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists office_rules_user on public.office_rules (user_id, active, audience, sort);
alter table public.office_rules enable row level security;
drop policy if exists "own rows" on public.office_rules;
create policy "own rows" on public.office_rules for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_rules from anon;

/** Stamp each change, so bots and the office can tell when the rule book last changed. */
create or replace function public.office_rules_touch()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.office_rules_touch() from public, anon, authenticated;
drop trigger if exists office_rules_touch on public.office_rules;
create trigger office_rules_touch before update on public.office_rules
  for each row execute function public.office_rules_touch();

/**
 * Bridge read (v3): as before (profile, open directives, and for a review key the team and its recent
 * events), plus the rule book entries that apply to this bot ('rules') and when the book last changed
 * ('rules_updated'). Everyone's rules come first, then its team's, then its own.
 */
create or replace function public.office_bridge_directives(p_key text)
returns json
language plpgsql
security definer
set search_path to ''
as $$
declare
  k record;
  dirs json;
  prof json;
  team json := null;
  feed json := null;
  book json;
  book_at timestamptz;
begin
  select * into k from public.office_bridge_key(p_key);
  if k.bot is null then
    raise exception 'Bridge key not accepted.' using errcode = 'insufficient_privilege';
  end if;
  select coalesce(json_agg(json_build_object('id', d.id, 'body', d.body, 'from', d.from_who, 'answers', d.parent_id, 'at', d.created_at) order by d.created_at), '[]'::json)
    into dirs
    from public.office_directives d
   where d.user_id = k.owner and d.state = 'open'
     and (d.audience = 'all' or d.audience = k.bot
          or (k.reports_to in ('pa', 'ea', 'cos') and d.audience = 'team:' || k.reports_to)
          or (k.bot = 'cos' and d.audience = 'team:cos'))
     and not exists (select 1 from public.office_events e
                      where e.user_id = d.user_id and e.bot = k.bot and e.kind = 'ack' and e.job = 'directive-' || d.id);
  select json_build_object('name', s.name, 'title', s.title, 'purpose', s.purpose, 'duties', s.duties,
                           'rules', s.rules, 'schedule', s.schedule, 'playbook', s.playbook,
                           'checklist', s.checklist, 'reports_to', s.reports_to)
    into prof
    from public.office_staff s where s.user_id = k.owner and s.code = k.bot;
  select coalesce(json_agg(json_build_object('for', r.audience, 'topic', r.topic, 'title', r.title, 'rule', r.body)
                           order by case when r.audience = 'all' then 0 when r.audience like 'team:%' then 1 else 2 end, r.sort, r.id), '[]'::json),
         max(r.updated_at)
    into book, book_at
    from public.office_rules r
   where r.user_id = k.owner and r.active
     and (r.audience = 'all' or r.audience = k.bot
          or (k.reports_to in ('pa', 'ea', 'cos') and r.audience = 'team:' || k.reports_to));
  if k.scope = 'review' then
    select coalesce(json_agg(json_build_object('code', s.code, 'name', s.name, 'title', s.title, 'status', s.status, 'reports_to', s.reports_to) order by s.code), '[]'::json)
      into team
      from public.office_staff s where s.user_id = k.owner;
    select coalesce(json_agg(x order by x.at desc), '[]'::json) into feed
      from (select e.id, e.bot, e.kind, e.job, e.what, e.entity, e.at
              from public.office_events e
             where e.user_id = k.owner and e.at > now() - interval '2 days'
             order by e.at desc limit 120) x;
  end if;
  return json_build_object('bot', k.bot, 'scope', k.scope, 'profile', prof, 'directives', dirs, 'team', team, 'events', feed,
                           'rules', book, 'rules_updated', book_at);
end;
$$;
