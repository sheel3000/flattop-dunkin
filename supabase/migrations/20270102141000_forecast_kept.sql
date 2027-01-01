-- Sales and visits for the days ahead, part 2: keeping each morning's numbers, the ranges, the hours, and what the pages read. Needs 20270102140000_forecast.sql.
--
-- The range is the store's own record: the size that 8 in 10 of its misses of the last 12 weeks stayed under, seen 7 days ahead, holidays left out. A little wider further out
-- (4% tighter for the day itself, 5% wider at 14 days), half as wide again on a holiday and 70% wider on a snow or very cold day. The group and the sum of several days have their own record.

-- One morning, kept. The same morning twice changes nothing.
create or replace function public.forecast_keep(p_made date, p_how text default 'live') returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' set work_mem to '16MB' as $fn$
declare t timestamptz := clock_timestamp(); v_rows integer;
begin
  if exists (select 1 from forecast_kept where made = p_made) then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'that morning is kept'); end if;
  perform forecast_fit_make(date_trunc('month', p_made)::date);
  with r as materialized (select * from forecast_run(p_made, 35)),
  cal as materialized (select g + 1 as i, p_made + g as day, forecast_event(p_made + g) as ev, 0.95 + 0.0075 * (g + 1) as far, (select h.name from holiday_on(p_made + g) h) as name, (select b.name from brand_days b where p_made + g between b.day and b.until order by b.day desc limit 1) as brand from generate_series(0, 34) g),
  wx as materialized (select * from forecast_weather(p_made, p_made + 13)),
  ms as materialized (select k.code, q.day, s.net::float8 as sn, k.net[7]::float8 as kn, s.checks::float8 as sc, k.checks[7]::float8 as kc from (select d::date as day from generate_series((p_made - 84)::timestamp, (p_made - 1)::timestamp, interval '1 day') d where not forecast_event(d::date)) q
      join forecast_kept k on k.made = q.day - 6 and k.code <> 'all' join ct_sales_day s on s.location_code = k.code and s.day = q.day where k.net[7] > 0 and k.checks[7] > 0 and s.net >= 100 and s.checks > 0),
  w1 as (select code, count(*) as cnt, percentile_cont(0.8) within group (order by abs(ln(sn / kn))) as n, percentile_cont(0.8) within group (order by abs(ln(sc / kc))) as c from ms group by 1 having count(*) >= 28),
  wm as (select percentile_cont(0.5) within group (order by n) as n, percentile_cont(0.5) within group (order by c) as c from w1),
  wg as (select percentile_cont(0.8) within group (order by abs(ln(sn / kn))) as n, percentile_cont(0.8) within group (order by abs(ln(sc / kc))) as c from (select day, sum(sn) sn, sum(kn) kn, sum(sc) sc, sum(kc) kc from ms group by 1) q having count(*) >= 28),
  a as (select r.code, array_agg(r.net::real order by r.i) as net, array_agg(r.checks::real order by r.i) as checks,
      array_agg((coalesce(w1.n, wm.n) * cal.far * case when cal.ev then 1.5 else 1 end * case when wx.k is not null then 1.7 else 1 end)::real order by r.i) as nw,
      array_agg((coalesce(w1.c, wm.c) * cal.far * case when cal.ev then 1.5 else 1 end * case when wx.k is not null then 1.7 else 1 end)::real order by r.i) as cw
      from r join cal using (i) cross join wm left join w1 on w1.code = r.code left join wx on wx.code = r.code and wx.day = r.day group by r.code),
  i1 as (insert into forecast_kept (made, code, how, net, checks, net_w, checks_w)
      select p_made, a.code, p_how, case when p_how = 'live' then a.net else a.net[1:14] end, case when p_how = 'live' then a.checks else a.checks[1:14] end, a.nw[1:14], a.cw[1:14] from a returning 1),
  gd as materialized (select r.i, sum(r.net) as net, sum(r.checks) as checks, count(*) as stores, count(*) filter (where wx.k in (1, 3)) as snow, count(*) filter (where wx.k = 2) as after, count(*) filter (where wx.k in (4, 5)) as cold, count(*) filter (where r.net = 0) as shut from r left join wx on wx.code = r.code and wx.day = r.day group by 1),
  -- how far the first 1, 2, 3 ... days added up were off on earlier mornings of the last year
  st as materialized (select x.location_code as code, min(x.day) as a from ct_sales_day x where x.net >= 100 and x.location_code <> '000000' group by 1),
  got as materialized (select x.day, sum(x.net)::float8 as net, sum(x.checks)::float8 as checks from ct_sales_day x join st on st.code = x.location_code and st.a <= x.day - 12 where x.day >= p_made - 364 and x.day < p_made and x.net >= 100 group by 1),
  ol as materialized (select k.made, u.i, sum(u.n) over z as fn, sum(u.c) over z as fc, sum(got.net) over z as an, sum(got.checks) over z as ac from forecast_kept k cross join lateral unnest(k.net, k.checks) with ordinality u(n, c, i) join got on got.day = k.made + u.i::integer - 1
      where k.code = 'all' and k.made >= p_made - 364 window z as (partition by k.made order by u.i)),
  os as (select i, percentile_cont(0.8) within group (order by abs(ln(an / fn))) as n, percentile_cont(0.8) within group (order by abs(ln(ac / fc))) as c from ol group by 1 having count(*) >= 28),
  i2 as (insert into forecast_kept (made, code, how, net, checks, net_w, checks_w, more)
      select p_made, 'all', p_how, array_agg(gd.net::real order by gd.i), array_agg(gd.checks::real order by gd.i),
        array_agg((wg.n * cal.far * case when cal.ev then 1.8 else 1 end * case when gd.snow + gd.after + gd.cold > gd.stores / 3 then 1.7 else 1 end)::real order by gd.i), array_agg((wg.c * cal.far * case when cal.ev then 1.8 else 1 end * case when gd.snow + gd.after + gd.cold > gd.stores / 3 then 1.7 else 1 end)::real order by gd.i),
        jsonb_build_object('net_sum', (select jsonb_agg(round(os.n::numeric, 4) order by os.i) from os), 'checks_sum', (select jsonb_agg(round(os.c::numeric, 4) order by os.i) from os),
          'why', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('i', gd.i, 'name', cal.name, 'brand', cal.brand, 'move', case when mv.n is not null then round((100 * (exp(0.85 * mv.n) - 1))::numeric) end, 'visits', case when mv.c is not null then round((100 * (exp(0.85 * mv.c) - 1))::numeric) end,
            'snow', nullif(gd.snow, 0), 'after', nullif(gd.after, 0), 'cold', nullif(gd.cold, 0), 'shut', nullif(gd.shut, 0))) order by gd.i) filter (where cal.name is not null or cal.brand is not null or mv.n is not null or gd.snow + gd.after + gd.cold > 0), '[]'::jsonb))
      from gd join cal using (i) left join wg on true left join forecast_moves mv on mv.m = date_trunc('month', p_made)::date and mv.code = 'middle' and cal.ev and mv.day = forecast_last_year(cal.day) returning 1)
  select (select count(*) from i1) + (select count(*) from i2) into v_rows;
  return jsonb_build_object('ok', true, 'made', p_made, 'rows', v_rows, 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $fn$;

-- One row a store and day, for other functions. Each day comes from the last morning kept on or before it (and on or before p_made, when given), so a day that is over shows what was expected that morning.
create or replace function public.forecast_days(p_from date, p_to date, p_store text default null, p_made date default null)
returns table (code text, day date, made date, ahead integer, how text, checks real, checks_lo real, checks_hi real, net real, net_lo real, net_hi real)
language sql stable security definer set search_path to 'public' set jit to 'off' as $fn$
  select k.code, d.day, k.made, d.day - k.made + 1, k.how, k.checks[x.i], k.checks[x.i] * exp(-k.checks_w[x.i])::real, k.checks[x.i] * exp(k.checks_w[x.i])::real, k.net[x.i], k.net[x.i] * exp(-k.net_w[x.i])::real, k.net[x.i] * exp(k.net_w[x.i])::real
  from (select p_from + g as day from generate_series(0, p_to - p_from) g) d
  cross join lateral (select m.made from forecast_kept m where m.code = 'all' and m.made <= least(d.day, p_made) order by m.made desc limit 1) m
  cross join lateral (select d.day - m.made + 1 as i) x
  join forecast_kept k on k.made = m.made and (p_store is null and k.code <> 'all' or k.code = p_store)
  where k.net[x.i] is not null
$fn$;

-- A day's checks over the hours: the share each hour had on the store's last 8 same weekdays, leaned on by its other weekdays (or weekend days) of the last six weeks as if they were 5 more days.
-- On a holiday, half of it is what the same holiday looked like a year before, where that is on file. Adds up to the day's checks.
create or replace function public.forecast_hours(p_store text, p_day date) returns table (hour integer, checks double precision)
language sql stable security definer set search_path to 'public' set jit to 'off' as $fn$
  with f as materialized (select * from forecast_days(p_day, p_day, p_store)),
  yr as materialized (select case when forecast_event(p_day) then forecast_last_year(p_day) end as day),
  cand as materialized (select h.day, h.hour, h.checks::float8 as c from ct_hours_day h, f where h.location_code = p_store and h.day < f.made and h.day >= f.made - 91),
  cd as materialized (select distinct cand.day from cand),
  dd as materialized (select q.day, extract(dow from q.day) = extract(dow from p_day) as same, row_number() over (partition by extract(dow from q.day) = extract(dow from p_day) order by q.day desc) as rn, (extract(dow from q.day) in (0, 6)) = (extract(dow from p_day) in (0, 6)) as sort
      from cd q where not forecast_event(q.day)),
  a as (select c.hour, sum(c.c) as c from cand c join dd on dd.day = c.day and dd.same and dd.rn <= 8 group by 1),
  b as (select c.hour, sum(c.c) as c from cand c join dd on dd.day = c.day and case when extract(dow from p_day) in (0, 6) then dd.same else dd.sort end, f where c.day >= f.made - 42 group by 1),
  n as (select greatest((select count(*) from dd, f where case when extract(dow from p_day) in (0, 6) then dd.same else dd.sort end and dd.day >= f.made - 42), 1) as days, nullif((select sum(c) from b), 0) as bt),
  s as (select hour, coalesce(a.c, 0) + 5 * coalesce(b.c, 0) / n.days as c from a full join b using (hour) cross join n),
  l as (select h.hour, h.checks::float8 / nullif(sum(h.checks) over (), 0) as p from ct_hours_day h, yr where h.location_code = p_store and h.day = yr.day),
  p as (select hour, s.c / nullif(sum(s.c) over (), 0) as p from s)
  select hour, f.checks * case when exists (select 1 from l) then 0.5 * coalesce(p.p, 0) + 0.5 * coalesce(l.p, 0) else p.p end from p full join l using (hour) cross join f order by 1
$fn$;

-- For a page, a store and a day: {store, day, made, ahead, how, checks: [number, low, high], net: [the same], hours: [[hour, checks], ...]}
create or replace function public.forecast_day(p_store text, p_day date, p_made date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $fn$
declare v jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select jsonb_build_object('allowed', true, 'store', f.code, 'day', f.day, 'made', f.made, 'ahead', f.ahead, 'how', f.how, 'checks', jsonb_build_array(round(f.checks), round(f.checks_lo), round(f.checks_hi)), 'net', jsonb_build_array(round(f.net), round(f.net_lo), round(f.net_hi)),
      'hours', case when p_made is null then (select coalesce(jsonb_agg(jsonb_build_array(h.hour, round(h.checks::numeric, 1)) order by h.hour), '[]'::jsonb) from forecast_hours(p_store, p_day) h) end) into v from forecast_days(p_day, p_day, p_store, p_made) f;
  return coalesce(v, jsonb_build_object('allowed', true, 'store', p_store, 'day', p_day, 'none', true));
end $fn$;

-- How good it was between two days, on every store day that had a number and was open. p_how 'test' or 'live'.
--   ahead   for 1, 7 and 14 days ahead: {h, n: store days, days, net: [miss, miss of the average of the last 4 same weekdays, middle miss, all stores' miss a day, the same by the average of 4, lean, share inside the range, all stores inside the range], checks: the same}. Percent
--   parts   7 days ahead (1 for live): [[part, store days, net miss, by the average of 4, checks miss, by the average of 4], ...] for weekdays, holidays and snow
--   stores  the same days: [[store, net miss, by the average of 4, checks miss, by the average of 4, share inside], ...]
create or replace function public.forecast_score(p_from date, p_to date, p_how text) returns jsonb language sql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '24MB' as $fn$
  with hs(h) as (values (1), (7), (14)),
  s as materialized (select x.location_code as code, x.day, x.net::float8 as n, x.checks::float8 as c from ct_sales_day x where x.day between p_from - 42 and p_to and x.net >= 100 and x.checks > 0 and x.location_code <> '000000'),
  k as materialized (select hs.h, k.code, k.made + hs.h - 1 as day, k.net[hs.h]::float8 as n, k.checks[hs.h]::float8 as c, k.net_w[hs.h] as nw, k.checks_w[hs.h] as cw from forecast_kept k cross join hs where k.how = p_how and k.made between p_from - 13 and p_to and k.made + hs.h - 1 between p_from and p_to),
  b as materialized (select k.h, k.code, k.day, avg(s.n) as n, avg(s.c) as c from k cross join (values (1), (2), (3), (4)) v(j) join s on s.code = k.code and s.day = k.day - 7 * (v.j + (k.h - 1) / 7) group by 1, 2, 3),
  x as materialized (select k.h, k.code, k.day, s.n as an, s.c as ac, k.n, k.c, b.n as bn, b.c as bc, abs(ln(s.n / k.n)) <= k.nw as ni, abs(ln(s.c / k.c)) <= k.cw as ci from k join s on s.code = k.code and s.day = k.day join b on b.h = k.h and b.code = k.code and b.day = k.day where k.n > 0 and k.c > 0),
  g as (select x.h, x.day, sum(x.an) an, sum(x.ac) ac, sum(x.n) n, sum(x.c) c, sum(x.bn) bn, sum(x.bc) bc, max(ga.net_w[x.h]) as nw, max(ga.checks_w[x.h]) as cw from x join forecast_kept ga on ga.code = 'all' and ga.made = x.day - x.h + 1 group by 1, 2),
  g1 as (select h, count(*) as days, avg(abs(n / an - 1)) n, avg(abs(bn / an - 1)) bn, avg(abs(c / ac - 1)) c, avg(abs(bc / ac - 1)) bc, avg((abs(ln(an / n)) <= nw)::integer) ni, avg((abs(ln(ac / c)) <= cw)::integer) ci from g group by 1),
  x1 as (select h, count(*) as cnt, sum(abs(n - an)) / sum(an) n, sum(abs(bn - an)) / sum(an) bn, percentile_cont(0.5) within group (order by abs(n / an - 1)) nm, sum(n) / sum(an) - 1 nl, avg(ni::integer) ni,
      sum(abs(c - ac)) / sum(ac) c, sum(abs(bc - ac)) / sum(ac) bc, percentile_cont(0.5) within group (order by abs(c / ac - 1)) cm, sum(c) / sum(ac) - 1 cl, avg(ci::integer) ci from x group by 1),
  one as (select case when p_how = 'live' then 1 else 7 end as h),
  wx as materialized (select w.code, w.day from forecast_weather(p_from, p_to) w where w.k in (1, 2, 3)),
  cal as materialized (select p_from + i as day, forecast_event(p_from + i) as ev from generate_series(0, p_to - p_from) i),
  z as materialized (select x.*, cal.ev, wx.day is not null as snow from x join one using (h) join cal using (day) left join wx using (code, day)),
  pt as (select v.ord, v.part, count(*) cnt, sum(abs(z.n - z.an)) / sum(z.an) n, sum(abs(z.bn - z.an)) / sum(z.an) bn, sum(abs(z.c - z.ac)) / sum(z.ac) c, sum(abs(z.bc - z.ac)) / sum(z.ac) bc
      from z cross join lateral (values (extract(isodow from z.day)::integer, 'd' || extract(isodow from z.day), not z.ev), (8, 'ordinary', not z.ev), (9, 'holiday', z.ev), (10, 'snow', z.snow)) v(ord, part, ok) where v.ok group by 1, 2),
  sr as (select code, sum(abs(n - an)) / sum(an) n, sum(abs(bn - an)) / sum(an) bn, sum(abs(c - ac)) / sum(ac) c, sum(abs(bc - ac)) / sum(ac) bc, avg(ni::integer) ni from z group by 1 having count(*) >= 7)
  select jsonb_build_object('from', p_from, 'to', p_to, 'how', p_how, 'part_ahead', (select h from one),
    'ahead', (select coalesce(jsonb_agg(jsonb_build_object('h', x1.h, 'n', x1.cnt, 'days', g1.days,
        'net', (select jsonb_agg(round((100 * q.v)::numeric, 1) order by q.o) from unnest(array[x1.n, x1.bn, x1.nm, g1.n, g1.bn, x1.nl, x1.ni::float8, g1.ni::float8]) with ordinality q(v, o)),
        'checks', (select jsonb_agg(round((100 * q.v)::numeric, 1) order by q.o) from unnest(array[x1.c, x1.bc, x1.cm, g1.c, g1.bc, x1.cl, x1.ci::float8, g1.ci::float8]) with ordinality q(v, o))) order by x1.h), '[]'::jsonb) from x1 join g1 using (h)),
    'parts', (select coalesce(jsonb_agg(jsonb_build_array(part, cnt, round((100 * n)::numeric, 1), round((100 * bn)::numeric, 1), round((100 * c)::numeric, 1), round((100 * bc)::numeric, 1)) order by ord), '[]'::jsonb) from pt),
    'stores', (select coalesce(jsonb_agg(jsonb_build_array(code, round((100 * n)::numeric, 1), round((100 * bn)::numeric, 1), round((100 * c)::numeric, 1), round((100 * bc)::numeric, 1), round(100 * ni)) order by n), '[]'::jsonb) from sr))
$fn$;
revoke all on function public.forecast_event(date), public.forecast_last_year(date), public.forecast_weather(date, date, text), public.forecast_fit_make(date), public.forecast_run(date, integer), public.forecast_keep(date, text), public.forecast_days(date, date, text, date), public.forecast_hours(text, date), public.forecast_score(date, date, text) from public, anon, authenticated;
grant execute on function public.forecast_event(date), public.forecast_last_year(date), public.forecast_weather(date, date, text), public.forecast_fit_make(date), public.forecast_run(date, integer), public.forecast_keep(date, text), public.forecast_days(date, date, text, date), public.forecast_hours(text, date), public.forecast_score(date, date, text) to service_role;
revoke all on function public.forecast_day(text, date, date) from public, anon;
grant execute on function public.forecast_day(text, date, date) to authenticated, service_role;
