-- dunkin_prices_between(): the same answer, with the products' names read once and the joins hashed. Replaces the function of 20270102093000_between_donuts_prices.sql, same arguments, same rights.
create or replace function public.dunkin_prices_between(p_from date, p_to date, p_prev_from date, p_prev_to date, p_year_from date, p_year_to date, p_codes text[] default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' set work_mem to '48MB' set enable_mergejoin to 'off' set enable_nestloop to 'off' as $function$
declare r jsonb; v_first constant date := (select min(month) from ct_price_month where qty > 0);
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  with cur as materialized (select * from price_span(p_from, p_to, p_codes)),
  o as materialized (select 'prev' k, s.* from price_span(p_prev_from, p_prev_to, p_codes) s where p_prev_from >= v_first union all select 'year', s.* from price_span(p_year_from, p_year_to, p_codes) s where p_year_from >= v_first),
  x as materialized (select o.k, c.v, c.i, c.pk, max(c.pn) pn, count(*) n, count(*) filter (where abs((c.m / c.q) / (o.m / o.q) - 1) >= 0.01) moved, sum(c.q) q, sum(c.m) spent, sum(c.q * o.m / o.q) base from cur c join o on o.c = c.c and o.v = c.v and o.i = c.i and o.pk = c.pk group by 1, 2, 3, 4),
  ix as materialized (select x.*, spent - base usd, 100 * (spent / nullif(base, 0) - 1) pct, row_number() over (partition by k, spent > base order by abs(spent - base) desc) rn from x),
  vt as (select k, v, sum(spent) spent, sum(base) base, count(*) filter (where pct >= 1) up, count(*) filter (where pct <= -1) down, coalesce(sum(usd) filter (where pct >= 1), 0) usd_up, coalesce(sum(usd) filter (where pct <= -1), 0) usd_down from ix group by 1, 2),
  nm as materialized (select product_number, max(product) product from ct_stock group by 1),
  cv as (select a.v, a.m, a.s, b.n from (select v, sum(m) m, count(*) s from (select v, c, sum(m) m from cur group by 1, 2) q group by 1) a join (select v, count(*) n from (select v, i, pk from cur group by 1, 2, 3) q group by 1) b on b.v = a.v)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'first', v_first, 'last', (select max(invoice_date) from ct_order_lines where invoice_date <= (now() at time zone 'America/Chicago')::date),
    'vendors', (select coalesce(jsonb_agg(jsonb_build_object('vendor', cv.v, 'name', n.name, 'bought', round(cv.m::numeric), 'stores', cv.s, 'items', cv.n, 'held', (select jsonb_object_agg(k, jsonb_build_object('spent', round(spent::numeric), 'base', round(base::numeric), 'pct', round((100 * (spent / nullif(base, 0) - 1))::numeric, 2), 'up', up, 'down', down, 'usd_up', round(usd_up::numeric), 'usd_down', round(usd_down::numeric))) from vt where vt.v = cv.v)) order by cv.m desc), '[]'::jsonb) from cv left join ct_vendors n on n.code = cv.v),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'vendor', v, 'item', i, 'pack', pk, 'product', nm.product, 'was', round((base / q)::numeric, 4), 'now', round((spent / q)::numeric, 4), 'pct', round(pct::numeric, 1), 'usd', round(usd::numeric), 'stores', moved, 'buying', n) order by abs(usd) desc), '[]'::jsonb) from ix left join nm on nm.product_number = ix.pn where rn <= 60 and abs(pct) >= 1)) into r;
  return r;
end $function$;
