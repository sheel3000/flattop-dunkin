-- Any stretch of days on Busy hours and Buying (branch period-ops). The dates and the rules for holding one stretch against another are in 20270102091000_between_labor.sql. New functions only.
-- BUSY HOURS. Checks and sales hour by hour: each day while there are 14 or fewer, otherwise an ordinary Monday, Tuesday and so on (added up, with how many of each day are behind it)
create or replace function public.dunkin_hours_between(p_from date, p_to date, p_prev_from date, p_prev_to date, p_year_from date, p_year_to date, p_codes text[] default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' set work_mem to '48MB' as $function$
declare r jsonb; v_each boolean := p_to - p_from < 14;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  with st as materialized (select code c from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))),
  w(k, a, z) as (values ('cur', p_from, p_to), ('prev', p_prev_from, p_prev_to), ('year', p_year_from, p_year_to)),
  sd as materialized (select w.k, h.location_code c, h.day, h.day - w.a i, sum(h.checks) ck, sum(h.amount) amt from w join ct_hours_day h on h.day between w.a and w.z join st on st.c = h.location_code group by 1, 2, 3, 4),
  lab as (select b.location_code c, b.day, coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) h from ct_labor_used b join st on st.c = b.location_code where b.day between p_from and p_to),
  hr as (select case when v_each then h.day::text else extract(isodow from h.day)::text end k, h.hour, sum(h.checks) ck, sum(h.amount) amt from ct_hours_day h join st on st.c = h.location_code where h.day between p_from and p_to group by 1, 2)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'each_day', v_each, 'first', (select min(day) from ct_hours_day),
    'days', (select count(distinct day) from sd where k = 'cur'), 'missing', between_runs((select array_agg(distinct s.day) from ct_sales_day s where s.day between p_from and p_to and s.net >= 100 and s.day not in (select day from sd where k = 'cur'))),
    'of', (select jsonb_object_agg(k, n) from (select case when v_each then day::text else extract(isodow from day)::text end k, count(distinct day) n from sd where k = 'cur' group by 1) q),
    'total', (select jsonb_build_object('checks', sum(ck), 'sales', round(sum(amt), 2), 'store_days', count(*)) from sd where k = 'cur'),
    'worked', (select jsonb_build_object('store_days', count(*), 'hours', round(sum(l.h), 2), 'checks', sum(x.ck), 'sales', round(sum(x.amt), 2)) from sd x join lab l on l.c = x.c and l.day = x.day where x.k = 'cur' and l.h > 0 and x.ck > 0),
    'held', (select jsonb_object_agg(k, j) from (select o.k, jsonb_build_object('store_days', count(*), 'days', count(distinct o.day), 'checks', sum(x.ck), 'checks0', sum(o.ck), 'sales', round(sum(x.amt), 2), 'sales0', round(sum(o.amt), 2)) j
      from sd x join sd o on o.c = x.c and o.i = x.i and o.k <> 'cur' where x.k = 'cur' and x.ck > 0 and o.ck > 0 group by 1) q),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(k, hour, ck, round(amt, 2)) order by k, hour), '[]'::jsonb) from hr)) into r;
  return r;
end $function$;

