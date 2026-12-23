-- Operate connects with its own database role, limited to its own schema. It may ask whether an address is stopped and
-- record a stop. It still cannot read the list itself. Applied 2026-12-23.
grant execute on function public.mail_stopped(jsonb) to operate_app;
grant execute on function public.mail_stop(text, text, text, timestamptz) to operate_app;
