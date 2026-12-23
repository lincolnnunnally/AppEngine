-- Commons and Jeep Meetup, like Operate, connect with their own database roles. They may ask whether an address is
-- stopped and record a stop. They still cannot read the list itself. Applied 2026-12-23.
grant execute on function public.mail_stopped(jsonb) to commons_app, jeepmeetup_app;
grant execute on function public.mail_stop(text, text, text, timestamptz) to commons_app, jeepmeetup_app;
