-- Every page and finding that reads visits takes them from sales_day (20270103060000_visits_source.sql). Each function is changed in place, in the words below and nowhere else, and the whole
-- file stops if a function is not the version it was written for.
-- On the way: the Home page's visits for the day and the store pages' daily visits came from Crunchtime's count by the hour, a third count. They are the same one now.
-- The forecast is still made on Crunchtime's count (staffing and the live donut test stand on it). Its year-ago side reads checks_ct_now, so it stays level when last year's days cross
-- February 22, 2026. Where a forecast is shown, or a goal is made from it, it is turned into visits with visits_scale.
-- Left as they were: donut_expect, donut_money_refresh, dunkin_donut_pilot, order_guide_store, schedule_forecast, forecast_keep, forecast_score, offers_bring_make, addons_make, menu_stores_make,
-- use_check (each holds Crunchtime's count only against itself, on one side of the change), and what reads ct_hours_day or Oracle's own tables (no change in those).
do $do$
declare r record; d text; n integer;
begin
  for r in select * from (values
    (0, 'comp_periods', $t$join ct_sales_day n on$t$, $t$join sales_day n on$t$, 1),
    (1, 'comp_periods', $t$join ct_sales_day y on$t$, $t$join sales_day y on$t$, 1),
    (2, 'dunkin_period', $t$from ct_sales_day s join st on st.c = s.location_code where s.net is not null$t$, $t$from sales_day s join st on st.c = s.location_code where s.net is not null$t$, 1),
    (3, 'dunkin_period_grid', $t$from ct_sales_day s join st$t$, $t$from sales_day s join st$t$, 1),
    (4, 'dunkin_years', $t$select location_code, day, net, checks from ct_sales_day$t$, $t$select location_code, day, net, checks from sales_day$t$, 4),
    (5, 'dunkin_worth', $t$from ct_sales_day s join st on st.c = s.location_code cross join v$t$, $t$from sales_day s join st on st.c = s.location_code cross join v$t$, 1),
    (6, 'dunkin_worth', $t$coalesce((select sum(h.checks) from ct_hours_day h join st on st.c = h.location_code where h.day = v.d), sum(sd.tx) filter (where sd.tx > 0))$t$, $t$sum(sd.tx) filter (where sd.tx > 0)$t$, 1),
    (7, 'dunkin_worth', $t$coalesce((select round(sum(h.amount), 2) from ct_hours_day h join st on st.c = h.location_code where h.day = v.d), round(sum(sd.net) filter (where sd.tx > 0), 2))$t$, $t$round(sum(sd.net) filter (where sd.tx > 0), 2)$t$, 1),
    (8, 'dunkin_stores_table', $t$from ct_sales_day s join st on st.c = s.location_code cross join v$t$, $t$from sales_day s join st on st.c = s.location_code cross join v$t$, 1),
    (9, 'dunkin_items_span', $t$from ct_sales_day s join ct_locations l$t$, $t$from sales_day s join ct_locations l$t$, 1),
    (10, 'dunkin_labor_time', $t$select location_code, day, net, checks from ct_sales_day$t$, $t$select location_code, day, net, checks from sales_day$t$, 1),
    (11, 'dunkin_labor_signs', $t$from ct_labor_used b join ct_sales_day s on$t$, $t$from ct_labor_used b join sales_day s on$t$, 1),
    (12, 'dunkin_quality', $t$from ct_sales_day where day > z - 182 and net > 0 and checks > 0$t$, $t$from sales_day where day > z - 182 and net > 0 and checks > 0$t$, 1),
    (13, 'dunkin_quality', $t$from ct_sales_day where net > 0 and checks > 0 and day > z - 760$t$, $t$from sales_day where net > 0 and checks > 0 and day > z - 760$t$, 1),
    (14, 'dunkin_quality_span', $t$from ct_sales_day s join ct_locations l on$t$, $t$from sales_day s join ct_locations l on$t$, 1),
    (15, 'dunkin_reviews', $t$from public.ct_sales_day x where x.day > d - 364$t$, $t$from public.sales_day x where x.day > d - 364$t$, 1),
    (16, 'dunkin_history', $t$(select h.location_code, h.day, sum(h.checks) c, round(sum(h.amount), 2) a from ct_hours_day h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day >= (select d0 from w) group by 1, 2)$t$, $t$(select s.location_code, s.day, s.checks c, round(s.net, 2) a from sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.checks > 0 and exists (select 1 from ct_hours_day h where h.location_code = s.location_code and h.day = s.day) and s.day >= (select d0 from w))$t$, 1),
    (17, 'dunkin_history_days', $t$(select h.location_code, h.day, sum(h.checks) c, round(sum(h.amount), 2) a from ct_hours_day h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day >= (select d1 from w) and h.day <= (select d2 from w) group by 1, 2)$t$, $t$(select s.location_code, s.day, s.checks c, round(s.net, 2) a from sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.checks > 0 and exists (select 1 from ct_hours_day h where h.location_code = s.location_code and h.day = s.day) and s.day >= (select d1 from w) and s.day <= (select d2 from w))$t$, 1),
    (18, 'insight_broke', $t$m
        from ct_sales_day s join ct_locations l$t$, $t$m
        from sales_day s join ct_locations l$t$, 1),
    (19, 'insight_opened', $t$s.checks::float8 v from ct_sales_day s$t$, $t$s.checks::float8 v from sales_day s$t$, 1),
    (20, 'insight_new_stores', $t$s.checks::float8 v from ct_sales_day s$t$, $t$s.checks::float8 v from sales_day s$t$, 1),
    (21, 'insight_labor', $t$from sp join ct_sales_day s on$t$, $t$from sp join sales_day s on$t$, 1),
    (22, 'insight_labor_file', $t$from sp join ct_sales_day s on$t$, $t$from sp join sales_day s on$t$, 1),
    (23, 'insight_bacon', $t$from id join ct_sales_day s on$t$, $t$from id join sales_day s on$t$, 1),
    (24, 'insight_bacon', $t$v from ct_sales_day where day > v_to - 182$t$, $t$v from sales_day where day > v_to - 182$t$, 1),
    (25, 'finding_series', $t$from ct_labor_used b join ct_sales_day a on$t$, $t$from ct_labor_used b join sales_day a on$t$, 1),
    (26, 'finding_read', $t$avg(a.checks)::float8 v from ct_sales_day a$t$, $t$avg(a.checks)::float8 v from sales_day a$t$, 1),
    (27, 'wx_effects_refresh', $t$h.plain from ct_sales_day s join h$t$, $t$h.plain from sales_day s join h$t$, 1),
    (28, 'goals_make', $t$d.checks::float8 c from ct_sales_day d$t$, $t$d.checks::float8 c from sales_day d$t$, 2),
    (29, 'goals_make', $t$sum(d.checks)::float8 c from ct_sales_day d$t$, $t$sum(d.checks)::float8 c from sales_day d$t$, 1),
    (30, 'goals_make', $t$k.checks[i]::float8 c,$t$, $t$k.checks[i]::float8 * coalesce((select vs.now_k from visits_scale vs where vs.location_code = k.code), 1)::float8 c,$t$, 1),
    (31, 'email_daily_data', $t$from ct_sales_day a, v where a.day = v.d and$t$, $t$from sales_day a, v where a.day = v.d and$t$, 1),
    (32, 'email_daily_data', $t$from ct_sales_day a, v where a.day = v.d - 7 and$t$, $t$from sales_day a, v where a.day = v.d - 7 and$t$, 1),
    (33, 'email_weekly_data', $t$from ct_sales_day a, v where a.day between v.ps and v.e$t$, $t$from sales_day a, v where a.day between v.ps and v.e$t$, 1),
    (34, 'forecast_run', $t$x.checks::float8 as c, x.net::float8 as n from ct_sales_day x$t$, $t$x.checks_ct_now as c, x.net::float8 as n from sales_day x$t$, 1),
    (35, 'forecast_run', $t$and x.checks > 0 and$t$, $t$and x.checks_ct > 0 and$t$, 1),
    (36, 'forecast_fit_make', $t$ln(x.checks::float8) as c,$t$, $t$ln(x.checks_ct_now) as c,$t$, 1),
    (37, 'forecast_fit_make', $t$from ct_sales_day x join cal$t$, $t$from sales_day x join cal$t$, 1),
    (38, 'forecast_fit_make', $t$and x.checks > 0 and$t$, $t$and x.checks_ct > 0 and$t$, 1),
    (39, 'dunkin_forecast', $t$select f.* from forecast_days(v_last - 27, v_last) f where f.ahead = 1$t$, $t$select f.code, f.day, f.net, f.net_lo, f.net_hi, f.checks * coalesce(vs.now_k, 1)::real as checks, f.checks_lo * coalesce(vs.now_k, 1)::real as checks_lo, f.checks_hi * coalesce(vs.now_k, 1)::real as checks_hi from forecast_days(v_last - 27, v_last) f left join visits_scale vs on vs.location_code = f.code where f.ahead = 1$t$, 1),
    (40, 'dunkin_forecast', $t$as ac from f join ct_sales_day s$t$, $t$as ac from f join sales_day s$t$, 1),
    (41, 'dunkin_forecast', $t$s.checks::float8 as c from ct_sales_day s$t$, $t$s.checks::float8 as c from sales_day s$t$, 1),
    (42, 'dunkin_forecast', $t$k.checks[i]::float8 as c,$t$, $t$k.checks[i]::float8 * coalesce((select vs.now_k from visits_scale vs where vs.location_code = k.code), 1)::float8 as c,$t$, 1)) v(i, fn, a, b, times) order by i loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    n := (length(d) - length(replace(d, r.a, ''))) / length(r.a);
    if n <> r.times then raise exception '% is not the version this file changes: "%" is there % times, not %', r.fn, left(r.a, 80), n, r.times; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $do$;
