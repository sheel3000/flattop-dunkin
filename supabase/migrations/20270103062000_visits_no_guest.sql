-- What a visit is, settled. Oracle's count holds an order type that isn't one, and without it the two systems agree.
--
-- Oracle's "Mobile Guest" checks ring about 12 cents each on average (61,905 checks and $8,234 in December 2026), 13 stores have none and others up to 22% of their checks. They are not
-- steady: at store 346590 they went from 2.6% to 12% of its checks in a year. Oracle's whole count said that store's visits fell 4% while its sales fell 9% and its average check 5%; without
-- them visits fell 13% and the average check rose 5%, as it did everywhere else. So a store can't be held against a year ago with them in.
--   * Crunchtime's daily count never had them. Up to February 21, 2026 it IS Oracle's count without them: 0.06% to 0.09% apart in every month of 2025, 0.16% at the middle store.
--   * Since February 22, 2026 it leaves out more, 2% to 4% of visits, most on free coffee and free donut days: by every sign the checks that come to $0.
--   * Crunchtime's count by the hour agrees too: 0.05% apart in November 2026.
--
-- So sales_day.checks, the visits every page reads, is Oracle's count without Mobile Guest:
--   up to Feb 21, 2026   Crunchtime's daily count as it stands                                                                   checks_how 'Crunchtime'
--   since                Oracle's count for the day less k for each check Crunchtime counted that day                            checks_how 'Oracle'
--                        k = the store's Mobile Guest checks over Crunchtime's, by month (visits_factor). how:
--                          'order types'  from Oracle's order types for that store and month
--                          'worked out'   not read by store yet: Oracle's month less Crunchtime's raised by what it leaves out that month at all stores together.
--                                         Tried on November and December 2026, where both are on file: a store's month of visits is 0.4% off, 19 in 20 within 1.1%
--                          'near'         a month that isn't over yet: the store's nearest month
--   Oracle not read yet  Crunchtime's count times visits_scale.now_k                                                              checks_how 'worked out'
-- Against Crunchtime's own count by the hour, October to December 2026: a store-day is 1.5% apart on average.
-- This takes the place of the rule in 20270103060000_visits_source.sql, which had Mobile Guest in. visits_factor keeps its name and now holds k.
alter table public.visits_factor drop constraint if exists visits_factor_k_check, drop constraint if exists visits_factor_how_check;
comment on table public.visits_factor is 'Mobile Guest checks (not visits) for each check in Crunchtime''s daily count, by store and month since February 2026. See 20270103062000_visits_no_guest.sql';

create or replace function public.visits_factor_make() returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $fn$
declare v_out jsonb; v_now text := to_char(now() at time zone 'America/Chicago', 'YYYY-MM');
begin
  with c as materialized (select s.location_code c, to_char(s.day, 'YYYY-MM') p, sum(s.checks)::numeric ck, sum(s.net) net from ct_sales_day s where s.day >= date '2026-02-01' and s.net >= 100 and s.checks > 0 group by 1, 2),
  ct as (select p, sum(ck) ck, sum(net) net from c group by 1),
  g as (select period p, sum(n1) net, sum(n2) o, coalesce(sum(n2) filter (where name = 'Mobile Guest'), 0) mg from orc_group_month where kind = 'order_type' and period >= '2026-02' and period < v_now group by 1),
  f as materialized (select g.p, ct.ck / (g.o - g.mg) r from g join ct using (p) where abs(g.net / ct.net - 1) < 0.01),   -- of a hundred visits, how many Crunchtime counted that month
  ot as materialized (select location_code c, period p, sum(n2) o, coalesce(sum(n2) filter (where name = 'Mobile Guest'), 0) mg from orc_store_month where kind = 'order_type' and period >= '2026-02' and period < v_now group by 1, 2),
  own as materialized (select c.c, c.p, case when abs(ot.o / m.checks - 1) < 0.01 then 'order types' when f.r is not null and abs(m.net / c.net - 1) <= 0.005 then 'worked out' end how,
        case when abs(ot.o / m.checks - 1) < 0.01 then ot.mg / c.ck when f.r is not null and abs(m.net / c.net - 1) <= 0.005 then greatest(0, (m.checks - c.ck / f.r) / c.ck) end k
      from c join orc_store_month_sales m on m.location_code = c.c and m.period = c.p and m.checks > 0 left join ot on ot.c = c.c and ot.p = c.p left join f on f.p = c.p where c.p < v_now),
  want as (select distinct c.c, p.p from (select distinct location_code c from ct_sales_day) c cross join (select distinct p from c union select v_now union select to_char(now() at time zone 'America/Chicago' + interval '1 month', 'YYYY-MM')) p),
  q as (select w.c, w.p, coalesce(o.k, near.k, 0) k, case when o.k is not null then o.how else 'near' end how from want w left join own o on o.c = w.c and o.p = w.p and o.k is not null
      left join lateral (select x.k from own x where o.k is null and x.c = w.c and x.k is not null order by abs((x.p || '-01')::date - (w.p || '-01')::date) limit 1) near on true),
  put as (insert into visits_factor (location_code, period, k, days, how, made_at) select q.c, q.p, round(q.k, 6), 0, q.how, now() from q
      on conflict (location_code, period) do update set k = excluded.k, days = 0, how = excluded.how, made_at = excluded.made_at where (visits_factor.k, visits_factor.how) is distinct from (excluded.k, excluded.how) returning how)
  select jsonb_build_object('changed', (select count(*) from put), 'have', (select jsonb_object_agg(how, n) from (select how, count(*) n from q group by 1) z), 'counted', (select jsonb_object_agg(p, round(100 * r, 2)) from f)) into v_out;
  return v_out;
