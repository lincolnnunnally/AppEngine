-- Shared address lookup (source-of-truth/location-proximity-module.md). Additive: new tables and functions only.
-- No table here says who asked or holds a street address, unless the app said the place is public.

create table if not exists public.place_apps (
  app_slug text primary key check (app_slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  daily_limit integer not null default 2000 check (daily_limit >= 0),  -- live lookups; remembered answers are free
  created_at timestamptz not null default now()
);
create table if not exists public.place_cache (
  key text primary key,
  answer jsonb not null,               -- [] means we asked and there is no such place
  expires_at timestamptz not null
);
create index if not exists place_cache_expires on public.place_cache (expires_at);
create table if not exists public.place_days (
  app_slug text not null, day date not null default current_date,
  remembered integer not null default 0, live integer not null default 0,
  primary key (app_slug, day)
);
-- OpenStreetMap allows one request a second for everything we run, so every app shares one line.
create table if not exists public.place_line (id boolean primary key default true check (id), next_at timestamptz not null default now());
insert into public.place_line default values on conflict do nothing;

alter table public.place_apps enable row level security;
alter table public.place_cache enable row level security;
alter table public.place_days enable row level security;
alter table public.place_line enable row level security;
revoke all on public.place_apps, public.place_cache, public.place_days, public.place_line from anon, authenticated;

create or replace function public.place_start(p_app text, p_key text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_limit integer; v_answer jsonb; v_live integer;
begin
  select daily_limit into v_limit from place_apps where app_slug = p_app;
  if v_limit is null then return '{"status":"unknown"}'; end if;
  select answer into v_answer from place_cache where key = p_key and expires_at > now();
  if v_answer is not null then
    insert into place_days (app_slug, remembered) values (p_app, 1)
      on conflict (app_slug, day) do update set remembered = place_days.remembered + 1;
    return jsonb_build_object('status', 'known', 'answer', v_answer);
  end if;
  insert into place_days (app_slug, live) values (p_app, 1)
    on conflict (app_slug, day) do update set live = place_days.live + 1 returning live into v_live;
  return jsonb_build_object('status', case when v_live > v_limit then 'over' else 'go' end);
end $$;

-- Milliseconds to wait for our turn, or null when the line is longer than p_max_wait_ms (nothing is taken then).
create or replace function public.place_turn(p_max_wait_ms integer) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_next timestamptz;
begin
  update place_line set next_at = greatest(next_at, clock_timestamp()) + interval '1100 milliseconds'
    where next_at <= clock_timestamp() + make_interval(secs => p_max_wait_ms / 1000.0)
    returning next_at - interval '1100 milliseconds' into v_next;
  if v_next is null then return null; end if;
  return greatest(0, ceil(extract(epoch from v_next - clock_timestamp()) * 1000))::integer;
end $$;

-- Towns and ZIPs rarely move: six months. A miss is asked again after a week.
create or replace function public.place_keep(p_key text, p_answer jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into place_cache (key, answer, expires_at)
    values (p_key, p_answer, now() + case when p_answer = '[]' then interval '7 days' else interval '180 days' end)
    on conflict (key) do update set answer = excluded.answer, expires_at = excluded.expires_at;
  if random() < 0.01 then delete from place_cache where expires_at < now(); end if;
end $$;

revoke all on function public.place_start(text, text) from public, anon, authenticated;
revoke all on function public.place_turn(integer) from public, anon, authenticated;
revoke all on function public.place_keep(text, jsonb) from public, anon, authenticated;
grant execute on function public.place_start(text, text) to service_role;
grant execute on function public.place_turn(integer) to service_role;
grant execute on function public.place_keep(text, jsonb) to service_role;

insert into public.place_apps (app_slug) values
  ('appengine'), ('neighborly'), ('porchlight'), ('best-life'), ('immerse'), ('furfriend'), ('sandlot'), ('plenty'),
  ('presence'), ('churchconnect'), ('spark-of-hope')
  on conflict do nothing;
