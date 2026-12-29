-- The daily tidy, and the note to a Snip manager when a story is waiting. The mail key goes straight into Vault:
-- it is never shown, logged or put in a file.
select vault.create_secret(
  public.mail_issue_key('snip', 'no-reply@emails.unitedundergod.org', 'Snip', null, null, 20), 'clips_mail_key')
where not exists (select 1 from vault.secrets where name = 'clips_mail_key');

create or replace function public.clip_mail_key() returns text
language sql stable security definer set search_path = public, vault, pg_temp as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'clips_mail_key';
$$;
revoke all on function public.clip_mail_key() from public, anon, authenticated;
grant execute on function public.clip_mail_key() to service_role;

select cron.schedule('story-clips-tidy', '40 13 * * *', $$
  select net.http_post(url := 'https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/story-clips/tidy',
    body := '{}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 30000);
$$);
