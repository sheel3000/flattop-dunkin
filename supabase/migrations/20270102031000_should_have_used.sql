-- "Should have used": for each food, drink and cup product, what the recipes say a store's register used, against what it bought.
-- Where the recipe side comes from. Crunchtime keeps a running book for every store and product: it adds each bill and takes off recipe x register for every check, every day.
-- Nobody types a shelf count into it (the "counts" are the book written down on a Saturday). So between two Saturdays:
--   taken off by the recipes = book at the start + bought - book at the end.
-- That is not a count and is never shown as one. It is the recipes times the register, already added up, for every day and not only the days whose items are on file.
-- use_check() proves it: the tidied recipes times the register's own lines, on the days on file, against what the book took off in the same weeks.
-- Nothing is fitted. Bought less used = paid for and not rung up: waste, portions, coffee poured out, staff food, given away, or still on the shelf. Two stretches, each on its own.
-- Additive: two tables. After a load of bills or counts: select public.use_refresh();
create table if not exists public.use_products (product text primary key, name text not null, grp text not null, one text not null, many text not null, mode text not null check (mode in ('judge', 'own', 'show')), sort integer not null, unit text, per numeric, about text);
create table if not exists public.use_store (upto date not null, location_code text not null, product text not null, frm date not null, mid date not null, bought1 numeric not null, bought2 numeric not null, used1 numeric not null, used2 numeric not null, usd1 numeric not null, usd2 numeric not null, orders integer not null, pack numeric, ran_out boolean not null, made_at timestamptz not null default now(), primary key (upto, location_code, product));
alter table public.use_products enable row level security; alter table public.use_store enable row level security;
revoke all on public.use_products, public.use_store from anon, authenticated;