-- ORDERS, by the day delivered (the day expected while there is none) or the day placed
create or replace function public.dunkin_orders_between(p_from date, p_to date, p_prev_from date, p_prev_to date, p_year_from date, p_year_to date, p_codes text[] default null, p_by text default 'day', p_placed boolean default false)
returns jsonb language plpgsql stable security definer set search_path to 'public' set work_mem to '48MB' as $function$
declare r jsonb; v_first date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select min(case when p_placed then created else coalesce(delivered, expected) end) into v_first from ct_orders;
  with st as materialized (select code c from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))),
  w(k, a, z) as (select * from (values ('cur', p_from, p_to), ('prev', p_prev_from, p_prev_to), ('year', p_year_from, p_year_to)) v(k, a, z) where k = 'cur' or a >= v_first),
  o as materialized (select w.k, x.location_code c, x.d, x.d - w.a i, coalesce(x.vendor_code, '') v, x.total, x.auto, x.delivered is null nodate from w join (select q.*, case when p_placed then created else coalesce(delivered, expected) end d from ct_orders q where coalesce(status, 0) <> 4) x on x.d between w.a and w.z join st on st.c = x.location_code),
  t as (select w.k, s.location_code c from w join ct_sales_day s on s.day between w.a and w.z join st on st.c = s.location_code where s.net >= 100 group by w.k, w.a, w.z, s.location_code having count(*) >= w.z - w.a + 1 - between_miss(w.z - w.a + 1)),
  same as materialized (select y.k, x.c from t x join t y on y.c = x.c and y.k <> 'cur' where x.k = 'cur'),
  h as materialized (select s.k, o.c, o.v, sum(o.total) filter (where o.k = 'cur') cur, sum(o.total) filter (where o.k = s.k) was, count(*) filter (where o.k = 'cur') ncur, count(*) filter (where o.k = s.k) nwas from same s join o on o.c = s.c and o.k in ('cur', s.k) group by 1, 2, 3),
  hv as (select v, jsonb_object_agg(k, jsonb_build_array(round(cur), round(was))) j from (select k, v, coalesce(sum(cur), 0) cur, coalesce(sum(was), 0) was from h group by 1, 2) q group by 1),
  hc as (select c, jsonb_object_agg(k, jsonb_build_array(round(cur), round(was))) j from (select k, c, coalesce(sum(cur), 0) cur, coalesce(sum(was), 0) was from h group by 1, 2) q group by 1)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'by', p_by, 'first', v_first, 'last', (select max(case when p_placed then created else coalesce(delivered, expected) end) from ct_orders), 'pulled', (select max(loaded_at) from ct_orders),
    'total', (select jsonb_build_object('orders', count(*), 'total', round(sum(total)), 'stores', count(distinct c), 'auto', count(*) filter (where auto), 'no_date', count(*) filter (where nodate)) from o where k = 'cur'),
    'held', (select jsonb_object_agg(k, j) from (select s.k, jsonb_build_object('stores', count(distinct s.c), 'total', round(sum(h.cur)), 'total0', round(sum(h.was)), 'orders', sum(h.ncur), 'orders0', sum(h.nwas)) j from same s left join h on h.k = s.k and h.c = s.c group by 1) q),
    'vendors', (select coalesce(jsonb_agg(jsonb_build_object('code', q.v, 'vendor', coalesce(n.name, nullif(q.v, ''), 'No vendor named'), 'orders', q.n, 'total', q.t, 'stores', q.s, 'held', hv.j) order by q.t desc nulls last), '[]'::jsonb)
      from (select v, count(*) n, round(sum(total)) t, count(distinct c) s from o where k = 'cur' group by 1) q left join ct_vendors n on n.code = q.v left join hv on hv.v = q.v),
    'bars', (select coalesce(jsonb_agg(jsonb_build_array(b, n, t, s) order by b), '[]'::jsonb) from (select between_bar(d, p_by) b, count(*) n, round(sum(total)) t, count(distinct c) s from o where k = 'cur' group by 1) q),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', q.c, 'orders', q.n, 'total', q.t, 'held', hc.j) order by q.t desc nulls last), '[]'::jsonb) from (select c, count(*) n, round(sum(total)) t from o where k = 'cur' group by 1) q left join hc on hc.c = q.c)) into r;
  return r;
end $function$;

