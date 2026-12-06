-- PingPath 1.7.0: iPhone (iCloud) contacts, one way into PingPath.
--
-- pingpath_icloud_links: one row per account: the Apple ID, its app-specific
--   password, and sync status. The password can be written but never read
--   back through the API; only pingpath_icloud_password() returns it, to the
--   signed-in owner, for the server to use.
-- pingpath_icloud_cards: a mirror of the iCloud address book (name and
--   numbers only, no photos), each card linked to the PingPath contact it
--   belongs to, waiting for a decision (unmatched) or ignored.

create table if not exists public.pingpath_icloud_links (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  apple_id text not null,
  app_password text not null,
  book_url text,
  baseline_done boolean not null default false,
  last_synced_at timestamptz,
  last_error text,
  last_result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.pingpath_icloud_links enable row level security;
create policy "own icloud link" on public.pingpath_icloud_links
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.pingpath_icloud_links from anon, authenticated;
grant select (user_id, apple_id, book_url, baseline_done, last_synced_at, last_error, last_result, created_at, updated_at)
  on public.pingpath_icloud_links to authenticated;
grant insert (user_id, apple_id, app_password, book_url)
  on public.pingpath_icloud_links to authenticated;
grant update (apple_id, app_password, book_url, baseline_done, last_synced_at, last_error, last_result, updated_at)
  on public.pingpath_icloud_links to authenticated;
grant delete on public.pingpath_icloud_links to authenticated;

create or replace function public.pingpath_icloud_password()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select app_password from public.pingpath_icloud_links where user_id = auth.uid()
$$;
revoke execute on function public.pingpath_icloud_password() from public, anon;
grant execute on function public.pingpath_icloud_password() to authenticated;

create table if not exists public.pingpath_icloud_cards (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  href text not null,
  etag text,
  uid text,
  -- {name, phones: [{label, number}], email, nickname}
  data jsonb not null default '{}'::jsonb,
  -- the card's name and numbers as of the last time PingPath took them in
  snapshot jsonb,
  contact_id uuid references public.pingpath_contacts(id) on delete set null,
  state text not null default 'new' check (state in ('new', 'linked', 'unmatched', 'ignored', 'group')),
  updated_at timestamptz not null default now(),
  primary key (user_id, href)
);
create index if not exists pingpath_icloud_cards_contact on public.pingpath_icloud_cards (contact_id);

alter table public.pingpath_icloud_cards enable row level security;
create policy "own icloud cards" on public.pingpath_icloud_cards
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
