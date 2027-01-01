-- Offers, payments, ways of ordering, the delivery apps' offers and the food quality signs for any stretch of days.
-- Nothing stored is changed: these are new functions beside the ones the pages had.

-- Offers over a stretch, by offer and by day, beside another stretch. Oracle's Discounts report, one business day at a time, all stores together.
-- by_day: [day, times used, dollars, Crunchtime net sales that day]. store_days counts each store's day of $100 or more, so two stretches can be read for one store a day.
create or replace function public.dunkin_offers_span(p_from date, p_to date, p_cmp_from date default null, p_cmp_to date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
begin
  if auth.uid() is null or not exists (select 1 from members x where x.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return (with c as materialized (select o.* from orc_offer_day o where o.day >= p_from and o.day <= p_to), p as materialized (select o.* from orc_offer_day o where o.day >= p_cmp_from and o.day <= p_cmp_to),
    cd as (select day, sum(uses) u, sum(amount) a from c group by 1), pd as (select day, sum(uses) u, sum(amount) a from p group by 1),
    s as materialized (select s.day, sum(s.net) net, count(*) filter (where s.net >= 100) sd from ct_sales_day s where s.location_code <> '000000' and (s.day in (select day from cd) or s.day in (select day from pd)) group by 1),
    a as (select offer, sum(uses) u, sum(amount) a from c group by 1), b as (select offer, sum(uses) u, sum(amount) a from p group by 1)
    select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Discounts report, all stores together, one business day at a time', 'from', p_from, 'to', p_to,
      'on_file', (select jsonb_build_object('first', min(day), 'last', max(day), 'days', count(distinct day)) from orc_offer_day),
      'total', (select jsonb_build_object('uses', sum(cd.u), 'amount', round(sum(cd.a), 2), 'days', count(*), 'net', round(sum(s.net)), 'store_days', sum(s.sd)) from cd left join s using (day)),
      'cmp', (select case when count(*) > 0 then jsonb_build_object('from', p_cmp_from, 'to', p_cmp_to, 'uses', sum(pd.u), 'amount', round(sum(pd.a), 2), 'days', count(*), 'net', round(sum(s.net)), 'store_days', sum(s.sd)) end from pd left join s using (day)),
      'columns', '["offer","uses","amount","uses_before","amount_before","app"]'::jsonb,
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(a.offer, a.u, round(a.a, 2), b.u, round(b.a, 2), delivery_app(a.offer)) order by a.a desc nulls last), '[]') from a left join b using (offer)),
      'by_day', (select coalesce(jsonb_agg(jsonb_build_array(cd.day, cd.u, round(cd.a, 2), round(s.net)) order by cd.day), '[]') from cd left join s using (day))));
end $$;

