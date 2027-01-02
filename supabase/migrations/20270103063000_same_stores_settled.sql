-- A store counts in a comp from 78 weeks (546 days) after its first day of $100 or more. Until now it came in on day 364, so its second year was held against its opening weeks.
-- One rule, same_store_from(), read by every function that holds a store against a year ago. With it the day a year before is at least 26 weeks after opening.
-- Stores already trading when sales on file start (January 1, 2025, or in the two weeks after) have no opening day on file: they count. An opening day is not guessed.
-- From week 52 to week 78 a store is "still settling": dunkin_settling() gives it its own change, and it has no streak, no finding and no place in a ranking of comps.
create or replace function public.same_store_from() returns table (code text, first_day date, from_day date, known boolean) language sql stable set search_path to 'public' set jit to 'off' as $fn$
  select l.code, f.a, case when f.a <= h.d + 13 then f.a else f.a + 546 end, f.a > h.d + 13
  from ct_locations l cross join (select min(day) d from ct_sales_day) h cross join lateral (select s.day a from ct_sales_day s where s.location_code = l.code and s.net >= 100 order by s.day limit 1) f $fn$;
create or replace function public.same_store_from(p_code text) returns date language sql stable set search_path to 'public' as $fn$
  select case when f.a <= (select min(day) from ct_sales_day) + 13 then f.a else f.a + 546 end from (select s.day a from ct_sales_day s where s.location_code = p_code and s.net >= 100 order by s.day limit 1) f $fn$;

-- comp_periods, as it was, with the part of the stores it is asked for: 'same', or 'settling'
create or replace function public.comp_periods_of(p_part text, p_by text, p_from date, p_to date, p_store text default null)
 returns table(code text, start date, days integer, net numeric, ly_net numeric, checks bigint, ly_checks bigint, comp numeric, checks_pct numeric, avg_pct numeric, holiday text, mark text, moved boolean, whole boolean, counts boolean)
 language sql stable set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' as $function$
  with r as (select case when p_by = 'month' then date_trunc('month', p_from)::date else p_from - (extract(isodow from p_from)::int - 1) end a),
  d as materialized (select x.day::date "day", case when p_by = 'month' then date_trunc('month', x.day)::date else x.day::date - (extract(isodow from x.day)::int - 1) end s
        from r, generate_series(r.a::timestamp, (p_to + 6)::timestamp, interval '1 day') x(day)),
  h as materialized (select w.s, (select min(v) from ((select unnest(w.a) except select unnest(w.b)) union (select unnest(w.b) except select unnest(w.a))) x(v)) holiday, w.mark, w.moved
        from (select q.s, coalesce(array_agg(distinct q.now) filter (where q.now is not null), '{}') a, coalesce(array_agg(distinct q.was) filter (where q.was is not null), '{}') b, min(coalesce(q.now, q.was)) mark, bool_or(q.now is distinct from q.was) moved
              from (select d.s, case when p_by <> 'month' then comp_holiday(d.day) end now, case when p_by <> 'month' then comp_holiday(d.day - 364) end was from d) q group by 1) w),
  p as (select n.location_code c, d.s, count(*)::int days, sum(n.net) net, sum(y.net) ly, sum(n.checks) filter (where n.checks > 0 and y.checks > 0) ck, sum(y.checks) filter (where n.checks > 0 and y.checks > 0) lck,
          sum(n.net) filter (where n.checks > 0 and y.checks > 0) net_c, sum(y.net) filter (where n.checks > 0 and y.checks > 0) ly_c
        from d join sales_day n on n.day = d.day and n.day <= p_to join ct_locations l on l.code = n.location_code join same_store_from() sf on sf.code = n.location_code and (case when p_part = 'settling' then n.day < sf.from_day else n.day >= sf.from_day end) join sales_day y on y.location_code = n.location_code and y.day = case when p_by = 'month' then (n.day - interval '1 year')::date else n.day - 364 end
        where l.code <> '000000' and n.net >= 100 and y.net >= 100 and (p_store is null or n.location_code = p_store) and not (p_by = 'month' and to_char(n.day, 'MMDD') = '0229') group by 1, 2)
  select p.c, p.s, p.days, round(p.net, 2), round(p.ly, 2), p.ck, p.lck, round(100 * (p.net / p.ly - 1), 2), round(100 * (p.ck::numeric / nullif(p.lck, 0) - 1), 2),
    round(100 * ((p.net_c / nullif(p.ck, 0)) / nullif(p.ly_c / nullif(p.lck, 0), 0) - 1), 2), h.holiday, h.mark, h.moved and h.holiday is null,
    p_to >= case when p_by = 'month' then (p.s + interval '1 month' - interval '1 day')::date else p.s + 6 end, p.days >= case when p_by = 'month' then 20 else 5 end
  from p join h using (s)