-- mode: judge = counted in the finding. own = it has a finding of its own. show = the register doesn't say how much was poured, so it is shown and never counted.
-- unit, per: the recipes' unit and how many of them are in one of the book's units (for use_check). Blank = not proven, so it is left out of the check.
insert into public.use_products (product, name, grp, one, many, mode, sort, unit, per, about) values
  ('P10775', 'Bacon', 'Hot food', 'slice', 'slices', 'own', 1, 'Slice', 1, 'A sandwich takes four half strips, which is two slices. Crumbled bacon is another product.'),
  ('P10428', 'Eggs', 'Hot food', 'egg', 'eggs', 'judge', 2, 'Ea', 1, 'One a sandwich, half a wrap.'),
  ('P10780', 'Sausage', 'Hot food', 'patty', 'patties', 'judge', 3, 'Patty', 1, 'One a sandwich, half a wrap.'),
  ('P10782', 'Turkey sausage', 'Hot food', 'patty', 'patties', 'judge', 4, 'Patty', 1, null),
  ('P10188', 'American cheese', 'Hot food', 'slice', 'slices', 'judge', 5, 'Slice', 1, null),
  ('P13302', 'White cheddar', 'Hot food', 'slice', 'slices', 'judge', 6, 'Slice', 1, null),
  ('P10575', 'Hash browns', 'Hot food', 'bag', 'bags', 'judge', 7, 'Pc', 130, 'A bag is 130 pieces. The button is six pieces.'),
  ('P13881', 'Avocado spread', 'Hot food', 'portion', 'portions', 'judge', 8, null, null, null),
  ('P10288', 'Croissants', 'Bread', 'croissant', 'croissants', 'judge', 10, 'Ea', 1, null),
  ('P10060', 'Plain bagels', 'Bread', 'bagel', 'bagels', 'judge', 11, null, null, null),
  ('P10057', 'Cinnamon raisin bagels', 'Bread', 'bagel', 'bagels', 'judge', 12, null, null, null),
  ('P10058', 'Multigrain bagels', 'Bread', 'bagel', 'bagels', 'judge', 13, null, null, null),
  ('P13610', 'Everything minis', 'Bread', 'piece', 'pieces', 'judge', 14, 'Ea', 1, null),
  ('P13608', 'Plain minis', 'Bread', 'piece', 'pieces', 'judge', 15, 'Ea', 1, null),
  ('P10436', 'English muffins', 'Bread', 'muffin', 'muffins', 'judge', 16, 'Ea', 1, null),
  ('P14148', 'Sourdough', 'Bread', 'slice', 'slices', 'judge', 17, null, null, null),
  ('P11443', 'Wraps', 'Bread', 'pack', 'packs', 'judge', 18, 'Pack (24)', 1, 'A pack is 24 tortillas.'),
  ('P10229', 'Coffee beans', 'Coffee', 'bag', 'bags', 'judge', 20, null, null, 'A 5-pound bag. The recipe is the coffee in the cup, so coffee brewed and poured out is part of the gap.'),
  ('P10228', 'Decaf beans', 'Coffee', 'bag', 'bags', 'judge', 21, null, null, 'A 5-pound bag. Coffee brewed and poured out is part of the gap.'),
  ('P10236', 'Iced coffee', 'Coffee', 'pack', 'packs', 'judge', 22, null, null, 'One pack brews one batch. Batches poured out are part of the gap.'),
  ('P10238', 'Iced decaf', 'Coffee', 'pack', 'packs', 'judge', 23, null, null, 'One pack brews one batch. Batches poured out are part of the gap.'),
  ('P10237', 'Cold brew', 'Coffee', 'pack', 'packs', 'judge', 24, null, null, 'One pack brews one batch. Batches poured out are part of the gap.'),
  ('P10233', 'Espresso beans', 'Coffee', 'bag', 'bags', 'judge', 25, null, null, 'A 2-pound bag.'),
  ('P10809', 'Whole milk', 'Milk and foam', 'gallon', 'gallons', 'judge', 30, null, null, null),
  ('P10808', 'Skim milk', 'Milk and foam', 'gallon', 'gallons', 'judge', 31, null, null, null),
  ('P10806', 'Almond milk', 'Milk and foam', 'carton', 'cartons', 'judge', 32, null, null, null),
  ('P14093', 'Oat milk', 'Milk and foam', 'carton', 'cartons', 'judge', 33, null, null, null),
  ('P14219', 'Sweet cold foam', 'Milk and foam', 'carton', 'cartons', 'judge', 34, null, null, null),
  ('P10338', 'Whipped cream', 'Milk and foam', 'can', 'cans', 'judge', 35, null, null, 'The recipe assumes one size of swirl on top. A bigger one is part of the gap.'),
  ('P10807', 'Cream', 'Milk and foam', 'half gallon', 'half gallons', 'show', 36, null, null, 'The register counts each push of cream as half an ounce. What is really poured isn''t known, so it is shown and not counted.'),
  ('P14116', 'Strawberry dragonfruit base', 'Cold drinks', 'carton', 'cartons', 'judge', 40, null, null, null),
  ('P11170', 'Mango pineapple base', 'Cold drinks', 'carton', 'cartons', 'judge', 41, null, null, null),
  ('P10275', 'Lemonade', 'Cold drinks', 'carton', 'cartons', 'judge', 42, null, null, null),
  ('P11345', 'Caramel swirl', 'Cold drinks', 'bottle', 'bottles', 'judge', 43, 'Oz Fl', 64, null),
  ('P11346', 'French vanilla swirl', 'Cold drinks', 'bottle', 'bottles', 'judge', 44, 'Oz Fl', 64, null),
  ('P11349', 'Mocha swirl', 'Cold drinks', 'bottle', 'bottles', 'judge', 45, 'Oz Fl', 64, null),
  ('P11344', 'Butter pecan swirl', 'Cold drinks', 'bottle', 'bottles', 'judge', 46, 'Oz Fl', 64, null),
  ('P10274', 'Coffee syrup', 'Cold drinks', 'bottle', 'bottles', 'judge', 47, null, null, null),
  ('P13476', 'Matcha', 'Cold drinks', 'bag', 'bags', 'judge', 48, null, null, null),
  ('P14129', 'Chai', 'Cold drinks', 'carton', 'cartons', 'judge', 49, null, null, null),
  ('P10615', 'Hot chocolate', 'Cold drinks', 'pound', 'pounds', 'judge', 50, 'G', 453.6, null),
  ('P11334', 'Liquid sugar', 'Cold drinks', 'bottle', 'bottles', 'show', 51, null, null, 'A set amount a push. What is really poured isn''t known, so it is shown and not counted.'),
  ('P11340', 'Sugar', 'Cold drinks', 'bag', 'bags', 'show', 52, null, null, 'One teaspoon a push. What is really poured isn''t known, so it is shown and not counted.'),
  ('P10803', 'Chocolate milk bottles', 'Bottles', 'bottle', 'bottles', 'judge', 60, null, null, 'One bottle is one sale.'),
  ('P10802', '2% milk bottles', 'Bottles', 'bottle', 'bottles', 'judge', 61, null, null, 'One bottle is one sale.'),
  ('P10685', 'Orange juice bottles', 'Bottles', 'bottle', 'bottles', 'judge', 62, null, null, 'One bottle is one sale.'),
  ('P10680', 'Apple juice bottles', 'Bottles', 'bottle', 'bottles', 'judge', 63, null, null, 'One bottle is one sale.'),
  ('P10310', 'Small cold cups', 'Cups', 'cup', 'cups', 'judge', 70, null, null, 'Water cups and staff drinks are part of the gap.'),
  ('P10311', 'Medium cold cups', 'Cups', 'cup', 'cups', 'judge', 71, null, null, 'Water cups and staff drinks are part of the gap.'),
  ('P10312', 'Large cold cups', 'Cups', 'cup', 'cups', 'judge', 72, null, null, 'Water cups and staff drinks are part of the gap.'),
  ('P10318', 'Small hot cups', 'Cups', 'cup', 'cups', 'judge', 73, 'Ea', 1, null),
  ('P10320', 'Medium hot cups', 'Cups', 'cup', 'cups', 'judge', 74, 'Ea', 1, null),
  ('P10321', 'Large hot cups', 'Cups', 'cup', 'cups', 'judge', 75, 'Ea', 1, null),
  ('P10322', 'Extra large hot cups', 'Cups', 'cup', 'cups', 'judge', 76, 'Ea', 1, null)
