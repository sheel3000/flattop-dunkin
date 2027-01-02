-- SELLING MORE, part 2: what is worked out. Four pieces, each on its own so each can be checked by hand. New functions only.

-- The 12 stores nearest in visits, drive-thru stores only against drive-thru stores: the same stores, in the same days, as alike() in app/src/dunkin/addons.ts
-- The add-ons at the window and counter against them, step for step as addons_make() and addons.ts: what a store would do if it did what all stores do in each hour and way of ordering,
-- weekdays and weekends apart; the store's own rate less that is its gap; what is left against the middle gap of the 12 is the gap shown.
--   food, donut   of 100 checks with a drink     cup   of 100 drinks by cup, large or larger     items   pieces a check
--   hour_*        the three hours in a row with the most missed, as askOf() picks them (hours with 40 or more in the days counted)
--   app           guests who order in the app, whom nobody asks, are 2 points or more behind there too        near   the 3 to 5 own stores within 8 miles are at least half as far behind
create or replace function public.sellmore_ladder(v_days date[]) returns table (code text, dt boolean, visits double precision, days integer, k text, n double precision, rate double precision, like_rate double precision, gap double precision, alike integer, hour_from integer, hour_rate double precision, hour_like double precision, app boolean, near boolean)
 language sql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '32MB' as $fn$
  with x0 as materialized (select location_code c, way, hour h, extract(isodow from day) >= 6 we, sum(checks)::float8 ck, sum(drink)::float8 dr, sum(drink_food)::float8 df, sum(drink_donut)::float8 dd, sum(items)::float8 it, sum(cup_s + cup_m + cup_l + cup_xl)::float8 cu, sum(cup_l + cup_xl)::float8 bg from ct_addons_hour where day between v_days[1] and v_days[cardinality(v_days)] and day = any (v_days) group by 1, 2, 3, 4),
  x as materialized (select c, addon_lane(way) w, h, we, sum(ck) ck, sum(dr) dr, sum(df) df, sum(dd) dd, sum(it) it, sum(cu) cu, sum(bg) bg from x0 group by 1, 2, 3, 4),
  sd as (select location_code c, count(distinct day)::int n from ct_addons_hour where day between v_days[1] and v_days[cardinality(v_days)] and day = any (v_days) group by 1),
  vo as (select location_code c, avg(checks)::float8 v from ct_sales_day where day between v_days[1] and v_days[cardinality(v_days)] and day = any (v_days) and checks > 0 group by 1),
  st as materialized (select x.c, max(sd.n) nd, round(max(vo.v)) v, coalesce(sum(ck) filter (where w = 'dt'), 0) >= 0.1 * sum(ck) filter (where w in ('dt', 'in')) dt from x join sd using (c) join vo using (c) group by 1 having max(sd.n) * 2 >= cardinality(v_days) and sum(dr) filter (where w in ('dt', 'in')) >= 300),
  y as materialized (select x.c, x.w, x.h, x.we, st.dt, q.k, q.n, q.x from x join st using (c) cross join lateral (values ('food', dr, df), ('donut', dr, dd), ('cup', cu, bg), ('items', ck, it)) q(k, n, x) where x.w in ('dt', 'in', 'adt', 'awi')),
  g as materialized (select dt, w, h, we, k, sum(x) / nullif(sum(n), 0) p from y group by 1, 2, 3, 4, 5),
  e as materialized (select y.c, y.k, y.h, y.w in ('dt', 'in') asked, sum(n) n, sum(x) x, sum(n * g.p) e from y join g using (dt, w, h, we, k) group by 1, 2, 3, 4),
  s as materialized (select e.c, e.k, e.asked, sum(n) n, sum(x) x, case when e.k = 'items' then 1 else 100 end * (sum(x) - sum(e)) / nullif(sum(n), 0) g from e group by 1, 2, 3),
  peer as materialized (select st.c, o.c p from st cross join lateral (select q.c from st q where q.dt = st.dt and q.c <> st.c and q.v > 0 and st.v > 0 order by abs(ln(q.v / st.v)), q.c limit 12) o),
  mid as materialized (select peer.c, s.k, s.asked, count(*)::int cnt, percentile_cont(0.5) within group (order by s.g) m from peer join s on s.c = peer.p and (s.asked or s.n >= 200) group by 1, 2, 3),
  pl as (select code c, lat, lng from store_places where lat is not null),
  nb as materialized (select a.c, b.c p from pl a cross join lateral (select q.c from pl q join st on st.c = q.c where q.c <> a.c and 3959 * acos(least(1, sin(radians(a.lat)) * sin(radians(q.lat)) + cos(radians(a.lat)) * cos(radians(q.lat)) * cos(radians(a.lng - q.lng)))) <= 8
      order by (q.lat - a.lat) ^ 2 + ((q.lng - a.lng) * cos(radians(a.lat))) ^ 2 limit 5) b),
  nm as (select nb.c, s.k, count(*) cnt, percentile_cont(0.5) within group (order by s.g) m from nb join s on s.c = nb.p and s.asked group by 1, 2),
  hr as (select e.c, e.k, e.h, e.n, e.x, e.e + mid.m / case when e.k = 'items' then 1 else 100 end * e.n - e.x miss from e join mid on mid.c = e.c and mid.k = e.k and mid.asked where e.asked and e.n >= 40),
  h3 as (select c, k, h, count(*) over z cnt, sum(n) over z n, sum(x) over z x, sum(miss) over z miss from hr window z as (partition by c, k order by h range between current row and 2 following)),
  best as (select distinct on (c, k) * from h3 where cnt = 3 and miss > 0 order by c, k, miss desc, h)
  select st.c, st.dt, st.v, st.nd, s.k, s.n, f.f * s.x / s.n, case when mid.cnt >= 8 then f.f * s.x / s.n - (s.g - mid.m) end, case when mid.cnt >= 8 then s.g - mid.m end, coalesce(mid.cnt, 0), case when mid.cnt >= 8 then best.h end, f.f * best.x / best.n, f.f * (best.x + best.miss) / best.n,
      coalesce(ap.n >= 200 and am.cnt >= 8 and ap.g - am.m <= case when s.k = 'items' then -0.05 else -2 end, false), coalesce(nm.cnt >= 3 and s.g - mid.m < 0 and nm.m - mid.m <= (s.g - mid.m) / 2, false)
    from st join s on s.c = st.c and s.asked and s.n > 0 cross join lateral (select case when s.k = 'items' then 1.0 else 100.0 end::float8 f) f left join mid on mid.c = s.c and mid.k = s.k and mid.asked left join best on best.c = s.c and best.k = s.k and mid.cnt >= 8
      left join s ap on ap.c = s.c and ap.k = s.k and not ap.asked left join mid am on am.c = s.c and am.k = s.k and not am.asked left join nm on nm.c = s.c and nm.k = s.k
