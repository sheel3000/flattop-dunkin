-- WHAT DONUTS EARN, FOR THE APP AND FOR THE SUGGESTED ORDER (branch donutmoney). New functions, one timer and two questions; nothing is replaced.
-- Only store-days with an order from the kitchen and whole register lines (within 2% of net sales) are counted.

-- Service side: what a piece costs and brings at each store, from its own last p_days days on file. Below 5 such days a store takes its price list's numbers (Illinois pays
-- one price list, Indiana and Michigan another) and basis says so.
--   grp     'Donuts' is donuts with fancies, as in donut_expects and donut_group_days. 'Donuts only', 'Fancies' and 'Munchkins' beside it
--   cost    the kitchen's price a piece, the average of what came. A flavor's own price is on its order line and can be twice this: use that for one flavor
--   menu    rung up a piece before free offers; price: after offers that name a donut or Munchkins. Tins and special boxes are left out: their price holds a container
--   keep    price - cost; ratio: keep / cost, one missed sale against one left over; need: cost / price, the share of extra pieces that has to sell to pay for them
-- Not taken off: royalty and ad fund, delivery app commissions, boxes, other discounts. The kitchen's fees are the same each week whatever is ordered, so they are not in cost.
create or replace function public.donut_money(p_store text default null, p_days integer default 28)
returns table(location_code text, grp text, cost numeric, menu numeric, price numeric, keep numeric, ratio numeric, need numeric, days integer, from_day date, to_day date, came numeric, rung numeric, basis text)
language sql stable security definer set search_path to 'public' as $$
  with z as (select max(m.day) d from donut_money_days m where m.ok and m.dd + m.md > 0),
  m as (select t.*, case when l.state = 'IL' then 'IL' else 'IN' end lst from donut_money_days t join ct_locations l on l.code = t.location_code, z where t.ok and t.dd + t.md > 0 and t.day > z.d - p_days),
  g as (select m.location_code c, m.lst, m.day, x.* from m cross join lateral (values
    ('Donuts only', m.dd, m.dc, m.d1q + m.dsq + 6 * m.d6q + 12 * m.d12q + m.dxp, m.d1a + m.dsa + m.d6a + m.d12a + m.dxa + m.dup, m.ofda),
    ('Fancies', m.fd, m.fc, m.fq, m.fa, 0),
    ('Donuts', m.dd + m.fd, m.dc + m.fc, m.d1q + m.dsq + 6 * m.d6q + 12 * m.d12q + m.dxp + m.fq, m.d1a + m.dsa + m.d6a + m.d12a + m.dxa + m.dup + m.fa, m.ofda),
    ('Munchkins', m.md, m.mc, m.m1q + 3 * m.m3q + 5 * m.m5q + 10 * m.m10q + 25 * m.m25q + 50 * m.m50q, m.m1a + m.m3a + m.m5a + m.m10a + m.m25a + m.m50a, m.ofma)) x(grp, u, t, q, a, o)),
  own as (select g.c, g.lst, g.grp, sum(u) u, sum(t) t, sum(q) q, sum(a) a, sum(o) o, count(distinct g.day)::integer n, min(g.day) a0, max(g.day) z0 from g group by 1, 2, 3),
  lst as (select own.lst, own.grp, sum(u) u, sum(t) t, sum(q) q, sum(a) a, sum(o) o, max(n) n, min(a0) a0, max(z0) z0 from own group by 1, 2),
  st as (select l.code c, case when l.state = 'IL' then 'IL' else 'IN' end lst from ct_locations l where l.active and l.state in ('IL', 'IN', 'MI') and l.code <> '000000' and (p_store is null or l.code = p_store)),
  r as (select st.c, b.grp, b.basis, b.u, b.t, b.q, b.a, b.o, b.n, b.a0, b.z0 from st join lateral (
      select own.grp, 'store'::text basis, own.u, own.t, own.q, own.a, own.o, own.n, own.a0, own.z0 from own where own.c = st.c and own.n >= 5 and own.q >= 20 and own.u > 0
      union all select lst.grp, 'price list', lst.u, lst.t, lst.q, lst.a, lst.o, lst.n, lst.a0, lst.z0 from lst where lst.lst = st.lst and lst.q > 0 and lst.u > 0
        and not exists (select 1 from own where own.c = st.c and own.grp = lst.grp and own.n >= 5 and own.q >= 20 and own.u > 0)) b on true)
  select r.c, r.grp, round(r.t / r.u, 4), round(r.a / r.q, 4), round((r.a - r.o) / r.q, 4), round((r.a - r.o) / r.q - r.t / r.u, 4), round(((r.a - r.o) / r.q - r.t / r.u) / (r.t / r.u), 2), round((r.t / r.u) / ((r.a - r.o) / r.q), 4), r.n, r.a0, r.z0, r.u, r.q, r.basis
  from r where r.a > r.o and r.t > 0 order by 1, 2
