-- PROFIT BY MENU ITEM, part 5: prices now and in July kept on their own, so a price change is a change of price and not of what was bought. Additive.
-- A donut's July price is today's flavors at July's prices: in December a third of the Munchkins are holiday kinds that cost twice a plain one, and that is not a price rise.
-- Whipped cream came in a 15 ounce can in July and in an 18 ounce one now: per_jul is July's size. Protein milk changed cartons too and July's size isn't printed, so it has no July price.
alter table public.menu_units add column if not exists per_jul numeric;
update public.menu_units set per = 510, per_jul = 425, how = 'catalog: an 18 ounce can. The book still counts the 15 ounce one' where product = 'P10338' and unit = 'G';
update public.menu_units set per = 18, per_jul = 15, how = 'catalog: an 18 ounce can' where product = 'P10338' and unit = 'Oz Wt';
insert into public.menu_units (product, unit, per, how) values ('P10234', 'Oz Fl', 453.6, 'one recipe says ounces where the others say grams'), ('P10233', 'Oz Fl', 907.2, 'one recipe says ounces where the others say grams'), ('P15444', 'Oz Fl', 46, 'as the other Refreshers') on conflict (product, unit) do nothing;
create index if not exists menu_prices_product on public.menu_prices (product);
create table if not exists public.menu_price_now (area text not null, product text not null, name text, part integer not null, unit text, now_ numeric not null, jul numeric, at date not null, note text, made_at timestamptz not null default now(), primary key (area, product));
create table if not exists public.menu_lines (item text not null, product text not null, units numeric not null, units_jul numeric not null, known boolean not null, made_at timestamptz not null default now(), primary key (item, product));
alter table public.menu_price_now enable row level security; alter table public.menu_lines enable row level security;
revoke all on public.menu_price_now, public.menu_lines from public, anon, authenticated; grant all on public.menu_price_now, public.menu_lines to service_role;
comment on table public.menu_lines is 'What one press of a register line takes, in the units products are billed in (menu_units). units_jul: the same in July''s pack sizes. Service only.';

create or replace function public.menu_add(a numeric[], b numeric[]) returns numeric[] language plpgsql immutable as $$ begin if b is null then return a; end if; return array[a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4], a[5] + b[5], a[6] + b[6], a[7] + b[7], a[8] + b[8]]; end $$;
create or replace function public.menu_times(a numeric[], k numeric) returns numeric[] language plpgsql immutable as $$ begin if a is null then return null; end if; return array[a[1] * k, a[2] * k, a[3] * k, a[4] * k, a[5] * k, a[6] * k, a[7] * k, a[8] * k]; end $$;
alter function public.menu_calc(date, date, text) set enable_nestloop to 'off';

-- The costs moved out of menu_refresh into menu_costs_make
create or replace function public.menu_refresh() returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $fn$
declare n integer; m integer; t timestamptz := clock_timestamp();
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
      union all select 'vbean', item, sz from i where fam ~ 'Vanilla Bean' union all select 'dream', item, 1 from i where fam ~ 'Dream Refresher|Daydream' union all select 'mixology', item, 1 from i where fam ~ 'Mixology' union all select 'zero', item, 1 from i where fam ~ 'Zero$|Energy' union all select 'refresher', item, 1 from i where fam ~ 'Refresher' and fam !~ 'Dream|Daydream|Mixology'
      union all select 'cookiemilk', item, 1 from i where fam ~ 'Sugar Cookie' and cat in ('Espresso drinks', 'Matcha and chai') union all select 'donutup', item, 1 from i where fam = 'Donuts' and size = 'One'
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
  -- a line read another way than before takes no share of anything it used to
  update menu_shares h set w = 0 from menu_names n where n.item = h.item and h.w <> 0 and case when h.pool like 'o:%' then n.kind not in ('item', 'out', 'extra') else n.kind <> 'item' end;
  return jsonb_build_object('names', n, 'shares', m, 'ms', round(1000 * extract(epoch from clock_timestamp() - t)));
end $fn$;

