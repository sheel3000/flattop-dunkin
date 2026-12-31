-- What the day picker, the store pages, "View as" and the week views read. All read-only, all for signed-in members only.
-- Location 000000 is an account row, not a store: every answer here leaves it out.

-- Every store and every loaded day in one answer, small enough to add up on the page for any day, week or group of stores.
create or replace function public.dunkin_history() returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else jsonb_build_object('allowed', true,
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'city', city, 'state', state) order by name), '[]') from ct_locations where active and code <> '000000'),
    'in_crunchtime', (select jsonb_build_object('all', count(*) filter (where code <> '000000'), 'active', count(*) filter (where active and code <> '000000')) from ct_locations),
    'sales', (select coalesce(jsonb_agg(jsonb_build_array(s.location_code, s.day, round(s.net, 2), round(s.gross, 2), round(s.voids, 2), s.void_count, round(s.comps, 2)) order by s.day, s.location_code), '[]') from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.day > current_date - 60),
    'labor', (select coalesce(jsonb_agg(jsonb_build_array(b.location_code, b.day, round(b.reg_hours + b.ot_hours, 2), round(b.ot_hours, 2), round(b.cost, 2), b.people, b.open_punches) order by b.day, b.location_code), '[]') from ct_labor_day b join ct_locations l on l.code = b.location_code where l.active and l.code <> '000000' and b.day > current_date - 60),
    'checks', (select coalesce(jsonb_agg(jsonb_build_array(location_code, day, c, a) order by day, location_code), '[]') from (select h.location_code, h.day, sum(h.checks) c, round(sum(h.amount), 2) a from ct_hours_day h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day > current_date - 60 group by 1, 2) q),
    'item_days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'stores', n) order by day), '[]') from (select i.day, count(distinct i.location_code) n from ct_items_day i join ct_locations l on l.code = i.location_code where l.active and l.code <> '000000' group by 1) q),
    'feeds', (select coalesce(jsonb_agg(jsonb_build_object('feed', feed, 'works', works, 'note', note, 'fields', fields) order by works desc, feed), '[]') from ct_feeds),
    'pulled', (select max(ran_at) from ct_pulls)) end $function$;

-- Sales by hour. One day for every store (p_code left out), or one store over a stretch of days.
create or replace function public.dunkin_hours(p_from date, p_to date default null, p_code text default null) returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else jsonb_build_object('allowed', true, 'from', p_from, 'to', case when p_code is null then p_from else coalesce(p_to, p_from) end, 'code', p_code,
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(h.location_code, h.day, h.hour, h.checks, round(h.amount, 2)) order by h.day, h.location_code, h.hour), '[]')
      from ct_hours_day h join ct_locations l on l.code = h.location_code
      where l.active and l.code <> '000000' and h.day >= p_from and h.day <= case when p_code is null then p_from else least(coalesce(p_to, p_from), p_from + 31) end and (p_code is null or h.location_code = p_code))) end $function$;

-- Items sold over a stretch of days, for every store or for the stores named.
create or replace function public.dunkin_items(p_from date, p_to date, p_codes text[] default null) returns jsonb language sql stable security definer set search_path to 'public' as $function$
  with ok as (select auth.uid() is not null and exists (select 1 from members m where m.user_id = auth.uid()) yes),
  src as (select i.* from ct_items_day i join ct_locations l on l.code = i.location_code, ok where ok.yes and l.active and l.code <> '000000' and i.day >= p_from and i.day <= least(p_to, p_from + 31) and (p_codes is null or i.location_code = any(p_codes))),
  it as (select item, sum(qty) q, sum(amount) a, count(distinct location_code) s, row_number() over (order by sum(amount) desc nulls last) ra, row_number() over (order by sum(qty) desc nulls last) rq from src where not part group by item),
  byd as (select item, day, round(sum(amount)) a from src where not part group by 1, 2),
  dd as (select array_agg(distinct day order by day) days from src)
  select case when not (select yes from ok) then jsonb_build_object('allowed', false)
  else jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to,
    'days', (select coalesce(to_jsonb(days), '[]') from dd),
    'stores', (select count(distinct location_code) from src),
    'all', (select jsonb_build_object('amount', round(coalesce(sum(a), 0)), 'qty', round(coalesce(sum(q), 0)), 'items', count(*)) from it),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('item', it.item, 'qty', round(it.q), 'amount', round(it.a), 'stores', it.s,
        'by', (select jsonb_agg(coalesce(b.a, 0) order by d.d) from unnest((select days from dd)) d(d) left join byd b on b.item = it.item and b.day = d.d)) order by it.a desc nulls last), '[]') from it where ra <= 60 or rq <= 60),
    'parts', (select coalesce(jsonb_agg(x order by (x->>'qty')::numeric desc), '[]') from (select jsonb_build_object('item', item, 'qty', round(sum(qty)), 'amount', round(sum(amount))) x from src where part group by item order by sum(qty) desc nulls last limit 30) q)) end $function$;

