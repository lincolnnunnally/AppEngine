-- Town pages for /towns (owner, 2026-12-15): "if we have a commons government website review in a certain
-- town, we also need to prepare the tourist designs for that town ... then we can address churches".
--
-- One read that gathers what each app already holds about one town, so the desk can show it by who decides:
--   gov        commons.commons_prospects   city and county offices, one row per contact (the website,
--                                          events and texting decision)
--   gov_sites  commons.commons_govs        a Commons site already set up for the town (the Lyons demo)
--   catalogs   public.drop_places          the town's own design page on Laser Engrave Market (the tourism
--                                          decision). Their town column says Vidalia for all of them, so
--                                          they are matched on the name instead.
--   places     public.drop_places          the Drop Board's businesses and churches in the town
--   churches   public.cc_churches          counts, and the churches with a website review ready
--   gift_claims public.church_gift_claims  visitor gifts a church has taken in this town
--   reports    groundwork.gw_deep_dives    business reports written for the town
--   presence   public.presence_towns       whether the town is live on Presence
-- Nothing is written. The desk's own role cannot read these tables, so this follows 016: security definer,
-- service role only. Contact names and phones come back because the page is owner only.

create or replace function public.town_sheet(p_name text, p_state text, p_county text default '')
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with t as (
    select btrim(p_name) as name, upper(btrim(p_state)) as state, btrim(coalesce(p_county, '')) as county,
           lower(regexp_replace(btrim(p_name), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || lower(btrim(p_state)) as slug
  ),
  gov as (
    select p.gov_name, p.kind, p.contact_name, p.contact_title, p.role_category, p.contact_phone,
           p.contact_email, p.status, p.website, p.checkup_id
    from commons.commons_prospects p, t
    where t.name <> '' and upper(coalesce(p.state, '')) = t.state
      and (p.gov_name ilike '%' || t.name || '%'
           or (t.county <> '' and p.kind = 'county' and p.gov_name ilike '%' || t.county || '%'))
    order by case p.kind when 'city' then 0 else 1 end, p.gov_name, p.role_category
    limit 40
  ),
  gov_sites as (
    select g.slug, g.name, coalesce(g.demo, false) as demo
    from commons.commons_govs g, t
    where t.name <> '' and upper(coalesce(g.state, '')) = t.state and g.name ilike '%' || t.name || '%'
    limit 5
  ),
  catalogs as (
    select d.name, d.slug, d.kind, d.status,
           case when jsonb_typeof(d.design_asset_ids) = 'array' then jsonb_array_length(d.design_asset_ids) else 0 end as designs,
           coalesce(array_length(d.catalog_skus, 1), 0) as pieces
    from public.drop_places d, t
    where t.name <> '' and d.kind in ('visitor-center', 'community', 'museum') and d.name ilike '%' || t.name || '%'
    order by d.name
    limit 10
  ),
  places as (
    select d.name, d.kind, d.slug, d.status
    from public.drop_places d, t
    where t.name <> '' and d.town ilike t.name and d.kind not in ('visitor-center', 'community', 'museum')
    order by d.kind, d.name
    limit 80
  ),
  ch as (
    select c.id, c.doc
    from public.cc_churches c, t
    where t.name <> '' and coalesce(c.doc ->> 'city', '') ilike t.name
      and public.crm_church_state_code(c.doc ->> 'state') = t.state
  ),
  church_counts as (
    select count(*) as total,
           count(*) filter (where doc ? 'site_checkup') as reviewed,
           count(*) filter (where btrim(coalesce(doc ->> 'website', '')) = '') as no_website
    from ch
  ),
  church_reviews as (
    select id, coalesce(nullif(doc ->> 'name', ''), doc ->> 'church_name', '') as name,
           coalesce(doc ->> 'pastor_name', '') as pastor, coalesce(doc ->> 'phone', '') as phone
    from ch
    where doc ? 'site_checkup' and coalesce(doc ->> 'do_not_contact', '') not in ('true', 'True')
    order by 2
    limit 40
  ),
  gift_claims as (
    select g.piece, g.church, g.since, coalesce(g.note, '') as note
    from public.church_gift_claims g, t
    where g.town_slug = t.slug and g.released_at is null
    order by g.since
  ),
  reports as (
    select distinct on (r.business) r.id, r.business, r.created_at
    from groundwork.gw_deep_dives r, t
    where t.name <> '' and r.town ilike t.name || '%'
    order by r.business, r.created_at desc
  ),
  presence as (
    select pt.slug, pt.status from public.presence_towns pt, t
    where pt.name ilike t.name and upper(coalesce(pt.state, '')) = t.state
    limit 1
  )
  select jsonb_build_object(
    'slug', (select slug from t),
    'gov', coalesce((select jsonb_agg(to_jsonb(gov)) from gov), '[]'::jsonb),
    'gov_sites', coalesce((select jsonb_agg(to_jsonb(gov_sites)) from gov_sites), '[]'::jsonb),
    'catalogs', coalesce((select jsonb_agg(to_jsonb(catalogs)) from catalogs), '[]'::jsonb),
    'places', coalesce((select jsonb_agg(to_jsonb(places)) from places), '[]'::jsonb),
    'church_counts', (select to_jsonb(church_counts) from church_counts),
    'church_reviews', coalesce((select jsonb_agg(to_jsonb(church_reviews)) from church_reviews), '[]'::jsonb),
    'gift_claims', coalesce((select jsonb_agg(to_jsonb(gift_claims)) from gift_claims), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(to_jsonb(reports)) from reports), '[]'::jsonb),
    'presence', (select to_jsonb(presence) from presence)
  );
$$;

revoke all on function public.town_sheet(text, text, text) from public, anon, authenticated;
grant execute on function public.town_sheet(text, text, text) to service_role;
