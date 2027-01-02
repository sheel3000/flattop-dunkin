-- What drives sales (Find money, third tab): three questions, each worked out once a morning and kept in kept_answers (drivers_check, drivers_speed, drivers_night).
-- Nothing here changes a table of anybody else. Read-only but for kept_answers and, in the next file, a few questions. The page reads dunkin_drivers(part).
--
-- VISITS ARE ORACLE'S CHECKS HERE, never Crunchtime's daily count. From February 23, 2026 that daily count leaves out more checks than it did: it was 4 to 5% under
-- Oracle's in every month of 2025 and is 7 to 9% under since, and the gap jumps on free coffee and free donut days. Held against a year before, it makes visits
-- look about 3 points worse and the average check about 3 points better than Oracle's count and Crunchtime's own count by the hour, which agree with each other.

-- Whole months, each store against the same month a year before, a day, from Oracle's monthly totals. A store counts in a month with 25 days of sales in both years.
-- A month is left out when the sales in Oracle are more than 1% off Crunchtime's in either year (August and September 2025 are inflated in Oracle itself).
create or replace function public.drivers_months(p_months integer default 12)
returns table (code text, period text, net float8, net0 float8, ck float8, ck0 float8, off float8, off0 float8, cck float8, cck0 float8) language sql stable security definer set search_path to 'public' set jit to 'off' as $$
  with last as (select max(day) d from ct_sales_day where net >= 100),
  lim as (select case when d = (date_trunc('month', d) + interval '1 month' - interval '1 day')::date then to_char(d, 'YYYY-MM') else to_char(d - interval '1 month', 'YYYY-MM') end z from last),
  c as materialized (select s.location_code c, to_char(s.day, 'YYYY-MM') p, count(*) filter (where s.net >= 100) n, sum(s.net) net, sum(s.checks) ck from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.day >= date '2025-01-01' group by 1, 2),
  m as materialized (select o.location_code c, o.period p, o.net, o.checks ck, o.discounts off, c.n, c.net cnet, c.ck cck from orc_store_month_sales o join c on c.c = o.location_code and c.p = o.period where o.checks > 0),
  ok as (select m.p from m group by 1 having abs(sum(m.net) / nullif(sum(m.cnet), 0) - 1) < 0.01),
  ps as (select a.p, to_char((a.p || '-01')::date - interval '1 year', 'YYYY-MM') p0 from ok a, lim where a.p <= lim.z and exists (select 1 from ok b where b.p = to_char((a.p || '-01')::date - interval '1 year', 'YYYY-MM')) order by 1 desc limit p_months)
  select a.c, a.p, a.net / a.n, b.net / b.n, a.ck / a.n, b.ck / b.n, a.off / a.n, b.off / b.n, a.cck::float8 / a.n, b.cck::float8 / b.n
  from ps join m a on a.p = ps.p join m b on b.c = a.c and b.p = ps.p0 where a.n >= 25 and b.n >= 25
$$;

create or replace function public.drivers_way(p_name text) returns text language sql immutable set search_path to '' as $$
  select case when p_name like 'Delivery%' then 'Delivery apps' when p_name = 'Drive Thru' then 'Drive-thru' when p_name = 'Mobile DT' then 'App, drive-thru' when p_name like 'Mobile%' or p_name in ('Online Order', 'Curbside') then 'App, inside'
    when p_name like 'Kiosk%' then 'Kiosk' when p_name in ('Eat In', 'Carry Out', 'Walk-Up Window', 'Phone', 'Pickup') then 'At the counter' else 'Other' end $$;

