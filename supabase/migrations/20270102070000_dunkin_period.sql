-- Any stretch of days added up in the database: a day, a week, a month, a range, a whole year. Two functions, both new; nothing else changes.
-- dunkin_period: p_from to p_to, next to the stretch a year before (p_year_from, p_year_to) and the one just before (p_prev_from, p_prev_to; left out when there is none to read, such as for most of a year).
--   stores.cur, stores.year, stores.prev: one row a store with everything on file in that stretch (columns: "columns").
--   same.year, same.prev: one row a store over the days it has on both sides (columns: "same_columns"). Same store, same day, $100 or more on both sides. Two days are the
--   same day when they are as far into their own stretch: the page sends 364 days back for a day, a week and a range, and the 1st of the month for a month, so the one rule
--   gives "same weekday" and "same date".
--   days: one row a day of p_from to p_to.
--   Added up as float8 and rounded to the cent once at the end, which is what keeps a whole year next to the year before under a second.
--   Labor is ct_labor_used (the punches the Labor page leaves out are left out here too); its share counts a store's day only with hours worked and $100 or more in sales.
--   Checks are the sales feed's own count (ct_sales_day.checks); the average check is over the days that have one.
--   Food is what was billed on the days of the stretch (ct_food_day). food_ok says a store can have a share of sales: it has bills, and at most two of the days are short of sales,
--   the food cost page's own rule, so a whole month reads the same here and there.
-- dunkin_period_grid: one number for every store against every day, week (Monday) or month of a stretch, for the heat maps: sales, checks, labor share, or the change on a year before.
-- Row-by-row joins are off for both: the planner guesses the same-day match at one row, and on some stretches (three months next to three) that guess cost 85 seconds instead of 0.3.
-- Nothing is averaged from averages: every share and average is a sum over a sum.
create or replace function public.dunkin_period(p_from date, p_to date, p_year_from date default null, p_year_to date default null, p_prev_from date default null, p_prev_to date default null, p_codes text[] default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '32MB' set enable_nestloop to 'off' as $function$
declare v_out jsonb; v_floor constant float8 := 100; v_yf date; v_yt date; v_pf date; v_pt date; v_y int; v_p int;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then return jsonb_build_object('allowed', true, 'error', 'a first and a last day are needed, at most three years apart'); end if;
  v_yf := coalesce(p_year_from, p_from - 364); v_yt := coalesce(p_year_to, v_yf + (p_to - p_from)); v_pf := p_prev_from; v_pt := coalesce(p_prev_to, v_pf + (p_to - p_from));
  v_y := p_from - v_yf; v_p := p_from - v_pf;
  with st as materialized (select code c from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))),
  w(k, a, z) as materialized (values ('cur', p_from, p_to), ('year', v_yf, v_yt), ('prev', v_pf, v_pt)),
  s as materialized (select s.location_code c, s.day, s.net::float8 net, coalesce(s.checks, 0)::float8 tx, coalesce(s.comps, 0)::float8 comps, coalesce(s.voids, 0)::float8 voids, coalesce(s.void_count, 0)::float8 vn, coalesce(s.over_short, 0)::float8 os, coalesce(s.deposits, 0) <> 0 keyed
         from ct_sales_day s join st on st.c = s.location_code where s.net is not null and (s.day between p_from and p_to or s.day between v_yf and v_yt or s.day between v_pf and v_pt)),
  b as materialized (select b.location_code c, b.day, (coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0))::float8 hours, coalesce(b.ot_hours, 0)::float8 ot, coalesce(b.cost, 0)::float8 cost, coalesce(b.open_punches, 0) op
         from ct_labor_used b join st on st.c = b.location_code where b.day between p_from and p_to or b.day between v_yf and v_yt or b.day between v_pf and v_pt),
  ld as materialized (select day from b where hours > 0 group by 1),
  -- a store's day with its sales and its labor side by side, also a day with only one of them
  j as materialized (select coalesce(s.c, b.c) c, coalesce(s.day, b.day) as day, s.net, s.tx, s.comps, s.voids, s.vn, s.os, s.keyed, b.hours, b.ot, b.cost, b.op, (s.net >= v_floor) is true traded, (s.net >= v_floor and b.hours > 0) is true ok from s full join b on b.c = s.c and b.day = s.day),
  sdy as materialized (select day from s where net >= v_floor group by 1),
  t as materialized (select w.k, j.c, sum(j.net) net, count(*) filter (where traded) days, sum(tx) filter (where tx > 0) tx, sum(net) filter (where tx > 0) txn, sum(comps) comps, sum(voids) voids, sum(vn) vn, sum(os) filter (where keyed) cash, count(*) filter (where keyed) keyed,
           count(*) filter (where traded and ld.day is not null) due, sum(cost) cost, sum(hours) hours, sum(ot) ot, sum(op) op, sum(cost) filter (where ok) lc, sum(net) filter (where ok) ln, sum(hours) filter (where ok) lh, count(*) filter (where ok) lo_n
         from w join j on j.day between w.a and w.z left join ld on ld.day = j.day group by 1, 2),
  f as (select w.k, x.location_code c, sum(x.food) food, sum(x.paper) paper, sum(x.purchases) bought, sum(x.bills) bills from w join ct_food_day x on x.day between w.a and w.z join st on st.c = x.location_code group by 1, 2),
  r as (select w.k, st.c, t.net, coalesce(t.days, 0) days, t.tx, t.txn, t.comps, t.voids, t.vn, t.cash, coalesce(t.keyed, 0) keyed, t.cost, t.hours, t.ot, t.op, t.lc, t.ln, t.lh, coalesce(t.lo_n, 0) lo_n, coalesce(t.due, 0) due,
           f.food, f.paper, f.bought, f.bills, (f.bought > 0 and t.net > 0 and t.days >= greatest(1, w.z - w.a - 1)) is true fok
         from w cross join st left join t on t.k = w.k and t.c = st.c left join f on f.k = w.k and f.c = st.c
         where t.c is not null or f.c is not null),
  -- the same store on the same day, on both sides
  q(k) as (values ('year'), ('prev')),
  n as materialized (select * from j where day between p_from and p_to and traded),
  m as materialized (
    select 'year' k, n.c, n.day, n.net cur, o.net was, n.tx ct, o.tx wt, n.tx > 0 and o.tx > 0 both_tx, n.ok and o.ok both_l, n.cost nc, o.cost oc, n.hours nh, o.hours oh, n.ot nt, o.ot ot
      from n join j o on o.c = n.c and o.day = n.day - v_y where o.day between v_yf and v_yt and o.traded
    union all select 'prev', n.c, n.day, n.net cur, o.net was, n.tx ct, o.tx wt, n.tx > 0 and o.tx > 0 both_tx, n.ok and o.ok both_l, n.cost nc, o.cost oc, n.hours nh, o.hours oh, n.ot nt, o.ot ot
      from n join j o on o.c = n.c and o.day = n.day - v_p where o.day between v_pf and v_pt and o.traded),
  ms as (select k, c, count(*) days, sum(cur) cur, sum(was) was, sum(ct) filter (where both_tx) ct, sum(wt) filter (where both_tx) wt, sum(cur) filter (where both_tx) cn, sum(was) filter (where both_tx) wn,
           count(*) filter (where both_l) ldays, sum(nc) filter (where both_l) nc, sum(cur) filter (where both_l) nln, sum(oc) filter (where both_l) oc, sum(was) filter (where both_l) oln, sum(nh) filter (where both_l) nh, sum(oh) filter (where both_l) oh, sum(nt) filter (where both_l) nt, sum(ot) filter (where both_l) ot from m group by 1, 2),
  dd as (select day, sum(net) net, count(*) filter (where traded) stores, sum(tx) filter (where tx > 0) tx, sum(net) filter (where tx > 0) txn, sum(cost) filter (where ok) lc, sum(net) filter (where ok) ln, sum(hours) filter (where ok) lh, sum(ot) ot from j where day between p_from and p_to and net is not null group by 1),
  dy as (select day, count(*) stores, sum(cur) cur, sum(was) was from m where k = 'year' group by 1),
  da as (select day + v_y as day, sum(net) net from j where day between v_yf and v_yt and net is not null group by 1)
  select jsonb_build_object('allowed', true, 'floor', v_floor, 'from', p_from, 'to', p_to, 'year', jsonb_build_object('from', v_yf, 'to', v_yt), 'prev', jsonb_build_object('from', v_pf, 'to', v_pt),
    -- how many days each stretch has on file, and the first day anything is on file, so a stretch that isn't whole says so
    'on_file', (select jsonb_object_agg(w.k, jsonb_build_object('sales', (select count(*) from sdy where sdy.day between w.a and w.z), 'labor', (select count(*) from ld where ld.day between w.a and w.z))) from w),
    'first', jsonb_build_object('sales', (select min(day) from ct_sales_day), 'labor', (select min(day) from ct_labor_day), 'food', (select min(day) from ct_food_day)),
    'columns', '["store","net","days","checks","checks_net","comps","voids","void_count","cash","cash_days","labor","hours","ot","open","share_labor","share_net","share_hours","labor_days","labor_due","food","paper","bought","bills","food_ok"]'::jsonb,
    'stores', (select jsonb_object_agg(w.k, (select coalesce(jsonb_agg(jsonb_build_array(r.c, round(r.net::numeric, 2), r.days, r.tx, round(r.txn::numeric, 2), round(r.comps::numeric, 2), round(abs(r.voids)::numeric, 2), r.vn, round(r.cash::numeric, 2), r.keyed, round(r.cost::numeric, 2), round(r.hours::numeric, 2), round(r.ot::numeric, 2), r.op, round(r.lc::numeric, 2), round(r.ln::numeric, 2), round(r.lh::numeric, 2), r.lo_n, r.due,
        round(r.food::numeric, 2), round(r.paper::numeric, 2), round(r.bought::numeric, 2), r.bills, case when r.fok then 1 else 0 end) order by r.c), '[]'::jsonb) from r where r.k = w.k)) from w),
    'same_columns', '["store","days","cur","was","cur_checks","was_checks","cur_checks_net","was_checks_net","labor_days","cur_labor","cur_labor_net","was_labor","was_labor_net","cur_hours","was_hours","cur_ot","was_ot"]'::jsonb,
    'same', (select jsonb_object_agg(q.k, (select coalesce(jsonb_agg(jsonb_build_array(ms.c, ms.days, round(ms.cur::numeric, 2), round(ms.was::numeric, 2), ms.ct, ms.wt, round(ms.cn::numeric, 2), round(ms.wn::numeric, 2), ms.ldays, round(ms.nc::numeric, 2), round(ms.nln::numeric, 2), round(ms.oc::numeric, 2), round(ms.oln::numeric, 2), round(ms.nh::numeric, 2), round(ms.oh::numeric, 2), round(ms.nt::numeric, 2), round(ms.ot::numeric, 2)) order by ms.c), '[]'::jsonb) from ms where ms.k = q.k)) from q),
    'day_columns', '["day","net","stores","checks","checks_net","share_labor","share_net","share_hours","ot","year_stores","year_cur","year_was","year_net"]'::jsonb,
    'days', (select coalesce(jsonb_agg(jsonb_build_array(dd.day, round(dd.net::numeric, 2), dd.stores, dd.tx, round(dd.txn::numeric, 2), round(dd.lc::numeric, 2), round(dd.ln::numeric, 2), round(dd.lh::numeric, 2), round(dd.ot::numeric, 2), dy.stores, round(dy.cur::numeric, 2), round(dy.was::numeric, 2), round(da.net::numeric, 2)) order by dd.day), '[]'::jsonb)
      from dd left join dy using (day) left join da using (day)))
  into v_out;
  return v_out;
