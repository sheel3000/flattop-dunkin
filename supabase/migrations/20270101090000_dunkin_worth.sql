-- Applied Jan 1, 2027, about 12:30 AM Central (as dunkin_worth). Both function bodies in the database have the same md5 as this file.
-- Worth a look, in dollars. Two functions, no tables, nothing existing is changed. Read-only: calling them changes nothing.
-- Members only, like the other functions: anyone else gets {"allowed": false}.
--
-- dunkin_worth(p_day): what the Home page opens with, for the day picked (the latest day with sales when none is given).
--   head     the day and the seven days ending on it, against a week earlier and against a year earlier. Every comparison is
--            the same stores on the same days on both sides (a store-day counts only when both sides have $100 or more), and
--            carries how many stores and days that is. "A year earlier" is the same weekdays, 364 days back (day_year,
--            week_year, month_year); the same calendar dates are there too (day_date, week_date). Each comparison lists the
--            holidays that fall inside either side: Thanksgiving and its week, Dec 24, 25 and 31, Jan 1, July 4.
--   items    things worth a look, each with its store, its dollars, its dates and the numbers behind it, biggest first by
--            dollars per seven days (usd is the dollars in the item's own stretch; usd_week is that per seven days).
--            No target is used anywhere in this function. A store is only ever held against its own history:
--     labor       labor dollars as a share of sales in the seven days, when it is higher than in each of the store's four
--                 weeks before (at least three of them on file, five days or more each). usd = the share above its own
--                 four-week share, times the seven days' sales.
--     overtime    overtime hours in the seven days, when an hour or more and higher than in each of the store's weeks before
--                 (at least two of them with six days or more). usd is an ESTIMATE of the extra half-time: half the store's
--                 own straight-time cost an hour (labor dollars / (regular hours + 1.5 x overtime hours)) times the hours.
--     voids, comps   the same own-history rule on voids and on comps as a share of sales.
--     over_short  only days on which a deposit was keyed in Crunchtime (a day with no deposit keyed reads as short by the
--                 whole day's cash, which is not cash missing). The 28 days before the day picked (the picked day is left
--                 out: its deposits are usually still being keyed). A store is listed when it was short on more than half of
--                 its keyed days (seven or more) and short in total. usd = the total short on keyed days.
--   missing  stores with no sales on the day that had sales on two or more of the seven days before; stores marked open that
--            have never had a day of sales on file; sales but no clock-ins; stores with no deposit keyed in the 28 days.
--   stores   one row a store for the 28 days ending on the day: sales, checks, labor, overtime, voids, comps, the change on
--            the same weekdays a year earlier (28 days and 7 days) and on the seven days before, and over or short on keyed days.
--   kinds    how many stores each rule could judge, and the middle store.
--
-- dunkin_worth_more(p_what, p_day): the two slower parts, asked for on their own so the page opens fast.
--   'donuts'  from dunkin_sellthrough2() as it stands (its own seven days): a store is listed when its share of delivered
--             donuts (or Munchkins) rung up is in the lowest quarter of the stores on the donut kitchen's sign-in. usd is an
--             ESTIMATE and an upper limit: the pieces it would have rung up at the middle store's share, at the kitchen's price.
--             It is not a count of anything thrown out.
--   'prices'  from the vendor bills on file for every store (ct_order_lines; the donut kitchen's own lines are left out,
--             they have their own page). A step is a product's billed price per pack moving by more than half a percent (and
--             two cents) from one bill to the next; the latest step in the 60 days to the day is kept. Only products Crunchtime
--             files under a cost-of-goods category (food, paper, premium): equipment and catch-all product numbers are left out. usd_week = the step
--             times the packs billed in the store's latest 28 days on file, divided by four. One item for all stores, and each
--             store's own steps.

