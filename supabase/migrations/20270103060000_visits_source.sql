-- Visits that can be held against a year ago: one place, sales_day, read wherever a page or a finding needs checks.
--
-- WHY. From the business day of February 22, 2026, at every store at once, Crunchtime's daily count (ct_sales_day.checks) leaves out checks it used to hold. Until then a quarter of the
-- stores matched Oracle's count to the check on any day and all stores together ran 4 to 6% under it, free-item days included; since then no store matches and the gap is 6 to 8% on a plain
-- day and 10 to 21% on a free coffee or free donut day. Sales never changed. So a count from before that day against one from after it says visits fell about 3 points too much and the
-- average check rose about 3 points too much. Crunchtime's count by the hour (ct_hours_day) has no such break: it ran 5.7% under Oracle in December of both years.
--
-- WHAT. sales_day has every column of ct_sales_day under the same name. checks is the count on Oracle's footing:
--   'counted'     Oracle's own count for that store and day, where its sales agree with Crunchtime's within 2% (or $5). Every day of 2026, August and September 2025.
--   'worked out'  Crunchtime's count times what Oracle counted for each of Crunchtime's at that store that month (visits_factor). The other days of 2025, August 31 to September 3, 2025
--                 (wrong in Oracle itself) and a day Oracle hasn't been read for yet.
-- Checked on the 10,733 store-days of August, September 2025 and January 1 to February 21, 2026 where both are on file: a worked-out store-day is 1.2% off on average (19 in 20 within 4%),
-- a store's week 0.5% off, all stores together on one day 0.4% off (1.5% at most). A month adds up to Oracle's by itself.
-- checks_ct keeps Crunchtime's own number. Never hold checks_ct, or ct_sales_day.checks, against another year.
create table if not exists public.visits_factor (
  location_code text not null, period text not null, k numeric not null check (k > 0), days integer not null default 0, how text not null check (how in ('days', 'month', 'near', 'all')), made_at timestamptz not null default now(),
  primary key (location_code, period));
alter table public.visits_factor enable row level security;
revoke all on public.visits_factor from public, anon, authenticated;
comment on table public.visits_factor is 'What Oracle counted for each check Crunchtime''s daily count holds, by store and month. how: days = ten or more days on file in both, month = the two monthly totals, near = the nearest month of that store on the same side of February 22, 2026, all = the middle store';

create or replace function public.visits_factor_make() returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $fn$
declare v_out jsonb; v_break constant text := '2026-02';
begin
  with c as materialized (select s.location_code c, to_char(s.day, 'YYYY-MM') p, sum(s.checks)::numeric ck, sum(s.net) net, count(*) filter (where o.checks is not null)::int n, sum(o.checks) ok, sum(s.checks) filter (where o.checks is not null)::numeric ock
      from ct_sales_day s left join orc_store_day o on o.location_code = s.location_code and o.day = s.day and o.checks > 0 and abs(o.net - s.net) <= greatest(5, 0.02 * s.net)
      where s.net >= 100 and s.checks > 0 group by 1, 2),
  own as materialized (select c.c, c.p, case when c.n >= 10 then 'days' when m.checks > 0 and abs(m.net / c.net - 1) <= 0.005 then 'month' end how, case when c.n >= 10 then c.ok / c.ock when m.checks > 0 and abs(m.net / c.net - 1) <= 0.005 then m.checks / c.ck end k, c.n
      from c left join orc_store_month_sales m on m.location_code = c.c and m.period = c.p),
  -- this month too, so the first days of a month have something to stand on
  want as (select distinct c.c, p.p from (select distinct location_code c from ct_sales_day) c cross join (select distinct p from own union select to_char(now() at time zone 'America/Chicago', 'YYYY-MM')) p),
  mid as (select p >= v_break late, percentile_cont(0.5) within group (order by k)::numeric k from own where k is not null group by 1),
  f as (select w.c, w.p, coalesce(o.k, near.k, mid.k) k, coalesce(o.n, 0) n, case when o.k is not null then o.how when near.k is not null then 'near' else 'all' end how
      from want w left join own o on o.c = w.c and o.p = w.p and o.k between 0.9 and 2 left join mid on mid.late = (w.p >= v_break)
      left join lateral (select x.k from own x where o.k is null and x.c = w.c and x.k between 0.9 and 2 and (x.p >= v_break) = (w.p >= v_break) order by abs((x.p || '-01')::date - (w.p || '-01')::date) limit 1) near on true),
  put as (insert into visits_factor (location_code, period, k, days, how, made_at) select f.c, f.p, round(f.k, 6), f.n, f.how, now() from f where f.k is not null
      on conflict (location_code, period) do update set k = excluded.k, days = excluded.days, how = excluded.how, made_at = excluded.made_at where (visits_factor.k, visits_factor.days, visits_factor.how) is distinct from (excluded.k, excluded.days, excluded.how) returning how)
  select jsonb_build_object('changed', (select count(*) from put), 'have', (select jsonb_object_agg(how, n) from (select how, count(*) n from f group by 1) q)) into v_out;
  return v_out;
end $fn$;
revoke all on function public.visits_factor_make() from public, anon, authenticated;
grant execute on function public.visits_factor_make() to service_role;

create or replace view public.sales_day with (security_invoker = true) as
  select s.location_code, s.day, s.net, s.gross, s.tax, s.voids, s.void_count, s.comps, s.paid_outs, s.deposits, s.over_short, s.registers, s.loaded_at,
    case when o.checks is not null then round(o.checks)::integer when s.checks > 0 then round(s.checks * f.k)::integer else s.checks end as checks,
    case when o.checks is not null then 'counted' when s.checks > 0 and f.k is not null then 'worked out' end as checks_how, s.checks as checks_ct
  from public.ct_sales_day s
  left join public.orc_store_day o on o.location_code = s.location_code and o.day = s.day and o.checks > 0 and abs(o.net - s.net) <= greatest(5, 0.02 * s.net)
  left join public.visits_factor f on f.location_code = s.location_code and f.period = to_char(s.day::timestamp, 'YYYY-MM');
revoke all on public.sales_day from public, anon, authenticated;
comment on view public.sales_day is 'ct_sales_day with checks on Oracle''s footing, so two years can be held against each other. See 20270103060000_visits_source.sql';
