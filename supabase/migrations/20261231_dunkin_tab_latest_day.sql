-- dunkin_tab(): the Items and Labor answers now read only the newest day on file.
-- Before this they added up every row in the table, which was right while one day was loaded and wrong once earlier days are.
-- Same name, same parameter, same shape of answer. Nothing else changes.
create or replace function public.dunkin_tab(p_tab text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare d date := (select max(day) from ct_sales_day); di date := (select max(day) from ct_items_day); dh date := (select max(day) from ct_hours_day); dl date := (select max(day) from ct_labor_day); r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_tab = 'items' then
    select jsonb_build_object('day', di, 'stores', (select count(distinct location_code) from ct_items_day where day = di),
      'items', (select coalesce(jsonb_agg(x order by (x->>'amount')::numeric desc), '[]') from (select jsonb_build_object('item', item, 'qty', round(sum(qty)), 'amount', round(sum(amount)), 'stores', count(distinct location_code)) x from ct_items_day where not part and day = di group by item order by sum(amount) desc nulls last limit 60) q),
      'parts', (select coalesce(jsonb_agg(x order by (x->>'qty')::numeric desc), '[]') from (select jsonb_build_object('item', item, 'qty', round(sum(qty)), 'amount', round(sum(amount))) x from ct_items_day where part and day = di group by item order by sum(qty) desc nulls last limit 30) q),
      'hours', (select coalesce(jsonb_agg(jsonb_build_object('hour', hour, 'checks', c, 'amount', a) order by hour), '[]') from (select hour, sum(checks) c, round(sum(amount)) a from ct_hours_day where day = dh group by hour) q)) into r;
  elsif p_tab = 'labor' then
    select jsonb_build_object('day', dl,
      'total', (select jsonb_build_object('stores', count(*), 'hours', round(sum(reg_hours + ot_hours)), 'ot', round(sum(ot_hours)), 'cost', round(sum(cost)), 'people', sum(people), 'open', sum(open_punches)) from ct_labor_day where day = dl),
      'net', (select round(sum(s.net)) from ct_sales_day s join ct_labor_day l on l.location_code = s.location_code and l.day = s.day where l.day = dl),
      'stores', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'city', c.city, 'state', c.state, 'hours', round(l.reg_hours + l.ot_hours, 1), 'ot', round(l.ot_hours, 1), 'cost', round(l.cost), 'people', l.people, 'open', l.open_punches, 'net', round(s.net), 'pct', case when s.net > 0 then round(100 * l.cost / s.net, 1) end) order by case when s.net > 0 then l.cost / s.net end desc nulls last), '[]')
         from ct_labor_day l join ct_locations c on c.code = l.location_code left join ct_sales_day s on s.location_code = l.location_code and s.day = l.day where l.day = dl)) into r;
  elsif p_tab = 'stock' then
    select jsonb_build_object('stores', (select count(distinct location_code) from ct_stock), 'value', (select round(sum(on_hand_value)) from ct_stock), 'pulled', (select max(loaded_at) from ct_stock), 'below', (select count(*) from ct_stock where on_hand < 0), 'lines', (select count(*) from ct_stock), 'below_value', (select round(sum(on_hand_value)) from ct_stock where on_hand_value < 0),
      'categories', (select coalesce(jsonb_agg(jsonb_build_object('category', cat, 'value', v, 'products', n) order by v desc nulls last), '[]') from (select coalesce(category, 'Other') cat, round(sum(on_hand_value)) v, count(distinct product_number) n from ct_stock group by 1) q),
      'products', (select coalesce(jsonb_agg(x order by (x->>'value')::numeric desc), '[]') from (select jsonb_build_object('product', max(product), 'category', max(category), 'unit', max(unit), 'qty', round(sum(on_hand), 1), 'value', round(sum(on_hand_value)), 'stores', count(*) filter (where on_hand > 0), 'low', min(unit_price) filter (where unit_price > 0), 'high', max(unit_price)) x from ct_stock group by product_number order by sum(on_hand_value) desc nulls last limit 60) q),
      'by_store', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'city', c.city, 'state', c.state, 'value', v, 'products', n) order by v desc nulls last), '[]') from (select location_code, round(sum(on_hand_value)) v, count(*) filter (where on_hand > 0) n from ct_stock group by 1) q join ct_locations c on c.code = q.location_code)) into r;
  elsif p_tab = 'orders' then
    select jsonb_build_object('orders', (select count(*) from ct_orders), 'total', (select round(sum(total)) from ct_orders), 'auto', (select count(*) filter (where auto) from ct_orders), 'stores', (select count(distinct location_code) from ct_orders),
      'from', (select min(created) from ct_orders), 'to', (select max(created) from ct_orders),
      'vendors', (select coalesce(jsonb_agg(jsonb_build_object('vendor', coalesce(v.name, q.vendor_code), 'orders', n, 'total', t, 'stores', s) order by t desc nulls last), '[]') from (select vendor_code, count(*) n, round(sum(total)) t, count(distinct location_code) s from ct_orders group by 1) q left join ct_vendors v on v.code = q.vendor_code),
      'by_store', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'city', c.city, 'state', c.state, 'orders', n, 'total', t) order by t desc nulls last), '[]') from (select location_code, count(*) n, round(sum(total)) t from ct_orders group by 1) q join ct_locations c on c.code = q.location_code),
      'status', (select coalesce(jsonb_object_agg(coalesce(status::text, '?'), n), '{}') from (select status, count(*) n from ct_orders group by 1) q)) into r;
  else r := jsonb_build_object('tab', p_tab);
  end if;
  return r || jsonb_build_object('allowed', true, 'sales_day', d);
end $function$;
