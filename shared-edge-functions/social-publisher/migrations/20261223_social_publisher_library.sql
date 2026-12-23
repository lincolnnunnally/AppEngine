-- Social Publisher: the company library share moves here from ChurchConnect (owner, 2026-12-22).
-- A channel shares new library pieces only when the owner turns auto_share on for it on the dashboard, so the
-- move happens one channel at a time. Library rows carry the piece (library_ref) and their slot: the United Under
-- God family share and a YouTube Short are extra daily slots, so the one-a-day index counts only ordinary posts.

alter table public.social_posts add column if not exists library_ref text;
alter table public.social_posts add column if not exists slot text;
alter table public.social_channels add column if not exists auto_share boolean not null default false;

drop index if exists public.social_posts_one_a_day;
create unique index social_posts_one_a_day on public.social_posts (channel_id, eastern_day)
  where status in ('scheduled', 'publishing', 'published') and eastern_day is not null and slot is null;
create index if not exists social_posts_library_ref on public.social_posts (channel_id, library_ref)
  where library_ref is not null;

-- A send that started and never reported back may have gone out: the library share must not send that piece again.
alter table public.social_posts add column if not exists outcome_unknown boolean not null default false;
