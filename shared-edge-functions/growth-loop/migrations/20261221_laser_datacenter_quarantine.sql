-- Laser Engraving automated-browser rows (AppEngine #683, 2026-12-21). Applied by hand on 2026-12-21; kept as the record.
-- The Growth Loop read Laser's traffic as down 64% (118 -> 42). 99 of the earlier week's 118 "visitors" were
-- located in cloud data centers (Council Bluffs IA = Google Cloud, Ashburn VA = AWS), arriving 30+ an hour
-- and repeating design_started/activated: untagged automated QA runs, not shoppers. Without them Laser had
-- 19 visitors, then 18: flat. Since mid-November they also produced 82 "activated" and 17 checkout_started
-- events (none paid). Every event from those visitors is moved to lpl_events_quarantine, not destroyed.
-- Only Laser sends visit_geo, so this check cannot be run for other apps. Guarded: running it again moves nothing.
with dc as (
  select distinct anon_id from public.lpl_events
  where app_slug = 'laser' and event_name = 'visit_geo' and props->>'city' in ('Council Bluffs', 'Ashburn')
), moved as (
  insert into public.lpl_events_quarantine
    (id, app_slug, event_name, anon_id, session_id, user_id, path, referrer, utm, props, country, device, created_at, reason)
  select id, app_slug, event_name, anon_id, session_id, user_id, path, referrer, utm, props, country, device, created_at,
    'automated browser: Laser visitor located in a cloud data center (Council Bluffs IA = Google Cloud, Ashburn VA = AWS), in bursts of 30+ an hour repeating design_started/activated; untagged agent QA runs (AppEngine #683, 2026-12-21)'
  from public.lpl_events where app_slug = 'laser' and anon_id in (select anon_id from dc)
  returning id
)
delete from public.lpl_events where id in (select id from moved);