on conflict (product) do update set name = excluded.name, grp = excluded.grp, one = excluded.one, many = excluded.many, mode = excluded.mode, sort = excluded.sort, unit = excluded.unit, per = excluded.per, about = excluded.about;

-- The Saturdays the book was written down at most stores: the latest, the last one 12 weeks or more before it, and the last one 8 weeks or more before that.
-- A store is in when its book holds something on all three. A product is in at a store when it is in the book on all three and was bought in both stretches.
-- ran_out: the book stood at nothing on a Saturday in between. Crunchtime writes a book that went below zero as zero, so what the recipes took off reads too low there, and the gap is not used.
create or replace function public.use_refresh() returns jsonb
language plpgsql security definer set search_path = public set jit = off as $fn$
declare v_days date[]; a date; b date; e date; n int; t timestamptz := clock_timestamp();
begin
  select array_agg(day) into v_days from (select day from ct_counts where storage <> 'UNASGN' group by 1 having count(distinct location_code) >= 60) q;
  select max(d) into e from unnest(v_days) d;
  select max(d) into b from unnest(v_days) d where d <= e - 84;
  select max(d) into a from unnest(v_days) d where d <= b - 56;
  if a is null then return jsonb_build_object('none', 'two stretches are not on file'); end if;
  with k as materialized (select c.location_code c, c.product_number p, c.day, sum(c.qty) q from ct_counts c join use_products u on u.product = c.product_number where c.day = any (v_days) and c.storage <> 'UNASGN' and c.day between a and e group by 1, 2, 3),
  st as materialized (select c from k where day in (a, b, e) group by 1 having count(distinct day) filter (where q > 0) = 3),
  s as (select k.c, k.p, max(q) filter (where day = a) q0, max(q) filter (where day = b) q1, max(q) filter (where day = e) q2, coalesce(bool_or(q <= 0.001) filter (where day > a and day < e), false) z from k join st using (c) group by 1, 2 having count(*) filter (where day in (a, b, e)) = 3),
  l as materialized (select o.location_code c, o.product_number p, coalesce(sum(o.qty_billed * o.pack_units) filter (where o.invoice_date <= b), 0) b1, coalesce(sum(o.qty_billed * o.pack_units) filter (where o.invoice_date > b), 0) b2, coalesce(sum(o.amount) filter (where o.invoice_date <= b), 0) a1, coalesce(sum(o.amount) filter (where o.invoice_date > b), 0) a2, count(distinct o.order_id) n, max(o.pack_units) pk
        from ct_order_lines o join use_products u on u.product = o.product_number join st on st.c = o.location_code where o.invoice_date > a and o.invoice_date <= e group by 1, 2)
  insert into use_store (upto, location_code, product, frm, mid, bought1, bought2, used1, used2, usd1, usd2, orders, pack, ran_out, made_at)
    select e, s.c, s.p, a, b, b1, b2, q0 + b1 - q1, q1 + b2 - q2, a1, a2, l.n, l.pk, z, now() from s join l using (c, p) where b1 > 0 and b2 > 0 and a1 > 0 and a2 > 0
  on conflict (upto, location_code, product) do update set frm = excluded.frm, mid = excluded.mid, bought1 = excluded.bought1, bought2 = excluded.bought2, used1 = excluded.used1, used2 = excluded.used2, usd1 = excluded.usd1, usd2 = excluded.usd2, orders = excluded.orders, pack = excluded.pack, ran_out = excluded.ran_out, made_at = excluded.made_at;
  get diagnostics n = row_count;
  return jsonb_build_object('from', a, 'mid', b, 'to', e, 'rows', n, 'ms', round(1000 * extract(epoch from clock_timestamp() - t)));
