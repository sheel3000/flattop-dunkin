-- PROFIT BY MENU ITEM, part 3: what each line costs, which item a part belongs to, and the sum for any days. Additive.
create or replace function public.menu_part(p_name text, p_cat text) returns integer language sql immutable set search_path to '' as $$
  select case when p_name is null then 8 when p_name ~* '^(donut|munchkin|fancy)' then 7 when p_cat ~ 'Paper' then 1 when p_name ~* '^(coffee|espresso|tea|hot chocolate|bev base)' then 2 when p_name ~* '^(dairy|milk)|cold foam' then 3
    when p_name ~* '^(syrup|swirl|sweetener|flavor shot|coolatta|bev prep|water, sparkling|soda)' then 4 when p_name ~* '^(croissant, plain|bagel|english|carrier|tortilla|biscuit|muffin)' then 5 when p_name ~* '^(egg|meat|cheese|cream cheese|condiment|hashbrowns|croissant|maple sugar|sweet black|packet)' then 6 else 8 end $$;

-- The eight parts as one list: added up, and times a number
create or replace function public.menu_add(a numeric[], b numeric[]) returns numeric[] language sql immutable as $$ select case when b is null then a else array[a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4], a[5] + b[5], a[6] + b[6], a[7] + b[7], a[8] + b[8]] end $$;
create or replace function public.menu_times(a numeric[], k numeric) returns numeric[] language sql immutable as $$ select array[a[1] * k, a[2] * k, a[3] * k, a[4] * k, a[5] * k, a[6] * k, a[7] * k, a[8] * k] where a is not null $$;
create or replace aggregate public.menu_sum(numeric[]) (sfunc = public.menu_add, stype = numeric[], initcond = '{0,0,0,0,0,0,0,0}');

