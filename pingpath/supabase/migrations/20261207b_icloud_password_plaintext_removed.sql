-- PingPath 1.8.1, step 2 of 2: wipe and drop the old plaintext password and
-- the function that returned it. The owner reconnects with a new
-- app-specific password, which is stored encrypted (step 1).

update public.pingpath_icloud_links set app_password = null;
alter table public.pingpath_icloud_links drop column if exists app_password;
drop function if exists public.pingpath_icloud_password();
update public.pingpath_icloud_links
  set last_error = 'For security, PingPath now keeps this password encrypted. Make a new app-specific password on account.apple.com and paste it here.'
  where app_password_enc is null;