-- Ways of ordering ('order_type') or of paying ('tender') over a stretch, all stores together, from Oracle.
-- By day when every day of the stretch was read after it closed (those days start on Dec 31, 2026 and grow by one each morning); otherwise by month: the months the
-- stretch touches that are on file, and the latest month before it when none is (fell_back). The comparison is the same months a year before, month for month, or the
-- other stretch when both are by day. rows: [name, group, amount, count, compared amount, compared count, amount before, count before].
create or replace function public.dunkin_orc_span(p_kind text, p_from date, p_to date, p_cmp_from date default null, p_cmp_to date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare k text := case p_kind when 'tender' then 'tender' else 'type' end; n int := p_to - p_from + 1; byday boolean; cmpday boolean := false; ms text[]; fell boolean := false; r jsonb; v_all text[]; bad text[];
begin
  if auth.uid() is null or not exists (select 1 from members x where x.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_kind not in ('order_type', 'tender') or n is null or n < 1 or n > 800 then return jsonb_build_object('allowed', true, 'error', 'question'); end if;
  byday := n <= 62 and (select count(distinct o.day) from orc_rows o where o.kind = k and o.closed and o.day >= p_from and o.day <= p_to and coalesce(o.n1, 0) <> 0) = n;
  if byday and p_cmp_from is not null then cmpday := (select count(distinct o.day) from orc_rows o where o.kind = k and o.closed and o.day >= p_cmp_from and o.day <= p_cmp_to and coalesce(o.n1, 0) <> 0) = p_cmp_to - p_cmp_from + 1; end if;
  if byday then
    with c as (select l1 as name, sum(n1) a, sum(n2) c from orc_rows where kind = k and closed and day >= p_from and day <= p_to group by 1),
    p as (select l1 as name, sum(n1) a, sum(n2) c from orc_rows where cmpday and kind = k and closed and day >= p_cmp_from and day <= p_cmp_to group by 1),
    sd as (select count(*) filter (where s.day >= p_from and s.day <= p_to) now, count(*) filter (where s.day >= p_cmp_from and s.day <= p_cmp_to) was from ct_sales_day s where s.location_code <> '000000' and s.net >= 100 and ((s.day >= p_from and s.day <= p_to) or (s.day >= p_cmp_from and s.day <= p_cmp_to)))
    select jsonb_build_object('basis', 'days', 'from', p_from, 'to', p_to, 'months', '[]'::jsonb, 'fell_back', false,
      'cmp', case when cmpday then jsonb_build_object('from', p_cmp_from, 'to', p_cmp_to, 'store_days', (select now from sd), 'was_store_days', (select was from sd)) end,
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(c.name, orc_type_group(c.name), round(c.a, 2), c.c, case when cmpday then round(c.a, 2) end, case when cmpday then c.c end, case when cmpday then coalesce(round(p.a, 2), 0) end, case when cmpday then coalesce(p.c, 0) end) order by c.a desc nulls last), '[]') from c left join p using (name) where coalesce(c.a, 0) <> 0 or coalesce(c.c, 0) <> 0)) into r;
  else
    with l as (select m.* from orc_group_month m where m.kind in ('order_type', 'tender') and m.read_at = (select max(x.read_at) from orc_group_month x where x.kind = m.kind and x.period = m.period)),
    t as (select period, sum(n1) filter (where kind = 'tender') ta, sum(n2) filter (where kind = 'tender') tc, sum(n1) filter (where kind = 'order_type') oa, sum(n2) filter (where kind = 'order_type') oc from l group by 1)
    select array_agg(period order by period) filter (where case when p_kind = 'tender' then ta is not null and not (coalesce(tc > 1.2 * oc, false) or coalesce(ta > 1.4 * oa, false)) else oa is not null end), array_agg(period order by period) filter (where p_kind = 'tender' and (tc > 1.2 * oc or ta > 1.4 * oa)) into v_all, bad from t;
    select array_agg(x order by x) into ms from unnest(v_all) x where x >= to_char(p_from, 'YYYY-MM') and x <= to_char(p_to, 'YYYY-MM');
    if ms is null then select array_agg(x) into ms from (select max(x) x from unnest(v_all) x where x <= to_char(p_to, 'YYYY-MM')) q where x is not null; fell := ms is not null; end if;
    with mm as (select x p, to_char((x || '-01')::date - interval '1 year', 'YYYY-MM') y from unnest(ms) x), pr as (select * from mm where y = any (v_all)),
    l as (select m.* from orc_group_month m where m.kind = p_kind and m.read_at = (select max(x.read_at) from orc_group_month x where x.kind = m.kind and x.period = m.period)),
    c as (select l.name, sum(l.n1) a, sum(l.n2) c, sum(l.n1) filter (where l.period in (select p from pr)) ca, sum(l.n2) filter (where l.period in (select p from pr)) cc from l where l.period = any (ms) group by 1),
    p as (select l.name, sum(l.n1) a, sum(l.n2) c from l where l.period in (select y from pr) group by 1),
    sd as (select to_char(s.day, 'YYYY-MM') p, count(*) n, count(distinct s.location_code) st from ct_sales_day s where s.location_code <> '000000' and s.net >= 100 and (to_char(s.day, 'YYYY-MM') in (select p from mm) or to_char(s.day, 'YYYY-MM') in (select y from pr)) group by 1)
    select jsonb_build_object('basis', 'months', 'from', p_from, 'to', p_to, 'fell_back', fell, 'left_out', to_jsonb(coalesce(bad, '{}')), 'on_file', jsonb_build_object('first', v_all[1], 'last', v_all[cardinality(v_all)]),
      'touched', (select coalesce(jsonb_agg(to_char(g, 'YYYY-MM') order by g), '[]') from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') g),
      'months', (select coalesce(jsonb_agg(jsonb_build_array(mm.p, (select pr.y from pr where pr.p = mm.p), sd.st) order by mm.p), '[]') from mm left join sd on sd.p = mm.p),
      'cmp', (select case when count(*) > 0 then jsonb_build_object('months', jsonb_agg(pr.p order by pr.p), 'was', jsonb_agg(pr.y order by pr.p), 'store_days', (select sum(n) from sd where p in (select p from pr)), 'was_store_days', (select sum(n) from sd where p in (select y from pr))) end from pr),
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(c.name, orc_type_group(c.name), round(c.a, 2), c.c, round(c.ca, 2), c.cc, case when c.ca is not null then coalesce(round(p.a, 2), 0) end, case when c.ca is not null then coalesce(p.c, 0) end) order by c.a desc nulls last), '[]') from c left join p using (name) where coalesce(c.a, 0) <> 0 or coalesce(c.c, 0) <> 0)) into r;
  end if;
  return r || jsonb_build_object('allowed', true, 'kind', p_kind, 'row_columns', '["name","group","amount","count","compared_amount","compared_count","amount_before","count_before"]'::jsonb);