-- FOOD COST: what was bought over what was sold, from ct_food_day. A whole month comes to the same numbers as dunkin_food()
create or replace function public.dunkin_food_between(p_from date, p_to date, p_prev_from date, p_prev_to date, p_year_from date, p_year_to date, p_codes text[] default null, p_by text default 'day')
returns jsonb language plpgsql stable security definer set search_path to 'public' set work_mem to '48MB' as $function$
declare r jsonb; v_first date; v_last date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select min(day), max(day) into v_first, v_last from ct_food_day where bills > 0;
  with st as materialized (select code c from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))),
  w(k, a, z, n) as (select k, a, z, z - a + 1 from (values ('cur', p_from, p_to), ('prev', p_prev_from, p_prev_to), ('year', p_year_from, p_year_to)) v(k, a, z) where k = 'cur' or a >= v_first),
  s as materialized (select w.k, s.location_code c, between_bar(s.day - w.a + p_from, p_by) b, sum(s.net) net, count(*) filter (where s.net >= 100) days from w join ct_sales_day s on s.day between w.a and w.z join st on st.c = s.location_code group by 1, 2, 3),
  f as materialized (select w.k, f.location_code c, between_bar(f.day - w.a + p_from, p_by) b, sum(f.bills) bills, sum(f.purchases) t, sum(f.distributor) dist, sum(f.kitchen) kit, sum(f.others) oth, sum(f.food) food, sum(f.paper) paper, sum(f.premium) prem, sum(f.other) other, sum(f.unknown) unk, count(*) filter (where f.distributor > 0) drops
    from w join ct_food_day f on f.day between w.a and w.z join st on st.c = f.location_code group by 1, 2, 3),
  sc as (select k, c, sum(net) net, sum(days) days from s group by 1, 2),
  fc as materialized (select k, c, sum(bills) bills, sum(t) t, sum(dist) dist, sum(kit) kit, sum(oth) oth, sum(food) food, sum(paper) paper, sum(prem) prem, sum(other) other, sum(unk) unk, sum(drops) drops from f group by 1, 2),
  -- a store is in when it traded the stretch and has bills on file: in the stretch itself from four weeks on; for a shorter one in the five weeks up to it, since a few days with no delivery are real
  q as materialized (select sc.k, sc.c, sc.net from sc join w on w.k = sc.k left join fc on fc.k = sc.k and fc.c = sc.c where sc.days >= w.n - between_miss(w.n)
    and case when w.n >= 28 then coalesce(fc.t, 0) > 0 else exists (select 1 from ct_food_day x where x.location_code = sc.c and x.day between w.z - 34 and w.z and x.bills > 0) end),
  both_ as materialized (select y.k, x.c from q x join q y on y.c = x.c and y.k <> 'cur' where x.k = 'cur'),
  v as materialized (select q.k, q.c, q.net, coalesce(fc.bills, 0) bills, coalesce(fc.t, 0) t, coalesce(fc.dist, 0) dist, coalesce(fc.kit, 0) kit, coalesce(fc.oth, 0) oth, coalesce(fc.food, 0) food, coalesce(fc.paper, 0) paper, coalesce(fc.prem, 0) prem, coalesce(fc.other, 0) other, coalesce(fc.unk, 0) unk, coalesce(fc.drops, 0) drops from q left join fc on fc.k = q.k and fc.c = q.c),
  hc as (select x.c, jsonb_object_agg(b.k, jsonb_build_array(round(y.net, 2), round(y.food, 2), round(y.paper, 2), round(y.t, 2))) j from both_ b join v x on x.c = b.c and x.k = 'cur' join v y on y.c = b.c and y.k = b.k group by 1),
  bn as (select s.b, sum(s.net) net from s join q on q.k = s.k and q.c = s.c where s.k = 'cur' group by 1), bf as (select f.b, sum(f.food) food, sum(f.paper) paper, sum(f.t) t, sum(f.bills) bills, sum(f.drops) drops from f join q on q.k = f.k and q.c = f.c where f.k = 'cur' group by 1),
  yn as (select s.b, sum(s.net) net from s join both_ q on q.k = s.k and q.c = s.c where s.k = 'year' group by 1), yf as (select f.b, sum(f.food) food, sum(f.paper) paper from f join both_ q on q.k = f.k and q.c = f.c where f.k = 'year' group by 1)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'by', p_by, 'target', 28, 'first', v_first, 'last', v_last, 'stores_trading', (select count(*) from sc where k = 'cur' and days > 0),
    'total', (select jsonb_build_object('stores', count(*), 'net', round(sum(net), 2), 'bills', sum(bills), 'purchases', round(sum(t), 2), 'distributor', round(sum(dist), 2), 'kitchen', round(sum(kit), 2), 'others', round(sum(oth), 2), 'food', round(sum(food), 2), 'paper', round(sum(paper), 2),
      'premium', round(sum(prem), 2), 'other', round(sum(other), 2), 'unknown', round(sum(unk), 2), 'drops', sum(drops)) from v where k = 'cur'),
    'held', (select jsonb_object_agg(k, j) from (select b.k, jsonb_build_object('stores', count(*), 'net', round(sum(x.net), 2), 'net0', round(sum(y.net), 2), 'food', round(sum(x.food), 2), 'food0', round(sum(y.food), 2), 'paper', round(sum(x.paper), 2), 'paper0', round(sum(y.paper), 2),
      'purchases', round(sum(x.t), 2), 'purchases0', round(sum(y.t), 2), 'drops', sum(x.drops), 'drops0', sum(y.drops)) j from both_ b join v x on x.c = b.c and x.k = 'cur' join v y on y.c = b.c and y.k = b.k group by 1) q2),
    'stores', (select coalesce(jsonb_agg(jsonb_build_array(v.c, round(net, 2), round(food, 2), round(paper, 2), round(t, 2), bills, drops, hc.j) order by v.c), '[]'::jsonb) from v left join hc on hc.c = v.c where k = 'cur'),
    'bars', (select coalesce(jsonb_agg(jsonb_build_array(bn.b, round(bn.net, 2), round(coalesce(bf.food, 0), 2), round(coalesce(bf.paper, 0), 2), round(coalesce(bf.t, 0), 2), coalesce(bf.bills, 0), coalesce(bf.drops, 0), round(yn.net, 2), round(yf.food, 2), round(yf.paper, 2)) order by bn.b), '[]'::jsonb)
      from bn left join bf on bf.b = bn.b left join yn on yn.b = bn.b left join yf on yf.b = bn.b)) into r;
  return r;