-- 1. Prices and visits
create or replace function public.drivers_check_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $fn$
declare v_out jsonb; v_last text; v_last0 text; v_z date; v_a0 date; v_a1 date; v_price jsonb; v_count jsonb; v_ways jsonb; v_hours jsonb; v_gap jsonb;
begin
  -- the stores: every month together. out: why a store isn't in the test
  with m as materialized (select * from drivers_months()),
  s as (select m.code, count(*) n, avg(ln(m.ck / m.ck0)) v, avg(ln((m.net / m.ck) / (m.net0 / m.ck0))) a, sum(m.net) net, sum(m.net0) net0, sum(m.ck) ck, sum(m.ck0) ck0 from m group by 1 having count(*) >= 8),
  x as (select r.code, max(case when r.kind = 'broke' then 'fell away' else 'near a new store' end) w from insight_rows r where r.kind in ('broke', 'opened') and r.code <> '' group by 1),
  px as (select e->>'code' c, (e->>'index')::numeric i from insight_answers a, jsonb_array_elements(a.answer->'stores') e where a.what = 'prices')
  select jsonb_build_object('months', (select jsonb_agg(jsonb_build_array(q.period, q.n, q.net, q.net0, q.ck, q.ck0, q.off, q.off0, q.cck, q.cck0) order by q.period) from (select period, count(*) n, round(sum(net)) net, round(sum(net0)) net0, round(sum(ck)) ck, round(sum(ck0)) ck0, round(sum(off)) off, round(sum(off0)) off0, round(sum(cck)) cck, round(sum(cck0)) cck0 from m group by 1) q),
      'stores', (select jsonb_agg(jsonb_build_array(s.code, l.state, s.n, round((100 * (s.ck / s.ck0 - 1))::numeric, 2), round((100 * ((s.net / s.ck) / (s.net0 / s.ck0) - 1))::numeric, 2), round((100 * (s.net / s.net0 - 1))::numeric, 2), round((s.net / s.ck)::numeric, 2), px.i, x.w) order by s.code) from s join ct_locations l on l.code = s.code left join x on x.code = s.code left join px on px.c = s.code),
      'lead', (select jsonb_agg(jsonb_build_array(k, round(b::numeric, 2), n) order by k) from (select k, regr_slope(d.v, d.a) b, count(*) n from generate_series(-2, 2) k, lateral (
           -- each store's own average and each month's are taken out, then visits this month are held against the check k months earlier (a minus is later)
           select q.v - avg(q.v) over (partition by q.code) - avg(q.v) over (partition by q.period) + avg(q.v) over () v, q.a - avg(q.a) over (partition by q.code) - avg(q.a) over (partition by q.period) + avg(q.a) over () a
           from (select a1.code, a1.period, ln(a1.ck / a1.ck0) v, ln((b1.net / b1.ck) / (b1.net0 / b1.ck0)) a from m a1 join m b1 on b1.code = a1.code and b1.period = to_char((a1.period || '-01')::date - make_interval(months => k), 'YYYY-MM') where a1.code not in (select x.code from x)) q) d group by 1) z)),
    (select max(period) from m) into v_out, v_last;
  v_last0 := to_char((v_last || '-01')::date - interval '1 year', 'YYYY-MM');
  -- what the daily count leaves out, by week
  select jsonb_agg(jsonb_build_array(w, g) order by w) into v_gap from (select c.day - (extract(isodow from c.day)::int - 1) w, round(100 * (1 - sum(c.checks) / sum(o.checks)), 2) g, count(distinct c.day) n
    from ct_sales_day c join orc_store_day o on o.location_code = c.location_code and o.day = c.day where c.day >= date '2026-01-01' and c.net >= 100 and c.checks > 0 and o.checks > 0 and abs(o.net - c.net) <= greatest(5, 0.02 * c.net) group by 1) q where n = 7;
  -- the same month counted by the hour, where both years are on file: the same stores and dates
  select jsonb_build_object('n', count(distinct a.c), 'days', count(distinct a.day), 'now', sum(a.k), 'was', sum(b.k), 'sales', round(sum(a.s)), 'sales0', round(sum(b.s))) into v_hours
    from (select location_code c, day, sum(checks) k, sum(amount) s from ct_hours_day where day >= (v_last || '-01')::date and day < (v_last || '-01')::date + interval '1 month' group by 1, 2 having sum(amount) >= 100) a
    join (select location_code c, day, sum(checks) k, sum(amount) s from ct_hours_day where day >= (v_last0 || '-01')::date and day < (v_last0 || '-01')::date + interval '1 month' group by 1, 2 having sum(amount) >= 100) b on b.c = a.c and b.day = (a.day - interval '1 year')::date;
  -- by way of ordering, every store together
  select jsonb_agg(jsonb_build_array(w, n1, c1, n0, c0) order by n1 desc nulls last) into v_ways from (select drivers_way(g.name) w, round(sum(g.n1) filter (where g.period = v_last)) n1, round(sum(g.n2) filter (where g.period = v_last)) c1, round(sum(g.n1) filter (where g.period = v_last0)) n0, round(sum(g.n2) filter (where g.period = v_last0)) c0
    from orc_group_month g where g.kind = 'order_type' and g.period in (v_last, v_last0) group by 1) q;
  -- menu prices: the same items at the same stores, the first week of items on file against the last 14 days. Weighted by what each item brought in that first week
  select min(day), max(day) into v_a0, v_z from ct_items_day; v_a1 := v_a0 + 6;
  with a as materialized (select location_code c, item, sum(qty)::float8 q, sum(amount)::float8 a from ct_items_day where day between v_a0 and v_a1 and not part and qty > 0 and amount > 0 group by 1, 2 having sum(qty) >= 10),
  b as materialized (select i.location_code c, i.item, sum(i.qty)::float8 q, sum(i.amount)::float8 a from ct_items_day i where i.day between v_z - 13 and v_z and not i.part and i.qty > 0 and i.amount > 0 and i.location_code in (select a.c from a) group by 1, 2 having sum(i.qty) >= 10),
  r as (select a.c, a.item, a.a w, ln((b.a / b.q) / (a.a / a.q)) r from a join b using (c, item)), s as (select c, 100 * (exp(sum(w * r) / sum(w)) - 1) p, count(*) n from r where abs(r) < 0.25 group by 1),
  -- paid items on a visit, and paid for each, over the same two stretches: visits from Oracle by day
  t as (select i.w, sum(i.q) q, sum(i.a) a, sum(i.k) k from (select (case when x.day <= v_a1 then 0 else 1 end) w, x.location_code, x.day, sum(x.qty) filter (where not x.part and x.qty > 0 and x.amount > 0) q, sum(x.amount) a, max(o.checks) k
        from ct_items_day x join orc_store_day o on o.location_code = x.location_code and o.day = x.day and o.checks > 0 where (x.day between v_a0 and v_a1 or x.day between v_z - 13 and v_z) and x.location_code in (select s.c from s) and sched_holiday(x.day) is null group by 1, 2, 3) i group by 1)
  select jsonb_build_object('from', v_a0, 'to', v_z, 'stores', (select count(*) from s), 'items', (select count(distinct item) from r), 'mid', (select round((percentile_cont(0.5) within group (order by p))::numeric, 2) from s), 'lo', (select round(min(p)::numeric, 2) from s), 'hi', (select round(max(p)::numeric, 2) from s),
      'within', (select count(*) from s where abs(p) <= 0.5), 'visit', (select jsonb_agg(jsonb_build_array(w, round((q / k)::numeric, 3), round((a / q)::numeric, 3), round((a / k)::numeric, 3)) order by w) from t)) into v_price;
  -- how far apart two states' menus are: each item's middle price, Illinois against Indiana, on the last seven days
  with p as materialized (select l.state st, i.item, i.location_code c, sum(i.amount)::float8 a, sum(i.amount)::float8 / sum(i.qty) p from ct_items_day i join ct_locations l on l.code = i.location_code where i.day between v_z - 6 and v_z and not i.part and i.qty > 0 and i.amount > 0 and l.state in ('IL', 'IN') group by 1, 2, 3 having sum(i.qty) >= 8),
  q as (select st, item, sum(a) a, percentile_cont(0.5) within group (order by p) p from p group by 1, 2 having count(*) >= 15), z as (select x.a + y.a a, ln(x.p / y.p) r from q x join q y on y.item = x.item and x.st = 'IL' and y.st = 'IN' order by 1 desc limit 60)
  select v_price || jsonb_build_object('il', round((100 * (exp(sum(a * r) / sum(a)) - 1))::numeric, 1)) into v_price from z where abs(r) < 0.3;
  return v_out || jsonb_build_object('last', v_last, 'hours', v_hours, 'ways', v_ways, 'price', v_price, 'gap', v_gap);
