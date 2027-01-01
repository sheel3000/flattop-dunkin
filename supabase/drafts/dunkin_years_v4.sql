-- dunkin_years(p_what, p_store): months, weeks and year-over-year for the app. Read-only. Members only, like the other functions.
-- Fourth version (Jan 1, 2027): "whole" and the "last_month" period now go by ct_days_on_file(): a day is on file when at least
-- 80% of the month's busiest day's stores have sales for it; a thinner day (Christmas, or a day that is still loading) counts only
-- when the load's own notes (ct_history_log) say nearly every one of those stores was asked and answered. Before, one store's
-- sales were enough to count a day, so a month read whole while its last day was still coming in. Nothing else changed.
-- Third version (Jan 1, 2027): each month also says "whole" (every day of the month has sales on file), "store_days" (days of trading
-- added over stores) and "net_per_store_day" (sales of those days over their number: the line to read a seasonal trend on, since months
-- differ in days and the number of stores grows). "ly" carries store_days and net_per_store_day too. Nothing else changed.
-- Second version (Jan 1, 2027). What changed, after reading its answers on real history:
--   * the latest month and the latest week are nearly always part-way through. Their "ly" is now cut at the same day a year
--     earlier (month) or 364 days earlier (week), so change and change_pct compare like with like. Such a row says so with
--     "through" (the last day on file) and ly."through".
--   * stores and totals have a fourth period, "last_month": the last whole calendar month. "month" stays the latest month to date,
--     which is one or two days long at the start of a month.
--   * every month and week says how many days it should have ("days_in") next to the days on file ("days"), so a month that is
--     still loading can be told from a whole one.
--   * every store row and the totals always carry all four periods, empty or not, so the shape does not move while history loads.
--   * the plain "change" and "change_pct" of a month or week are given only when both years hold the same number of days
--     (a month may differ by one, for a leap February). While a period is half loaded they are null; "same" is always fair.
--   * a store-day counts as a day of trading only from 100 dollars of net sales. Stores show a few dollars of register tests on
--     scattered days before they open; paired with a full day a year later those made a new store look like same-store growth.
--     The floor is used for days, stores, the same-store pairs and labor percent. Plain totals still hold everything on file.
--
--   p_what   'months'  the last 18 calendar months, each with the same month a year earlier
--            'weeks'   the last 78 weeks (Sunday to Saturday), each with the week 52 weeks earlier
--            'stores'  one row a store: latest month to date, last whole month, latest 3 months and latest 12 months against a year earlier
--            'heat'    one row a store with one value a month, for a store-by-month grid
--            'all'     all four
--   p_store  a store code to look at one store only (months and weeks then describe that store)
--
-- Three kinds of numbers, on purpose:
--   * plain totals (net, checks, labor ...): everything on file for the period, every store.
--   * "ly": the same period a year earlier, everything on file.
--   * "same": same stores AND same days. A store-day counts only when that store had sales on the day and on the matching day
--     a year earlier (same date for months; 364 days earlier, so the same weekday, for weeks). This is the fair comparison:
--     new stores, closed stores and days that are not loaded yet in one of the two years cannot tilt it.
-- Labor percent is labor dollars over net sales on the store-days that have both. Checks come from Crunchtime's daily sales
-- (ct_sales_day.checks), or from the hour-by-hour table for days loaded before that column existed.