$fn$;
revoke all on function public.sellmore_ladder(date[]) from public, anon, authenticated; grant execute on function public.sellmore_ladder(date[]) to service_role;

-- Weeks (Monday to Sunday) or months, added up from sellmore_days. n is what it is held against, x what was sold, a dollars, d days on file.
--   food, donut, cup, items   as above, from the add-ons      per100   food pieces for every 100 drinks, every way of ordering      any group   pieces for every 100 visits (sales_day.checks)
create or replace function public.sellmore_sums(p_span text, p_from date, p_to date) returns table (code text, s date, k text, n double precision, x double precision, a double precision, d integer)
 language sql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '32MB' as $fn$
  with t as materialized (select m.code, date_trunc(p_span, m.day)::date s, m.day, m.src, m.r, m.g, v.checks::float8 v from sellmore_days m join sales_day v on v.location_code = m.code and v.day = m.day and v.net >= 100 and v.checks > 0 where m.day between p_from and p_to and v.day between p_from and p_to),
  r as (select code, s, count(*)::int d, sum(r[1])::float8 ck, sum(r[2])::float8 it, sum(r[3])::float8 dr, sum(r[5])::float8 df, sum(r[6])::float8 dd, sum(r[7])::float8 cu, sum(r[8])::float8 bg from t where r is not null group by 1, 2),
  g as materialized (select t.code, t.s, e.key k, sum((e.value->>0)::float8) x, sum((e.value->>1)::float8) a from t cross join lateral jsonb_each(t.g) e group by 1, 2, 3),
  b as materialized (select code, s, count(*)::int d, sum(v) v, count(*) filter (where src = 'ct')::int d1, sum(v) filter (where src = 'ct') v1 from t group by 1, 2),
  ks as (select distinct k from g)
  select r.code, r.s, q.k, q.n, q.x, null::float8, r.d from r cross join lateral (values ('food', dr, df), ('donut', dr, dd), ('cup', cu, bg), ('items', ck, it)) q(k, n, x) where q.n > 0
  union all select b.code, b.s, ks.k, case when ks.k in ('Donuts', 'Munchkins', 'Bagels') then b.v else b.v1 end, coalesce(g.x, 0), coalesce(g.a, 0), case when ks.k in ('Donuts', 'Munchkins', 'Bagels') then b.d else b.d1 end from b cross join ks left join g on g.code = b.code and g.s = b.s and g.k = ks.k where ks.k in ('Donuts', 'Munchkins', 'Bagels') or b.d1 > 0
  union all select g.code, g.s, 'per100', sum(x) filter (where sellmore_is_drink(g.k) and g.k <> 'Bottled drinks'), coalesce(sum(x) filter (where g.k in ('Sandwiches', 'Wake-Up Wraps', 'Hash browns', 'Snacking bacon', 'Toasts and stuffers', 'Bagels', 'Muffins and croissants')), 0), null, max(b.d1) from g join b using (code, s) where b.d1 > 0 and b.d = b.d1 group by 1, 2 having sum(x) filter (where sellmore_is_drink(g.k) and g.k <> 'Bottled drinks') > 0