end $function$;
comment on function public.dunkin_period(date, date, date, date, date, date, text[]) is 'Members only: any stretch of days added up by store and by day, next to the stretch before and a year before (same stores, same days). Used by Home, Today, Stores and a store''s page.';
revoke all on function public.dunkin_period(date, date, date, date, date, date, text[]) from public, anon;
grant execute on function public.dunkin_period(date, date, date, date, date, date, text[]) to authenticated, service_role;

create or replace function public.dunkin_period_grid(p_from date, p_to date, p_grain text default 'day', p_what text default 'sales', p_codes text[] default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' as $function$
declare v_out jsonb; v_floor constant numeric := 100; v_year boolean := p_what = 'year'; v_labor boolean := p_what = 'labor'; v_yf date; v_yt date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_grain not in ('day', 'week', 'month') or p_what not in ('sales', 'checks', 'labor', 'year') or (p_to - p_from) > (case p_grain when 'day' then 61 when 'week' then 370 else 1100 end) then
    return jsonb_build_object('allowed', true, 'error', 'days up to 62 at a time, weeks up to a year, months up to three years'); end if;
  -- a year before: the same weekday by day and week, the same date by month
  v_yf := case p_grain when 'month' then (p_from - interval '1 year')::date else p_from - 364 end; v_yt := case p_grain when 'month' then (p_to - interval '1 year')::date else p_to - 364 end;
  with st as materialized (select code c from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))),
  s as materialized (select s.location_code c, s.day, s.net, s.checks::numeric tx from ct_sales_day s join st on st.c = s.location_code where s.net is not null and (s.day between p_from and p_to or (v_year and s.day between v_yf and v_yt))),
  a as materialized (select s.c, s.day, (case p_grain when 'day' then s.day else date_trunc(p_grain, s.day)::date end) g, s.net, s.tx from s where s.day between p_from and p_to),
  x as materialized (
    select a.c, a.g, a.net v, null::numeric o from a where p_what = 'sales'
    union all select a.c, a.g, a.tx, null from a where p_what = 'checks' and a.tx > 0
    union all select a.c, a.g, b.cost, a.net from a join ct_labor_used b on b.location_code = a.c and b.day = a.day where v_labor and a.net >= v_floor and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0 and b.day between p_from and p_to
    union all select a.c, a.g, a.net, y.net from a join s y on y.c = a.c and y.day = (case p_grain when 'month' then (a.day - interval '1 year')::date else a.day - 364 end) where v_year and a.net >= v_floor and y.net >= v_floor
      and not (p_grain = 'month' and extract(month from a.day) = 2 and extract(day from a.day) = 29)),
  c as (select grouping(x.c) = 1 whole, x.c, x.g, case when v_labor then round(100 * sum(v) / nullif(sum(o), 0), 2) when v_year then round(100 * (sum(v) / nullif(sum(o), 0) - 1), 2) else round(sum(v)) end v from x group by grouping sets ((x.c, x.g), (x.g))),
  sp as materialized (select g, count(distinct day) n from a where net >= v_floor group by 1)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'grain', p_grain, 'what', p_what, 'year', case when v_year then jsonb_build_object('from', v_yf, 'to', v_yt) end,
    'spans', (select coalesce(jsonb_agg(jsonb_build_array(g, n) order by g), '[]'::jsonb) from sp),
    'all', (select coalesce(jsonb_agg(c.v order by sp.g), '[]'::jsonb) from sp left join c on c.g = sp.g and c.whole),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(z.c, z.v) order by z.c), '[]'::jsonb) from (select st.c, jsonb_agg(c.v order by sp.g) v, count(c.v) n from st cross join sp left join c on c.g = sp.g and c.c = st.c group by 1) z where z.n > 0))
  into v_out;
  return v_out;
end $function$;
comment on function public.dunkin_period_grid(date, date, text, text, text[]) is 'Members only: one number for every store against every day, week or month of a stretch, for the heat maps.';
revoke all on function public.dunkin_period_grid(date, date, text, text, text[]) from public, anon;
grant execute on function public.dunkin_period_grid(date, date, text, text, text[]) to authenticated, service_role;
