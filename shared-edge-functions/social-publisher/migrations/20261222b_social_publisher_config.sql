-- Social Publisher, part 2 (source-of-truth/social-publisher.md).
-- 1. Brand kinds follow the registry's own is_commercial flag (commercial / nonprofit), plus tenant.
-- 2. One brand per active registry app. No channel is assigned to any brand here.
-- 3. The service's own settings live in Vault under a fixed list of names; only the service role reads them.
--    The three secrets the service needs (owner, scheduler, connect state) are generated here, so no person
--    has to copy one anywhere. Provider credentials (Meta app, Google client) are entered by the owner on
--    dashboard.unitedundergod.org/social and stored the same way.

alter table public.social_brands drop constraint if exists social_brands_kind_check;
alter table public.social_brands alter column kind drop default;
alter table public.social_brands add constraint social_brands_kind_check
  check (kind in ('commercial', 'nonprofit', 'tenant'));

insert into public.social_brands (slug, name, kind, note)
select app_slug, display_name, case when is_commercial then 'commercial' else 'nonprofit' end, 'from lpl_app_registry'
from public.lpl_app_registry where is_active
on conflict (slug) do nothing;

create or replace function public.social_config_names() returns text[] language sql immutable as $$
  select array['social_owner_secret', 'social_cron_secret', 'social_state_secret',
               'social_meta_app_id', 'social_meta_app_secret', 'social_meta_login_config_id',
               'social_google_client_id', 'social_google_client_secret'];
$$;

create or replace function public.social_get_config()
returns jsonb language sql security definer set search_path = public, vault stable as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  from vault.decrypted_secrets where name = any(public.social_config_names());
$$;

create or replace function public.social_set_config(p_name text, p_value text)
returns void language plpgsql security definer set search_path = public, vault as $$
declare v_id uuid;
begin
  if not (p_name = any(public.social_config_names())) then raise exception 'unknown setting %', p_name; end if;
  select id into v_id from vault.secrets where name = p_name;
  if coalesce(p_value, '') = '' then
    if v_id is not null then delete from vault.secrets where id = v_id; end if;
  elsif v_id is not null then
    perform vault.update_secret(v_id, p_value);
  else
    perform vault.create_secret(p_value, p_name, 'Social Publisher setting');
  end if;
end $$;

revoke all on function public.social_get_config() from public, anon, authenticated;
revoke all on function public.social_set_config(text, text) from public, anon, authenticated;
grant execute on function public.social_get_config() to service_role;
grant execute on function public.social_set_config(text, text) to service_role;

do $$
declare n text;
begin
  foreach n in array array['social_owner_secret', 'social_cron_secret', 'social_state_secret'] loop
    if not exists (select 1 from vault.secrets where name = n) then
      perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), n, 'Social Publisher setting');
    end if;
  end loop;
end $$;