-- Stock on hand, for every store or for the stores named. Crunchtime's running figure, not a count.
create or replace function public.dunkin_stock(p_codes text[] default null) returns jsonb language sql stable security definer set search_path to 'public' as $function$
  with ok as (select auth.uid() is not null and exists (select 1 from members m where m.user_id = auth.uid()) yes),
  src as (select k.*, l.name, l.city, l.state from ct_stock k join ct_locations l on l.code = k.location_code, ok where ok.yes and l.active and l.code <> '000000' and (p_codes is null or k.location_code = any(p_codes)))
  select case when not (select yes from ok) then jsonb_build_object('allowed', false)
  else jsonb_build_object('allowed', true, 'stores', (select count(distinct location_code) from src), 'value', (select round(sum(on_hand_value)) from src), 'pulled', (select max(loaded_at) from src),
    'below', (select count(*) from src where on_hand < 0), 'lines', (select count(*) from src), 'below_value', (select round(sum(on_hand_value)) from src where on_hand_value < 0),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('category', cat, 'value', v, 'products', n) order by v desc nulls last), '[]') from (select coalesce(category, 'Other') cat, round(sum(on_hand_value)) v, count(distinct product_number) n from src group by 1) q),
    'products', (select coalesce(jsonb_agg(x order by (x->>'value')::numeric desc), '[]') from (select jsonb_build_object('product', max(product), 'category', max(category), 'unit', max(unit), 'qty', round(sum(on_hand), 1), 'value', round(sum(on_hand_value)), 'stores', count(*) filter (where on_hand > 0), 'low', min(unit_price) filter (where unit_price > 0), 'high', max(unit_price)) x from src group by product_number order by sum(on_hand_value) desc nulls last limit 60) q),
    'by_store', (select coalesce(jsonb_agg(jsonb_build_object('code', location_code, 'value', v, 'products', n, 'below', b) order by v desc nulls last), '[]') from (select location_code, round(sum(on_hand_value)) v, count(*) filter (where on_hand > 0) n, count(*) filter (where on_hand < 0) b from src group by 1) q)) end $function$;

-- Orders on file, for every store or for the stores named. With one store named, the orders themselves are listed.
create or replace function public.dunkin_orders(p_codes text[] default null) returns jsonb language sql stable security definer set search_path to 'public' as $function$
  with ok as (select auth.uid() is not null and exists (select 1 from members m where m.user_id = auth.uid()) yes),
  src as (select o.*, coalesce(v.name, o.vendor_code, 'No vendor named') vendor from ct_orders o join ct_locations l on l.code = o.location_code left join ct_vendors v on v.code = o.vendor_code, ok where ok.yes and l.active and l.code <> '000000' and (p_codes is null or o.location_code = any(p_codes)))
  select case when not (select yes from ok) then jsonb_build_object('allowed', false)
  else jsonb_build_object('allowed', true, 'orders', (select count(*) from src), 'total', (select round(sum(total)) from src), 'auto', (select count(*) filter (where auto) from src), 'stores', (select count(distinct location_code) from src),
    'from', (select min(created) from src), 'to', (select max(created) from src), 'pulled', (select max(loaded_at) from src), 'no_date', (select count(*) from src where delivered is null),
    'vendors', (select coalesce(jsonb_agg(jsonb_build_object('vendor', vendor, 'orders', n, 'total', t, 'stores', s) order by t desc nulls last), '[]') from (select vendor, count(*) n, round(sum(total)) t, count(distinct location_code) s from src group by 1) q),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'orders', n, 'total', t, 'stores', s) order by d), '[]') from (select coalesce(delivered, expected) d, count(*) n, round(sum(total)) t, count(distinct location_code) s from src where coalesce(delivered, expected) is not null group by 1) q),
    'by_store', (select coalesce(jsonb_agg(jsonb_build_object('code', location_code, 'orders', n, 'total', t) order by t desc nulls last), '[]') from (select location_code, count(*) n, round(sum(total)) t from src group by 1) q),
    'list', case when cardinality(p_codes) = 1 then (select coalesce(jsonb_agg(jsonb_build_object('vendor', vendor, 'total', round(total, 2), 'created', created, 'expected', expected, 'delivered', delivered, 'auto', auto) order by coalesce(delivered, expected) desc nulls last, total desc), '[]') from (select * from src order by created desc nulls last limit 60) q) end) end $function$;

create index if not exists ct_items_day_day on public.ct_items_day (day);
create index if not exists ct_hours_day_day on public.ct_hours_day (day);

revoke execute on function public.dunkin_history() from public, anon;
revoke execute on function public.dunkin_hours(date, date, text) from public, anon;
revoke execute on function public.dunkin_items(date, date, text[]) from public, anon;
revoke execute on function public.dunkin_stock(text[]) from public, anon;
revoke execute on function public.dunkin_orders(text[]) from public, anon;
grant execute on function public.dunkin_history() to authenticated;
grant execute on function public.dunkin_hours(date, date, text) to authenticated;
grant execute on function public.dunkin_items(date, date, text[]) to authenticated;
grant execute on function public.dunkin_stock(text[]) to authenticated;
grant execute on function public.dunkin_orders(text[]) to authenticated;
