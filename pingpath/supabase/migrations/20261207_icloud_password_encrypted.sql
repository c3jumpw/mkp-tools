-- PingPath 1.8.1, step 1 of 2: the iCloud app-specific password is stored
-- encrypted (AES-256-GCM) with a key that only PingPath's server has
-- (Vercel env ICLOUD_SECRET_KEY). The database only ever sees ciphertext, so
-- the signed-in owner can read the column directly and no SECURITY DEFINER
-- function is needed. Step 2 removes the old plaintext column and function.

alter table public.pingpath_icloud_links add column if not exists app_password_enc text;
alter table public.pingpath_icloud_links alter column app_password drop not null;

grant select (app_password_enc), insert (app_password_enc), update (app_password_enc)
  on public.pingpath_icloud_links to authenticated;