create or replace function public.dunkin_worth(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare
  v_last date; v_d date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then
    return jsonb_build_object('allowed', false);
  end if;
  select max(s.day) into v_last from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.net >= 100;
  if v_last is null then
    return jsonb_build_object('allowed', true, 'day', null, 'last', null, 'items', '[]'::jsonb, 'missing', '[]'::jsonb, 'stores', '[]'::jsonb);
  end if;
  v_d := least(coalesce(p_day, v_last), v_last);
  with v as (select v_last last, v_d d, v_d - 6 a, v_d - 34 b0, v_d - 7 b1, v_d - 27 m0, v_d - 28 o0, v_d - 1 o1),
  st as (select code c, name, city, state from ct_locations where active and code <> '000000'),
  sd as (select s.location_code c, s.day, s.net, s.checks::numeric tx, -coalesce(s.voids, 0) voids, coalesce(s.void_count, 0) vn, coalesce(s.comps, 0) comps, coalesce(s.over_short, 0) os, coalesce(s.deposits, 0) dep
           from ct_sales_day s join st on st.c = s.location_code cross join v
          where s.net >= 100 and (s.day between v.b0 and v.d or s.day between v.b0 - 366 and v.d - 363)),
  ld as (select b.location_code c, b.day, coalesce(b.reg_hours, 0) reg, coalesce(b.ot_hours, 0) ot, b.cost, x.net
           from ct_labor_day b join sd x on x.c = b.location_code and x.day = b.day cross join v
          where b.cost > 0 and b.day between v.b0 and v.d),
  hol as (select q.day, case
            when extract(month from q.day) = 1 and extract(day from q.day) = 1 then 'New Year''s Day'
            when extract(month from q.day) = 7 and extract(day from q.day) = 4 then 'July 4'
            when extract(month from q.day) = 12 and extract(day from q.day) = 24 then 'Christmas Eve'
            when extract(month from q.day) = 12 and extract(day from q.day) = 25 then 'Christmas Day'
            when extract(month from q.day) = 12 and extract(day from q.day) = 31 then 'New Year''s Eve'
            when q.day = q.thu then 'Thanksgiving'
            when q.day between q.thu - 3 and q.thu + 3 then 'Thanksgiving week' end name
          from (select g::date as day, make_date(extract(year from g)::int, 11, 1) + ((4 - extract(dow from make_date(extract(year from g)::int, 11, 1))::int + 7) % 7) + 21 as thu
                  from v cross join generate_series((v.d - 402)::timestamp, v.d::timestamp, interval '1 day') g) q),
  cmp(k, back, gap) as (values ('day_week', 0, 7), ('day_year', 0, 364), ('day_date', 0, -1), ('week_before', 6, 7), ('week_year', 6, 364), ('week_date', 6, -1), ('month_year', 27, 364)),
  pr as (select cmp.k, c.c, c.day, c.net cur, q.net prev, c.tx ctx, q.tx ptx
           from cmp cross join v join sd c on c.day between v.d - cmp.back and v.d
           join sd q on q.c = c.c and q.day = case when cmp.gap = -1 then (c.day - interval '1 year')::date else c.day - cmp.gap end),
  hd as (select k, count(distinct c) stores, count(distinct day) days, round(sum(cur), 2) cur, round(sum(prev), 2) prev,
                sum(ctx) filter (where ctx > 0 and ptx > 0) cur_tx, sum(ptx) filter (where ctx > 0 and ptx > 0) prev_tx, count(distinct c) filter (where ctx > 0 and ptx > 0) tx_stores
           from pr group by k),
  hj as (select cmp.k, jsonb_build_object(
            'from', v.d - cmp.back, 'to', v.d,
            'was_from', case when cmp.gap = -1 then ((v.d - cmp.back) - interval '1 year')::date else v.d - cmp.back - cmp.gap end,
            'was_to', case when cmp.gap = -1 then (v.d - interval '1 year')::date else v.d - cmp.gap end,
            'stores', coalesce(hd.stores, 0), 'days', coalesce(hd.days, 0), 'cur', hd.cur, 'prev', hd.prev, 'cur_tx', hd.cur_tx, 'prev_tx', hd.prev_tx, 'tx_stores', coalesce(hd.tx_stores, 0),
            'holidays', (select coalesce(jsonb_agg(jsonb_build_object('day', hol.day, 'name', hol.name) order by hol.day), '[]'::jsonb) from hol where hol.name is not null and hol.day between v.d - cmp.back and v.d),
            'was_holidays', (select coalesce(jsonb_agg(jsonb_build_object('day', hol.day, 'name', hol.name) order by hol.day), '[]'::jsonb) from hol
                              where hol.name is not null and hol.day between (case when cmp.gap = -1 then ((v.d - cmp.back) - interval '1 year')::date else v.d - cmp.back - cmp.gap end)
                                                                       and (case when cmp.gap = -1 then (v.d - interval '1 year')::date else v.d - cmp.gap end))) j
           from cmp cross join v left join hd on hd.k = cmp.k),
  wk as (select sd.c, (v.d - sd.day) / 7 w, count(*) n, sum(sd.net) net, sum(sd.voids) voids, sum(sd.vn) vn, sum(sd.comps) comps from sd cross join v where sd.day between v.b0 and v.d group by 1, 2),
  lw as (select ld.c, (v.d - ld.day) / 7 w, count(*) n, sum(ld.cost) cost, sum(ld.reg) reg, sum(ld.ot) ot, sum(ld.net) net from ld cross join v group by 1, 2),
  sw as (select c, max(net) filter (where w = 0) net, max(n) filter (where w = 0) n, max(voids) filter (where w = 0) voids, max(vn) filter (where w = 0) vn, max(comps) filter (where w = 0) comps,
                count(*) filter (where w > 0 and n >= 5) pw, sum(net) filter (where w > 0 and n >= 5) pnet, sum(voids) filter (where w > 0 and n >= 5) pvoids, sum(comps) filter (where w > 0 and n >= 5) pcomps,
                max(voids / net) filter (where w > 0 and n >= 5) void_hi, max(comps / net) filter (where w > 0 and n >= 5) comp_hi
           from wk group by c),
  sl as (select c, max(cost) filter (where w = 0) cost, max(net) filter (where w = 0) net, max(reg) filter (where w = 0) reg, max(ot) filter (where w = 0) ot, max(n) filter (where w = 0) n,
                count(*) filter (where w > 0 and n >= 5) pw, sum(cost) filter (where w > 0 and n >= 5) pcost, sum(net) filter (where w > 0 and n >= 5) pnet,
                max(cost / net) filter (where w > 0 and n >= 5) pct_hi,
                count(*) filter (where w > 0 and n >= 6) ow, sum(ot) filter (where w > 0 and n >= 6) pot, max(ot) filter (where w > 0 and n >= 6) ot_hi
           from lw group by c),
  osd as (select sd.c, count(*) n, count(*) filter (where sd.dep <> 0) dn, sum(sd.os) filter (where sd.dep <> 0) tot,
                 count(*) filter (where sd.dep <> 0 and sd.os <= -1) short_n, count(*) filter (where sd.dep <> 0 and sd.os >= 1) over_n
            from sd cross join v where sd.day between v.o0 and v.o1 group by 1),
  it as (
    select 'labor' kind, sl.c, round((sl.cost / sl.net - sl.pcost / sl.pnet) * sl.net, 2) usd, 7 span, v.a f, v.d t,
           jsonb_build_object('pct', round(100 * sl.cost / sl.net, 1), 'usual', round(100 * sl.pcost / sl.pnet, 1), 'high', round(100 * sl.pct_hi, 1), 'cost', round(sl.cost, 2), 'net', round(sl.net, 2), 'days', sl.n, 'weeks', sl.pw) x
      from sl cross join v where sl.n >= 5 and sl.pw >= 3 and sl.net > 0 and sl.pnet > 0 and sl.cost / sl.net > sl.pct_hi
    union all
    select 'overtime', sl.c, round(0.5 * sl.ot * sl.cost / nullif(sl.reg + 1.5 * sl.ot, 0), 2), 7, v.a, v.d,
           jsonb_build_object('hours', round(sl.ot, 1), 'usual', round(sl.pot / sl.ow, 1), 'high', round(sl.ot_hi, 1), 'rate', round(sl.cost / nullif(sl.reg + 1.5 * sl.ot, 0), 2), 'days', sl.n, 'weeks', sl.ow)
      from sl cross join v where sl.n >= 5 and sl.ow >= 2 and sl.ot >= 1 and sl.ot > sl.ot_hi
    union all
    select 'voids', sw.c, round((sw.voids / sw.net - sw.pvoids / sw.pnet) * sw.net, 2), 7, v.a, v.d,
           jsonb_build_object('usd', round(sw.voids, 2), 'count', sw.vn, 'pct', round(100 * sw.voids / sw.net, 2), 'usual', round(100 * sw.pvoids / sw.pnet, 2), 'high', round(100 * sw.void_hi, 2), 'net', round(sw.net, 2), 'days', sw.n, 'weeks', sw.pw)
      from sw cross join v where sw.n >= 5 and sw.pw >= 3 and sw.net > 0 and sw.pnet > 0 and sw.voids / sw.net > sw.void_hi
    union all
    select 'comps', sw.c, round((sw.comps / sw.net - sw.pcomps / sw.pnet) * sw.net, 2), 7, v.a, v.d,
           jsonb_build_object('usd', round(sw.comps, 2), 'pct', round(100 * sw.comps / sw.net, 2), 'usual', round(100 * sw.pcomps / sw.pnet, 2), 'high', round(100 * sw.comp_hi, 2), 'net', round(sw.net, 2), 'days', sw.n, 'weeks', sw.pw)
      from sw cross join v where sw.n >= 5 and sw.pw >= 3 and sw.net > 0 and sw.pnet > 0 and sw.comps / sw.net > sw.comp_hi
    union all
    select 'over_short', o.c, round(-o.tot, 2), v.o1 - v.o0 + 1, v.o0, v.o1,
           jsonb_build_object('keyed_days', o.dn, 'short_days', o.short_n, 'over_days', o.over_n, 'days', o.n, 'total', round(o.tot, 2))
      from osd o cross join v where o.dn >= 7 and o.short_n * 2 > o.dn and o.tot < 0),
  ms as (
    select 'no_sales' kind, st.c, jsonb_build_object('had', (select count(*) from sd cross join v where sd.c = st.c and sd.day between v.d - 7 and v.d - 1)) x
      from st cross join v where not exists (select 1 from sd where sd.c = st.c and sd.day = v.d) and (select count(*) from sd where sd.c = st.c and sd.day between v.d - 7 and v.d - 1) >= 2
    union all
    select 'never', st.c, '{}'::jsonb from st where not exists (select 1 from ct_sales_day s where s.location_code = st.c and s.net >= 100)
    union all
    select 'no_labor', sd.c, jsonb_build_object('net', round(sd.net, 2)) from sd cross join v
     where sd.day = v.d and not exists (select 1 from ct_labor_day b where b.location_code = sd.c and b.day = v.d and b.cost > 0)
       and (select count(*) from ld where ld.day = v.d) * 2 >= (select count(*) from sd s2 where s2.day = v.d)
    union all
    select 'no_deposit', o.c, jsonb_build_object('days', o.n) from osd o where o.n >= 20 and o.dn = 0),
  s28 as (select sd.c, count(*) n, sum(sd.net) net, sum(sd.tx) filter (where sd.tx > 0) tx, sum(sd.net) filter (where sd.tx > 0) tx_net, sum(sd.voids) voids, sum(sd.comps) comps
            from sd cross join v where sd.day between v.m0 and v.d group by 1),
  l28 as (select ld.c, count(*) n, sum(ld.cost) cost, sum(ld.net) net, sum(ld.ot) ot, sum(ld.reg + ld.ot) hours from ld cross join v where ld.day between v.m0 and v.d group by 1),
  yy as (select k, c, count(*) n, round(sum(cur), 2) cur, round(sum(prev), 2) prev, sum(ctx) filter (where ctx > 0 and ptx > 0) ctx, sum(ptx) filter (where ctx > 0 and ptx > 0) ptx,
                round(sum(cur) filter (where ctx > 0 and ptx > 0), 2) cnet, round(sum(prev) filter (where ctx > 0 and ptx > 0), 2) pnet
           from pr where k in ('month_year', 'week_year', 'week_before') group by 1, 2)
  select jsonb_build_object('allowed', true, 'day', v.d, 'last', v.last,
    'week', jsonb_build_object('from', v.a, 'to', v.d), 'before', jsonb_build_object('from', v.b0, 'to', v.b1), 'month', jsonb_build_object('from', v.m0, 'to', v.d),
    'head', jsonb_build_object(
      'day', (select jsonb_build_object('net', round(coalesce(sum(sd.net), 0), 2), 'stores', count(*),
                       'tx', coalesce((select sum(h.checks) from ct_hours_day h join st on st.c = h.location_code where h.day = v.d), sum(sd.tx) filter (where sd.tx > 0)),
                       'tx_net', coalesce((select round(sum(h.amount), 2) from ct_hours_day h join st on st.c = h.location_code where h.day = v.d), round(sum(sd.net) filter (where sd.tx > 0), 2)),
                       'labor_cost', (select round(sum(ld.cost), 2) from ld where ld.day = v.d), 'labor_net', (select round(sum(ld.net), 2) from ld where ld.day = v.d),
                       'labor_stores', (select count(*) from ld where ld.day = v.d)) from sd where sd.day = v.d),
      'week', (select jsonb_build_object('net', round(coalesce(sum(sd.net), 0), 2), 'stores', count(distinct sd.c), 'days', count(distinct sd.day),
                       'labor_cost', (select round(sum(ld.cost), 2) from ld where ld.day between v.a and v.d), 'labor_net', (select round(sum(ld.net), 2) from ld where ld.day between v.a and v.d),
                       'ot', (select round(sum(ld.ot), 1) from ld where ld.day between v.a and v.d), 'ot_stores', (select count(*) from sl where sl.ot >= 1)) from sd where sd.day between v.a and v.d),
      'before', jsonb_build_object('days', (select count(distinct sd.day) from sd where sd.day between v.b0 and v.b1),
                       'labor_cost', (select round(sum(ld.cost), 2) from ld where ld.day between v.b0 and v.b1), 'labor_net', (select round(sum(ld.net), 2) from ld where ld.day between v.b0 and v.b1)),
      'cmp', (select jsonb_object_agg(hj.k, hj.j) from hj)),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', it.kind, 'code', it.c, 'usd', it.usd, 'usd_week', round(it.usd * 7 / nullif(it.span, 0), 2), 'span', it.span, 'from', it.f, 'to', it.t, 'x', it.x)
                                order by it.usd * 7 / nullif(it.span, 0) desc nulls last, it.kind, it.c), '[]'::jsonb) from it join st on st.c = it.c),
    'missing', (select coalesce(jsonb_agg(jsonb_build_object('kind', ms.kind, 'code', ms.c, 'x', ms.x) order by ms.kind, ms.c), '[]'::jsonb) from ms),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', st.c, 'name', st.name, 'city', st.city, 'state', st.state,
                  'days', coalesce(s28.n, 0), 'net', round(s28.net, 2), 'tx', s28.tx, 'tx_net', round(s28.tx_net, 2), 'voids', round(s28.voids, 2), 'comps', round(s28.comps, 2),
                  'labor', case when l28.c is null then null else jsonb_build_object('days', l28.n, 'cost', round(l28.cost, 2), 'net', round(l28.net, 2), 'ot', round(l28.ot, 1), 'hours', round(l28.hours, 1)) end,
                  'year', (select jsonb_build_object('days', yy.n, 'cur', yy.cur, 'prev', yy.prev, 'cur_tx', yy.ctx, 'prev_tx', yy.ptx, 'cur_tx_net', yy.cnet, 'prev_tx_net', yy.pnet) from yy where yy.k = 'month_year' and yy.c = st.c),
                  'year7', (select jsonb_build_object('days', yy.n, 'cur', yy.cur, 'prev', yy.prev, 'cur_tx', yy.ctx, 'prev_tx', yy.ptx, 'cur_tx_net', yy.cnet, 'prev_tx_net', yy.pnet) from yy where yy.k = 'week_year' and yy.c = st.c),
                  'before7', (select jsonb_build_object('days', yy.n, 'cur', yy.cur, 'prev', yy.prev, 'cur_tx', yy.ctx, 'prev_tx', yy.ptx, 'cur_tx_net', yy.cnet, 'prev_tx_net', yy.pnet) from yy where yy.k = 'week_before' and yy.c = st.c),
                  'week', case when sw.c is null or sw.n is null then null else jsonb_build_object('days', sw.n, 'net', round(sw.net, 2), 'voids', round(sw.voids, 2), 'comps', round(sw.comps, 2),
                            'labor_cost', round(sl.cost, 2), 'labor_net', round(sl.net, 2), 'labor_hours', round(sl.reg + sl.ot, 1), 'ot', round(sl.ot, 1),
                            'labor_usual', case when sl.pw >= 3 and sl.pnet > 0 then round(100 * sl.pcost / sl.pnet, 1) end) end,
                  'over_short', (select jsonb_build_object('keyed_days', o.dn, 'days', o.n, 'total', round(o.tot, 2), 'short_days', o.short_n) from osd o where o.c = st.c)) order by st.name), '[]'::jsonb)
                 from st left join s28 on s28.c = st.c left join l28 on l28.c = st.c left join sw on sw.c = st.c left join sl on sl.c = st.c),
    'kinds', jsonb_build_object(
      'labor', (select jsonb_build_object('judged', count(*), 'middle', round((percentile_cont(0.5) within group (order by 100 * sl.cost / sl.net))::numeric, 1), 'usual_middle', round((percentile_cont(0.5) within group (order by 100 * sl.pcost / sl.pnet))::numeric, 1))
                  from sl where sl.n >= 5 and sl.pw >= 3 and sl.net > 0 and sl.pnet > 0),
      'overtime', (select jsonb_build_object('judged', count(*) filter (where sl.n >= 5 and sl.ow >= 2), 'hours', round(coalesce(sum(sl.ot), 0), 1), 'stores', count(*) filter (where sl.ot >= 1)) from sl),
      'voids', (select jsonb_build_object('judged', count(*), 'middle', round((percentile_cont(0.5) within group (order by 100 * sw.voids / sw.net))::numeric, 2)) from sw where sw.n >= 5 and sw.pw >= 3 and sw.net > 0 and sw.pnet > 0),
      'comps', (select jsonb_build_object('judged', count(*), 'middle', round((percentile_cont(0.5) within group (order by 100 * sw.comps / sw.net))::numeric, 2)) from sw where sw.n >= 5 and sw.pw >= 3 and sw.net > 0 and sw.pnet > 0),
      'over_short', (select jsonb_build_object('from', v.o0, 'to', v.o1, 'judged', count(*) filter (where o.dn >= 7), 'none_keyed', count(*) filter (where o.n >= 20 and o.dn = 0),
                       'keyed_total', round(coalesce(sum(o.tot), 0), 2), 'keyed_days', coalesce(sum(o.dn), 0), 'store_days', coalesce(sum(o.n), 0)) from osd o)))
  into v_out from v
