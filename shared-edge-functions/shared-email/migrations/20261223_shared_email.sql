-- Shared email (source-of-truth/shared-email.md, owner 2026-12-23). Additive: no existing row or function changes.
-- The do-not-contact list stays public.outreach_suppressions. There is no second list.

-- When the person last said stop. A repeat stop keeps its first row, so created_at alone would let an older
-- "yes" to one app look newer than their latest "stop". Null reads as created_at.
alter table public.outreach_suppressions add column if not exists last_stopped_at timestamptz;

create table if not exists public.mail_app_grants (
  id uuid primary key default gen_random_uuid(),
  app_slug text not null check (app_slug ~ '^[a-z0-9][a-z0-9_-]{1,40}$'),
  key_hash text not null unique,      -- sha256 hex; the key is shown once and never stored
  from_email text not null check (from_email ~ '^[^@\s<>]+@[^@\s<>]+$'),
  from_name text not null,
  reply_to text,
  postal_address text,                -- printed under marketing email; without it the key sends service email only
  daily_limit integer not null default 200 check (daily_limit > 0),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz
);

create table if not exists public.mail_sends (
  id uuid primary key default gen_random_uuid(),
  app_slug text not null,
  kind text not null check (kind in ('service', 'marketing')),
  to_email text not null,
  subject text not null,
  external_ref text not null,
  status text not null default 'sending' check (status in ('sending', 'sent', 'stopped', 'failed', 'unknown')),
  detail text,
  provider_id text,
  stop_token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One email per app and reference. A failed send went nowhere, so it may be tried again.
create unique index if not exists mail_sends_ref on public.mail_sends (app_slug, external_ref) where status <> 'failed';
create index if not exists mail_sends_app_day on public.mail_sends (app_slug, created_at desc);

alter table public.mail_app_grants enable row level security;
alter table public.mail_sends enable row level security;
revoke all on public.mail_app_grants, public.mail_sends from anon, authenticated;

-- Which of these people must not get marketing email. p_people: [{"email": "...", "opted_in_at": "..."}].
-- Returns only the stopped ones. A person's own later yes to this app (opted_in_at) lifts an earlier plain
-- opt-out for this app only; it never lifts a complaint, a bounce, a domain stop or an owner-desk stop.
create or replace function public.mail_stopped(p_people jsonb)
returns table (email text, reason text, stopped_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select distinct on (p.addr) p.addr, s.reason, coalesce(s.last_stopped_at, s.created_at)
  from (
    select lower(btrim(j ->> 'email')) as addr, nullif(j ->> 'opted_in_at', '')::timestamptz as yes_at
    from jsonb_array_elements(p_people) j
  ) p
  join public.outreach_suppressions s
    on lower(s.email) = p.addr or lower(s.domain) = split_part(p.addr, '@', 2)
  where not (
    s.email is not null and s.reason = 'opt_out' and cardinality(coalesce(s.claims, '{}')) = 0
    and coalesce(s.source, '') not like 'crm_visit:%'
    and p.yes_at is not null and p.yes_at <= now() and p.yes_at > coalesce(s.last_stopped_at, s.created_at)
  )
  order by p.addr, coalesce(s.last_stopped_at, s.created_at) desc;
$$;

-- Put one address on the shared list, through the function every other writer uses.
create or replace function public.mail_stop(p_email text, p_reason text, p_source text, p_at timestamptz default now())
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email !~ '^[^@\s<>]+@[^@\s<>]+$' then raise exception 'mail_stop: not an email address'; end if;
  if p_reason not in ('opt_out', 'complaint') then raise exception 'mail_stop: reason must be opt_out or complaint'; end if;
  if coalesce(p_source, '') = '' or p_source like 'crm_visit:%' then raise exception 'mail_stop: name the app'; end if;
  perform public.outreach_suppress(v_email, null, null, p_reason, p_source);
  update public.outreach_suppressions s set
    last_stopped_at = greatest(coalesce(s.last_stopped_at, s.created_at), least(p_at, now())),
    -- marking us as spam is the stronger word: a later yes to one app does not lift it
    reason = case when p_reason = 'complaint' and s.reason = 'opt_out' then 'complaint' else s.reason end
  where lower(s.email) = v_email;
end $$;

-- Give an app a key. Returns it once; only its hash is kept.
create or replace function public.mail_issue_key(p_app text, p_from_email text, p_from_name text,
  p_reply_to text default null, p_postal_address text default null, p_daily_limit integer default 200)
returns text language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_key text := 'mail_' || encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into public.mail_app_grants (app_slug, key_hash, from_email, from_name, reply_to, postal_address, daily_limit)
  values (p_app, encode(extensions.digest(v_key, 'sha256'), 'hex'), lower(p_from_email), p_from_name, p_reply_to,
          nullif(btrim(p_postal_address), ''), p_daily_limit);
  return v_key;
end $$;

create or replace function public.mail_cron_secret() returns text
language sql stable security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'mail_cron_secret';
$$;

revoke all on function public.mail_stopped(jsonb) from public, anon, authenticated;
revoke all on function public.mail_stop(text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.mail_issue_key(text, text, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.mail_cron_secret() from public, anon, authenticated;
grant execute on function public.mail_stopped(jsonb) to service_role;
grant execute on function public.mail_stop(text, text, text, timestamptz) to service_role;
grant execute on function public.mail_issue_key(text, text, text, text, text, integer) to service_role;
grant execute on function public.mail_cron_secret() to service_role;

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'mail_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'mail_cron_secret', 'Shared email scheduler');
  end if;
end $$;