create or replace function public.menu_costs_make() returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $fn$
declare v_k integer; v_p integer; z timestamptz; t timestamptz := clock_timestamp(); v_jul date := date '2026-07-01'; v_now date := (select max(month) from menu_prices where units > 0);
begin
  select max(made_at) into z from recipe_uses;
  with a as (select unnest(array['IL', 'IN']) area),
  nm as materialized (select product_number p, max(product) name, max(category) c, max(unit) unit from ct_stock group by 1),
  pr as (select a.area, q.product p, (array_agg(q.price order by q.area <> a.area, q.month desc))[1] now_, (array_agg(q.month order by q.area <> a.area, q.month desc))[1] at, (array_agg(q.price order by q.area <> a.area, q.month) filter (where q.month >= v_jul))[1] jul from a cross join menu_prices q where q.units > 0 group by 1, 2),
  -- donuts: this month's flavors at July's prices, for the flavors sold in both
  dn as (select case when l.state = 'IL' then 'IL' else 'IN' end area, k.kind, m.vendor_item v, sum(m.qty) filter (where m.month = v_now) u1, sum(m.amount) filter (where m.month = v_now) t1, sum(m.qty) filter (where m.month = v_jul) u0, sum(m.amount) filter (where m.month = v_jul) t0
    from ct_price_month m join donut_kinds k on k.vendor_item = m.vendor_item and k.kind <> 'other' join ct_locations l on l.code = m.location_code where m.vendor_code = 'SUP' and m.month in (v_now, v_jul) and m.qty > 0 group by 1, 2, 3),
  dx as (select area, case kind when 'donut' then 'P13000' when 'fancy' then 'P13002' else 'P13003' end p, sum(t1) / sum(u1 * t0 / u0) x from dn where u1 > 0 and u0 > 0 group by 1, 2),
  f as (select pr.area, pr.p, nm.name, menu_part(nm.name, nm.c) part, nm.unit, pr.now_, pr.at, case when dx.x is not null then pr.now_ / dx.x when pr.p = 'P15302' then null else pr.jul end jul, case when pr.p = 'P15302' then 'The carton changed size' end note from pr left join nm on nm.p = pr.p left join dx on dx.area = pr.area and dx.p = pr.p)
  insert into menu_price_now as x (area, product, name, part, unit, now_, jul, at, note, made_at) select area, p, name, part, unit, now_, jul, at, note, now() from f
    on conflict (area, product) do update set name = excluded.name, part = excluded.part, unit = excluded.unit, now_ = excluded.now_, jul = excluded.jul, at = excluded.at, note = excluded.note, made_at = excluded.made_at;
  get diagnostics v_p = row_count;
  insert into menu_lines as x (item, product, units, units_jul, known, made_at)
    with ln as (select n.item, u.product p, u.unit, sum(u.qty) qty from menu_names n join (select btrim(r.item) item, r.product, r.unit, r.qty from recipe_uses r where r.made_at = z and r.product <> 'P13860' union all select f.item, f.product, f.unit, f.qty from menu_fixes f) u on u.item = btrim(n.item) where n.kind <> 'name' group by 1, 2, 3 having abs(sum(u.qty)) > 0.0001),
    nm as materialized (select product_number p, max(unit) unit from ct_stock group by 1)
    select ln.item, ln.p, sum(ln.qty / coalesce(u.per, 1)), sum(ln.qty / coalesce(u.per_jul, u.per, 1)), bool_and(u.per is not null or ln.unit = coalesce(nm.unit, '') or ln.unit in ('Ea', 'Btl', 'Slice', 'Patty', 'Puck', 'Bag', 'Retail Box', 'Teabag', 'Frac')), now()
    from ln left join nm on nm.p = ln.p left join menu_units u on u.product = ln.p and u.unit = ln.unit group by 1, 2
    on conflict (item, product) do update set units = excluded.units, units_jul = excluded.units_jul, known = excluded.known, made_at = excluded.made_at;
  insert into menu_costs as x (area, item, now_, jul, missing, recipe, made_at)
    select a.area, l.item, menu_sum(menu_part_list(coalesce(q.part, 8), l.units * q.now_)), menu_sum(menu_part_list(coalesce(q.part, 8), case when q.jul is null then l.units * q.now_ else l.units_jul * q.jul end)),
      coalesce(array_agg(distinct coalesce(q.name, s.name, 'a product with no name')) filter (where q.now_ is null or not l.known), '{}') || case when (menu_sum(menu_part_list(coalesce(q.part, 8), l.units * q.now_)))[3] < 0.05 and exists (select 1 from menu_names n where n.item = l.item and n.cat in ('Espresso drinks', 'Matcha and chai') and n.fam ~ 'Latte|Dunkalatte|Macchiato|Cappuccino') then array['MILK'] else '{}'::text[] end, true, now()
    from (select unnest(array['IL', 'IN']) area) a cross join menu_lines l left join menu_price_now q on q.area = a.area and q.product = l.product left join (select product_number p, max(product) name from ct_stock group by 1) s on s.p = l.product where l.made_at = now() group by 1, 2
    on conflict (area, item) do update set now_ = excluded.now_, jul = excluded.jul, missing = excluded.missing, recipe = excluded.recipe, made_at = excluded.made_at;
  get diagnostics v_k = row_count;
  return jsonb_build_object('products', v_p, 'costs', v_k, 'month', v_now, 'ms', round(1000 * extract(epoch from clock_timestamp() - t)));
end $fn$;
revoke all on function public.menu_refresh(), public.menu_costs_make() from public, anon, authenticated; grant execute on function public.menu_refresh(), public.menu_costs_make() to service_role;
