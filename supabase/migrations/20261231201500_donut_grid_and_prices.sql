-- Applied Dec 31, 2026 (as donut_grid_and_prices, then donut_prices_full_months; this is the final text of both).
-- Donuts: one answer with the whole store-by-day grid (so the heat map is one read), and the price of each product by month with what moved.
create or replace function public.dunkin_donut_grid() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select jsonb_build_object(
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'stores', n) order by day), '[]') from (select day, count(distinct location_code) n from sup_order_lines group by 1) q),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', q.location_code, 'name', coalesce(l.name, s.name), 'state', l.state, 'cells', q.cells) order by q.t desc), '[]')
               from (select location_code, sum(t) t, jsonb_agg(jsonb_build_object('day', day, 'total', round(t, 2), 'units', round(u)) order by day) cells
                     from (select location_code, day, sum(invoiced * unit_price) t, sum(invoiced) u from sup_order_lines group by 1, 2) d group by 1) q
               left join ct_locations l on l.code = q.location_code left join sup_stores s on s.code = q.location_code)) into r;
  return r;
end $$;
revoke all on function public.dunkin_donut_grid() from public, anon;
grant execute on function public.dunkin_donut_grid() to authenticated;

-- Price moves compare the two newest months that have at least 20 days on file, and use the usual (most common) price each,
-- so a part month or a mix of stores does not look like a price change.
create or replace function public.dunkin_donut_prices() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  with m as (select product, max(category) category, date_trunc('month', day)::date as month, sum(invoiced) units, mode() within group (order by unit_price) price, min(unit_price) low, max(unit_price) high, count(distinct location_code) stores
             from sup_order_lines where coalesce(invoiced, 0) > 0 and unit_price is not null group by product, date_trunc('month', day)::date),
  full_months as (select date_trunc('month', day)::date as month from sup_order_lines group by 1 having count(distinct day) >= 20),
  last2 as (select month from (select month from full_months order by month desc limit 2) q)
  select jsonb_build_object(
    'months', (select coalesce(jsonb_agg(jsonb_build_object('month', q.month, 'stores', q.n, 'full', exists (select 1 from full_months f where f.month = q.month)) order by q.month), '[]') from (select month, max(stores) n from m group by 1) q),
    'compared', (select jsonb_build_object('was_month', min(month), 'now_month', max(month), 'enough', count(*) = 2) from last2),
    'products', (select coalesce(jsonb_agg(jsonb_build_object('name', product, 'category', category, 'months', list) order by product), '[]') from (select product, max(category) category, jsonb_agg(jsonb_build_object('month', month, 'price', price, 'low', low, 'high', high, 'units', round(units), 'stores', stores) order by month) list from m group by product) q),
    'moves', (select coalesce(jsonb_agg(jsonb_build_object('name', a.product, 'category', a.category, 'was', b.price, 'now', a.price, 'was_month', b.month, 'now_month', a.month, 'units_now', round(a.units), 'cost_of_change', round((a.price - b.price) * a.units, 2)) order by abs((a.price - b.price) * a.units) desc), '[]')
              from m a join m b on b.product = a.product and b.month = (select min(month) from last2)
              where a.month = (select max(month) from last2) and (select count(*) from last2) = 2 and a.price <> b.price),
    'new_products', (select coalesce(jsonb_agg(jsonb_build_object('name', a.product, 'category', a.category, 'price', a.price, 'units', round(a.units)) order by a.units desc), '[]') from m a where a.month = (select max(month) from last2) and not exists (select 1 from m b where b.product = a.product and b.month = (select min(month) from last2)) and (select count(*) from last2) = 2)) into r;
  return r;
end $$;
revoke all on function public.dunkin_donut_prices() from public, anon;
grant execute on function public.dunkin_donut_prices() to authenticated;