;
  return v_out;
end $fn$;

create or replace function public.dunkin_worth_more(p_what text, p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare
  v_last date; v_d date; j jsonb; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then
    return jsonb_build_object('allowed', false);
  end if;
  if p_what is null or p_what not in ('donuts', 'prices') then
    return jsonb_build_object('allowed', true, 'what', p_what, 'error', 'what must be donuts or prices');
  end if;
  select max(s.day) into v_last from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.net >= 100;
  v_d := least(coalesce(p_day, v_last), v_last);

  if p_what = 'donuts' then
    begin
      j := public.dunkin_sellthrough2();
    exception when others then
      return jsonb_build_object('allowed', true, 'what', 'donuts', 'error', 'delivered and rung up is not answering', 'items', '[]'::jsonb, 'stores', '{}'::jsonb);
    end;
    if j is null or j->'middle' is null or j->'stores' is null then
      return jsonb_build_object('allowed', true, 'what', 'donuts', 'items', '[]'::jsonb, 'stores', '{}'::jsonb);
    end if;
    with st as (select code c from ct_locations where active and code <> '000000'),
    dm as (select (j->'middle'->>'donut_all_pct')::numeric dmid, (j->'middle'->>'donut_low_quarter')::numeric dlow, (j->'middle'->>'munchkin_all_pct')::numeric mmid, (j->'middle'->>'munchkin_low_quarter')::numeric mlow,
                  (j->>'from')::date f, (j->>'to')::date t),
    ds as (select s->>'code' c, (s->>'donut_all_pct')::numeric dp, (s->>'munchkin_all_pct')::numeric mp, (s->>'donuts_delivered')::numeric dd, (s->>'munchkins_delivered')::numeric mdv,
                  (s->>'donuts_left')::numeric dl, (s->>'munchkins_left')::numeric ml, (s->>'donut_left_cost')::numeric dlc, (s->>'munchkin_left_cost')::numeric mlc, (s->>'day_count')::int n
             from jsonb_array_elements(j->'stores') s),
    di as (select ds.*, case when ds.dp < dm.dlow and ds.dl > 0 then (dm.dmid - ds.dp) / 100 * ds.dd * ds.dlc / ds.dl else 0 end d_usd,
                  case when ds.mp < dm.mlow and ds.ml > 0 then (dm.mmid - ds.mp) / 100 * ds.mdv * ds.mlc / ds.ml else 0 end m_usd
             from ds cross join dm join st on st.c = ds.c where ds.n >= 5)
    select jsonb_build_object('allowed', true, 'what', 'donuts', 'from', dm.f, 'to', dm.t, 'judged', (select count(*) from di),
             'donut_middle', dm.dmid, 'donut_low', dm.dlow, 'munchkin_middle', dm.mmid, 'munchkin_low', dm.mlow,
             'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', 'donuts', 'code', di.c, 'usd', round(di.d_usd + di.m_usd, 2),
                           'usd_week', round((di.d_usd + di.m_usd) * 7 / greatest(dm.t - dm.f + 1, 1), 2), 'span', dm.t - dm.f + 1, 'from', dm.f, 'to', dm.t,
                           'x', jsonb_build_object('donut_pct', di.dp, 'donut_middle', dm.dmid, 'donut_low', dm.dlow, 'donuts_delivered', di.dd, 'donuts_left', di.dl, 'donut_left_cost', di.dlc, 'donut_usd', round(di.d_usd, 2),
                                  'munchkin_pct', di.mp, 'munchkin_middle', dm.mmid, 'munchkin_low', dm.mlow, 'munchkins_delivered', di.mdv, 'munchkins_left', di.ml, 'munchkin_left_cost', di.mlc,
                                  'munchkin_usd', round(di.m_usd, 2), 'days', di.n)) order by di.d_usd + di.m_usd desc), '[]'::jsonb) from di where di.d_usd + di.m_usd > 0),
             'stores', (select coalesce(jsonb_object_agg(ds.c, jsonb_build_object('donut_pct', ds.dp, 'munchkin_pct', ds.mp, 'days', ds.n, 'donuts_delivered', ds.dd, 'donuts_left', ds.dl, 'donut_left_cost', ds.dlc,
                           'munchkins_delivered', ds.mdv, 'munchkins_left', ds.ml, 'munchkin_left_cost', ds.mlc)), '{}'::jsonb) from ds))
      into v_out from dm;
    return v_out;
  end if;

  if v_d is null then
    return jsonb_build_object('allowed', true, 'what', 'prices', 'item', null, 'stores', '{}'::jsonb);
  end if;
  with st as (select code c from ct_locations where active and code <> '000000'),
  pn as (select product_number, max(product) name, max(category) category from ct_stock group by 1),
  pz as (select l.location_code c, coalesce(l.vendor_code, '') vc, l.product_number p, coalesce(l.package, '') pack, l.invoice_date "day", l.price_billed price, l.qty_billed cases,
                lag(l.price_billed) over (partition by l.location_code, coalesce(l.vendor_code, ''), l.product_number, coalesce(l.package, '') order by l.invoice_date, l.order_id, l.line) prev
           from ct_order_lines l
          where l.vendor_code is distinct from 'SUP' and l.price_billed > 0 and l.qty_billed > 0 and l.product_number is not null and l.invoice_date between v_d - 90 and v_d + 1),
  sx as (select c, max("day") last_day, min("day") first_day from pz group by 1),
  sr as (select distinct on (c, vc, p, pack) c, vc, p, pack, "day" step_day, price cur, prev was from pz
          where prev is not null and abs(price - prev) > greatest(0.02, 0.005 * prev) order by c, vc, p, pack, "day" desc),
  cz as (select pz.c, pz.vc, pz.p, pz.pack, sum(pz.cases) filter (where pz."day" > sx.last_day - 28) cases28 from pz join sx on sx.c = pz.c group by 1, 2, 3, 4),
  ps as (select sr.c, sr.vc, sr.p, sr.pack, sr.step_day, sr.cur, sr.was, cz.cases28, (sr.cur - sr.was) * cz.cases28 / 4 wk
           from sr join cz on cz.c = sr.c and cz.vc = sr.vc and cz.p = sr.p and cz.pack = sr.pack join st on st.c = sr.c
           join pn on pn.product_number = sr.p and pn.category ilike '%cogs%'
          where sr.step_day >= v_d - 60 and coalesce(cz.cases28, 0) > 0),
  pm as (select ps.c, count(*) filter (where cur > was) up, count(*) filter (where cur < was) down,
                coalesce(sum(wk) filter (where cur > was), 0) up_usd, coalesce(sum(wk) filter (where cur < was), 0) down_usd, min(step_day) f, max(step_day) t
           from ps group by ps.c),
  pt as (select q.c, jsonb_agg(jsonb_build_object('name', coalesce(q.name, 'Product ' || q.p), 'pack', q.pack, 'was', round(q.was, 2), 'now', round(q.cur, 2), 'day', q.step_day, 'cases', q.cases28, 'usd_week', round(q.wk, 2)) order by q.wk desc) top
           from (select ps.*, pn.name, row_number() over (partition by ps.c order by ps.wk desc) rn from ps left join pn on pn.product_number = ps.p where ps.cur > ps.was) q where q.rn <= 5 group by q.c),
  pg as (select ps.vc, ps.p, ps.pack, count(*) stores, (cur > was) up, percentile_disc(0.5) within group (order by was) was, percentile_disc(0.5) within group (order by cur) cur,
                min(step_day) f, max(step_day) t, sum(cases28) cases, sum(wk) wk
           from ps group by ps.vc, ps.p, ps.pack, (cur > was))
  select jsonb_build_object('allowed', true, 'what', 'prices', 'day', v_d,
           'lines_from', (select min(first_day) from sx), 'lines_to', (select max(last_day) from sx), 'stores_with_bills', (select count(*) from sx join st on st.c = sx.c),
           'stepped_stores', (select count(*) from pm), 'up', (select count(*) from pg where pg.up), 'down', (select count(*) from pg where not pg.up),
           'up_usd', (select round(coalesce(sum(pm.up_usd), 0), 2) from pm), 'down_usd', (select round(coalesce(sum(pm.down_usd), 0), 2) from pm),
           'from', (select min(pm.f) from pm), 'to', (select max(pm.t) from pm),
           'top', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(q.name, 'Product ' || q.p), 'pack', q.pack, 'vendor', q.vc, 'stores', q.stores, 'was', round(q.was, 2), 'now', round(q.cur, 2),
                              'from', q.f, 'to', q.t, 'cases', q.cases, 'usd_week', round(q.wk, 2)) order by q.wk desc), '[]'::jsonb)
                     from (select pg.*, pn.name from pg left join pn on pn.product_number = pg.p where pg.up order by pg.wk desc limit 8) q),
           'down_top', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(q.name, 'Product ' || q.p), 'pack', q.pack, 'vendor', q.vc, 'stores', q.stores, 'was', round(q.was, 2), 'now', round(q.cur, 2),
                              'from', q.f, 'to', q.t, 'cases', q.cases, 'usd_week', round(q.wk, 2)) order by q.wk), '[]'::jsonb)
                     from (select pg.*, pn.name from pg left join pn on pn.product_number = pg.p where not pg.up order by pg.wk limit 5) q),
           'stores', (select coalesce(jsonb_object_agg(pm.c, jsonb_build_object('up', pm.up, 'down', pm.down, 'up_usd', round(pm.up_usd, 2), 'down_usd', round(pm.down_usd, 2), 'from', pm.f, 'to', pm.t,
                              'top', coalesce(pt.top, '[]'::jsonb))), '{}'::jsonb) from pm left join pt on pt.c = pm.c))
    into v_out;
  return v_out;
end $fn$;

revoke execute on function public.dunkin_worth(date) from public, anon;
revoke execute on function public.dunkin_worth_more(text, date) from public, anon;
grant execute on function public.dunkin_worth(date) to authenticated;
grant execute on function public.dunkin_worth_more(text, date) to authenticated;