end $fn$;
revoke all on function public.use_refresh() from public, anon, authenticated;

-- Every store and product of the latest read, with its place among the stores. gap = the share of what was bought that the recipes don't account for.
-- over = how far over the middle store in the better of the two stretches (never held to better than the recipe itself); top = the same against the best quarter of stores.
-- usd, usd_top: those shares of what was paid, a year. Only where it is p_over or more in both stretches, comes to more than one delivery, and the book never ran out.
create or replace function public.use_rows(p_over numeric) returns table (code text, product text, bought numeric, used numeric, paid numeric, gap1 numeric, gap2 numeric, gap numeric, q1 numeric, mid numeric, q3 numeric, over numeric, usd numeric, usd_top numeric, usd_gap numeric, orders integer, pack numeric, ran_out boolean, days integer)
language sql stable set search_path = public as $fn$
  with r as materialized (select s.*, 1 - s.used1 / s.bought1 g1, 1 - s.used2 / s.bought2 g2, 1 - (s.used1 + s.used2) / (s.bought1 + s.bought2) g, s.upto - s.frm d from use_store s where s.upto = (select max(upto) from use_store)),
  m as (select r.product, percentile_cont(0.5) within group (order by g1) m1, percentile_cont(0.5) within group (order by g2) m2, percentile_cont(0.25) within group (order by g1) t1, percentile_cont(0.25) within group (order by g2) t2,
          percentile_cont(0.25) within group (order by g) lo, percentile_cont(0.5) within group (order by g) mi, percentile_cont(0.75) within group (order by g) hi from r group by 1),
  x as (select r.*, m.lo, m.mi, m.hi, least(g1 - greatest(m1, 0), g2 - greatest(m2, 0))::numeric e, least(g1 - greatest(t1, 0), g2 - greatest(t2, 0))::numeric f from r join m on m.product = r.product)
  select x.location_code, x.product, bought1 + bought2, used1 + used2, usd1 + usd2, round(g1, 4), round(g2, 4), round(g, 4), round(lo::numeric, 4), round(mi::numeric, 4), round(hi::numeric, 4), round(e, 4),
    case when not ran_out and e >= p_over and e > 1.0 / orders then round(e * (usd1 + usd2) * 365 / d) else 0 end, case when not ran_out and f >= p_over and f > 1.0 / orders then round(f * (usd1 + usd2) * 365 / d) else 0 end,
    round(g * (usd1 + usd2) * 365 / d), orders, pack, ran_out, d from x
