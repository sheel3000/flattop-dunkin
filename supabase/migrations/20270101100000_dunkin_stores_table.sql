-- Applied Jan 1, 2027 (as dunkin_stores_table), through the approval card. The function body in the database has the same md5 as this file.
-- dunkin_stores_table(p_day): one row a store for the Stores table, with more than sales and labor. One function, no tables,
-- nothing existing is changed. Read-only. Members only: anyone else gets {"allowed": false}.
--
-- The same definitions as dunkin_worth, so the Stores table and Home can never disagree:
--   a store-day counts from $100 of net sales; the 28 days and the 7 days end on the day picked (the latest day with sales when
--   none is given); "a year ago" is the same weekdays, 364 days back, only days both years have sales, and it is left empty
--   under 14 such days; checks are the registers' own daily count; labor is store totals only.
-- It is light on purpose: sales, labor and cash come from the small day tables, food from the summary table ct_food_month,
-- donuts delivered from the kitchen's own lines for 7 days, order types from orc_store_month. It never reads the bill lines
-- (ct_order_lines) or the registers' item lines (ct_items_day).
--
-- Answer: { allowed, day, periods, columns: [names in order], rows: [[one value a column]], middle: [the middle store's value
-- for each column, null where it has none], notes }.
--   store                 the store's code
--   net_28, checks_28, avg_check_28     the 28 days ending on the day: net sales, checks, net sales of the days with checks / checks
--   net_vs_year_pct       percent on the same weekdays a year ago (periods.year), same stores and days both sides
--   net_7, net_vs_prior7_pct            the 7 days, and percent on the 7 days before, only days both weeks have
--   labor_pct_28          labor dollars as a percent of net sales, days with both on file
--   hours_28, ot_hours_28 hours worked and overtime hours. Overtime is null, not 0, for a store whose whole state shows no
--                         overtime hours in the 28 days (notes.overtime says which states): it may simply not be sent
--   pay_per_hour          labor dollars / hours worked;  sales_per_labor_hour: net sales / hours worked
--   food_pct, food_paper_pct, bills_pct the food function's own rule on its summary table: food, food and paper, and all bills
--                         dated in the month, as a percent of the month's net sales. A store counts only when its sales for the
--                         month are whole (at most two days short) and it has bills. The month is the month of the day picked,
--                         or the month before while no store has a whole month yet (periods.month). Bought, not used.
--   donuts_delivered_7    pieces the donut kitchen billed in the 7 days (donuts, custom donuts and fancies; Munchkins are not in
--                         it), for stores on the kitchen's sign-in, else null
--   donuts_rung_share, donut_gap_cost   always null here: they need the registers' item lines. The Donuts page has them.
--   cash_over_short, cash_days_keyed    over (+) or short (-) on the days a deposit was keyed in the 28 days before the day
--                         picked, and how many days that is. A day with no deposit keyed is left out. Null when none was keyed.
--   share_drive_thru, share_mobile, share_delivery   percent of the month's net sales by Oracle order type (periods.oracle_month):
--                         "Drive Thru"; every type starting "Mobile" (a mobile order picked up at the window counts as mobile);
--                         every type starting "Delivery:". Null for a store Oracle's month is not on file for.
--   offers_pct_of_sales   Oracle's Total Discounts as a percent of its Net Sales for that month
--   voids_count, voids_amount           Oracle's Voids and Manager Voids for that month
-- periods.oracle_month is the latest month, up to the month of the day picked, that is on file for at least half as many stores
-- as the best-covered month, so a month that has only started loading does not empty the columns.

