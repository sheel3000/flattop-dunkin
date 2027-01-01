-- History load, step one. Additive only: one new column and one new table. Nothing is changed or removed.
--
-- 1. ct_sales_day.checks: the number of checks for the store and day. Crunchtime's daily sales answer carries it
--    (its "ending count"); it matches the check count worked out from the check-by-check feed.
-- 2. ct_history_log: one row for each store and day the history load has asked Crunchtime for, and what came back
--    (200 = loaded, 404 = Crunchtime has nothing for that store and day). It lets the load stop and continue
--    without asking twice. Row security on, no policies: only the pull functions read and write it.

alter table public.ct_sales_day add column if not exists checks integer;

create table if not exists public.ct_history_log (
  what text not null,
  day date not null,
  location_code text not null,
  status smallint not null,
  asked_at timestamptz not null default now(),
  primary key (what, day, location_code)
);
alter table public.ct_history_log enable row level security;

comment on table public.ct_history_log is 'History load: each store and day asked of Crunchtime, by feed (sales, labor, detail, items), with the answer (200 loaded, 404 nothing there).';
comment on column public.ct_sales_day.checks is 'Number of checks that day (Crunchtime daily sales, ending count).';