end $$;

-- Ways of ordering store by store over the months a stretch touches (the latest month on file when it touches none). The same answer as dunkin_orc_month('order_type'),
-- added up over those months for the stores on file in every one of them. months: the months added up; by_month: [month, stores on file].
create or replace function public.dunkin_order_stores(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare v_all text[]; ms text[]; fell boolean := false;
begin
  if auth.uid() is null or not exists (select 1 from members x where x.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select array_agg(period order by period) into v_all from (select distinct period from orc_store_month where kind = 'order_type') q;
  select array_agg(x order by x) into ms from unnest(v_all) x where x >= to_char(p_from, 'YYYY-MM') and x <= to_char(p_to, 'YYYY-MM');
  if ms is null then select array_agg(x) into ms from (select max(x) x from unnest(v_all) x where x <= to_char(p_to, 'YYYY-MM')) q where x is not null; fell := ms is not null; end if;
  return (with a as (select m.* from orc_store_month m join ct_locations l on l.code = m.location_code where l.active and l.code <> '000000' and m.kind = 'order_type' and m.period = any (ms)),
    w as (select location_code from a group by 1 having count(distinct period) = cardinality(ms)), d as (select a.* from a join w using (location_code)),
    tot as (select location_code, sum(n1) t1, sum(n2) t2 from d group by 1), g as (select location_code, orc_type_group(name) grp, sum(n1) net, sum(n2) checks from d group by 1, 2),
    gs as materialized (select g.*, g.net / nullif(t.t1, 0) sn, g.checks / nullif(t.t2, 0) sc, g.net / nullif(g.checks, 0) avg_chk from g join tot t using (location_code))
    select jsonb_build_object('allowed', true, 'kind', 'order_type', 'period', ms[cardinality(ms)], 'months', to_jsonb(coalesce(ms, '{}')), 'fell_back', fell, 'periods', to_jsonb(coalesce(v_all, '{}')), 'stores', (select count(*) from w), 'read_at', (select max(read_at) from d),
      'by_month', (select coalesce(jsonb_agg(jsonb_build_array(period, n) order by period), '[]') from (select period, count(distinct location_code) n from a group by 1) q),
      'groups', (select coalesce(jsonb_agg(jsonb_build_array(location_code, grp, round(net, 2), checks, round(avg_chk, 2), round(sn, 4), round(sc, 4)) order by location_code, net desc nulls last), '[]') from gs),
      'middle', (select coalesce(jsonb_agg(jsonb_build_array(grp, round(msn::numeric, 4), round(msc::numeric, 4), round(mavg::numeric, 2)) order by msn desc nulls last), '[]')
         from (select x.grp, percentile_cont(0.5) within group (order by coalesce(gs.sn, 0)) msn, percentile_cont(0.5) within group (order by coalesce(gs.sc, 0)) msc, percentile_cont(0.5) within group (order by gs.avg_chk) mavg
               from (select distinct grp from gs) x cross join w left join gs on gs.grp = x.grp and gs.location_code = w.location_code group by 1) z)));
end $$;

-- What was taken off app orders at the registers over a stretch, by app and by offer, beside another stretch, and the payouts paid in it.
-- apps: [app, times used, dollars, times used before, dollars before]. offers: [name, app, times used, dollars, first day, last day], the 15 biggest. by_day: [day, dollars].
create or replace function public.dunkin_delivery_span(p_from date, p_to date, p_cmp_from date default null, p_cmp_to date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
begin
  if auth.uid() is null or not exists (select 1 from members x where x.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return (with o as materialized (select o.day, o.offer, o.uses, o.amount, delivery_app(o.offer) app, o.day >= p_from and o.day <= p_to now, coalesce(o.day >= p_cmp_from and o.day <= p_cmp_to, false) was from orc_offer_day o where (o.day >= p_from and o.day <= p_to) or (o.day >= p_cmp_from and o.day <= p_cmp_to)),
    ap as (select * from o where app is not null),
    dn as (select count(distinct day) filter (where now) a, count(distinct day) filter (where was) b from o),
    sd as (select count(*) filter (where s.day >= p_from and s.day <= p_to) a, count(*) filter (where s.day >= p_cmp_from and s.day <= p_cmp_to) b from ct_sales_day s where s.location_code <> '000000' and s.net >= 100 and s.day in (select day from o)),
    t as (select substring(offer from '^[A-Z]+[0-9]{4}') code, app, (array_agg(offer order by length(offer) desc, offer))[1] name, sum(uses) uses, sum(amount) usd, min(day) a, max(day) z from ap where now group by 1, 2)
    select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'days', (select a from dn), 'store_days', (select a from sd),
      'cmp', (select case when b > 0 then jsonb_build_object('from', p_cmp_from, 'to', p_cmp_to, 'days', b, 'store_days', (select b from sd)) end from dn),
      'apps', (select coalesce(jsonb_agg(jsonb_build_array(app, u, round(a, 2), u0, round(a0, 2)) order by a desc nulls last), '[]') from (select app, sum(uses) filter (where now) u, sum(amount) filter (where now) a, sum(uses) filter (where was) u0, sum(amount) filter (where was) a0 from ap group by 1) q),
      'offers', (select coalesce(jsonb_agg(jsonb_build_array(name, app, uses, round(usd, 2), a, z) order by usd desc), '[]') from (select * from t order by usd desc limit 15) q),
      'by_day', (select coalesce(jsonb_agg(jsonb_build_array(day, round(a, 2)) order by day), '[]') from (select day, sum(amount) a from ap where now group by 1) q),
      'statements', (select coalesce(jsonb_agg(jsonb_build_array(app, location_code, m, n, sales, commission, other_fees, ads, promo_store, promo_app, credits, errors, adjustments, net, unexplained, tax) order by m, app, location_code), '[]')
         from (select app, location_code, to_char(paid_on, 'YYYY-MM') m, count(*) n, sum(sales) sales, sum(commission) commission, sum(other_fees) other_fees, sum(ads) ads, sum(promo_store) promo_store, sum(promo_app) promo_app, sum(credits) credits, sum(errors) errors, sum(adjustments) adjustments, sum(net) net, sum(unexplained) unexplained, sum(tax) tax from delivery_statements where paid_on >= p_from and paid_on <= p_to group by 1, 2, 3) q)));
end $$;

-- The food quality signs over a stretch, beside another: voids and supplier credits by day, returns for the months the stretch touches (the latest month on file when none is).
-- rows: the columns of dunkin_quality(), then voids and credits as counts. A rate needs enough behind it: 55 checks a day on average, and 10 supplier deliveries.
-- totals: this stretch and the other, for the stores with checks in both. series: [the day, or the Monday, or the month; voids; checks].
create or replace function public.dunkin_quality_span(p_from date, p_to date, p_cmp_from date default null, p_cmp_to date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare v_all text[]; ms text[]; fell boolean := false; g text := case when p_to - p_from > 180 then 'month' when p_to - p_from > 34 then 'week' else 'day' end;
begin
  if auth.uid() is null or not exists (select 1 from members x where x.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select array_agg(period order by period) into v_all from (select distinct period from orc_store_month where kind = 'adjust' and name = 'Returns') q;
  select array_agg(x order by x) into ms from unnest(v_all) x where x >= to_char(p_from, 'YYYY-MM') and x <= to_char(p_to, 'YYYY-MM');
  if ms is null then select array_agg(x) into ms from (select max(x) x from unnest(v_all) x where x <= to_char(p_to, 'YYYY-MM')) q where x is not null; fell := ms is not null; end if;
  return (with s as materialized (select s.location_code c, s.day, s.void_count v, s.checks k, -s.voids usd, s.day >= p_from and s.day <= p_to now from ct_sales_day s join ct_locations l on l.code = s.location_code
            where l.active and l.code <> '000000' and s.net > 0 and s.checks > 0 and ((s.day >= p_from and s.day <= p_to) or (s.day >= p_cmp_from and s.day <= p_cmp_to))),
    v as materialized (select c, coalesce(sum(v) filter (where now), 0) v1, coalesce(sum(k) filter (where now), 0) k1, count(*) filter (where now) d1, sum(v) filter (where not now) v0, sum(k) filter (where not now) k0, count(*) filter (where not now) d0, sum(usd) filter (where now) u1, sum(usd) filter (where not now) u0 from s group by 1),
    rt as (select location_code c, sum(n1) n, -sum(n2) usd from orc_store_month where kind = 'adjust' and name = 'Returns' and period = any (ms) group by 1),
    rc as (select location_code c, sum(checks) k from orc_store_month_sales where period = any (ms) group by 1),
    dc as materialized (select location_code c, count(*) filter (where now and ship) s1, count(*) filter (where now and not ship) k1, sum(amount) filter (where now and not ship) usd, count(*) filter (where not now and ship) s0, count(*) filter (where not now and not ship) k0
            from (select i.location_code, i.amount, i.order_type = 'Std Order Shipment' ship, i.invoice_date >= p_from and i.invoice_date <= p_to now from dcp_invoices i where i.order_type in ('Std Order Shipment', 'OS&D Credit', 'Quality Control') and ((i.invoice_date >= p_from and i.invoice_date <= p_to) or (i.invoice_date >= p_cmp_from and i.invoice_date <= p_cmp_to))) q group by 1),
    dd as (select distinct o.location_code c, o.day from sup_order_lines o where p_to - p_from <= 100 and o.day >= p_from and o.day <= p_to and o.ordered > 0),
    dn as (select s.c, count(*) filter (where dd.c is null) missed, count(dd.c) got from s left join dd on dd.c = s.c and dd.day = s.day where s.now and to_char(s.day, 'MM-DD') <> '12-25' group by 1)
    select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'returns_months', to_jsonb(coalesce(ms, '{}')), 'returns_fell_back', fell, 'invoices_to', (select max(invoice_date) from dcp_invoices), 'grain', g,
      'on_file', (select jsonb_build_object('last', max(day)) from ct_sales_day where net > 0),
      'totals', (select jsonb_build_object('voids', sum(v1), 'checks', sum(k1), 'usd', round(sum(u1), 2), 'stores', count(*) filter (where d1 > 0), 'same', jsonb_build_object('stores', count(*) filter (where d1 > 0 and d0 > 0), 'voids', sum(v1) filter (where d0 > 0), 'checks', sum(k1) filter (where d0 > 0), 'voids_before', sum(v0) filter (where d1 > 0), 'checks_before', sum(k0) filter (where d1 > 0))) from v),
      'credits', (select jsonb_build_object('usd', round(coalesce(sum(usd), 0), 2), 'count', coalesce(sum(k1), 0), 'deliveries', coalesce(sum(s1), 0), 'stores', count(*) filter (where k1 > 0), 'count_before', sum(k0), 'deliveries_before', sum(s0)) from dc),
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(v.c, v.k1, round(1000.0 * v.v1 / nullif(v.k1, 0), 2), case when v.k0 > 55 * v.d0 and v.d0 >= 0.6 * v.d1 then round(1000.0 * v.v0 / v.k0, 2) end, rt.n, round(1000.0 * rt.n / nullif(rc.k, 0), 2), round(rt.usd, 2),
           dc.s1, case when dc.s1 >= 10 then round(100.0 * dc.k1 / dc.s1, 1) end, case when dc.s0 >= 10 then round(100.0 * dc.k0 / dc.s0, 1) end, round(dc.usd, 2), case when dn.got > 0 then dn.missed end, v.d1, v.v1, dc.k1) order by v.c), '[]')
         from v left join rt using (c) left join rc using (c) left join dc using (c) left join dn using (c) where v.d1 > 0 and v.k1 > 55 * v.d1),
      'series', (select coalesce(jsonb_agg(jsonb_build_array(b, x, k) order by b), '[]') from (select date_trunc(g, day)::date b, sum(v) x, sum(k) k from s where now group by 1) q)));
end $$;
revoke all on function public.dunkin_offers_span(date, date, date, date), public.dunkin_orc_span(text, date, date, date, date), public.dunkin_order_stores(date, date), public.dunkin_delivery_span(date, date, date, date), public.dunkin_quality_span(date, date, date, date) from public, anon;
grant execute on function public.dunkin_offers_span(date, date, date, date), public.dunkin_orc_span(text, date, date, date, date), public.dunkin_order_stores(date, date), public.dunkin_delivery_span(date, date, date, date), public.dunkin_quality_span(date, date, date, date) to authenticated, service_role;