end $function$;

-- NATIONAL DCP: its own invoices by the date on them, for the stores read. What is still open has no dates of its own: that stays in dunkin_more('dcp')
create or replace function public.dunkin_dcp_between(p_from date, p_to date, p_prev_from date, p_prev_to date, p_year_from date, p_year_to date, p_codes text[] default null, p_by text default 'day')
returns jsonb language plpgsql stable security definer set search_path to 'public' set work_mem to '48MB' as $function$
declare r jsonb; v_first date; v_last date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select min(invoice_date), max(invoice_date) into v_first, v_last from dcp_invoices;
  with f as materialized (select location_code c, min(invoice_date) f from dcp_invoices where p_codes is null or location_code = any (p_codes) group by 1),
  w(k, a, z) as (select * from (values ('cur', p_from, p_to), ('prev', p_prev_from, p_prev_to), ('year', p_year_from, p_year_to)) v(k, a, z) where k = 'cur' or a >= v_first),
  i as materialized (select w.k, i.location_code c, i.invoice_date d, i.kind, i.order_type, i.amount from w join dcp_invoices i on i.invoice_date between w.a and w.z join f on f.c = i.location_code),
  same as materialized (select w.k, f.c from w join f on f.f <= w.a + 13 where w.k <> 'cur'),   -- a store whose first invoice is later than two weeks into the earlier stretch wasn't ordering yet
  h as materialized (select s.k, s.c, coalesce(sum(i.amount) filter (where i.k = 'cur' and i.kind = 'Invoice'), 0) cur, coalesce(sum(i.amount) filter (where i.k = s.k and i.kind = 'Invoice'), 0) was,
      coalesce(sum(i.amount) filter (where i.k = 'cur' and i.kind = 'Credit Memo'), 0) cr, coalesce(sum(i.amount) filter (where i.k = s.k and i.kind = 'Credit Memo'), 0) cr0 from same s left join i on i.c = s.c and i.k in ('cur', s.k) group by 1, 2)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'by', p_by, 'first', v_first, 'last', v_last, 'stores', (select count(*) from f), 'stores_all', (select count(*) from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))), 'read_at', (select max(loaded_at) from dcp_invoices),
    'total', (select jsonb_build_object('invoiced', round(sum(amount) filter (where kind = 'Invoice')), 'credits', round(sum(amount) filter (where kind = 'Credit Memo')), 'debits', round(sum(amount) filter (where kind = 'Debit Memo')), 'invoices', count(*) filter (where kind = 'Invoice'), 'credit_count', count(*) filter (where kind = 'Credit Memo'), 'debit_count', count(*) filter (where kind = 'Debit Memo'), 'stores', count(distinct c)) from i where k = 'cur'),
    'held', (select jsonb_object_agg(k, jsonb_build_object('stores', n, 'invoiced', cur, 'invoiced0', was, 'credits', cr, 'credits0', cr0)) from (select k, count(*) n, round(sum(cur)) cur, round(sum(was)) was, round(sum(cr)) cr, round(sum(cr0)) cr0 from h group by 1) q),
    'types', (select coalesce(jsonb_agg(jsonb_build_object('type', order_type, 'kind', kind, 'count', n, 'amount', a) order by a desc nulls last), '[]'::jsonb) from (select order_type, kind, count(*) n, round(sum(amount)) a from i where k = 'cur' group by 1, 2) q),
    'bars', (select coalesce(jsonb_agg(jsonb_build_array(b, x, c, n) order by b), '[]'::jsonb) from (select between_bar(d, p_by) b, round(coalesce(sum(amount) filter (where kind = 'Invoice'), 0)) x, round(coalesce(sum(amount) filter (where kind = 'Credit Memo'), 0)) c, count(*) filter (where kind = 'Invoice') n from i where k = 'cur' group by 1) q),
    'by_store', (select coalesce(jsonb_agg(jsonb_build_object('code', f.c, 'name', l.name, 'city', l.city, 'state', l.state, 'invoiced', q.i, 'credits', q.cr, 'invoices', q.n, 'held', hh.j) order by q.i desc nulls last), '[]'::jsonb)
      from f join ct_locations l on l.code = f.c join (select c, round(sum(amount) filter (where kind = 'Invoice')) i, round(sum(amount) filter (where kind = 'Credit Memo')) cr, count(*) filter (where kind = 'Invoice') n from i where k = 'cur' group by 1) q on q.c = f.c
      left join (select c, jsonb_object_agg(k, jsonb_build_array(round(cur), round(was))) j from h group by 1) hh on hh.c = f.c)) into r;
  return r;