create or replace function public.dunkin_years(p_what text default 'all', p_store text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  v_first date; v_last date; v_m0 date; v_m1 date; v_w0 date; v_w1 date; v_days int; v_sd int; v_ld int; v_cut date; v_lm0 date; v_lm1 date;
  j_months jsonb; j_weeks jsonb; j_stores jsonb; j_totals jsonb; j_heat jsonb; v_out jsonb; v_whole boolean;
  v_floor constant numeric := 100;   -- a store-day counts as a day of trading only from this much net sales
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then
    return jsonb_build_object('allowed', false);
  end if;
  if p_what is null or p_what not in ('all', 'months', 'weeks', 'stores', 'heat') then
    return jsonb_build_object('allowed', true, 'what', p_what, 'error', 'what must be all, months, weeks, stores or heat');
  end if;
  select min(s.day), max(s.day), count(distinct s.day), count(*) into v_first, v_last, v_days, v_sd
  from ct_sales_day s join ct_locations l on l.code = s.location_code
  where l.code <> '000000' and s.net >= v_floor and (p_store is null or s.location_code = p_store);
  select count(*) into v_ld from ct_labor_day b join ct_locations l on l.code = b.location_code
  where l.code <> '000000' and (p_store is null or b.location_code = p_store);
  v_out := jsonb_build_object('allowed', true, 'what', p_what, 'store', p_store,
         'loaded', jsonb_build_object('first', v_first, 'last', v_last, 'days', v_days, 'store_days', v_sd, 'labor_store_days', v_ld), 'floor', v_floor);
  if v_last is null then
    return v_out || jsonb_build_object('months', '[]'::jsonb, 'weeks', '[]'::jsonb, 'stores', '[]'::jsonb, 'totals', '{}'::jsonb, 'heat', '[]'::jsonb, 'heat_months', '[]'::jsonb);
  end if;
  v_m1 := date_trunc('month', v_last)::date;  v_m0 := (v_m1 - interval '17 months')::date;
  v_w1 := v_last - extract(dow from v_last)::int;  v_w0 := v_w1 - 77 * 7;
  v_cut := (v_last - interval '1 year')::date;   -- the same day a year earlier: where "ly" stops
  -- the last whole calendar month: the latest month itself when every one of its days is on file (ct_days_on_file), otherwise the month before
  select coalesce(bool_and(f.on_file), false) into v_whole from ct_days_on_file(v_m1, (v_m1 + interval '1 month' - interval '1 day')::date, p_store, v_floor) f;
  if v_whole then v_lm0 := v_m1; else v_lm0 := (v_m1 - interval '1 month')::date; end if;
  v_lm1 := (v_lm0 + interval '1 month' - interval '1 day')::date;

  if p_what in ('all', 'months') then
    with d as (
      select coalesce(s.location_code, b.location_code) c, coalesce(s.day, b.day) "day", s.net,
             coalesce(s.checks, (select sum(h.checks) from ct_hours_day h where s.checks is null and h.location_code = s.location_code and h.day = s.day))::numeric checks,
             b.cost labor
      from (select location_code, day, net, checks from ct_sales_day where day >= (v_m0 - interval '1 year')::date and (p_store is null or location_code = p_store)) s
      full join (select location_code, day, cost from ct_labor_day where day >= (v_m0 - interval '1 year')::date and (p_store is null or location_code = p_store)) b
        on b.location_code = s.location_code and b.day = s.day
      where coalesce(s.location_code, b.location_code) in (select code from ct_locations where code <> '000000')),
    ms as (select generate_series(v_m0::timestamp, v_m1::timestamp, interval '1 month')::date m),
    mm as (select date_trunc('month', "day")::date m, count(distinct "day") filter (where net >= v_floor) days, count(distinct c) filter (where net >= v_floor) stores, count(*) filter (where net >= v_floor) sd, sum(net) filter (where net >= v_floor) net_t, sum(net) net, sum(checks) checks, sum(net) filter (where checks > 0) net_c,
           sum(labor) labor, sum(labor) filter (where net >= v_floor) labor_l, sum(net) filter (where labor is not null and net >= v_floor) net_l from d group by 1),
    my as (select date_trunc('month', "day")::date m, count(distinct "day") filter (where net >= v_floor) days, count(distinct c) filter (where net >= v_floor) stores, count(*) filter (where net >= v_floor) sd, sum(net) filter (where net >= v_floor) net_t, sum(net) net, sum(checks) checks, sum(net) filter (where checks > 0) net_c,
           sum(labor) labor, sum(labor) filter (where net >= v_floor) labor_l, sum(net) filter (where labor is not null and net >= v_floor) net_l from d where "day" <= v_cut group by 1),   -- a year earlier, cut at the same day
    df as (select date_trunc('month', f."day")::date m, count(*) filter (where f.on_file) full_days
           from ct_days_on_file(v_m0, (v_m1 + interval '1 month' - interval '1 day')::date, p_store, v_floor) f group by 1),   -- days of each month that are on file for (nearly) every store
    pair as (select a.c, date_trunc('month', a."day")::date m, a.net, b.net ly_net, a.checks, b.checks ly_checks, a.labor, b.labor ly_labor
             from d a join d b on b.c = a.c and b."day" = (a."day" - interval '1 year')::date
             where a.net >= v_floor and b.net >= v_floor and to_char(a."day", 'MMDD') <> '0229'),
    sm as (select m, count(distinct c) stores, count(*) days, sum(net) net, sum(ly_net) ly_net,
           sum(checks) filter (where checks > 0 and ly_checks > 0) checks, sum(ly_checks) filter (where checks > 0 and ly_checks > 0) ly_checks,
           sum(net) filter (where checks > 0 and ly_checks > 0) net_c, sum(ly_net) filter (where checks > 0 and ly_checks > 0) ly_net_c,
           sum(labor) filter (where labor is not null and ly_labor is not null) labor, sum(ly_labor) filter (where labor is not null and ly_labor is not null) ly_labor,
           sum(net) filter (where labor is not null and ly_labor is not null) net_l, sum(ly_net) filter (where labor is not null and ly_labor is not null) ly_net_l from pair group by 1)
    select coalesce(jsonb_agg(jsonb_build_object('month', to_char(ms.m, 'YYYY-MM'), 'days', coalesce(t.days, 0),
        'days_in', extract(day from (ms.m + interval '1 month' - interval '1 day'))::int,
        'through', case when ms.m = v_m1 and v_last < (v_m1 + interval '1 month' - interval '1 day')::date then v_last end,
        'whole', (coalesce(f.full_days, 0) = extract(day from (ms.m + interval '1 month' - interval '1 day'))::int), 'store_days', coalesce(t.sd, 0), 'net_per_store_day', round(t.net_t / nullif(t.sd, 0), 2),
        'stores', coalesce(t.stores, 0), 'net', round(t.net, 2), 'checks', t.checks, 'avg_check', round(t.net_c / nullif(t.checks, 0), 2),
        'labor', round(t.labor, 2), 'labor_pct', round(100 * t.labor_l / nullif(t.net_l, 0), 1),
        'ly', case when y.m is null then null else jsonb_build_object('month', to_char(y.m, 'YYYY-MM'), 'days', y.days,
        'through', case when ms.m = v_m1 and v_last < (v_m1 + interval '1 month' - interval '1 day')::date then v_cut end,
        'store_days', y.sd, 'net_per_store_day', round(y.net_t / nullif(y.sd, 0), 2),
        'stores', y.stores, 'net', round(y.net, 2), 'checks', y.checks, 'avg_check', round(y.net_c / nullif(y.checks, 0), 2),
        'labor', round(y.labor, 2), 'labor_pct', round(100 * y.labor_l / nullif(y.net_l, 0), 1)) end,
        'change', case when abs(coalesce(t.days, 0) - coalesce(y.days, 0)) <= 1 then round(t.net - y.net, 2) end,
        'change_pct', case when abs(coalesce(t.days, 0) - coalesce(y.days, 0)) <= 1 then round(100 * (t.net - y.net) / nullif(y.net, 0), 1) end,
        'same', case when s.m is null then null else jsonb_build_object('stores', s.stores, 'days', s.days, 'net', round(s.net, 2), 'ly_net', round(s.ly_net, 2),
        'change', round(s.net - s.ly_net, 2), 'change_pct', round(100 * (s.net - s.ly_net) / nullif(s.ly_net, 0), 1),
        'checks', s.checks, 'ly_checks', s.ly_checks, 'checks_pct', round(100 * (s.checks - s.ly_checks) / nullif(s.ly_checks, 0), 1),
        'avg_check', round(s.net_c / nullif(s.checks, 0), 2), 'ly_avg_check', round(s.ly_net_c / nullif(s.ly_checks, 0), 2),
        'labor', round(s.labor, 2), 'ly_labor', round(s.ly_labor, 2),
        'labor_pct', round(100 * s.labor / nullif(s.net_l, 0), 1), 'ly_labor_pct', round(100 * s.ly_labor / nullif(s.ly_net_l, 0), 1)) end) order by ms.m), '[]'::jsonb)
    into j_months
    from ms left join mm t on t.m = ms.m left join my y on y.m = (ms.m - interval '1 year')::date left join sm s on s.m = ms.m left join df f on f.m = ms.m;
    v_out := v_out || jsonb_build_object('months', j_months);
  end if;

  if p_what in ('all', 'weeks') then
    with d as (
      select coalesce(s.location_code, b.location_code) c, coalesce(s.day, b.day) "day", s.net,
             coalesce(s.checks, (select sum(h.checks) from ct_hours_day h where s.checks is null and h.location_code = s.location_code and h.day = s.day))::numeric checks,
             b.cost labor
      from (select location_code, day, net, checks from ct_sales_day where day >= v_w0 - 364 and (p_store is null or location_code = p_store)) s
      full join (select location_code, day, cost from ct_labor_day where day >= v_w0 - 364 and (p_store is null or location_code = p_store)) b
        on b.location_code = s.location_code and b.day = s.day
      where coalesce(s.location_code, b.location_code) in (select code from ct_locations where code <> '000000')),
    ws as (select generate_series(v_w0::timestamp, v_w1::timestamp, interval '7 days')::date w),
    wk as (select ("day" - extract(dow from "day")::int) w, count(distinct "day") filter (where net >= v_floor) days, count(distinct c) filter (where net >= v_floor) stores, sum(net) net, sum(checks) checks, sum(net) filter (where checks > 0) net_c,
           sum(labor) labor, sum(labor) filter (where net >= v_floor) labor_l, sum(net) filter (where labor is not null and net >= v_floor) net_l from d group by 1),
    wy as (select ("day" - extract(dow from "day")::int) w, count(distinct "day") filter (where net >= v_floor) days, count(distinct c) filter (where net >= v_floor) stores, sum(net) net, sum(checks) checks, sum(net) filter (where checks > 0) net_c,
           sum(labor) labor, sum(labor) filter (where net >= v_floor) labor_l, sum(net) filter (where labor is not null and net >= v_floor) net_l from d where "day" <= v_last - 364 group by 1),   -- 52 weeks earlier, cut at the same weekday
    pair as (select a.c, (a."day" - extract(dow from a."day")::int) w, a.net, b.net ly_net, a.checks, b.checks ly_checks, a.labor, b.labor ly_labor
             from d a join d b on b.c = a.c and b."day" = a."day" - 364
             where a.net >= v_floor and b.net >= v_floor),
    sw as (select w, count(distinct c) stores, count(*) days, sum(net) net, sum(ly_net) ly_net,
           sum(checks) filter (where checks > 0 and ly_checks > 0) checks, sum(ly_checks) filter (where checks > 0 and ly_checks > 0) ly_checks,
           sum(net) filter (where checks > 0 and ly_checks > 0) net_c, sum(ly_net) filter (where checks > 0 and ly_checks > 0) ly_net_c,
           sum(labor) filter (where labor is not null and ly_labor is not null) labor, sum(ly_labor) filter (where labor is not null and ly_labor is not null) ly_labor,
           sum(net) filter (where labor is not null and ly_labor is not null) net_l, sum(ly_net) filter (where labor is not null and ly_labor is not null) ly_net_l from pair group by 1)
    select coalesce(jsonb_agg(jsonb_build_object('week_start', ws.w, 'week_end', ws.w + 6, 'days', coalesce(t.days, 0), 'days_in', 7,
        'through', case when ws.w = v_w1 and v_last < v_w1 + 6 then v_last end,
        'stores', coalesce(t.stores, 0), 'net', round(t.net, 2), 'checks', t.checks, 'avg_check', round(t.net_c / nullif(t.checks, 0), 2),
        'labor', round(t.labor, 2), 'labor_pct', round(100 * t.labor_l / nullif(t.net_l, 0), 1),
        'ly', case when y.w is null then null else jsonb_build_object('week_start', y.w, 'days', y.days,
        'through', case when ws.w = v_w1 and v_last < v_w1 + 6 then v_last - 364 end,
        'stores', y.stores, 'net', round(y.net, 2), 'checks', y.checks, 'avg_check', round(y.net_c / nullif(y.checks, 0), 2),
        'labor', round(y.labor, 2), 'labor_pct', round(100 * y.labor_l / nullif(y.net_l, 0), 1)) end,
        'change', case when coalesce(t.days, 0) = coalesce(y.days, 0) then round(t.net - y.net, 2) end,
        'change_pct', case when coalesce(t.days, 0) = coalesce(y.days, 0) then round(100 * (t.net - y.net) / nullif(y.net, 0), 1) end,
        'same', case when s.w is null then null else jsonb_build_object('stores', s.stores, 'days', s.days, 'net', round(s.net, 2), 'ly_net', round(s.ly_net, 2),
        'change', round(s.net - s.ly_net, 2), 'change_pct', round(100 * (s.net - s.ly_net) / nullif(s.ly_net, 0), 1),
        'checks', s.checks, 'ly_checks', s.ly_checks, 'checks_pct', round(100 * (s.checks - s.ly_checks) / nullif(s.ly_checks, 0), 1),
        'avg_check', round(s.net_c / nullif(s.checks, 0), 2), 'ly_avg_check', round(s.ly_net_c / nullif(s.ly_checks, 0), 2),
        'labor', round(s.labor, 2), 'ly_labor', round(s.ly_labor, 2),
        'labor_pct', round(100 * s.labor / nullif(s.net_l, 0), 1), 'ly_labor_pct', round(100 * s.ly_labor / nullif(s.ly_net_l, 0), 1)) end) order by ws.w), '[]'::jsonb)
    into j_weeks
    from ws left join wk t on t.w = ws.w left join wy y on y.w = ws.w - 364 left join sw s on s.w = ws.w;
    v_out := v_out || jsonb_build_object('weeks', j_weeks);
  end if;

  if p_what in ('all', 'stores') then
    with d as (
      select coalesce(s.location_code, b.location_code) c, coalesce(s.day, b.day) "day", s.net,
             coalesce(s.checks, (select sum(h.checks) from ct_hours_day h where s.checks is null and h.location_code = s.location_code and h.day = s.day))::numeric checks,
             b.cost labor
      from (select location_code, day, net, checks from ct_sales_day where day >= (v_m1 - interval '23 months')::date and (p_store is null or location_code = p_store)) s
      full join (select location_code, day, cost from ct_labor_day where day >= (v_m1 - interval '23 months')::date and (p_store is null or location_code = p_store)) b
        on b.location_code = s.location_code and b.day = s.day
      where coalesce(s.location_code, b.location_code) in (select code from ct_locations where code <> '000000')),
    pr as (select * from (values ('month', v_m1, v_last), ('last_month', v_lm0, v_lm1), ('quarter', (v_m1 - interval '2 months')::date, v_last), ('year', (v_m1 - interval '11 months')::date, v_last)) v(k, f, t)),
    al as (select cs.c, pr.k, count(*) filter (where d.net >= v_floor) days_all, round(sum(d.net), 2) net_all
           from (select distinct c from d) cs cross join pr left join d on d.c = cs.c and d."day" >= pr.f and d."day" <= pr.t group by 1, 2),   -- every store has every period, empty or not
    pair as (select a.c, a."day", a.net, b.net ly_net, a.checks, b.checks ly_checks, a.labor, b.labor ly_labor
             from d a join d b on b.c = a.c and b."day" = (a."day" - interval '1 year')::date
             where a."day" >= least((v_m1 - interval '11 months')::date, v_lm0) and a.net >= v_floor and b.net >= v_floor and to_char(a."day", 'MMDD') <> '0229'),
    sp as (select pair.c, pr.k, 1 stores, count(*) days, sum(net) net, sum(ly_net) ly_net,
           sum(checks) filter (where checks > 0 and ly_checks > 0) checks, sum(ly_checks) filter (where checks > 0 and ly_checks > 0) ly_checks,
           sum(net) filter (where checks > 0 and ly_checks > 0) net_c, sum(ly_net) filter (where checks > 0 and ly_checks > 0) ly_net_c,
           sum(labor) filter (where labor is not null and ly_labor is not null) labor, sum(ly_labor) filter (where labor is not null and ly_labor is not null) ly_labor,
           sum(net) filter (where labor is not null and ly_labor is not null) net_l, sum(ly_net) filter (where labor is not null and ly_labor is not null) ly_net_l from pair join pr on pair."day" >= pr.f and pair."day" <= pr.t group by 1, 2),
    st as (select al.c, jsonb_object_agg(al.k, jsonb_build_object('net_all', al.net_all, 'days_all', al.days_all) || case when s.c is null then jsonb_build_object('days', 0) else jsonb_build_object('stores', s.stores, 'days', s.days, 'net', round(s.net, 2), 'ly_net', round(s.ly_net, 2),
        'change', round(s.net - s.ly_net, 2), 'change_pct', round(100 * (s.net - s.ly_net) / nullif(s.ly_net, 0), 1),
        'checks', s.checks, 'ly_checks', s.ly_checks, 'checks_pct', round(100 * (s.checks - s.ly_checks) / nullif(s.ly_checks, 0), 1),
        'avg_check', round(s.net_c / nullif(s.checks, 0), 2), 'ly_avg_check', round(s.ly_net_c / nullif(s.ly_checks, 0), 2),
        'labor', round(s.labor, 2), 'ly_labor', round(s.ly_labor, 2),
        'labor_pct', round(100 * s.labor / nullif(s.net_l, 0), 1), 'ly_labor_pct', round(100 * s.ly_labor / nullif(s.ly_net_l, 0), 1)) - 'stores' end) o
           from al left join sp s on s.c = al.c and s.k = al.k group by 1),
    tt as (select k, count(*) stores, sum(days) days, sum(net) net, sum(ly_net) ly_net, sum(checks) checks, sum(ly_checks) ly_checks, sum(net_c) net_c, sum(ly_net_c) ly_net_c,
                  sum(labor) labor, sum(ly_labor) ly_labor, sum(net_l) net_l, sum(ly_net_l) ly_net_l from sp group by 1)
    select coalesce((select jsonb_agg(jsonb_build_object('code', l.code, 'name', l.name, 'city', l.city, 'state', l.state, 'open', l.active) || st.o order by l.name)
                     from st join ct_locations l on l.code = st.c), '[]'::jsonb),
           coalesce((select jsonb_object_agg(pr.k, case when s.k is null then jsonb_build_object('stores', 0, 'days', 0) else jsonb_build_object('stores', s.stores, 'days', s.days, 'net', round(s.net, 2), 'ly_net', round(s.ly_net, 2),
        'change', round(s.net - s.ly_net, 2), 'change_pct', round(100 * (s.net - s.ly_net) / nullif(s.ly_net, 0), 1),
        'checks', s.checks, 'ly_checks', s.ly_checks, 'checks_pct', round(100 * (s.checks - s.ly_checks) / nullif(s.ly_checks, 0), 1),
        'avg_check', round(s.net_c / nullif(s.checks, 0), 2), 'ly_avg_check', round(s.ly_net_c / nullif(s.ly_checks, 0), 2),
        'labor', round(s.labor, 2), 'ly_labor', round(s.ly_labor, 2),
        'labor_pct', round(100 * s.labor / nullif(s.net_l, 0), 1), 'ly_labor_pct', round(100 * s.ly_labor / nullif(s.ly_net_l, 0), 1)) end) from pr left join tt s on s.k = pr.k), '{}'::jsonb)
    into j_stores, j_totals;
    v_out := v_out || jsonb_build_object('stores', j_stores, 'totals', j_totals, 'periods', jsonb_build_object(
           'month', jsonb_build_object('from', v_m1, 'to', v_last),
           'last_month', jsonb_build_object('from', v_lm0, 'to', v_lm1),
           'quarter', jsonb_build_object('from', (v_m1 - interval '2 months')::date, 'to', v_last),
           'year', jsonb_build_object('from', (v_m1 - interval '11 months')::date, 'to', v_last)));
  end if;

  if p_what in ('all', 'heat') then
    with d as (
      select coalesce(s.location_code, b.location_code) c, coalesce(s.day, b.day) "day", s.net,
             coalesce(s.checks, (select sum(h.checks) from ct_hours_day h where s.checks is null and h.location_code = s.location_code and h.day = s.day))::numeric checks,
             b.cost labor
      from (select location_code, day, net, checks from ct_sales_day where day >= (v_m0 - interval '1 year')::date and (p_store is null or location_code = p_store)) s
      full join (select location_code, day, cost from ct_labor_day where day >= (v_m0 - interval '1 year')::date and (p_store is null or location_code = p_store)) b
        on b.location_code = s.location_code and b.day = s.day
      where coalesce(s.location_code, b.location_code) in (select code from ct_locations where code <> '000000')),
    ms as (select generate_series(v_m0::timestamp, v_m1::timestamp, interval '1 month')::date m),
    mm as (select c, date_trunc('month', "day")::date m, count(*) filter (where net >= v_floor) days, sum(net) net, sum(checks) checks, sum(net) filter (where checks > 0) net_c,
           sum(labor) labor, sum(labor) filter (where net >= v_floor) labor_l, sum(net) filter (where labor is not null and net >= v_floor) net_l from d where "day" >= v_m0 group by 1, 2),
    pair as (select a.c, date_trunc('month', a."day")::date m, a.net, b.net ly_net
             from d a join d b on b.c = a.c and b."day" = (a."day" - interval '1 year')::date
             where a."day" >= v_m0 and a.net >= v_floor and b.net >= v_floor and to_char(a."day", 'MMDD') <> '0229'),
    sm as (select c, m, sum(net) net, sum(ly_net) ly_net from pair group by 1, 2),
    cs as (select distinct c from mm),
    cell as (select cs.c, ms.m, t.days, t.net, t.checks, t.labor_l, t.net_l, s.net s_net, s.ly_net
             from cs cross join ms left join mm t on t.c = cs.c and t.m = ms.m left join sm s on s.c = cs.c and s.m = ms.m),
    row_ as (select c, jsonb_agg(round(net, 2) order by m) net, jsonb_agg(coalesce(days, 0) order by m) days, jsonb_agg(checks order by m) checks,
                    jsonb_agg(round(100 * labor_l / nullif(net_l, 0), 1) order by m) labor_pct,
                    jsonb_agg(round(100 * (s_net - ly_net) / nullif(ly_net, 0), 1) order by m) change_pct from cell group by 1)
    select coalesce(jsonb_agg(jsonb_build_object('code', l.code, 'name', l.name, 'city', l.city, 'state', l.state, 'open', l.active,
             'net', r.net, 'days', r.days, 'checks', r.checks, 'labor_pct', r.labor_pct, 'change_pct', r.change_pct) order by l.name), '[]'::jsonb)
    into j_heat
    from row_ r join ct_locations l on l.code = r.c;
    v_out := v_out || jsonb_build_object('heat', j_heat,
           'heat_months', (select jsonb_agg(to_char(m, 'YYYY-MM') order by m) from generate_series(v_m0::timestamp, v_m1::timestamp, interval '1 month') m));
  end if;

  return v_out;
end
$function$;

revoke all on function public.dunkin_years(text, text) from public, anon;
grant execute on function public.dunkin_years(text, text) to authenticated;