$$;
revoke all on function public.donut_money(text, integer) from public, anon, authenticated;
grant execute on function public.donut_money(text, integer) to service_role;

-- For the app: every store over the days picked. Sums only; the page divides. Members only
create or replace function public.dunkin_donut_money(p_from date, p_to date, p_store text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' set work_mem to '32MB' as $fn$
declare r jsonb; v_mon date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(month) into v_mon from ct_price_month where vendor_code = 'SUP' and month <= date_trunc('month', p_to) and amount > 0;
  with d as materialized (select * from donut_money_days t where t.day between p_from and p_to and (p_store is null or t.location_code = p_store)),
  j as materialized (select * from d where ok and dd + md > 0),
  -- the fees on a store's latest weekly invoice that come back every week
  f as (select i.location_code c, max(i.invoice_date) at, (select sum(x.value) from sup_invoice_items x where x.location_code = i.location_code and x.invoice_date = max(i.invoice_date) and x.item_type <> 'Order' and x.value > 0 and x.description ~* '^(delivery|fuel|software)|cogs surcharge') w
    from sup_invoices i where i.invoice_date <= greatest(p_to + 6, (select min(invoice_date) from sup_invoices)) and (p_store is null or i.location_code = p_store) group by 1),
  s as (select location_code c, max(src) src, count(*) n, sum(dd) dd, sum(dc) dc, sum(fd) fd, sum(fc) fc, sum(md) md, sum(mc) mc, sum(d1q + dsq + 6 * d6q + 12 * d12q + dxp) dr, sum(d1a + dsa + d6a + d12a + dxa + dup) da, sum(fq) fq, sum(fa) fa,
      sum(m1q + 3 * m3q + 5 * m5q + 10 * m10q + 25 * m25q + 50 * m50q) mr, sum(m1a + m3a + m5a + m10a + m25a + m50a) ma, sum(mxp) mxp, sum(mxa) mxa, sum(ofd) ofd, sum(ofda) ofda, sum(ofm) ofm, sum(ofma) ofma, sum(apd) apd, sum(apdn) apdn, sum(apm) apm, sum(apmn) apmn, sum(ck) ck, sum(ckd) ckd, sum(ckdd) ckdd, count(ck) ckn,
      jsonb_build_array(sum(d1q), sum(d1a), sum(d6q), sum(d6a), sum(d12q), sum(d12a), sum(dsq), sum(dsa), sum(dxp), sum(dxa), sum(dup), sum(m1q), sum(m1a), sum(m3q), sum(m3a), sum(m5q), sum(m5a), sum(m10q), sum(m10a), sum(m25q), sum(m25a), sum(m50q), sum(m50a)) ways
    from j group by 1),
  pm as (select case when l.state = 'IL' then 'IL' else 'IN' end lst, p.vendor_item, k.name, k.kind, sum(p.qty) u, sum(p.amount) t from ct_price_month p join donut_kinds k on k.vendor_item = p.vendor_item and k.kind <> 'other' join ct_locations l on l.code = p.location_code
    where p.month = v_mon and p.vendor_code = 'SUP' and p.qty > 0 and (p_store is null or (l.state = 'IL') = ((select state from ct_locations where code = p_store) = 'IL')) group by 1, 2, 3, 4),
  bx as (select p.product_number pn, sum(p.amount) / sum(p.qty * substring(p.package from '\((\d+)')::numeric) each from ct_price_month p where p.month = v_mon and p.vendor_code = 'NDCP' and p.product_number in ('P10097', 'P10098', 'P10099', 'P10101', 'P10102') and p.qty > 0 and p.package ~ '\(\d+\)' group by 1)
  select jsonb_build_object('allowed', true, 'from', (select min(day) from j), 'to', (select max(day) from j), 'first', (select min(day) from donut_money_days), 'last', (select max(day) from donut_money_days where ok and dd + md > 0), 'days', (select count(distinct day) from j),
    'on_file', between_runs((select array_agg(distinct day) from j)), 'all_on_file', between_runs((select array_agg(distinct day) from donut_money_days where dd + md > 0)),
    'left_out', jsonb_build_object('no_order', (select count(*) from d where ok and dd + md = 0), 'not_whole', (select count(*) from d where not ok)),
    'drink_days', between_runs((select array_agg(distinct day) from j where ck is not null)),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', s.c, 'name', l.name, 'state', l.state, 'src', s.src, 'n', s.n, 'dd', s.dd, 'dc', round(s.dc, 2), 'fd', s.fd, 'fc', round(s.fc, 2), 'md', s.md, 'mc', round(s.mc, 2), 'dr', s.dr, 'da', round(s.da, 2), 'fq', s.fq, 'fa', round(s.fa, 2), 'mr', s.mr, 'ma', round(s.ma, 2), 'mxp', s.mxp, 'mxa', round(s.mxa, 2),
        'ofd', s.ofd, 'ofda', round(s.ofda, 2), 'ofm', s.ofm, 'ofma', round(s.ofma, 2), 'apd', s.apd, 'apdn', s.apdn, 'apm', s.apm, 'apmn', s.apmn, 'ck', s.ck, 'ckd', s.ckd, 'ckdd', s.ckdd, 'ways', s.ways, 'fee', f.w) order by s.c), '[]'::jsonb) from s join ct_locations l on l.code = s.c left join f on f.c = s.c),
    'fees', (select jsonb_build_object('week', round(sum(w)), 'stores', count(*), 'at', max(at)) from f where w is not null),
    'menu', case when p_store is null then (select jsonb_agg(jsonb_build_object('item', item, 'price', price, 'stores', n) order by item, n desc) from (select item, price, count(*) n from donut_menu_prices group by 1, 2) q) else (select jsonb_agg(jsonb_build_object('item', item, 'price', price, 'stores', 1)) from donut_menu_prices where location_code = p_store) end,
    'cost_month', v_mon, 'costs', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'kind', kind, 'il', il, 'ilu', ilu, 'in', inn, 'inu', inu) order by coalesce(ilu, 0) + coalesce(inu, 0) desc), '[]'::jsonb) from (select max(name) name, kind, round(sum(t) filter (where lst = 'IL') / nullif(sum(u) filter (where lst = 'IL'), 0), 4) il, sum(u) filter (where lst = 'IL') ilu, round(sum(t) filter (where lst = 'IN') / nullif(sum(u) filter (where lst = 'IN'), 0), 4) inn, sum(u) filter (where lst = 'IN') inu from pm group by kind, vendor_item) q),
    'boxes', (select jsonb_object_agg(case pn when 'P10097' then 'd12' when 'P10098' then 'd6' when 'P10099' then 'm10' when 'P10101' then 'm25' else 'm50' end, round(each, 4)) from bx)) into r;
  return r;
end $fn$;
revoke all on function public.dunkin_donut_money(date, date, text) from public, anon;
grant execute on function public.dunkin_donut_money(date, date, text) to authenticated, service_role;

insert into public.store_questions (seed, kind, stores, question, why, live) values
  ('royalty', 'donuts', '{}', 'What percent of sales goes to Dunkin'' for royalty, and what percent to the ad fund?', 'Neither is on file, so what a donut keeps is shown before both. They come off sales, so a donut left over costs the same and one sold keeps less.', null),
  ('kitchen-lists', 'fees', '{}', 'Why does the donut kitchen charge Indiana and Michigan stores more a piece than Illinois stores?', 'In December 2026 a glazed donut was 35.4 cents there and 31.6 in Illinois, and a glazed Munchkin 11 cents against 6.3. It may be another kitchen, or a price with the delivery in it. Illinois stores pay weekly fees on top; whether the others do is not on file.', null)
on conflict (seed) do nothing;

-- After the morning's items, once an hour: new days, and the last three again
select cron.schedule('donut-money', '22 * * * *', 'select public.donut_money_refresh()');
