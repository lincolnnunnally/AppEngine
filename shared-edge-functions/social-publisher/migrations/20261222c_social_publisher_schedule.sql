-- Social Publisher: the hourly run (settle Reels, mark unfinished sends, send what is due).
-- The one scheduler for social_posts. ChurchConnect's hourly run reads only cc_social_media_posts, so the
-- two never send the same post (source-of-truth/social-publisher.md §5). The cron secret stays in Vault.
select cron.unschedule(jobid) from cron.job where jobname = 'social-publisher-run';
select cron.schedule('social-publisher-run', '7 * * * *', $$
  select net.http_post(
    url := 'https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/social-publisher/run',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Authorization', 'Bearer ' || (public.social_get_config() ->> 'social_cron_secret'),
                                  'Content-Type', 'application/json'),
    timeout_milliseconds := 120000);
$$);
