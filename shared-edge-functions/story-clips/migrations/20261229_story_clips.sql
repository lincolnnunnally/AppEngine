-- Story clips (shared-edge-functions/story-clips, owner 2026-12-29). One private library of finished clips that
-- each app opens for its own people. Additive: nothing existing changes.

create table if not exists public.clip_passes (
  token_hash text primary key,            -- sha256 hex; the pass itself is never stored
  app text not null,
  person_id text not null,
  person_name text not null default '',
  circle text[] not null default '{}',    -- people this person is connected with in that app
  blocked text[] not null default '{}',   -- blocked in either direction
  reviewer boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists clip_passes_expiry on public.clip_passes (expires_at);

create table if not exists public.clip_channels (
  id uuid primary key default gen_random_uuid(),
  app text not null,
  owner_id text not null,
  name text not null check (char_length(name) between 1 and 60),
  about text not null default '' check (char_length(about) <= 600),
  tone text not null default 'candid' check (tone in ('candid', 'professional', 'energetic')),
  captions jsonb,
  created_at timestamptz not null default now()
);
create index if not exists clip_channels_owner on public.clip_channels (app, owner_id, created_at);

create table if not exists public.clip_videos (
  id uuid primary key default gen_random_uuid(),
  app text not null,
  owner_id text not null,
  owner_name text not null default '',
  channel_id uuid references public.clip_channels(id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  note text not null default '' check (char_length(note) <= 600),
  transcript text not null default '' check (char_length(transcript) <= 12000),
  topics text[] not null default '{}',
  seconds numeric not null check (seconds > 0),
  bytes bigint not null check (bytes > 0),
  path text not null unique,
  poster_path text,
  audience text not null default 'me' check (audience in ('me', 'circle', 'help')),
  status text not null default 'uploading' check (status in ('uploading', 'live', 'waiting', 'declined', 'reported', 'deleting')),
  agreed_at timestamptz,                  -- when the person agreed to share it; required for circle and help
  pack jsonb,                             -- title, description and caption for posting
  posted jsonb not null default '[]',     -- where the person says they posted it
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clip_shared_needs_yes check (audience = 'me' or agreed_at is not null)
);
create index if not exists clip_videos_owner on public.clip_videos (app, owner_id, created_at desc);
create index if not exists clip_videos_shared on public.clip_videos (app, audience, created_at desc) where status = 'live';
create index if not exists clip_videos_tidy on public.clip_videos (status, updated_at) where status in ('uploading', 'waiting', 'reported', 'deleting');

-- A compilation is a list of clips played one after another. No second copy of any video is stored.
create table if not exists public.clip_collections (
  id uuid primary key default gen_random_uuid(),
  app text not null,
  owner_id text not null,
  title text not null check (char_length(title) between 1 and 120),
  video_ids uuid[] not null default '{}' check (cardinality(video_ids) <= 50),
  created_at timestamptz not null default now()
);
create index if not exists clip_collections_owner on public.clip_collections (app, owner_id, created_at);

create table if not exists public.clip_reports (
  video_id uuid not null references public.clip_videos(id) on delete cascade,
  reporter_id text not null,
  reason text not null default '' check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  primary key (video_id, reporter_id)
);

alter table public.clip_passes enable row level security;
alter table public.clip_channels enable row level security;
alter table public.clip_videos enable row level security;
alter table public.clip_collections enable row level security;
alter table public.clip_reports enable row level security;
revoke all on public.clip_passes, public.clip_channels, public.clip_videos, public.clip_collections, public.clip_reports from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('story-clips', 'story-clips', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg'])
on conflict (id) do nothing;

-- An app's own server asks for a pass for the person signed in to it. Service role only, so no new key is needed.
create or replace function public.clip_issue_pass(
  p_app text, p_person text, p_name text, p_circle text[] default '{}', p_blocked text[] default '{}', p_reviewer boolean default false
) returns text language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_pass text := 'clip_' || encode(extensions.gen_random_bytes(32), 'hex');
begin
  if p_app not in ('snip', 'kindred', 'aligned-souls', 'best-life', 'kids-need-dads') then raise exception 'clip_issue_pass: unknown app'; end if;
  if coalesce(btrim(p_person), '') = '' then raise exception 'clip_issue_pass: no person'; end if;
  insert into public.clip_passes (token_hash, app, person_id, person_name, circle, blocked, reviewer, expires_at)
  values (encode(extensions.digest(v_pass, 'sha256'), 'hex'), p_app, p_person, left(coalesce(p_name, ''), 80),
          coalesce(p_circle, '{}'), coalesce(p_blocked, '{}'), coalesce(p_reviewer, false), now() + interval '2 hours');
  return v_pass;
end $$;

-- Someone deleted their account in an app: their clips stop showing now and the files go on the next tidy.
create or replace function public.clip_forget_person(p_app text, p_person text)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  update public.clip_videos set status = 'deleting', updated_at = now() where app = p_app and owner_id = p_person;
  get diagnostics n = row_count;
  delete from public.clip_collections where app = p_app and owner_id = p_person;
  delete from public.clip_channels where app = p_app and owner_id = p_person;
  delete from public.clip_passes where app = p_app and person_id = p_person;
  return n;
end $$;

-- What one person, and one app, is keeping.
create or replace function public.clip_usage(p_app text, p_person text)
returns table (clips bigint, bytes bigint, app_bytes bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*) filter (where owner_id = p_person), coalesce(sum(v.bytes) filter (where owner_id = p_person), 0)::bigint,
         coalesce(sum(v.bytes), 0)::bigint
  from public.clip_videos v where app = p_app and status <> 'deleting';
$$;

revoke all on function public.clip_issue_pass(text, text, text, text[], text[], boolean), public.clip_forget_person(text, text),
  public.clip_usage(text, text) from public, anon, authenticated;
grant execute on function public.clip_issue_pass(text, text, text, text[], text[], boolean), public.clip_forget_person(text, text),
  public.clip_usage(text, text) to service_role;
