-- PROFIT BY MENU ITEM, part 7: price changes counted on a whole month of every store's bills (not only on the sales in view), and the recipes held against those bills. Additive.
-- menu_check_make: what the recipes say one month's sales used, beside what the same stores were billed that month. Stores with items on file for every day of it they sold anything.
--   part: food and drink, donuts from the kitchen, cups and packaging. recipe: sales x recipe x price. billed: bills for the products recipes name. none: bills for products no recipe names (napkins, bags, straws).
--   Baskin-Robbins, gifts and cleaning goods are in neither side.
create or replace function public.menu_check_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '32MB' as $fn$
declare a date; z date; st text[]; v_r jsonb;
begin
  -- the last month with items in through its 25th at least, up to the last day nearly every store is in; then every store with items on each day it sold anything
  with n as (select day, sum(cardinality(codes)) n from item_days_on where day > current_date - 75 group by 1), e as (select max(day) d from n where n >= 0.8 * (select max(n) from n))
    select case when extract(day from d) >= 25 then d else date_trunc('month', d)::date - 1 end into z from e;
  a := date_trunc('month', z)::date;
  select array_agg(c) into st from (select x c, count(*) n from item_days_on o, unnest(o.codes) x where o.day between a and z group by 1) q where n >= 20 and n >= (select count(*) from ct_sales_day s where s.location_code = q.c and s.day between a and z and s.net >= 100);
  if coalesce(cardinality(st), 0) < 10 then return jsonb_build_object('none', true, 'month', a); end if;
  with s as materialized (select case when l.state = 'IL' then 'IL' else 'IN' end area, i.item, sum(i.qty) q from ct_items_day i join ct_locations l on l.code = i.location_code where i.location_code = any (st) and i.day between a and z group by 1, 2),
  nm as materialized (select product_number p, max(product) name, max(category) c from ct_stock group by 1),
  u as (select q.product p, sum(s.q * m.units * q.now_) usd from s join menu_names n on n.item = s.item and n.kind in ('item', 'in', 'extra') join menu_lines m on m.item = s.item and m.known join menu_price_now q on q.area = s.area and q.product = m.product group by 1),
  b as (select case when k.kind is not null and k.kind <> 'other' then 'D' else o.product_number end p, sum(o.amount) usd from ct_order_lines o left join donut_kinds k on k.vendor_item = o.vendor_item and o.vendor_code = 'SUP' where o.location_code = any (st) and o.invoice_date between a and z group by 1),
  g as (select case when x.p = 'D' or nm.name ~* '^(donut|munchkin|fancy)' then 'donuts' when nm.c ~ 'BR |Premium|Non Roy' or nm.name ~ ' BR' then null when nm.c ~ 'Paper' then 'paper' when nm.c ~ 'Food' then 'food' end part, x.r, x.usd, x.p from (select p, true r, usd from u union all select p, false, usd from b) x left join nm on nm.p = x.p)
  select jsonb_build_object('month', a, 'to', z, 'stores', cardinality(st), 'parts', (select jsonb_object_agg(part, v) from (select part, jsonb_build_object('recipe', round(sum(usd) filter (where r)), 'billed', round(coalesce(sum(usd) filter (where not r and (part = 'donuts' or exists (select 1 from menu_lines m where m.product = g.p))), 0)), 'none', round(coalesce(sum(usd) filter (where not r and part <> 'donuts' and not exists (select 1 from menu_lines m where m.product = g.p)), 0))) v from g where part is not null group by part) q)) into v_r;
  return v_r;
end $fn$;
revoke all on function public.menu_check_make() from public, anon, authenticated; grant execute on function public.menu_check_make() to service_role;
