-- Visits and sales by weekday and hour against the same weekdays a year before (364 days back): same stores, same days, both sides.
-- Members only, read-only, no tables. Sums only, so the page can add up hours, days and states itself.
-- The stretch: the latest day whose year-ago day is on file, and back at most p_days (62). Only days on file on both sides count, so the
-- answer grows by itself as older hours are loaded. A store-day counts with 50 or more checks on both sides; a day is left out when
-- either side is a holiday (sched_holiday).
-- block: the state, weekdays or weekend, and part of the day with the largest loss of sales a year, and its stores. Parts: before 7, 7 to 9,
-- 9 to 2, 2 to 5, after 5. usd_year = the change a store a day, times its stores, times the weekdays (or weekend days) in a year that are not holidays.
create or replace function public.dunkin_hours_year(p_to date default null, p_days int default 62) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off set work_mem = '32MB' as $fn$
declare v_to date; v_from date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(a.day) into v_to from (select distinct day from ct_hours_day where day <= coalesce(p_to, 'infinity'::date)) a where exists (select 1 from ct_hours_day b where b.day = a.day - 364);
  if v_to is null then return jsonb_build_object('allowed', true, 'to', null, 'rows', '[]'::jsonb); end if;
  v_from := v_to - least(greatest(coalesce(p_days, 62), 7), 92) + 1;
  with dd as materialized (select x::date d from generate_series(v_from::timestamp, v_to::timestamp, interval '1 day') x where sched_holiday(x::date) is null and sched_holiday(x::date - 364) is null),
  hr as materialized (select h.location_code c, dd.d, h.day = dd.d cur, h.hour, h.checks v, h.amount::float8 s from dd join ct_hours_day h on h.day in (dd.d, dd.d - 364)),
  k as materialized (select x.c, x.d as day, l.state st, extract(isodow from x.d)::int dw from (select c, d from hr group by 1, 2 having sum(v) filter (where cur) >= 50 and sum(v) filter (where not cur) >= 50) x
        join ct_locations l on l.code = x.c where l.active and l.code <> '000000'),
  j as materialized (select k.c, k.st, k.dw, hr.hour, coalesce(sum(hr.v) filter (where hr.cur), 0) v1, coalesce(sum(hr.s) filter (where hr.cur), 0)::numeric s1, coalesce(sum(hr.v) filter (where not hr.cur), 0) v0, coalesce(sum(hr.s) filter (where not hr.cur), 0)::numeric s0
        from k join hr on hr.c = k.c and hr.d = k.day group by 1, 2, 3, 4),
  n as (select st, dw, count(*) n, count(distinct day) days from k group by 1, 2),
  ns as (select c, st, dw >= 6 we, count(*) n from k group by 1, 2, 3),
  p(part, lo, hi) as (values (1, 0, 7), (2, 7, 9), (3, 9, 14), (4, 14, 17), (5, 17, 24)),
  js as (select j.c, j.st, j.dw >= 6 we, p.part, p.lo, p.hi, sum(v1) v1, sum(s1) s1, sum(v0) v0, sum(s0) s0 from j join p on j.hour >= p.lo and j.hour < p.hi group by 1, 2, 3, 4, 5, 6),
  yr as (select extract(isodow from g) >= 6 we, count(*) n from generate_series((v_to - 363)::timestamp, v_to::timestamp, interval '1 day') g where sched_holiday(g::date) is null group by 1),
  bl as (select js.st, js.we, js.part, js.lo, js.hi, sum(v1) v1, sum(s1) s1, sum(v0) v0, sum(s0) s0, q.n store_days, q.stores, yr.n year_days, (sum(s1) - sum(s0)) / q.n * q.stores * yr.n usd
         from js join (select st, we, sum(n) n, count(*) stores from ns group by 1, 2) q using (st, we) join yr using (we) group by js.st, js.we, js.part, js.lo, js.hi, q.n, q.stores, yr.n),
  w as (select * from bl order by usd limit 1)
  select jsonb_build_object('allowed', true, 'from', (select min(day) from k), 'to', (select max(day) from k), 'was_from', (select min(day) - 364 from k), 'was_to', (select max(day) - 364 from k),
    'days', (select count(distinct day) from k), 'weeks', (select count(distinct day - extract(isodow from day)::int) from k), 'stores', (select count(distinct c) from k), 'store_days', (select count(*) from k),
    'by_day', (select jsonb_agg(jsonb_build_array(st, dw, n, days) order by st, dw) from n),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(st, dw, hour, v1, round(s1), v0, round(s0)) order by st, dw, hour), '[]'::jsonb) from (select st, dw, hour, sum(v1) v1, sum(s1) s1, sum(v0) v0, sum(s0) s0 from j group by 1, 2, 3) q),
    'block', (select jsonb_build_object('state', w.st, 'weekend', w.we, 'lo', w.lo, 'hi', w.hi, 'visits', w.v1, 'visits0', w.v0, 'sales', round(w.s1), 'sales0', round(w.s0), 'store_days', w.store_days, 'stores', w.stores, 'year_days', w.year_days, 'usd_year', round(w.usd),
        'by_store', (select jsonb_agg(jsonb_build_object('code', js.c, 'visits', js.v1, 'visits0', js.v0, 'sales', round(js.s1), 'sales0', round(js.s0), 'days', ns.n, 'usd_year', round((js.s1 - js.s0) / ns.n * w.year_days)) order by (js.s1 - js.s0) / ns.n)
                     from js join ns on ns.c = js.c and ns.we = js.we where js.st = w.st and js.we = w.we and js.part = w.part)) from w),
    'parts', (select jsonb_agg(jsonb_build_object('state', st, 'weekend', we, 'lo', lo, 'hi', hi, 'visits', v1, 'visits0', v0, 'sales', round(s1), 'sales0', round(s0), 'store_days', store_days, 'stores', stores, 'usd_year', round(usd)) order by st, we, lo) from bl))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.dunkin_hours_year(date, int) from public, anon;
grant execute on function public.dunkin_hours_year(date, int) to authenticated, service_role;