end $fn$;

-- 2. Drive-thru speed: what the kitchen screen can and can't say, and what reviews say about waiting. Review text stays where it is: only its topics and stars are read
create or replace function public.drivers_speed_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $fn$
declare v_z date; v_out jsonb;
begin
  select max(day) into v_z from orc_store_day where speed_hours > 0; if v_z is null then return jsonb_build_object('stores', '[]'::jsonb); end if;
  with d as materialized (select o.location_code c, o.day, o.checks::float8 k, o.speed_hours::float8 * 3600 sp from orc_store_day o join ct_locations l on l.code = o.location_code where l.active and l.code <> '000000' and o.day between v_z - 125 and v_z and o.checks >= 20 and sched_holiday(o.day) is null),
  -- a day's usual visits: the middle one of the same weekday up to four weeks either side, then less what every store did that day
  u as materialized (select a.c, a.day, a.k, a.sp, percentile_cont(0.5) within group (order by b.k) e from d a join d b on b.c = a.c and b.day <> a.day and abs(b.day - a.day) <= 28 and (b.day - a.day) % 7 = 0 where a.day > v_z - 98 group by 1, 2, 3, 4 having count(*) >= 3),
  v0 as (select u.*, ln(u.k / u.e) v from u), md as (select day, percentile_cont(0.5) within group (order by v) m from v0 group by 1), v as materialized (select v0.c, v0.day, v0.sp, v0.v - md.m v from v0 join md using (day) where abs(v0.v - md.m) < 0.5),
  st as materialized (select c, count(*) n, percentile_cont(0.5) within group (order by sp) med, avg((sp < 300)::int) under from d where sp > 0 and day > v_z - 92 group by 1),
  -- the screen that day against the store's own middle day, less what every store's did
  s0 as (select v.*, ln(v.sp / st.med) s from v join st using (c) where v.sp > 0 and st.n >= 20), ms as (select day, percentile_cont(0.5) within group (order by s) m from s0 group by 1), s as materialized (select s0.c, s0.day, s0.v, greatest(-2, least(2, s0.s - ms.m)) s from s0 join ms using (day)),
  f as materialized (select s.*, a.v v1, b.v v7, ntile(3) over (partition by (s.v between -0.05 and 0.05) order by s.s) t from s left join v a on a.c = s.c and a.day = s.day + 1 left join v b on b.c = s.c and b.day = s.day + 7),
  m as materialized (select * from drivers_months()), y as (select code c, count(*) n, 100 * (sum(ck) / sum(ck0) - 1) dv from m group by 1 having count(*) >= 8), vis as (select c, avg(k) k from d where day > v_z - 92 group by 1),
  r as (select g.code c, count(*) n, avg(g.stars) stars, count(*) filter (where 'wait' = any (g.topics) and g.stars <= 2) w from gr_reviews g where g.gone_at is null and g.reviewed_at >= v_z - 364 and g.reviewed_at < v_z + 1 group by 1),
  nm as (select i.code c from insight_rows i where i.kind in ('broke', 'opened') and i.code <> '' group by 1)
  select jsonb_build_object('from', v_z - 91, 'to', v_z, 'days', (select count(distinct day) from d where sp > 0 and day > v_z - 92),
    'stores', (select jsonb_agg(jsonb_build_array(l.code, l.state, round(vis.k), coalesce(st.n, 0), round(st.med), round(st.under::numeric, 2), round(y.dv::numeric, 2), coalesce(r.n, 0), round(r.stars, 2), coalesce(r.w, 0), nm.c is not null) order by l.code) from ct_locations l join vis on vis.c = l.code left join st on st.c = l.code left join y on y.c = l.code left join r on r.c = l.code left join nm on nm.c = l.code),
    'busy', (select jsonb_agg(jsonb_build_array(b, n, round((100 * (exp(m) - 1))::numeric, 1)) order by b) from (select case when v < -0.05 then 0 when v <= 0.05 then 1 else 2 end b, count(*) n, percentile_cont(0.5) within group (order by s) m from s group by 1) q),
    -- on days with about the usual visits, the slowest third of screens against the quickest: visits the next day and a week on, against usual
    'after', (select jsonb_agg(jsonb_build_array(t, n, round((100 * a1)::numeric, 2), round((100 * a7)::numeric, 2), round((100 * e1)::numeric, 2)) order by t) from (select t, count(*) n, avg(v1) a1, avg(v7) a7, stddev_samp(v1) / sqrt(count(v1)) e1 from f where v between -0.05 and 0.05 group by 1) q)) into v_out;
  return v_out;
