-- Social Publisher, review fixes (AppEngine #806):
-- 1. One post per channel per Eastern day is held by the database, so two requests at the same moment
--    cannot both take the day. eastern_day is the day the post reserved (its scheduled day, or the day it
--    was sent now).
-- 2. external_ref is unique per app AND brand, so two keys of one app for different brands never see or
--    collide with each other's posts.
alter table public.social_posts add column if not exists eastern_day date;
update public.social_posts
   set eastern_day = (coalesce(published_at, scheduled_at, created_at) at time zone 'America/New_York')::date
 where eastern_day is null;
create unique index if not exists social_posts_one_a_day on public.social_posts (channel_id, eastern_day)
  where status in ('scheduled', 'publishing', 'published') and eastern_day is not null;
drop index if exists public.social_posts_app_ref;
create unique index if not exists social_posts_app_brand_ref on public.social_posts (app_slug, brand_slug, external_ref)
  where external_ref is not null and status not in ('failed', 'cancelled');