$fn$;
revoke all on function public.use_rows(numeric) from public, anon, authenticated;

-- The proof: tidied recipes x the register's lines on the days on file, carried to the whole stretch by visits, against what the book took off in the same weeks. The latest two Saturdays two to six weeks apart
-- with eight or more item days between them. ratio near 1 = the recipes, the units and the book agree.
create or replace function public.use_check() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare a date; e date; v_days date[]; v jsonb;
begin
  with d as materialized (select day, count(distinct location_code) n from ct_counts where storage <> 'UNASGN' group by 1), g as materialized (select day, count(distinct location_code) n from ct_items_day group by 1 having count(distinct location_code) >= 20)
  select x.day, y.day, (select array_agg(q.day order by q.day) from (select g.day from g where g.day > x.day and g.day <= y.day order by g.day desc limit 21) q) into a, e, v_days
    from d x join d y on y.day - x.day between 14 and 42 where x.n >= 60 and y.n >= 60 and (select count(*) from g where g.day > x.day and g.day <= y.day) >= 8 order by y.day desc, x.day desc limit 1;
  if a is null then return null; end if;
  with k as materialized (select c.location_code c, c.product_number p, sum(c.qty) filter (where c.day = a) q0, sum(c.qty) filter (where c.day = e) q1 from ct_counts c join use_products u on u.product = c.product_number and u.per is not null where c.storage <> 'UNASGN' and c.day in (a, e) group by 1, 2 having count(distinct c.day) = 2),
  st as materialized (select k.c from k where exists (select 1 from ct_items_day i where i.location_code = k.c and i.day = v_days[1]) group by 1 having sum(q0) > 0 and sum(q1) > 0),
  b as (select o.location_code c, o.product_number p, sum(o.qty_billed * o.pack_units) b from ct_order_lines o join use_products u on u.product = o.product_number and u.per is not null join st on st.c = o.location_code where o.invoice_date > a and o.invoice_date <= e group by 1, 2),
  bk as (select k.p, sum(k.q0 + coalesce(b.b, 0) - k.q1) used from k join st on st.c = k.c left join b on b.c = k.c and b.p = k.p group by 1),
  it as materialized (select btrim(i.item) item, sum(i.qty) q from ct_items_day i join st on st.c = i.location_code where i.day = any (v_days) and not i.part group by 1),
  rg as (select r.product p, sum(it.q * r.qty / u.per) used from it join recipe_uses r on r.item = it.item join use_products u on u.product = r.product and u.unit = r.unit where r.made_at = (select max(made_at) from recipe_uses) group by 1),
  f as (select sum(s.checks)::numeric / nullif(sum(s.checks) filter (where s.day = any (v_days)), 0) f from ct_sales_day s join st on st.c = s.location_code where s.day > a and s.day <= e)
  select jsonb_build_object('from', a, 'to', e, 'days', cardinality(v_days), 'stores', (select count(*) from st), 'products', (select jsonb_agg(jsonb_build_array(u.name, round(rg.used * f.f / nullif(bk.used, 0), 3), round(bk.used)) order by u.sort) from bk join rg using (p) join use_products u on u.product = bk.p, f where bk.used > 0)) into v;
  return v;
end $fn$;
revoke all on function public.use_check() from public, anon, authenticated;
