-- Growth loop data repair (AppEngine #683, 2026-12-21). Applied by hand on 2026-12-21; kept here as the record.
-- Each statement is guarded so running it again changes nothing.

-- 1. ChurchConnect crawler rows. From 2026-12-13 a crawler followed the per-church correction
--    links (ChurchConnect #834) at about 100 an hour: one desktop page_view of /submit-church,
--    no referrer, and nothing else from that visitor. They counted as 12,782 "visitors", so this
--    week read 11,358 visitors at 0.0% sign-up, and next Monday would have read a ~97% traffic
--    drop. New hits stopped at 16:00 UTC on 2026-12-21 (crawler filter AppEngine #789; nofollow
--    and robots.txt, ChurchConnect #890). The old rows are moved here, not destroyed.
create table if not exists public.lpl_events_quarantine (
  like public.lpl_events including defaults,
  quarantined_at timestamptz not null default now(),
  reason text not null
);
alter table public.lpl_events_quarantine enable row level security;
revoke all on public.lpl_events_quarantine from anon, authenticated;

with solo as (
  select anon_id from public.lpl_events where app_slug = 'churchconnect' group by anon_id having count(*) = 1
), bots as (
  select e.id from public.lpl_events e join solo s using (anon_id)
  where e.app_slug = 'churchconnect' and e.event_name = 'page_view' and e.path = '/submit-church'
    and coalesce(e.referrer, '') = '' and e.device = 'desktop'
    and e.created_at >= '2026-12-13' and e.created_at < '2026-12-21 16:00+00'
), moved as (
  insert into public.lpl_events_quarantine
    (id, app_slug, event_name, anon_id, session_id, user_id, path, referrer, utm, props, country, device, created_at, reason)
  select id, app_slug, event_name, anon_id, session_id, user_id, path, referrer, utm, props, country, device, created_at,
    'crawler: single desktop /submit-church view, no referrer, no other event from the visitor (ChurchConnect correction links, 2026-12-13..21; AppEngine #789, ChurchConnect #890)'
  from public.lpl_events where id in (select id from bots)
  returning id
)
delete from public.lpl_events where id in (select id from moved);

-- 2. Kid Safe is its own app with its own repo (owner, 2026-11-22), not FurFriend.
update public.lpl_app_registry set repo = 'kidsafe' where app_slug = 'kidsafe' and repo = 'furfriend';

-- 3. Community Connections is a concept with no repo or code (source-of-truth/ecosystem-portfolio-registry.json).
--    Judging it for traffic filed a finding no repo could take, every week. Not judged until it is real;
--    set is_active back to true, with its repo, when it is built.
update public.lpl_app_registry set is_active = false where app_slug = 'communityconnections' and repo is null;
update public.lpl_growth_findings set status = 'cleared', resolution = 'cleared', updated_at = now(),
  last_error = 'Retired 2026-12-21: Community Connections is a concept with no repo or code (portfolio registry); set inactive in lpl_app_registry, so it is no longer judged.'
where fingerprint = 'zero_traffic:communityconnections:2026-12-21' and status = 'open';
