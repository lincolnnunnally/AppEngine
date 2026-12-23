-- Hourly: people who marked any of our email as spam go on the shared list. Applied after the function is live.
select cron.unschedule(jobid) from cron.job where jobname = 'shared-email-sync';
select cron.schedule('shared-email-sync', '23 * * * *', $$
  select net.http_post(
    url := 'https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/shared-email/sync',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Authorization', 'Bearer ' || public.mail_cron_secret(),
                                  'Content-Type', 'application/json'),
    timeout_milliseconds := 60000);
$$);
