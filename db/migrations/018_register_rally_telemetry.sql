-- Register Rally (rally.unitedundergod.org, repo app-rally) in the shared visit counter (owner, 2026-12-19:
-- measure which content brings people; LPL 17_DISCOVERABILITY_PLAYBOOK.md section 5A).
--
-- The ingest (shared-edge-functions/ecosystem-telemetry) refuses events from an app that is not an active row
-- here, or from an origin the row does not list, so Rally's coaching articles recorded nothing. This is the
-- same row scripts/register-app-telemetry.mjs writes, recorded as SQL so it can be read and re-run. Origins
-- are the project's two Vercel domains (app-rally: rally.unitedundergod.org and app-rally-nine.vercel.app).
-- is_commercial and activation_event are left at their defaults: what counts as Rally's first real action is
-- the owner's call. Re-running it changes only the origins, url, repo and framework.

insert into public.lpl_app_registry
  (app_slug, display_name, prod_url, repo, framework, is_active, allowed_origins, instrumented_at)
values
  ('rally', 'Rally', 'https://rally.unitedundergod.org', 'app-rally', 'tanstack-start', true,
   array['https://rally.unitedundergod.org', 'https://app-rally-nine.vercel.app'], now())
on conflict (app_slug) do update set
  prod_url = excluded.prod_url,
  repo = excluded.repo,
  framework = excluded.framework,
  is_active = true,
  allowed_origins = excluded.allowed_origins,
  instrumented_at = coalesce(public.lpl_app_registry.instrumented_at, excluded.instrumented_at),
  updated_at = now();
