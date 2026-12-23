-- Social Publisher foundation (source-of-truth/social-publisher.md, owner 2026-12-22). Additive only:
-- nothing that exists is changed. Every table has RLS on and no policy, so only the service role reads it.

create table if not exists public.social_brands (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  name text not null,
  legal_entity text,
  kind text not null default 'company' check (kind in ('company', 'nonprofit', 'tenant')),  -- changed in 20261222b
  managed_by_app text,             -- null: the owner manages it; e.g. 'churchconnect' for a customer church
  guide_url text,                  -- the brand's public piece address, with {slug}
  status text not null default 'active' check (status in ('active', 'planned', 'retired')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.social_channels (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('facebook', 'instagram', 'youtube')),
  external_id text not null,       -- the platform's own id: Page id, Instagram user id, YouTube channel id
  parent_external_id text,         -- the Facebook Page an Instagram account is linked to
  account_name text,
  brand_slug text references public.social_brands(slug),  -- null until the owner assigns it
  status text not null default 'connected' check (status in ('connected', 'disconnected', 'error')),
  token_secret_id uuid,            -- vault.secrets id; the token itself is never in this table
  token_kind text check (token_kind in ('page', 'refresh')),
  connected_by text,
  connected_at timestamptz,
  last_error text,
  legacy_ref text,                 -- the cc_social_media_connections id it was copied from, if any
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform, external_id)
);

create table if not exists public.social_app_grants (
  id uuid primary key default gen_random_uuid(),
  app_slug text not null check (app_slug ~ '^[a-z0-9][a-z0-9_-]{1,40}$'),
  label text,
  key_hash text not null unique,   -- sha256 hex of the key; the key is shown once and never stored
  brand_slugs text[] not null default '{}',
  can_publish boolean not null default true,
  can_manage_channels boolean not null default false,
  created_by text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz
);

create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  brand_slug text references public.social_brands(slug),
  channel_id uuid not null references public.social_channels(id),
  platform text not null,
  app_slug text not null,          -- who asked: an app, or 'owner'
  source text not null default 'app',
  external_ref text,
  title text,
  text text not null,
  media_urls text[],
  hashtags text[],
  format text check (format is null or format = 'reel'),
  provider text not null default 'direct',
  status text not null check (status in ('scheduled', 'publishing', 'published', 'failed', 'cancelled')),
  scheduled_at timestamptz,
  published_at timestamptz,
  post_url text,
  external_post_id text,
  error_message text,
  note text,
  approved_by text,
  approval_hash text,
  approved_at timestamptz,
  attempts integer not null default 0,
  reel_pending boolean not null default false,
  reel_sent_at timestamptz,
  hidden boolean not null default false,
  legacy_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists social_posts_app_ref on public.social_posts (app_slug, external_ref)
  where external_ref is not null and status not in ('failed', 'cancelled');
create index if not exists social_posts_due on public.social_posts (status, scheduled_at);
create index if not exists social_posts_channel on public.social_posts (channel_id, created_at desc);

alter table public.social_brands enable row level security;
alter table public.social_channels enable row level security;
alter table public.social_app_grants enable row level security;
alter table public.social_posts enable row level security;
revoke all on public.social_brands, public.social_channels, public.social_app_grants, public.social_posts
  from anon, authenticated;

-- Tokens live in Supabase Vault (encrypted at rest). Only these three functions touch them, and only the
-- service role may call them.
create or replace function public.social_store_token(p_channel uuid, p_token text)
returns void language plpgsql security definer set search_path = public, vault as $$
declare v_id uuid;
begin
  if coalesce(length(p_token), 0) = 0 then raise exception 'empty token'; end if;
  select token_secret_id into v_id from public.social_channels where id = p_channel;
  if not found then raise exception 'no channel %', p_channel; end if;
  if v_id is not null and exists (select 1 from vault.secrets where id = v_id) then
    perform vault.update_secret(v_id, p_token);
  else
    v_id := vault.create_secret(p_token, 'social_channel_' || p_channel::text, 'Social Publisher channel token');
    update public.social_channels set token_secret_id = v_id, updated_at = now() where id = p_channel;
  end if;
end $$;

create or replace function public.social_read_token(p_channel uuid)
returns text language sql security definer set search_path = public, vault stable as $$
  select s.decrypted_secret from public.social_channels c
  join vault.decrypted_secrets s on s.id = c.token_secret_id
  where c.id = p_channel and c.status = 'connected';
$$;

create or replace function public.social_drop_token(p_channel uuid)
returns void language plpgsql security definer set search_path = public, vault as $$
declare v_id uuid;
begin
  select token_secret_id into v_id from public.social_channels where id = p_channel;
  update public.social_channels set token_secret_id = null, status = 'disconnected', updated_at = now()
    where id = p_channel;
  if v_id is not null then delete from vault.secrets where id = v_id; end if;
end $$;

revoke all on function public.social_store_token(uuid, text) from public, anon, authenticated;
revoke all on function public.social_read_token(uuid) from public, anon, authenticated;
revoke all on function public.social_drop_token(uuid) from public, anon, authenticated;
grant execute on function public.social_store_token(uuid, text) to service_role;
grant execute on function public.social_read_token(uuid) to service_role;
grant execute on function public.social_drop_token(uuid) to service_role;

-- Claim a due post atomically (scheduled -> publishing) so two runs never send it twice.
create or replace function public.social_claim_due(p_limit integer default 20)
returns setof public.social_posts language sql security definer set search_path = public as $$
  update public.social_posts p set status = 'publishing', attempts = p.attempts + 1, updated_at = now()
  where p.id in (
    select id from public.social_posts
    where status = 'scheduled' and scheduled_at <= now()
    order by scheduled_at
    limit greatest(1, least(p_limit, 50))
    for update skip locked
  )
  returning p.*;
$$;
revoke all on function public.social_claim_due(integer) from public, anon, authenticated;
grant execute on function public.social_claim_due(integer) to service_role;

comment on table public.social_channels is
  'Social Publisher channels. Tokens are Vault secrets (token_secret_id), never in this table. See AppEngine source-of-truth/social-publisher.md.';

