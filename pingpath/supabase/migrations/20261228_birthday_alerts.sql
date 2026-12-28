-- PingPath 1.9.0: birthday alerts as phone notifications.
-- Only adds things. To stop every alert: select cron.unschedule('pingpath-push');
--
-- The signing key and the schedule's secret live in Supabase Vault and never
-- leave the server. No function here hands a secret back: the sender
-- (edge function pingpath-push) reads Vault over its own database connection.

create table public.pingpath_push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null check (endpoint like 'https://%' and length(endpoint) < 2000),
  p256dh text not null check (length(p256dh) < 200),
  auth text not null check (length(auth) < 100),
  device text not null default 'This device' check (length(device) < 60),
  last_ok timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);
comment on table public.pingpath_push_subs is 'PingPath: devices signed up for birthday alerts';

-- One row per person per day, claimed before sending, so nothing goes out twice.
create table public.pingpath_push_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  names integer not null default 0,
  sent integer,
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, day)
);
comment on table public.pingpath_push_log is 'PingPath: one row per birthday alert day (no names, only how many)';

alter table public.pingpath_push_subs enable row level security;
alter table public.pingpath_push_log enable row level security;
revoke all on public.pingpath_push_subs, public.pingpath_push_log from anon, authenticated;
grant select, insert, update, delete on public.pingpath_push_subs to authenticated;
grant select on public.pingpath_push_log to authenticated;
create policy "own push subs" on public.pingpath_push_subs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "read own push log" on public.pingpath_push_log for select to authenticated
  using (user_id = (select auth.uid()));

-- What the schedule shows the sender, so nobody else can set it off.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'pingpath_push_cron', 'PingPath: lets the schedule call pingpath-push')
where not exists (select 1 from vault.secrets where name = 'pingpath_push_cron');

-- 9 AM Eastern, winter and summer. Runs every 10 minutes around then and only
-- calls the sender when someone with a signed-up device hasn't been handled
-- today; it keeps trying until 11 AM if the push services are down.
-- The hour and zone match ALERT_HOUR and ALERT_ZONE in src/lib/birthdayAlert.ts.
create function public.pingpath_push_tick() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  eastern timestamp := now() at time zone 'America/New_York';
  due jsonb;
begin
  if extract(hour from eastern) not between 9 and 10 then return 0; end if;
  select jsonb_agg(distinct s.user_id) into due
  from public.pingpath_push_subs s
  where not exists (select 1 from public.pingpath_push_log l where l.user_id = s.user_id and l.day = eastern::date);
  if due is null then return 0; end if;
  perform net.http_post(
    url := 'https://gnhrdsndmjswkmcmoamr.supabase.co/functions/v1/pingpath-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-pingpath-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'pingpath_push_cron')),
    body := jsonb_build_object('op', 'run', 'users', due),
    timeout_milliseconds := 30000);
  return jsonb_array_length(due);
end $$;
revoke all on function public.pingpath_push_tick() from public, anon, authenticated;

select cron.schedule('pingpath-push', '*/10 13-15 * * *', 'select public.pingpath_push_tick()');