end $function$;

-- One store's National DCP deliveries, line by line, by ship date: food, paper and other, by category and by item, next to today's list price
create or replace function public.dunkin_dcp_store_between(p_store text, p_from date, p_to date, p_prev_from date, p_prev_to date, p_year_from date, p_year_to date, p_by text default 'day')
returns jsonb language plpgsql stable security definer set search_path to 'public' set work_mem to '48MB' as $function$
declare r jsonb; v_first date; v_last date; v_store text;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select coalesce(p_store, (select location_code from dcp_invoice_lines group by 1 order by count(*) desc limit 1)) into v_store;
  select min(coalesce(ship_date, invoice_date)), max(coalesce(ship_date, invoice_date)) into v_first, v_last from dcp_invoice_lines where location_code = v_store;
  with w(k, a, z) as (select * from (values ('cur', p_from, p_to), ('prev', p_prev_from, p_prev_to), ('year', p_year_from, p_year_to)) v(k, a, z) where k = 'cur' or a >= date_trunc('month', v_first)),
  l as materialized (select w.k, x.invoice, x.kind, x.item, x.description, coalesce(x.category, 'Not named') category, dcp_group(x.category) g, x.qty_shipped q, x.ext, coalesce(x.ship_date, x.invoice_date) d from w join dcp_invoice_lines x on coalesce(x.ship_date, x.invoice_date) between w.a and w.z where x.location_code = v_store),
  t as (select k, jsonb_build_object('deliveries', count(distinct invoice) filter (where kind = 'delivery'), 'food', round(coalesce(sum(ext) filter (where kind = 'delivery' and g = 'food'), 0), 2), 'paper', round(coalesce(sum(ext) filter (where kind = 'delivery' and g = 'paper'), 0), 2), 'other', round(coalesce(sum(ext) filter (where kind = 'delivery' and g = 'other'), 0), 2),
      'delivered', round(coalesce(sum(ext) filter (where kind = 'delivery'), 0), 2), 'direct', round(coalesce(sum(ext) filter (where kind = 'direct'), 0), 2), 'credits', round(coalesce(sum(ext) filter (where kind = 'credit'), 0), 2), 'returns', round(coalesce(sum(ext) filter (where kind = 'return'), 0), 2), 'charges', round(coalesce(sum(ext) filter (where kind in ('charge', 'other')), 0), 2)) j from l group by 1)
  select jsonb_build_object('allowed', true, 'store', v_store, 'from', p_from, 'to', p_to, 'by', p_by, 'first', v_first, 'last', v_last,
    'stores', (select jsonb_agg(jsonb_build_object('code', q.c, 'name', n.name, 'from', q.a, 'to', q.z, 'deliveries', q.n) order by q.n desc, q.c) from (select location_code c, min(coalesce(ship_date, invoice_date)) a, max(coalesce(ship_date, invoice_date)) z, count(distinct invoice) filter (where kind = 'delivery') n from dcp_invoice_lines group by 1) q left join ct_locations n on n.code = q.c),
    'total', (select j from t where k = 'cur'), 'prev', (select j from t where k = 'prev'), 'year', (select j from t where k = 'year'),
    'bars', (select coalesce(jsonb_agg(jsonb_build_array(b, f, p, o, n) order by b), '[]'::jsonb) from (select between_bar(d, p_by) b, round(coalesce(sum(ext) filter (where g = 'food'), 0), 2) f, round(coalesce(sum(ext) filter (where g = 'paper'), 0), 2) p, round(coalesce(sum(ext) filter (where g = 'other'), 0), 2) o, count(distinct invoice) n from l where k = 'cur' and kind = 'delivery' group by 1) q),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('category', category, 'basket', g, 'lines', n, 'cases', q, 'total', t) order by t desc), '[]'::jsonb) from (select category, g, count(*) n, sum(q) q, round(sum(ext), 2) t from l where k = 'cur' and kind = 'delivery' group by 1, 2) c),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('item', q.item, 'name', q.name, 'category', q.category, 'qty', q.q, 'total', q.t, 'paid_each', round(q.t / nullif(q.q, 0), 2), 'list_price', c.price) order by q.t desc), '[]'::jsonb)
      from (select item, max(description) name, max(category) category, sum(q) q, round(sum(ext), 2) t from l where k = 'cur' and kind in ('delivery', 'direct') and coalesce(q, 0) <> 0 group by 1) q left join dcp_catalog c on c.item = q.item)) into r;
  return r;