$fn$;

-- A store's normal wobble from one week to the next, in the topic's own units: what counting alone does to n checks, times what was seen on top of it at 46 stores in 9 weeks (Oct 26 to Dec 27, 2026).
-- Shares of checks wobble almost exactly as counting says (1.15 to 1.3). Donuts and Munchkins wobble more, because one guest buys a dozen
create or replace function public.sellmore_wobble(k text, e double precision, n double precision) returns double precision language sql immutable set search_path to '' as $$
  select case when n <= 0 or e is null then null when k in ('food', 'donut', 'cup') then case k when 'food' then 1.15 else 1.3 end * 100 * sqrt(least(greatest(e, 1), 99) / 100 * (1 - least(greatest(e, 1), 99) / 100) / n)
    when k = 'items' then 0.85 * e / sqrt(n) else case k when 'Donuts' then 3.4 when 'Munchkins' then 5.7 else 1.5 end * 10 * sqrt(greatest(e, 0.1) / n) end $$;

-- Is it slipping or climbing? As of a full week. Every number is the store's own change less the change of every other store with the same weeks on file, so a deal, a holiday or a season that came to all of them drops out.
--   slide   the last two full weeks are both more than 2.5 wobbles, and 8%, under the up to 8 weeks before them. At least 3 weeks before. The larger of the counting wobble and the store's own is used
--   z4      the last four weeks against the four before (three against three while there is less: two weeks with Christmas in them say nothing), in wobbles. the word comes from sellmore_make       z12   against the same four weeks 12 weeks earlier
create or replace function public.sellmore_moves(p_week date) returns table (code text, k text, weeks integer, base double precision, exp1 double precision, exp0 double precision, r1 double precision, r0 double precision, z1 double precision, z0 double precision, wobble double precision, slide boolean, climb boolean, span4 integer, was4 double precision, now4 double precision, d4 double precision, z4 double precision, d12 double precision, z12 double precision)
 language sql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '32MB' as $fn$
  with w as materialized (select q.code, q.k, (p_week - q.s) / 7 i, q.n, case when q.k = 'items' then 1 else 100 end * q.x / q.n r, q.k in ('food', 'donut', 'cup', 'items') pts from sellmore_sums('week', p_week - 105, p_week + 6) q where q.d >= 6 and q.n > 0),
  run as materialized (select code, k, pts, count(*)::int l from (select code, k, pts, i, row_number() over (partition by code, k order by i) - 1 rn from w) z where i = rn group by 1, 2, 3),
  rw as materialized (select w.*, run.l from w join run using (code, k) where w.i < run.l),
  pan as (select distinct k, l from run where l >= 5), pan4 as (select distinct k, least(4, l / 2) a from run where l >= 6),
  -- each store held against those with at least as many weeks in a row, over the same weeks
  mid as materialized (select p.k, p.l pl, r.i, percentile_cont(0.5) within group (order by r.r) m from pan p join rw r on r.k = p.k and r.l >= p.l where r.i < least(p.l, 10) group by 1, 2, 3),
  ob as materialized (select p.k, p.l pl, r.code, bool_and(r.pts) pts, avg(r.r) filter (where r.i between 2 and least(p.l, 10) - 1) b, max(r.r) filter (where r.i = 0) r0, max(r.r) filter (where r.i = 1) r1, max(r.n) filter (where r.i = 0) n0, max(r.n) filter (where r.i = 1) n1, count(*) filter (where r.i between 2 and least(p.l, 10) - 1) nb, case when least(p.l, 10) >= 8 then stddev_samp(case when r.pts then r.r - c.m else r.r / nullif(c.m, 0) end) filter (where r.i between 2 and least(p.l, 10) - 1) end os from pan p join rw r on r.k = p.k and r.l >= p.l join mid c on c.k = p.k and c.pl = p.l and c.i = r.i where r.i < least(p.l, 10) group by 1, 2, 3),
  mv as materialized (select k, pl, percentile_cont(0.5) within group (order by case when pts then r0 - b else r0 / b end) m0, percentile_cont(0.5) within group (order by case when pts then r1 - b else r1 / b end) m1, count(*) c from ob where b > 0 group by 1, 2),
  s1 as (select o.code, o.k, o.pl l, o.b, case when o.pts then o.b + m.m1 else o.b * m.m1 end e1, case when o.pts then o.b + m.m0 else o.b * m.m0 end e0, o.r1, o.r0, o.n1, o.n0, o.nb, case when o.pts then o.os else o.os * o.b end own from ob o join mv m using (k, pl) join run on run.code = o.code and run.k = o.k and run.l = o.pl where m.c >= 20),
  s2 as (select s1.*, greatest(sellmore_wobble(k, e1, n1), own) * sqrt(1 + 1.0 / nb) u1, greatest(sellmore_wobble(k, e0, n0), own) * sqrt(1 + 1.0 / nb) u0 from s1),
  o4 as materialized (select p.k, p.a, r.code, bool_and(r.pts) pts, avg(r.r) filter (where r.i < p.a) now_, avg(r.r) filter (where r.i between p.a and 2 * p.a - 1) was, avg(r.n) filter (where r.i < p.a) n from pan4 p join rw r on r.k = p.k and r.l >= 2 * p.a where r.i < 2 * p.a group by 1, 2, 3),
  m4 as (select k, a, percentile_cont(0.5) within group (order by case when pts then now_ - was else now_ / nullif(was, 0) end) m, count(*) c from o4 group by 1, 2),
  f4 as (select o.code, o.k, o.a, o.was, o.now_, o.now_ - case when o.pts then o.was + m.m else o.was * m.m end d, sellmore_wobble(o.k, o.was, o.n) * sqrt(2.0 / o.a) u from o4 o join m4 m using (k, a) join run on run.code = o.code and run.k = o.k and least(4, run.l / 2) = o.a where m.c >= 20),
  o12 as materialized (select k, code, bool_and(pts) pts, avg(r) filter (where i < 4) now_, avg(r) filter (where i >= 12) was, avg(n) filter (where i < 4) n from rw where l >= 16 and i < 16 and (i < 4 or i >= 12) group by 1, 2),
  m12 as (select k, percentile_cont(0.5) within group (order by case when pts then now_ - was else now_ / nullif(was, 0) end) m, count(*) c from o12 group by 1),
  f12 as (select o.code, o.k, o.now_ - case when o.pts then o.was + m.m else o.was * m.m end d, sellmore_wobble(o.k, o.was, o.n) * sqrt(0.5) u from o12 o join m12 m using (k) where m.c >= 20)
  select run.code, run.k, run.l, s2.b, s2.e1, s2.e0, s2.r1, s2.r0, (s2.r1 - s2.e1) / nullif(s2.u1, 0), (s2.r0 - s2.e0) / nullif(s2.u0, 0), s2.u0,
      coalesce((s2.r1 - s2.e1) < -2.5 * s2.u1 and (s2.r0 - s2.e0) < -2.5 * s2.u0 and s2.r1 < 0.92 * s2.e1 and s2.r0 < 0.92 * s2.e0, false), coalesce((s2.r1 - s2.e1) > 2.5 * s2.u1 and (s2.r0 - s2.e0) > 2.5 * s2.u0 and s2.r1 > 1.08 * s2.e1 and s2.r0 > 1.08 * s2.e0, false),
      f4.a, f4.was, f4.now_, f4.d, f4.d / nullif(f4.u, 0), f12.d, f12.d / nullif(f12.u, 0)
    from run left join s2 on s2.code = run.code and s2.k = run.k left join f4 on f4.code = run.code and f4.k = run.k left join f12 on f12.code = run.code and f12.k = run.k