end $fn$;

create or replace view public.sales_day with (security_invoker = true) as
  select s.location_code, s.day, s.net, s.gross, s.tax, s.voids, s.void_count, s.comps, s.paid_outs, s.deposits, s.over_short, s.registers, s.loaded_at,
    case when s.day < date '2026-02-22' then s.checks when o.checks is not null then round(o.checks - coalesce(f.k, 0) * coalesce(s.checks, 0))::integer when s.checks > 0 then round(s.checks * coalesce(c.now_k, 1))::integer else s.checks end as checks,
    case when s.day < date '2026-02-22' then 'Crunchtime' when o.checks is not null then 'Oracle' when s.checks > 0 then 'worked out' end as checks_how, s.checks as checks_ct,
    case when s.day >= date '2026-02-22' then s.checks::float8 else s.checks / coalesce(c.after_k, 1)::float8 end as checks_ct_now
  from public.ct_sales_day s
  left join public.orc_store_day o on s.day >= date '2026-02-22' and o.location_code = s.location_code and o.day = s.day and o.checks > 0 and abs(o.net - s.net) <= greatest(5, 0.02 * s.net)
  left join public.visits_factor f on s.day >= date '2026-02-22' and f.location_code = s.location_code and f.period = to_char(s.day::timestamp, 'YYYY-MM')
  left join public.visits_scale c on c.location_code = s.location_code;
comment on view public.sales_day is 'ct_sales_day with checks as visits: Oracle''s count without its Mobile Guest checks, the same footing in every year. See 20270103062000_visits_no_guest.sql';

-- now_k: visits for each check in Crunchtime's daily count, middle day of the last 56. after_k: the same just after the change (Feb 22 to Apr 30, 2026). before_k is 1: that count was the visits
create or replace function public.visits_scale_make() returns integer language sql security definer set search_path to 'public' set jit to 'off' as $fn$
  with r as materialized (select s.location_code c, s.day, s.checks::numeric / s.checks_ct k from sales_day s where s.checks_how = 'Oracle' and s.net >= 100 and s.checks_ct > 0), z as (select max(day) d from r),
  q as (select r.c, percentile_cont(0.5) within group (order by k) filter (where day > z.d - 56)::numeric n, count(*) filter (where day > z.d - 56)::int days, percentile_cont(0.5) within group (order by k) filter (where day <= date '2026-04-30')::numeric a from r cross join z group by 1),
  put as (insert into visits_scale (location_code, now_k, before_k, after_k, days, made_at) select c, round(n, 6), 1, round(a, 6), days, now() from q where n is not null
      on conflict (location_code) do update set now_k = excluded.now_k, before_k = 1, after_k = excluded.after_k, days = excluded.days, made_at = excluded.made_at returning 1)
  select count(*)::int from put $fn$;
comment on table public.visits_scale is 'Visits for each check in Crunchtime''s daily count, by store: lately (now_k), and just after that count changed on February 22, 2026 (after_k)';

-- Every morning after Oracle's first looks and again at the end of them. Quick (under a second), and the pages don't wait for it: a month not over yet takes the store's nearest one
create or replace function public.visits_morning() returns jsonb language sql security definer set search_path to 'public' as $fn$ select visits_factor_make() || jsonb_build_object('stores', visits_scale_make()) $fn$;
revoke all on function public.visits_morning() from public, anon, authenticated;
grant execute on function public.visits_morning() to service_role;
select cron.schedule('visits', '38 12-14 * * *', 'select public.visits_morning();');