end $function$;

-- Crunchtime's book stock, dated on set days: the last date on file up to the end of the stretch. Lines kept under no storage place are on file for some dates only, so they are left out on all of them
create or replace function public.dunkin_book_between(p_from date, p_to date, p_codes text[] default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' set work_mem to '48MB' as $function$
declare r jsonb; d date; v_days date[];
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  -- a date on file for a handful of stores only isn't a date to show
  select array_agg(day order by day) into v_days from (select day from ct_counts where storage <> 'UNASGN' group by 1 having count(distinct location_code) >= 20) q;
  select max(x) into d from unnest(v_days) x where x <= p_to;
  with s as materialized (select product_number, max(product) product, max(category) category from ct_stock group by 1),
  c as materialized (select c.* from ct_counts c join ct_locations l on l.code = c.location_code where c.day = d and c.storage <> 'UNASGN' and l.code <> '000000' and (p_codes is null or c.location_code = any (p_codes)))
  select jsonb_build_object('allowed', true, 'day', d, 'inside', d between p_from and p_to, 'dates', to_jsonb(v_days),
    'stores', (select count(distinct location_code) from c), 'value', (select round(sum(value)) from c),
    'by_store', (select coalesce(jsonb_agg(jsonb_build_object('code', l.code, 'name', l.name, 'city', l.city, 'state', l.state, 'value', q.v, 'lines', q.n) order by q.v desc nulls last), '[]'::jsonb) from (select location_code, round(sum(value)) v, count(*) n from c group by 1) q join ct_locations l on l.code = q.location_code),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('category', cat, 'value', v, 'products', n) order by v desc nulls last), '[]'::jsonb) from (select coalesce(s.category, 'Other') cat, round(sum(c.value)) v, count(distinct c.product_number) n from c left join s on s.product_number = c.product_number group by 1) q),
    'products', (select coalesce(jsonb_agg(x order by (x->>'value')::numeric desc), '[]'::jsonb) from (select jsonb_build_object('product', coalesce(max(s.product), c.product_number), 'category', max(s.category), 'unit', max(c.unit), 'qty', round(sum(c.qty), 1), 'value', round(sum(c.value)), 'stores', count(distinct c.location_code)) x
      from c left join s on s.product_number = c.product_number group by c.product_number order by sum(c.value) desc nulls last limit 60) q)) into r;
  return r;
end $function$;

revoke all on function public.dunkin_hours_between(date, date, date, date, date, date, text[]), public.dunkin_orders_between(date, date, date, date, date, date, text[], text, boolean),
  public.dunkin_food_between(date, date, date, date, date, date, text[], text), public.dunkin_dcp_between(date, date, date, date, date, date, text[], text), public.dunkin_dcp_store_between(text, date, date, date, date, date, date, text), public.dunkin_book_between(date, date, text[]) from public, anon;
grant execute on function public.dunkin_hours_between(date, date, date, date, date, date, text[]), public.dunkin_orders_between(date, date, date, date, date, date, text[], text, boolean),
  public.dunkin_food_between(date, date, date, date, date, date, text[], text), public.dunkin_dcp_between(date, date, date, date, date, date, text[], text), public.dunkin_dcp_store_between(text, date, date, date, date, date, date, text), public.dunkin_book_between(date, date, text[]) to authenticated, service_role;
