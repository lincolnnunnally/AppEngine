-- Growth loop dispatch state (AppEngine #683, 2026-12-20). Additive only.
-- attempts / last_error / last_attempted_at: a finding that fails to file says
-- why and how often, instead of sitting silently on 'open'.
-- resolution: why a row left the backlog without an issue ('superseded' by a
-- later week of the same problem, or 'cleared' when the rules stop detecting it).
-- Rows are never deleted: they are the history of what the loop saw.
alter table public.lpl_growth_findings
  add column if not exists attempts integer not null default 0,
  add column if not exists last_error text,
  add column if not exists last_attempted_at timestamptz,
  add column if not exists resolution text;

comment on column public.lpl_growth_findings.status is
  'open (queued to file) | filed (github_issue_url set) | superseded | cleared';
