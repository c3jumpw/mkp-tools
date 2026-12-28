-- =========================================================================
-- office_floors — the office becomes a building: floors, and who sits where
-- =========================================================================
-- PURPOSE  MK, Dec 27: more digital employees are coming, so the office is now
--          a building with a floor for each kind of work. office_floors holds
--          one row per floor (its number, name, front room, color, look and how
--          many desks it has). office_staff.floor names the floor a member sits
--          on, so a new hire appears there with no code change.
--          office_staff.in_test marks a member that is being tried out: it
--          drafts and saves and changes nothing outside, whatever its status.
-- WHERE A MEMBER SITS  1) its row's floor; 2) if that is empty, the first floor
--          (by level) one of whose words is in its title; 3) else the lobby.
--          The leads (pa, ea) always sit in the lobby, with their offices.
-- LOOKS    lobby (the offices, boardrooms, records room, front desk and library:
--          one floor only), revenue, media, delivery, tech, plain. A new floor
--          with look 'plain' needs no code change.
-- APPLY    As the named migration "office_floors". It only adds: one table and
--          two columns. The app before v49 ignores all three.
-- RULES    office_ prefix, the "own rows" policy with office_is_member(), anon
--          revoked.
-- WAY BACK update public.office_staff set floor = null, in_test = false; the app
--          then finds floors by title. To take it out altogether: drop the two
--          columns, then the table.
-- VERSION HISTORY
--   v1  2026-12-28  Initial version.
-- =========================================================================

create table if not exists public.office_floors (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key         text not null check (key ~ '^[a-z0-9_]{2,24}$'),
  level       integer not null check (level between 1 and 40),
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  short       text not null check (char_length(btrim(short)) between 1 and 9),
  blurb       text not null default '' check (char_length(blurb) <= 200),
  room        text not null default 'Workroom' check (char_length(btrim(room)) between 1 and 16),
  look        text not null default 'plain' check (look in ('lobby', 'revenue', 'media', 'delivery', 'tech', 'plain')),
  color       integer not null default 1 check (color between 1 and 6),
  desks       integer not null default 12 check (desks between 1 and 60),
  words       text[] not null default '{}',
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, key),
  unique (user_id, level)
);
alter table public.office_floors enable row level security;
create policy "own rows" on public.office_floors for all to authenticated
  using ((user_id = (select auth.uid())) and (select public.office_is_member()))
  with check ((user_id = (select auth.uid())) and (select public.office_is_member()));
revoke all on public.office_floors from anon;

alter table public.office_staff add column if not exists floor text;
alter table public.office_staff add column if not exists in_test boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'office_staff_floor_fkey') then
    alter table public.office_staff add constraint office_staff_floor_fkey
      foreign key (user_id, floor) references public.office_floors (user_id, key) on update cascade on delete set null (floor);
  end if;
end $$;
create index if not exists office_staff_floor on public.office_staff (user_id, floor);
comment on column public.office_staff.floor is 'The key of the floor this member sits on (office_floors.key). Empty: the office picks a floor by its title, else the lobby.';
comment on column public.office_staff.in_test is 'True while the member is being tried out: it drafts and saves, and sends, posts, pays, books and deletes nothing.';

insert into public.office_floors (user_id, key, level, name, short, blurb, room, look, color, desks, words)
select m.user_id, f.* from public.office_members m, (values
  ('lobby',    1, 'Lobby and operations', 'LOBBY',   'Pia and Sloane, MK''s own team and the people who keep the office running.', 'Front desk', 'lobby', 4, 16, array[]::text[]),
  ('revenue',  2, 'Revenue', 'REVENUE',  'Finding leads, following up, closing deals and keeping the books.', 'Deal room', 'revenue', 3, 12, array['leads','lead finder','lead gen','sales','deal','revenue','relations','proposal','offer','pipeline','prospect','accounting','bookkeep','invoice','closer','outreach']),
  ('media',    3, 'Attention and media', 'MEDIA', 'Posts, video, copy and channels that get MKC''s own brands seen.', 'Studio', 'media', 5, 12, array['copy','content','video','social','media','youtube','podcast','clip','newsletter','brand','ads','seo']),
  ('delivery', 4, 'Client delivery', 'CLIENTS', 'Work done for clients: onboarding, projects, design and reports.', 'Client room', 'delivery', 2, 12, array['client','onboarding','project manager','delivery','designer','customer']),
  ('tech',     5, 'Tech', 'TECH', 'Builds, fixes, bots and the systems everything runs on.', 'Server room', 'tech', 1, 12, array['tech','build','bot','developer','engineer','qa','test','security','support','automation','grok'])
) as f(key, level, name, short, blurb, room, look, color, desks, words)
on conflict (user_id, key) do nothing;
