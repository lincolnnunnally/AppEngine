-- Growth loop: only judge a sign-up rate for apps that measure sign-ups (AppEngine #683, 2026-12-21).
-- Most apps never send `signup_completed`, so their 7-day sign-up rate reads 0% and the
-- signup_rate rule filed false "0.0% of visitors sign up" issues (furfriend#88,
-- TotalTonerManagement#20, LaserEngraving#318). `signups_ever` lets the rule skip them.
-- Additive: the new column is appended; every existing column is unchanged.
create or replace view public.lpl_app_health with (security_invoker = true) as
 WITH windows AS (
         SELECT lpl_events.app_slug,
            count(DISTINCT lpl_events.anon_id) FILTER (WHERE lpl_events.event_name = 'page_view'::text AND lpl_events.created_at >= (now() - '7 days'::interval)) AS visitors_7d,
            count(DISTINCT lpl_events.anon_id) FILTER (WHERE lpl_events.event_name = 'page_view'::text AND lpl_events.created_at >= (now() - '14 days'::interval) AND lpl_events.created_at < (now() - '7 days'::interval)) AS visitors_prev_7d,
            count(DISTINCT lpl_events.anon_id) FILTER (WHERE lpl_events.event_name = 'signup_completed'::text AND lpl_events.created_at >= (now() - '7 days'::interval)) AS signups_7d,
            count(DISTINCT lpl_events.anon_id) FILTER (WHERE lpl_events.event_name = 'signup_completed'::text AND lpl_events.created_at >= (now() - '14 days'::interval) AND lpl_events.created_at < (now() - '7 days'::interval)) AS signups_prev_7d,
            count(DISTINCT lpl_events.anon_id) FILTER (WHERE lpl_events.event_name = 'activated'::text AND lpl_events.created_at >= (now() - '7 days'::interval)) AS activated_7d,
            count(DISTINCT lpl_events.anon_id) FILTER (WHERE lpl_events.event_name = 'payment_completed'::text AND lpl_events.created_at >= (now() - '7 days'::interval)) AS paid_7d,
            max(lpl_events.created_at) AS last_event_at,
            count(*) FILTER (WHERE lpl_events.event_name = 'signup_completed'::text) AS signups_ever
           FROM lpl_events
          GROUP BY lpl_events.app_slug
        )
 SELECT r.app_slug,
    r.display_name,
    r.prod_url,
    r.repo,
    r.is_commercial,
    r.activation_event,
    r.instrumented_at,
    floor(EXTRACT(epoch FROM now() - r.instrumented_at) / 86400::numeric)::integer AS measured_days,
    COALESCE(w.visitors_7d, 0::bigint) AS visitors_7d,
    COALESCE(w.visitors_prev_7d, 0::bigint) AS visitors_prev_7d,
    COALESCE(w.signups_7d, 0::bigint) AS signups_7d,
    COALESCE(w.signups_prev_7d, 0::bigint) AS signups_prev_7d,
    COALESCE(w.activated_7d, 0::bigint) AS activated_7d,
    COALESCE(w.paid_7d, 0::bigint) AS paid_7d,
        CASE
            WHEN COALESCE(w.visitors_7d, 0::bigint) = 0 THEN NULL::numeric
            ELSE round(w.signups_7d::numeric / w.visitors_7d::numeric, 4)
        END AS signup_rate_7d,
        CASE
            WHEN COALESCE(w.signups_7d, 0::bigint) = 0 THEN NULL::numeric
            ELSE round(w.activated_7d::numeric / w.signups_7d::numeric, 4)
        END AS activation_rate_7d,
    w.last_event_at,
    COALESCE(w.signups_ever, 0::bigint) AS signups_ever
   FROM lpl_app_registry r
     LEFT JOIN windows w ON w.app_slug = r.app_slug
  WHERE r.is_active;