create or replace function public.menu_part_list(p integer, x numeric) returns numeric[] language sql immutable as $$ select array(select case when g = p then coalesce(x, 0) else 0 end from generate_series(1, 8) g order by g) $$;
-- New names, which item a part or an offer goes to, and the cost of every line. A few seconds. Runs each morning
create or replace function public.menu_refresh() returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $fn$
declare n integer; m integer; k integer; z timestamptz; t timestamptz := clock_timestamp(); v_now date := (select max(month) from menu_prices where units > 0); v_jul date := date '2026-07-01';
begin
  insert into menu_names as x (item, kind, pool, key, cat, fam, size, rank, pieces, made_at)
    select i.item, r.kind, r.pool, r.key, r.cat, r.fam, r.size, r.rank, r.pieces, now() from (select distinct item from item_months_kept) i cross join lateral menu_read(i.item) r
    on conflict (item) do update set kind = excluded.kind, pool = excluded.pool, key = excluded.key, cat = excluded.cat, fam = excluded.fam, size = excluded.size, rank = excluded.rank, pieces = excluded.pieces, made_at = excluded.made_at
      where (x.kind, x.pool, x.key, x.cat, x.fam, x.size, x.rank, x.pieces) is distinct from (excluded.kind, excluded.pool, excluded.key, excluded.cat, excluded.fam, excluded.size, excluded.rank, excluded.pieces);
  get diagnostics n = row_count;
  -- Crunchtime sends three offers with a number and no name. Oracle has the same days and the same dollars each under these names
  update menu_names v set pool = 'o:medcoffee', fam = f from (values ('%DSC100580', 'RN7244 $2 Medium Hot/Iced Coffee'), ('%DSC100586', 'RT7250 Free Med H/I Coffee w/Purch'), ('%DSC100561', 'RT7225 Free Med H/I Coffee Every Day')) q(l, f) where v.item like q.l;
  -- weights. Drinks by what a size takes: 2, 3, 4 and 5 pushes, which is what the register's own lines come to, store by store and day by day.
  insert into menu_shares as x (pool, item, w)
    with i as (select *, case size when 'Small' then 2 when 'Medium' then 3 when 'Large' then 4 when 'Extra large' then 5 else 3 end sz, cat = 'Sandwiches' and fam !~ 'Sourdough|Grilled|own' as sand, cat = 'Wake-Up Wraps' and fam !~ 'Snack' as wrap,
        cat in ('Hot coffee', 'Iced coffee', 'Espresso drinks', 'Matcha and chai', 'Frozen drinks', 'Tea', 'Hot chocolate', 'Refreshers and energy') as drink from menu_names where kind = 'item'),
    v as (
      select 'bread' pool, item, 1 w from i where sand union all select 'egg', item, 1 from i where sand and fam !~ '^Sausage & Cheese' union all select 'sourdough', item, 1 from i where fam ~ 'Sourdough Breakfast|Avocado.*Toast|^Grilled Cheese' union all select 'sourdoughegg', item, 1 from i where fam ~ 'Sourdough Breakfast'
      union all select 'american', item, 1 from i where (sand and fam !~ '^Seasoned') or wrap union all select 'cheddar', item, case when fam ~ 'Seasoned|Sourdough' then 1 else 0.06 end from i where sand or fam ~ 'Sourdough Breakfast' union all select 'grilled', item, 1 from i where fam ~ '^Grilled Cheese'
      union all select 'bacon4', item, case when fam ~ 'Sourdough' then 0.9 else 1 end from i where fam in ('Bacon Egg & Cheese', 'Sourdough Breakfast Sandwich') union all select 'bacon2', item, 1 from i where fam in ('Bacon Egg & Cheese Wrap', 'Chipotle Hash Brown Wrap') union all select 'sausagewrap', item, 1 from i where wrap and fam ~ '^Sausage' union all select 'turkeywrap', item, 1 from i where wrap and fam ~ '^Turkey'
      union all select 'eggwrap', item, 1 from i where wrap union all select 'loaded', item, 1 from i where fam ~ 'Loaded Hash' union all select 'chipotle', item, 1 from i where fam ~ 'Chipotle' union all select 'bagel', item, pieces from i where cat = 'Bagels' and fam <> 'Box of Bagels & Cream Cheese' union all select 'creamcheese', item, 1 from i where fam = 'Bagel with cream cheese' union all select 'muffin', item, pieces from i where fam = 'Muffins'
      union all select 'cream', item, sz * case when fam = 'Hot coffee' then 0.8 when cat = 'Iced coffee' and fam = 'Iced coffee' then 1 when cat = 'Iced coffee' then 0.3 else 0.3 end from i where cat in ('Hot coffee', 'Iced coffee') or fam = 'Hot tea'
      union all select 'swirl', item, sz * case when cat = 'Hot coffee' then 0.05 when fam = 'Iced coffee' then 1 when cat = 'Iced coffee' then 0.3 when cat = 'Espresso drinks' then 0.4 else 0.8 end from i where cat in ('Hot coffee', 'Iced coffee', 'Espresso drinks', 'Matcha and chai') or (cat = 'Frozen drinks' and fam !~ 'Coolatta')
      union all select 'vbean', item, sz from i where fam ~ 'Vanilla Bean' union all select 'dream', item, sz from i where fam ~ 'Dream Refresher|Daydream' union all select 'mixology', item, sz from i where fam ~ 'Mixology' union all select 'zero', item, sz from i where fam ~ 'Zero$|Energy' union all select 'refresher', item, sz from i where fam ~ 'Refresher' and fam !~ 'Dream|Daydream|Mixology'
      union all select 'donutup', item, 1 from i where fam = 'Donuts' and size = 'One'
      union all select distinct 'k:' || p.key, i.item, i.sz from i, (select distinct key from menu_names where kind = 'in' and key is not null) p where i.drink and i.item ~* p.key and not (p.key ~ 'Mocha' and i.item ~ 'Peppermint' and p.key !~ 'Peppermint')
      -- offers
      union all select 'o:bec', item, 1 from i where fam = 'Bacon Egg & Cheese' union all select 'o:hash', item, 1 from i where fam = 'Hash browns' union all select 'o:medcoffee', item, 1 from i where fam in ('Hot coffee', 'Iced coffee') and size = 'Medium' union all select 'o:coffee', item, 1 from i where fam in ('Hot coffee', 'Iced coffee') union all select 'o:coffeetea', item, 1 from i where fam in ('Hot coffee', 'Iced coffee', 'Hot tea', 'Iced tea')
      union all select 'o:specialty', item, 1 from i where cat in ('Espresso drinks', 'Frozen drinks') or (cat = 'Iced coffee' and fam <> 'Iced coffee') union all select 'o:noncoffee', item, 1 from i where cat in ('Refreshers and energy', 'Matcha and chai', 'Hot chocolate') union all select 'o:espresso', item, 1 from i where cat = 'Espresso drinks' union all select 'o:siglatte', item, 1 from i where fam ~ '(Peppermint Mocha|Toasted White Chocolate) Signature' union all select 'o:refresher', item, 1 from i where fam ~ 'Refresher'
      union all select 'o:sandwich', item, 1 from i where sand union all select 'o:bites', item, 1 from i where fam = 'Bagel with cream cheese' or fam ~ 'Bagel Minis|Omelet Bites|Snacking Bacon' union all select 'o:bakery', item, 1 from i where fam in ('Bagel with cream cheese', 'Muffins', 'Croissant') or fam ~ 'Croissant Stuffer' union all select 'o:donut', item, 1 from i where fam = 'Donuts' and size = 'One' union all select 'o:munch3', item, 1 from i where fam = 'Munchkins' and size = '3 count'
      union all select 'o:beans', item, 1 from i where fam = 'Pound of coffee' union all select 'o:kcup', item, 1 from i where fam = 'K-Cups' union all select 'o:drinks', item, 1 from i where drink
      union all select 'o:all', item, 1 from menu_names where kind in ('item', 'out', 'extra') union all select 'o:br', item, 1 from menu_names where kind = 'out' and cat = 'Baskin-Robbins')
    select pool, item, w from v
    on conflict (pool, item) do update set w = excluded.w where x.w is distinct from excluded.w;
  get diagnostics m = row_count;
  -- costs: the newest price in the area, or the other area's when it hasn't bought any. July's: July, or the first month after it when the product is newer
  select max(made_at) into z from recipe_uses;
  with a as (select unnest(array['IL', 'IN']) area),
  nm as materialized (select product_number p, max(product) name, max(category) c, max(unit) unit from ct_stock group by 1),
  pr as materialized (select a.area, p.product p,
      (select q.price from menu_prices q where q.product = p.product and q.units > 0 order by q.area <> a.area, q.month desc limit 1) now_, (select q.month from menu_prices q where q.product = p.product and q.units > 0 order by q.area <> a.area, q.month desc limit 1) at,
      (select q.price from menu_prices q where q.product = p.product and q.units > 0 and q.month >= v_jul order by q.area <> a.area, q.month limit 1) jul from a cross join (select distinct product from menu_prices) p),
  ln as materialized (select n.item, u.product p, u.unit, sum(u.qty) qty from menu_names n join (select btrim(r.item) item, r.product, r.unit, r.qty from recipe_uses r where r.made_at = z and r.product <> 'P13860' union all select f.item, f.product, f.unit, f.qty from menu_fixes f) u on u.item = btrim(n.item) where n.kind <> 'name' group by 1, 2, 3),
  c as (select a.area, ln.item, menu_part(nm.name, nm.c) part, nm.name, ln.qty / coalesce(u.per, 1) * pr.now_ x, ln.qty / coalesce(u.per, 1) * coalesce(pr.jul, pr.now_) y, pr.now_ is null or (u.per is null and ln.unit <> coalesce(nm.unit, '') and ln.unit not in ('Ea', 'Btl', 'Slice', 'Patty', 'Puck', 'Bag', 'Retail Box', 'Teabag', 'Frac')) bad, abs(ln.qty) > 0.0001 as real_
      from a cross join ln left join nm on nm.p = ln.p left join menu_units u on u.product = ln.p and u.unit = ln.unit left join pr on pr.area = a.area and pr.p = ln.p)
  insert into menu_costs as t (area, item, now_, jul, missing, recipe, made_at)
    select area, item, menu_sum(menu_part_list(part, x)), menu_sum(menu_part_list(part, y)), coalesce(array_agg(distinct coalesce(name, 'a product with no name')) filter (where bad and real_), '{}'), true, now() from c group by 1, 2
    on conflict (area, item) do update set now_ = excluded.now_, jul = excluded.jul, missing = excluded.missing, recipe = excluded.recipe, made_at = excluded.made_at;
  get diagnostics k = row_count;
  return jsonb_build_object('names', n, 'shares', m, 'costs', k, 'prices', v_now, 'ms', round(1000 * extract(epoch from clock_timestamp() - t)));
end $fn$;
revoke all on function public.menu_add(numeric[], numeric[]), public.menu_times(numeric[], numeric), public.menu_sum(numeric[]), public.menu_part_list(integer, numeric), public.menu_part(text, text), public.menu_refresh() from public, anon, authenticated;
grant execute on function public.menu_add(numeric[], numeric[]), public.menu_times(numeric[], numeric), public.menu_sum(numeric[]), public.menu_part_list(integer, numeric), public.menu_part(text, text), public.menu_refresh() to service_role;