end $fn$;

-- 3. Overnight, and the other side: an hour more at either end. Ninety-two days to the latest with sales by hour, holidays left out, cut in two halves.
-- A store is open all night when it rings in each of the hours from 1 to 3 AM on most nights. When a store opens and closes is read from its sales, never from posted hours
create or replace function public.drivers_night_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $fn$
declare v_z date; v_q date; v_out jsonb; z jsonb := insight_assume(); keep float8 := (z->>'keep')::float8; fl float8 := (z->>'wage_floor')::float8;
begin
  select max(day) into v_z from ct_hours_day; select max(day) into v_q from orc_store_quarter;
  with h as materialized (select h.location_code c, h.day, h.hour h, h.checks::float8 k, h.amount::float8 s, case extract(isodow from h.day) when 6 then 'sat' when 7 then 'sun' else 'wk' end g, h.day > v_z - 46 late
      from ct_hours_day h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day between v_z - 91 and v_z and h.checks > 0 and sched_holiday(h.day) is null),
  dy as materialized (select c, g, day, late from h group by 1, 2, 3, 4 having sum(k) >= 20), nd as materialized (select c, g, count(*)::float8 n, count(*) filter (where late)::float8 nb from dy group by 1, 2 having count(*) >= 8),
  a as materialized (select h.c, h.g, h.h, count(*) / max(nd.n) share, sum(h.s) / max(nd.n) s, sum(h.k) / max(nd.n) k, sum(h.s) filter (where not h.late) / nullif(max(nd.n - nd.nb), 0) sa, sum(h.s) filter (where h.late) / nullif(max(nd.nb), 0) sb from h join dy using (c, g, day) join nd using (c, g) group by 1, 2, 3),
  ng as materialized (select c from a where h between 1 and 3 and g = 'wk' and share >= 0.5 group by 1 having count(*) = 3),
  lab as (select location_code c, sum(cost)::float8 / nullif(sum(coalesce(reg_hours, 0) + coalesce(ot_hours, 0)), 0) rate from ct_labor_used where day between v_z - 91 and v_z group by 1),
  buy as (select f.location_code c, sum(f.purchases)::float8 p from ct_food_day f where f.day between v_z - 91 and v_z group by 1), sl as (select location_code c, sum(net)::float8 s from ct_sales_day where day between v_z - 91 and v_z group by 1),
  -- visits from 5 to 7 AM on weekdays, next to the eight stores of the same state nearest in visits from 9 AM to 3 PM that close at night
  wk as materialized (select a.c, l.state st, sum(k) filter (where h in (5, 6)) e, sum(k) filter (where h between 9 and 14) m from a join ct_locations l on l.code = a.c where g = 'wk' group by 1, 2),
  pe as (select w.c, w.e, w.m, percentile_cont(0.5) within group (order by q.e) e0, percentile_cont(0.5) within group (order by q.m) m0, max(q.e) hi, count(*) filter (where q.e >= w.e) above, count(*) n from wk w join ng on ng.c = w.c, lateral (select x.e, x.m from wk x where x.st = w.st and x.c <> w.c and x.c not in (select ng.c from ng) and x.e > 0 order by abs(ln(x.m / w.m)) limit 8) q group by 1, 2, 3),
  one as (select location_code c, sum(labor_cost) filter (where minute < 240)::float8 / 4 cost from orc_store_quarter where day = v_q group by 1),
  hs as (select a.c, jsonb_agg(jsonb_build_array(a.h, a.g, round(a.s::numeric, 2), round(a.k::numeric, 2)) order by a.h, a.g) j from a join ng on ng.c = a.c where a.h <= 7 or a.h >= 22 group by 1),
  half as (select d.c, sum(d.s) filter (where not d.late) / count(*) filter (where not d.late) sa, sum(d.s) filter (where d.late) / count(*) filter (where d.late) sb from (select dy.c, dy.day, dy.late, coalesce(sum(h.s) filter (where h.h < 4), 0) s from dy join ng on ng.c = dy.c left join h on h.c = dy.c and h.day = dy.day group by 1, 2, 3) d group by 1),
  -- the ends of the day. f: the first hour that rings on 8 days in 10, l: the last
  e as materialized (select a.c, l.state st, a.g, min(a.h) filter (where a.share >= 0.8 and a.h between 3 and 12) f, max(a.h) filter (where a.share >= 0.8 and a.h between 12 and 22) l from a join ct_locations l on l.code = a.c where a.c not in (select ng.c from ng) group by 1, 2, 3),
  w as materialized (select e.c, e.st, e.g, 'open' w, e.f h, e.f - 1 nx from e where e.f is not null union all select e.c, e.st, e.g, 'close', e.l, e.l + 1 from e where e.l is not null),
  x as materialized (select w.*, t.s, t.sa, t.sb, coalesce(o.share, 0) already from w join a t on t.c = w.c and t.g = w.g and t.h = w.h left join a o on o.c = w.c and o.g = w.g and o.h = w.nx),
  rt as materialized (select x.c, x.g, x.w, x.h, x.nx, x.s, x.sa, x.sb, percentile_cont(0.25) within group (order by q2.s / q1.s) r25, percentile_cont(0.5) within group (order by q2.s / q1.s) r50, count(*) n
      from x join w o on o.w = x.w and o.g = x.g and o.st = x.st and o.c <> x.c and (case when x.w = 'open' then o.h < x.h else o.h > x.h end) join a q1 on q1.c = o.c and q1.g = x.g and q1.h = x.h and q1.s > 0 join a q2 on q2.c = o.c and q2.g = x.g and q2.h = x.nx where x.already <= 0.3 group by 1, 2, 3, 4, 5, 6, 7, 8 having count(*) >= 5),
  ed as (select rt.*, 2 * greatest(fl, lab.rate) cost, case rt.g when 'wk' then 255 else 51 end yr from rt join lab using (c))
  select jsonb_build_object('from', v_z - 91, 'to', v_z, 'half', v_z - 45, 'keep', keep, 'floor', fl, 'night', v_q,
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', ng.c, 'rate', round(lab.rate::numeric, 2), 'buy', round((buy.p / sl.s)::numeric, 3), 'nights', (select jsonb_object_agg(nd.g, nd.n) from nd where nd.c = ng.c), 'hours', hs.j, 'a', round(half.sa::numeric, 2), 'b', round(half.sb::numeric, 2), 'crew', round(one.cost::numeric, 2),
        'early', round(pe.e::numeric, 1), 'peers', round(pe.e0::numeric, 1), 'mid', round(pe.m::numeric, 1), 'peers_mid', round(pe.m0::numeric, 1), 'above', pe.above, 'n', pe.n) order by ng.c), '[]'::jsonb)
      from ng join lab using (c) join hs using (c) left join buy using (c) left join sl using (c) left join half using (c) left join one using (c) left join pe using (c)),
    'looked', (select jsonb_object_agg(k, n) from (select w || ' ' || g k, count(*) n from rt group by 1) q),
    'edges', (select coalesce(jsonb_agg(jsonb_build_array(ed.c, ed.g, ed.w, ed.h, round(ed.s::numeric, 2), round((ed.s * r25)::numeric, 2), round((ed.s * r50)::numeric, 2), round(ed.cost::numeric, 2), ed.n, ed.yr, round(((keep * ed.s * r25 - ed.cost) * ed.yr)::numeric)) order by (keep * ed.s * r25 - ed.cost) * ed.yr desc), '[]'::jsonb) from ed where keep * ed.sa * r25 > ed.cost and keep * ed.sb * r25 > ed.cost)) into v_out;
  return v_out;