$function$;
create or replace function public.comp_periods(p_by text, p_from date, p_to date, p_store text default null)
 returns table(code text, start date, days integer, net numeric, ly_net numeric, checks bigint, ly_checks bigint, comp numeric, checks_pct numeric, avg_pct numeric, holiday text, mark text, moved boolean, whole boolean, counts boolean)
 language sql stable set search_path to 'public' as $fn$ select * from comp_periods_of('same', p_by, p_from, p_to, p_store) $fn$;

-- The stores that are settling, each with its own change over the days asked for (the last 28 when none are), same weekdays. Members only
create or replace function public.dunkin_settling(p_from date default null, p_to date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $fn$
declare v_last date; v_a date; v_z date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(s.day) into v_last from ct_sales_day s where s.net >= 100; if v_last is null then return jsonb_build_object('allowed', true, 'stores', '[]'::jsonb); end if;
  v_z := least(coalesce(p_to, v_last), v_last); v_a := least(coalesce(p_from, v_z - 27), v_z);
  with f as (select sf.* from same_store_from() sf join ct_locations l on l.code = sf.code where l.active and sf.known and sf.code <> '000000' and sf.first_day <= v_z and sf.from_day > v_a),
  p as (select f.code, count(*) n, sum(a.net) net, sum(b.net) ly, sum(a.checks) filter (where a.checks > 0 and b.checks > 0) ck, sum(b.checks) filter (where a.checks > 0 and b.checks > 0) lck from f join sales_day a on a.location_code = f.code and a.day between v_a and v_z and a.net >= 100 and a.day < f.from_day
      join sales_day b on b.location_code = f.code and b.day = a.day - 364 and b.net >= 100 group by 1)
  select jsonb_build_object('allowed', true, 'from', v_a, 'to', v_z, 'history', (select min(day) from ct_sales_day), 'columns', '["store","opened","counts_from","days","net","year_ago","visits","visits_year_ago"]'::jsonb,
    'stores', coalesce(jsonb_agg(jsonb_build_array(f.code, f.first_day, f.from_day, coalesce(p.n, 0), round(p.net), round(p.ly), p.ck, p.lck) order by f.first_day, f.code), '[]'::jsonb)) into v_out from f left join p using (code);
  return v_out;
end $fn$;
revoke all on function public.same_store_from(), public.same_store_from(text), public.comp_periods_of(text, text, date, date, text), public.dunkin_settling(date, date) from public, anon, authenticated;
grant execute on function public.dunkin_settling(date, date) to authenticated, service_role;
grant execute on function public.same_store_from(), public.same_store_from(text), public.comp_periods_of(text, text, date, date, text) to service_role;

-- The other functions, in place, in these words and nowhere else. It stops if one is not the version it was written for
do $do$
declare r record; d text; n integer;
begin
  for r in select * from (values
    (0, 'dunkin_years', $t$from d a join d b on b.c = a.c and b."day" =$t$, $t$from d a join same_store_from() sf on sf.code = a.c and a."day" >= sf.from_day join d b on b.c = a.c and b."day" =$t$, 4),
    (1, 'dunkin_period', $t$from n join j o on o.c = n.c and o.day = n.day - v_y where$t$, $t$from n join same_store_from() sf on sf.code = n.c and n.day >= sf.from_day join j o on o.c = n.c and o.day = n.day - v_y where$t$, 1),
    (2, 'dunkin_period_grid', $t$from a join s y on y.c = a.c and y.day =$t$, $t$from a join same_store_from() sf on sf.code = a.c and a.day >= sf.from_day join s y on y.c = a.c and y.day =$t$, 1),
    (3, 'dunkin_worth', $t$join sd q on q.c = c.c and q.day = case when cmp.gap = -1$t$, $t$join same_store_from() sf on sf.code = c.c and (cmp.gap not in (364, -1) or c.day >= sf.from_day) join sd q on q.c = c.c and q.day = case when cmp.gap = -1$t$, 1),
    (4, 'dunkin_stores_table', $t$from sd a join sd b on b.c = a.c and b.day = a.day - 364$t$, $t$from sd a join same_store_from() sf on sf.code = a.c and a.day >= sf.from_day join sd b on b.c = a.c and b.day = a.day - 364$t$, 1),
    (5, 'dunkin_same_stores', $t$coalesce(s.net >= v_floor and y.net >= v_floor, false) same,$t$, $t$coalesce(s.net >= v_floor and y.net >= v_floor and s.day >= sf.from_day, false) same, coalesce(s.net >= v_floor and y.net >= v_floor and s.day < sf.from_day, false) settle,$t$, 1),
    (6, 'dunkin_same_stores', $t$from s join f using (c) left join s y on y.c = s.c$t$, $t$from s join f using (c) join same_store_from() sf on sf.code = s.c left join s y on y.c = s.c$t$, 1),
    (7, 'dunkin_same_stores', $t$where n.c = s.c and n.same and$t$, $t$where n.c = s.c and (n.same or n.settle) and$t$, 1),
    (8, 'dunkin_same_stores', $t$coalesce(sum(net) filter (where not same and not young), 0) other_net from n$t$, $t$coalesce(sum(net) filter (where not same and not young and not settle), 0) other_net, count(distinct c) filter (where settle) set_n, coalesce(sum(net) filter (where settle), 0) set_net, coalesce(sum(ly) filter (where settle), 0) set_ly from n$t$, 1),
    (9, 'dunkin_same_stores', $t$'ly_net', nm.same_ly + coalesce(pm.gone_ly, 0)$t$, $t$'ly_net', nm.same_ly + nm.set_ly + coalesce(pm.gone_ly, 0)$t$, 1),
    (10, 'dunkin_same_stores', $t$'change', nm.net - nm.same_ly - coalesce(pm.gone_ly, 0)$t$, $t$'change', nm.net - nm.same_ly - nm.set_ly - coalesce(pm.gone_ly, 0)$t$, 1),
    (11, 'dunkin_same_stores', $t$'new', jsonb_build_object('count', nm.new_n,$t$, $t$'settling', jsonb_build_object('count', nm.set_n, 'net', nm.set_net, 'ly_net', nm.set_ly, 'change', nm.set_net - nm.set_ly),
        'new', jsonb_build_object('count', nm.new_n,$t$, 1),
    (12, 'dunkin_labor_time', $t$from f x join f o on o.c = x.c and o.md = x.md$t$, $t$from f x join same_store_from() sf on sf.code = x.c and x.md >= sf.from_day join f o on o.c = x.c and o.md = x.md$t$, 2),
    (13, 'dunkin_labor_between', $t$from d x join d o on o.c = x.c and o.i = x.i and o.k <> 'cur' where$t$, $t$from d x join d o on o.c = x.c and o.i = x.i and o.k <> 'cur' join same_store_from() sf on sf.code = x.c and (o.k <> 'year' or x.day >= sf.from_day) where$t$, 1),
    (14, 'dunkin_hours_between', $t$from sd x join sd o on o.c = x.c and o.i = x.i and o.k <> 'cur' where$t$, $t$from sd x join sd o on o.c = x.c and o.i = x.i and o.k <> 'cur' join same_store_from() sf on sf.code = x.c and (o.k <> 'year' or x.day >= sf.from_day) where$t$, 1),
    (15, 'dunkin_forecast', $t$from sales_day s where s.day between v_made - 364 and v_made - 351$t$, $t$from sales_day s join same_store_from() sf on sf.code = s.location_code and s.day + 364 >= sf.from_day where s.day between v_made - 364 and v_made - 351$t$, 1),
    (16, 'dunkin_forecast', $t$y.day = f.day - 364 and y.net >= 100 left join u$t$, $t$y.day = f.day - 364 and y.net >= 100 and f.day >= same_store_from(f.code) left join u$t$, 1),
    (17, 'dunkin_forecast', $t$group by 1 having count(*) >= 0.9 * (v_me - v_ms + 1)$t$, $t$group by 1 having count(*) >= 0.9 * (v_me - v_ms + 1) and same_store_from(s.location_code) <= v_ms$t$, 1),
    (18, 'goals_make', $t$f0.n / ly.n - 1 dn, f0.c / nullif(ly.c, 0) - 1 dc,$t$, $t$case when same_store_from(l.code) <= ms then f0.n / ly.n - 1 end dn, case when same_store_from(l.code) <= ms then f0.c / nullif(ly.c, 0) - 1 end dc,$t$, 1),
    (19, 'drivers_months', $t$where a.n >= 25 and b.n >= 25$t$, $t$where a.n >= 25 and b.n >= 25 and same_store_from(a.c) <= (a.p || '-01')::date$t$, 1),
    (20, 'insight_visits', $t$join ct_locations l on l.code = x.c where l.active$t$, $t$join ct_locations l on l.code = x.c join same_store_from() sf on sf.code = x.c and x.d >= sf.from_day where l.active$t$, 1),
    (21, 'finding_series', $t$left join q w on w.c = q.c and w.d = q.d - 364 and$t$, $t$left join same_store_from() sf on sf.code = q.c left join q w on w.c = q.c and w.d = q.d - 364 and q.d >= sf.from_day and$t$, 1),
    (22, 'finding_series', $t$left join ct_sales_day w on w.location_code = a.location_code and w.day = a.day - 364 and$t$, $t$left join same_store_from() sf on sf.code = a.location_code left join ct_sales_day w on w.location_code = a.location_code and w.day = a.day - 364 and a.day >= sf.from_day and$t$, 1),
    (23, 'dunkin_orc_store_months', $t$from s left join s y on y.location_code = s.location_code and$t$, $t$from s left join same_store_from() sf on sf.code = s.location_code left join s y on y.location_code = s.location_code and s.d0 >= sf.from_day and$t$, 1),
    (24, 'dunkin_orc_days', $t$left join y on y.location_code = s.location_code and y.day = s.day - 364$t$, $t$left join y on y.location_code = s.location_code and y.day = s.day - 364 and s.day >= same_store_from(s.location_code)$t$, 2),
    (25, 'streaks_make', $t$lateral (select cl.a + 364 - (extract(isodow from cl.a)::int - 1) w) f$t$, $t$lateral (select cl.a + 546 - (extract(isodow from cl.a)::int - 1) w) f$t$, 1)) v(i, fn, a, b, times) order by i loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    n := (length(d) - length(replace(d, r.a, ''))) / length(r.a);
    if n <> r.times then raise exception '% is not the version this file changes: "%" is there % times, not %', r.fn, left(r.a, 80), n, r.times; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $do$;