create or replace function public.dunkin_stores_table(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare
  v_last date; v_d date; v_m date; v_om text; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then
    return jsonb_build_object('allowed', false);
  end if;
  select max(s.day) into v_last from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.net >= 100;
  if v_last is null then
    return jsonb_build_object('allowed', true, 'day', null, 'columns', '[]'::jsonb, 'rows', '[]'::jsonb, 'middle', '[]'::jsonb);
  end if;
  v_d := least(coalesce(p_day, v_last), v_last);
  -- FOOD MONTH: the month of the day picked, or the month before while no store has a whole month of sales with bills yet
  v_m := date_trunc('month', v_d)::date;
  if not exists (select 1 from ct_food_month f
                   join (select s.location_code c, count(*) filter (where s.net >= 100) n from ct_sales_day s where s.day >= v_m and s.day < (v_m + interval '1 month')::date group by 1) q on q.c = f.location_code
                  where f.month = v_m and f.purchases > 0 and q.n >= extract(day from ((v_m + interval '1 month')::date - 1))::int - 2) then
    v_m := (v_m - interval '1 month')::date;
  end if;
  -- ORACLE MONTH: the latest month on file for at least half as many stores as the best-covered month
  select o.period into v_om
    from (select m.period, count(distinct m.location_code) n from orc_store_month m where m.kind = 'order_type' and m.period <= to_char(v_d, 'YYYY-MM') group by 1) o
   where o.n * 2 >= (select max(z.n) from (select count(distinct m.location_code) n from orc_store_month m where m.kind = 'order_type' and m.period <= to_char(v_d, 'YYYY-MM') group by m.period) z)
   order by o.period desc limit 1;
  with v as (select v_d d, v_d - 6 a, v_d - 34 b0, v_d - 27 m0, v_d - 28 o0, v_d - 1 o1, v_m fm, (v_m + interval '1 month')::date fm1, v_om om),
  st as (select code c, name, state from ct_locations where active and code <> '000000'),
  sd as (select s.location_code c, s.day, s.net, s.checks::numeric tx, coalesce(s.over_short, 0) os, coalesce(s.deposits, 0) dep
           from ct_sales_day s join st on st.c = s.location_code cross join v
          where s.net >= 100 and (s.day between v.b0 and v.d or s.day between v.m0 - 364 and v.d - 364)),
  ld as (select b.location_code c, coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) hours, coalesce(b.ot_hours, 0) ot, b.cost, x.net
           from ct_labor_day b join sd x on x.c = b.location_code and x.day = b.day cross join v
          where b.cost > 0 and b.day between v.m0 and v.d),
  s28 as (select sd.c, sum(sd.net) net, sum(sd.tx) filter (where sd.tx > 0) tx, sum(sd.net) filter (where sd.tx > 0) tx_net from sd cross join v where sd.day between v.m0 and v.d group by 1),
  s7 as (select sd.c, sum(sd.net) net from sd cross join v where sd.day between v.a and v.d group by 1),
  yr as (select a.c, count(*) n, sum(a.net) cur, sum(b.net) prev from sd a join sd b on b.c = a.c and b.day = a.day - 364 cross join v where a.day between v.m0 and v.d group by 1),
  p7 as (select a.c, count(*) n, sum(a.net) cur, sum(b.net) prev from sd a join sd b on b.c = a.c and b.day = a.day - 7 cross join v where a.day between v.a and v.d group by 1),
  l28 as (select c, sum(cost) cost, sum(net) net, sum(ot) ot, sum(hours) hours from ld group by 1),
  sot as (select st.state, coalesce(sum(l28.ot), 0) ot, count(l28.c) n from st left join l28 on l28.c = st.c group by 1),
  cash as (select sd.c, count(*) n, count(*) filter (where sd.dep <> 0) dn, sum(sd.os) filter (where sd.dep <> 0) tot from sd cross join v where sd.day between v.o0 and v.o1 group by 1),
  -- food cost: the summary table the food function keeps (ct_food_month), over the month's sales, with the food function's own rule:
  -- a store counts in a month only when its sales for the month are whole (at most two days short) and it has bills
  fq as (select s.location_code c, sum(s.net) net, count(*) filter (where s.net >= 100) n from ct_sales_day s cross join v where s.day >= v.fm and s.day < v.fm1 group by 1),
  fm as (select f.location_code c, f.purchases, f.food, f.paper, fq.net from ct_food_month f cross join v join fq on fq.c = f.location_code
          where f.month = v.fm and f.purchases > 0 and fq.net > 0 and fq.n >= extract(day from (v.fm1 - 1))::int - 2),
  -- donuts delivered: the kitchen's own lines, the same three groups the delivered and rung up page counts as donuts
  dn as (select o.location_code c, sum(o.invoiced) filter (where o.category in ('Donuts', 'Donuts: Custom', 'Fancies')) dd from sup_order_lines o cross join v where o.day between v.a and v.d group by 1),
  oo as (select m.location_code c, sum(m.n1) total, sum(m.n1) filter (where m.name = 'Drive Thru') dt, sum(m.n1) filter (where m.name like 'Mobile%') mob, sum(m.n1) filter (where m.name like 'Delivery:%') del
           from orc_store_month m cross join v where m.kind = 'order_type' and m.period = v.om group by 1),
  oa as (select m.location_code c, sum(m.n1) vn, sum(m.n2) va from orc_store_month m cross join v where m.kind = 'adjust' and m.name in ('Voids', 'Manager Voids') and m.period = v.om group by 1),
  os as (select m.location_code c, max(m.n1) filter (where m.name = 'Net Sales') net, max(m.n1) filter (where m.name = 'Total Discounts') disc from orc_store_month m cross join v where m.kind = 'sales' and m.period = v.om group by 1),
  r as (
    select st.c store, st.name,
      round(s28.net, 2) net_28, s28.tx checks_28, round(s28.tx_net / nullif(s28.tx, 0), 2) avg_check_28,
      case when yr.n >= 14 and yr.prev > 0 then round(100 * (yr.cur / yr.prev - 1), 1) end net_vs_year_pct,
      round(s7.net, 2) net_7, case when p7.prev > 0 then round(100 * (p7.cur / p7.prev - 1), 1) end net_vs_prior7_pct,
      round(100 * l28.cost / nullif(l28.net, 0), 1) labor_pct_28, round(l28.hours, 1) hours_28,
      case when sot.ot > 0 then round(l28.ot, 1) end ot_hours_28,
      round(l28.cost / nullif(l28.hours, 0), 2) pay_per_hour, round(l28.net / nullif(l28.hours, 0), 2) sales_per_labor_hour,
      round(100 * fm.food / fm.net, 1) food_pct, round(100 * (fm.food + fm.paper) / fm.net, 1) food_paper_pct, round(100 * fm.purchases / fm.net, 1) bills_pct,
      case when st.c in (select code from sup_stores) then dn.dd end donuts_delivered_7,
      null::numeric donuts_rung_share, null::numeric donut_gap_cost,
      case when cash.dn > 0 then round(cash.tot, 2) end cash_over_short, cash.dn cash_days_keyed,
      round(100 * oo.dt / nullif(oo.total, 0), 1) share_drive_thru, round(100 * oo.mob / nullif(oo.total, 0), 1) share_mobile, round(100 * oo.del / nullif(oo.total, 0), 1) share_delivery,
      round(100 * abs(os.disc) / nullif(os.net, 0), 1) offers_pct_of_sales, oa.vn voids_count, round(abs(oa.va), 2) voids_amount
    from st left join s28 on s28.c = st.c left join s7 on s7.c = st.c left join yr on yr.c = st.c left join p7 on p7.c = st.c left join l28 on l28.c = st.c
      left join sot on sot.state is not distinct from st.state left join cash on cash.c = st.c left join fm on fm.c = st.c left join dn on dn.c = st.c
      left join oo on oo.c = st.c left join oa on oa.c = st.c left join os on os.c = st.c)
  select jsonb_build_object('allowed', true, 'day', v.d,
    'periods', jsonb_build_object('d28', jsonb_build_object('from', v.m0, 'to', v.d), 'd7', jsonb_build_object('from', v.a, 'to', v.d),
      'year', jsonb_build_object('from', v.m0 - 364, 'to', v.d - 364), 'prior7', jsonb_build_object('from', v.a - 7, 'to', v.d - 7),
      'month', jsonb_build_object('month', to_char(v.fm, 'YYYY-MM'), 'through', (select max(s.day) from ct_sales_day s where s.day >= v.fm and s.day < v.fm1 and s.net >= 100), 'stores', (select count(*) from fm)),
      'donuts', jsonb_build_object('from', v.a, 'to', v.d), 'cash', jsonb_build_object('from', v.o0, 'to', v.o1),
      'oracle_month', v.om, 'oracle_stores', (select count(*) from oo)),
    'columns', jsonb_build_array('store', 'net_28', 'checks_28', 'avg_check_28', 'net_vs_year_pct', 'net_7', 'net_vs_prior7_pct', 'labor_pct_28', 'hours_28', 'ot_hours_28', 'pay_per_hour', 'sales_per_labor_hour',
      'food_pct', 'food_paper_pct', 'bills_pct', 'donuts_delivered_7', 'donuts_rung_share', 'donut_gap_cost', 'cash_over_short', 'cash_days_keyed', 'share_drive_thru', 'share_mobile', 'share_delivery',
      'offers_pct_of_sales', 'voids_count', 'voids_amount'),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(r.store, r.net_28, r.checks_28, r.avg_check_28, r.net_vs_year_pct, r.net_7, r.net_vs_prior7_pct, r.labor_pct_28, r.hours_28, r.ot_hours_28, r.pay_per_hour, r.sales_per_labor_hour,
      r.food_pct, r.food_paper_pct, r.bills_pct, r.donuts_delivered_7, r.donuts_rung_share, r.donut_gap_cost, r.cash_over_short, r.cash_days_keyed, r.share_drive_thru, r.share_mobile, r.share_delivery,
      r.offers_pct_of_sales, r.voids_count, r.voids_amount) order by r.name), '[]'::jsonb) from r),
    'middle', (select jsonb_build_array(null, round((percentile_cont(0.5) within group (order by r.net_28))::numeric, 2), round((percentile_cont(0.5) within group (order by r.checks_28))::numeric, 2), round((percentile_cont(0.5) within group (order by r.avg_check_28))::numeric, 2), round((percentile_cont(0.5) within group (order by r.net_vs_year_pct))::numeric, 2), round((percentile_cont(0.5) within group (order by r.net_7))::numeric, 2), round((percentile_cont(0.5) within group (order by r.net_vs_prior7_pct))::numeric, 2),
      round((percentile_cont(0.5) within group (order by r.labor_pct_28))::numeric, 2), round((percentile_cont(0.5) within group (order by r.hours_28))::numeric, 2), round((percentile_cont(0.5) within group (order by r.ot_hours_28))::numeric, 2), round((percentile_cont(0.5) within group (order by r.pay_per_hour))::numeric, 2), round((percentile_cont(0.5) within group (order by r.sales_per_labor_hour))::numeric, 2), round((percentile_cont(0.5) within group (order by r.food_pct))::numeric, 2), round((percentile_cont(0.5) within group (order by r.food_paper_pct))::numeric, 2),
      round((percentile_cont(0.5) within group (order by r.bills_pct))::numeric, 2), round((percentile_cont(0.5) within group (order by r.donuts_delivered_7))::numeric, 2), null, null, round((percentile_cont(0.5) within group (order by r.cash_over_short))::numeric, 2), round((percentile_cont(0.5) within group (order by r.cash_days_keyed))::numeric, 2), round((percentile_cont(0.5) within group (order by r.share_drive_thru))::numeric, 2), round((percentile_cont(0.5) within group (order by r.share_mobile))::numeric, 2),
      round((percentile_cont(0.5) within group (order by r.share_delivery))::numeric, 2), round((percentile_cont(0.5) within group (order by r.offers_pct_of_sales))::numeric, 2), round((percentile_cont(0.5) within group (order by r.voids_count))::numeric, 2), round((percentile_cont(0.5) within group (order by r.voids_amount))::numeric, 2)) from r),
    'notes', jsonb_build_object(
      'overtime', jsonb_build_object('none_on_file', (select coalesce(jsonb_agg(sot.state order by sot.state), '[]'::jsonb) from sot where sot.n > 0 and sot.ot = 0 and sot.state is not null),
                                     'on_file', (select coalesce(jsonb_agg(sot.state order by sot.state), '[]'::jsonb) from sot where sot.ot > 0 and sot.state is not null)),
      'not_in', jsonb_build_object('donuts_rung_share', 'needs the registers'' item lines, which this table does not read', 'donut_gap_cost', 'needs the registers'' item lines, which this table does not read')))
  into v_out from v
;
  return v_out;
end $fn$;

revoke execute on function public.dunkin_stores_table(date) from public, anon;
grant execute on function public.dunkin_stores_table(date) to authenticated;