end $fn$;

create or replace function public.keep_drivers() returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare t timestamptz; a jsonb; r jsonb := '{}'; p text; ms int;
begin
  foreach p in array array['check', 'speed', 'night'] loop
    t := clock_timestamp();
    begin
      case p when 'check' then a := drivers_check_make(); when 'speed' then a := drivers_speed_make(); else a := drivers_night_make(); end case;
      ms := 1000 * extract(epoch from clock_timestamp() - t);
      insert into kept_answers (k, answer, took_ms, made_at) values ('drivers_' || p, a, ms, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
      r := r || jsonb_build_object(p, ms);
    exception when others then r := r || jsonb_build_object(p, 'kept the last answer: ' || sqlerrm); end;
  end loop;
  return r;
end $fn$;

-- What the page reads: one part, kept this morning. Members only
create or replace function public.dunkin_drivers(p_what text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return coalesce((select k.answer || jsonb_build_object('allowed', true, 'made_at', k.made_at) from kept_answers k where k.k = 'drivers_' || p_what and p_what in ('check', 'speed', 'night')), jsonb_build_object('allowed', true, 'none', true));
end $fn$;
revoke all on function public.drivers_months(integer), public.drivers_way(text), public.drivers_check_make(), public.drivers_speed_make(), public.drivers_night_make(), public.keep_drivers(), public.dunkin_drivers(text) from public, anon, authenticated;
grant execute on function public.keep_drivers() to service_role;
grant execute on function public.dunkin_drivers(text) to authenticated, service_role;