$fn$;
revoke all on function public.sellmore_sums(text, date, date), public.sellmore_wobble(text, double precision, double precision), public.sellmore_moves(date) from public, anon, authenticated;
grant execute on function public.sellmore_sums(text, date, date), public.sellmore_wobble(text, double precision, double precision), public.sellmore_moves(date) to service_role;
-- The stores nearest in visits with the same kind of ordering, nearest first, from what the ladder found: {code: [drive-thru, visits a day]}
create or replace function public.sellmore_alike(st jsonb) returns table (code text, peer text, rk integer) language sql immutable set search_path to '' as $$
  with s as (select e.key c, (e.value->>0)::boolean dt, (e.value->>1)::float8 v from jsonb_each(st) e)
  select s.c, o.c, o.rk::int from s cross join lateral (select q.c, row_number() over (order by abs(ln(q.v / s.v)), q.c) rk from s q where q.dt = s.dt and q.c <> s.c and q.v > 0 and s.v > 0) o $$;

-- Stopped selling. As of a day: the last three days on file came to 15% or less of what this store sells of it in as many visits, when 15 or more were expected. Or two days to 5% or less, when 30 were.
-- What it usually sells is its 28 days before, with one big order held to three usual days. Only when the other stores still sell at least 60% of their own usual. Food and bakery item by item, drinks by group
-- (a flavor ends with its season, a group doesn't). Not once it is back to a third of a usual day.
create or replace function public.sellmore_stopped(z date) returns table (code text, name text, since date, usual double precision, expected double precision, sold double precision, others double precision) language sql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '32MB' as $fn$
  with d as materialized (select m.code, m.day, m.f, m.g, v.checks::float8 v, row_number() over (partition by m.code order by m.day desc) rn, max(m.day) over (partition by m.code) last from sellmore_days m join sales_day v on v.location_code = m.code and v.day = m.day and v.checks >= 50 where m.src = 'ct' and m.day between z - 40 and z and v.day between z - 40 and z),
  dd as materialized (select code, day, v, rn, max(rn) over (partition by code) nd from d where rn <= 31 and last >= z - 1),
  q as materialized (select d.code, d.day, e.key nm, e.value::text::float8 q from d cross join lateral jsonb_each(d.f) e where d.rn <= 31 and e.key not in ('Bottled juice', 'Bottled milk', 'Bottled water', 'Bottled drinks', 'Soda and sports drinks', 'Dirty soda')
      union all select d.code, d.day, e.key, (e.value->>0)::float8 from d cross join lateral jsonb_each(d.g) e where d.rn <= 31 and sellmore_is_drink(e.key) and e.key <> 'Bottled drinks'),
  nm as materialized (select code, nm from q group by 1, 2 having sum(q) >= 40),
  a as materialized (select dd.*, nm.nm, coalesce(q.q, 0) q from dd join nm using (code) left join q on q.code = dd.code and q.day = dd.day and q.nm = nm.nm where dd.nd >= 17),
  md as materialized (select code, nm, percentile_cont(0.5) within group (order by q) m from a where rn > 3 group by 1, 2),
  b as materialized (select a.code, a.nm, sum(least(a.q, 3 * md.m + 3)) filter (where rn > 3) / sum(a.v) filter (where rn > 3) r, sum(a.q) filter (where rn > 3) raw, sum(a.v) filter (where rn <= 3) v3, sum(a.q) filter (where rn <= 3) q3, sum(a.v) filter (where rn <= 2) v2, sum(a.q) filter (where rn <= 2) q2, sum(a.v) filter (where rn = 1) v1, sum(a.q) filter (where rn = 1) q1, avg(a.v) v from a join md using (code, nm) group by 1, 2),
  o as (select nm, percentile_cont(0.5) within group (order by q3 / v3 / r) m, count(*) n from b where raw >= 20 and r > 0 group by 1),
  hit as (select b.*, o.m from b join o using (nm) where o.n >= 20 and o.m >= 0.6 and b.q1 <= 0.34 * b.r * b.v1 and ((b.r * b.v3 >= 15 and b.q3 <= 0.15 * b.r * b.v3) or (b.r * b.v2 >= 30 and b.q2 <= 0.05 * b.r * b.v2)))
  select hit.code, hit.nm, (select min(a.day) from a where a.code = hit.code and a.nm = hit.nm and a.day > coalesce((select max(x.day) from a x where x.code = hit.code and x.nm = hit.nm and x.q > 0.34 * hit.r * x.v), '-infinity')), hit.r * hit.v, hit.r * hit.v3, hit.q3, hit.m from hit
$fn$;

-- New on the menu and never started here. New: first sold at 5 or more stores 7 to 42 days ago, and not in the first two weeks on file. Here: a tenth or less, in the last 7 days, of what 12 stores like it sell in as many visits,
-- when 10 or more were expected and at least 9 of the 12 sell it, and no more than 3 since the day it came out. A store that sold it and ran out is not listed: flavors end
create or replace function public.sellmore_new(z date, st jsonb) returns table (code text, name text, since date, expected double precision, sold double precision, sellers integer) language sql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '32MB' as $fn$
  with o as (select min(day) a from item_days_on where day >= '2026-10-25' and cardinality(codes) > 0),
  f as materialized (select n.fam, k.day, sum(k.stores)::int s from item_days_kept k join menu_names n on n.item = k.item and n.kind = 'item' where k.day <= z and k.qty > 0 and sellmore_group(n.cat, n.fam) is not null group by 1, 2),
  nw as materialized (select fam, min(day) filter (where s >= 5) first from f group by 1 having min(day) filter (where s >= 5) between greatest(z - 42, (select a + 14 from o)) and z - 7 and max(s) filter (where day = z) >= 0.4 * max(s)),
  it as materialized (select nw.fam, nw.first, n.item from nw join menu_names n on n.fam = nw.fam and n.kind = 'item'),
  dn as materialized (select m.code, count(*) n, sum(v.checks)::float8 v from sellmore_days m join sales_day v on v.location_code = m.code and v.day = m.day and v.checks >= 50 where m.src = 'ct' and m.day between z - 6 and z group by 1 having count(*) >= 5),
  q as materialized (select i.location_code c, it.fam, sum(i.qty)::float8 q from ct_items_day i join it on it.item = i.item where i.day between z - 6 and z group by 1, 2),
  a as materialized (select dn.code, dn.v, x.fam, x.first, coalesce(q.q, 0) q from dn cross join (select distinct fam, first from it) x left join q on q.c = dn.code and q.fam = x.fam),
  p as (select al.code, a.fam, count(*) n, count(*) filter (where a.q >= 3) sellers, percentile_cont(0.5) within group (order by a.q / a.v) m from sellmore_alike(st) al join a on a.code = al.peer where al.rk <= 12 group by 1, 2)
  select a.code, a.fam, a.first, p.m * a.v, a.q, p.sellers::int from a join p using (code, fam) where p.n >= 8 and p.sellers >= 0.75 * p.n and p.m * a.v >= 10 and a.q <= 0.1 * p.m * a.v
    and (select coalesce(sum(i.qty), 0) from ct_items_day i where i.location_code = a.code and i.day between a.first and z and i.item in (select it.item from it where it.fam = a.fam)) <= 3
$fn$;

-- Food and bakery items this store hasn't sold once in 28 days, that at least 10 of the 12 stores like it sell every second day or more. a_week: what they sell a week, the middle of them
create or replace function public.sellmore_missing(z date, st jsonb) returns table (code text, name text, a_week double precision, sellers integer) language sql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '32MB' as $fn$
  with d as materialized (select m.code, m.day, m.f from sellmore_days m where m.src = 'ct' and m.day between z - 27 and z and m.f is not null), n as (select code, count(*) n from d group by 1),
  q as materialized (select d.code, e.key nm, sum(e.value::text::float8) q from d cross join lateral jsonb_each(d.f) e group by 1, 2), nm as (select nm from q group by 1 having count(*) >= 20),
  p as (select al.code, nm.nm, count(*) filter (where coalesce(q.q, 0) / n.n >= 0.5) s, percentile_cont(0.5) within group (order by coalesce(q.q, 0) / n.n * 7) w from sellmore_alike(st) al join n on n.code = al.peer and n.n >= 14 cross join nm left join q on q.code = al.peer and q.nm = nm.nm where al.rk <= 12 group by 1, 2)
  select p.code, p.nm, p.w, p.s::int from p join n using (code) where n.n >= 14 and p.s >= 10 and not exists (select 1 from q where q.code = p.code and q.nm = p.nm and q.q > 0)
$fn$;
revoke all on function public.sellmore_alike(jsonb), public.sellmore_stopped(date), public.sellmore_new(date, jsonb), public.sellmore_missing(date, jsonb) from public, anon, authenticated;
grant execute on function public.sellmore_alike(jsonb), public.sellmore_stopped(date), public.sellmore_new(date, jsonb), public.sellmore_missing(date, jsonb) to service_role;
