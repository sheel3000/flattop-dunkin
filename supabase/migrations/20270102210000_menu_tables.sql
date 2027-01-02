-- PROFIT BY MENU ITEM (branch itemprofit, Jan 2, 2027), part 1: what each register line is, what goes in it and what that costs. Additive: new tables and functions only.
--   menu_units   how many of a recipe's units (ounces, grams, pieces) are in one unit of the bill (bottle, bag, carton). Each was proven against Crunchtime's running book
--                at 46 stores, Nov 29 to Dec 26, 2026, where the book and the recipes agree to the last cup, or is printed in National DCP's catalog. how says which.
--   menu_prices  what the group paid for one unit, month by month: Illinois apart from Indiana and Michigan (the donut kitchen and the dairies charge them differently)
--   menu_fixes   the recipes that are wrong in Crunchtime, and what is added or taken off here. Crunchtime itself is not touched.
--   menu_names   every register line read: a menu item and its size, a part of an item rung on a line of its own (bread, egg, cream, swirl), an extra, an offer, a name only
--   menu_shares  which items a part or an offer belongs to, and how heavily. The register doesn't say which sandwich a slice of cheese went on
--   menu_costs   each line's own recipe at the latest prices and at July's, for the two areas
create table if not exists public.menu_units (product text not null, unit text not null, per numeric not null check (per > 0), how text not null, primary key (product, unit));
create table if not exists public.menu_prices (month date not null, area text not null, product text not null, units numeric not null, amount numeric not null, price numeric not null, made_at timestamptz not null default now(), primary key (month, area, product));
create table if not exists public.menu_fixes (item text not null, product text not null, qty numeric not null, unit text not null, why text not null, primary key (item, product));
create table if not exists public.menu_names (item text primary key, kind text not null check (kind in ('item', 'in', 'extra', 'offer', 'name', 'out')), pool text, key text, cat text not null, fam text not null, size text not null, rank integer not null, pieces numeric not null, made_at timestamptz not null default now());
create table if not exists public.menu_shares (pool text not null, item text not null, w numeric not null, primary key (pool, item));
create table if not exists public.menu_costs (area text not null, item text not null, now_ numeric[] not null, jul numeric[] not null, missing text[] not null, recipe boolean not null, made_at timestamptz not null default now(), primary key (area, item));
comment on table public.menu_costs is 'now_, jul: dollars of 1 cups, lids, boxes and wraps, 2 coffee, espresso, tea and chocolate, 3 milk, cream and foam, 4 syrups, sugar and drink bases, 5 bread, 6 egg, meat, cheese and fillings, 7 donuts and Munchkins, 8 the rest. missing: products in the recipe with no price on any bill. Service only.';
alter table public.menu_units enable row level security; alter table public.menu_prices enable row level security; alter table public.menu_fixes enable row level security; alter table public.menu_names enable row level security; alter table public.menu_shares enable row level security; alter table public.menu_costs enable row level security;
revoke all on public.menu_units, public.menu_prices, public.menu_fixes, public.menu_names, public.menu_shares, public.menu_costs from public, anon, authenticated;
grant all on public.menu_units, public.menu_prices, public.menu_fixes, public.menu_names, public.menu_shares, public.menu_costs to service_role;

insert into public.menu_units (product, unit, per, how) values
  ('P10229', 'Oz Fl', 1730.5, 'book: brewed coffee from a 5-pound bag'), ('P10228', 'Oz Fl', 1424.7, 'book: brewed decaf from a 5-pound bag'), ('P14211', 'Oz Fl', 53.8, 'book: brewed coffee from one pack'),
  ('P10233', 'G', 907.2, 'book and name: 2 pounds'), ('P10234', 'G', 453.6, 'book and name: 1 pound'), ('P10809', 'Oz Fl', 128, 'book and name: a gallon'), ('P10808', 'Oz Fl', 128, 'book and name: a gallon'), ('P10788', 'Oz Fl', 128, 'name: a gallon'), ('P10807', 'Oz Fl', 64, 'book and name: half a gallon'),
  ('P10806', 'Oz Fl', 32, 'book and name'), ('P14093', 'Oz Fl', 59, 'catalog: 6 cartons of 59 ounces. The book still counts 51 to a carton, from the older brand'), ('P14720', 'Oz Fl', 64, 'name'), ('P15988', 'Oz Fl', 64, 'name'), ('P15531', 'Oz Fl', 64, 'name'), ('P14214', 'Oz Fl', 64, 'name'), ('P15302', 'Oz Fl', 64, 'catalog: 6 of 64 ounces'),
  ('P10338', 'G', 425, 'book'), ('P10338', 'Oz Wt', 15, 'book: 425 grams'), ('P14219', 'Oz Fl', 15, 'book and catalog'), ('P14469', 'Oz Fl', 15, 'book'), ('P15406', 'Oz Fl', 15, 'catalog'), ('P15445', 'Oz Fl', 15, 'book'), ('P14833', 'Oz Fl', 15, 'as the other foams'), ('P14252', 'Oz Fl', 15, 'as the other foams'), ('P15942', 'Oz Wt', 18, 'book and catalog'),
  ('P10575', 'Ea', 130, 'book and name: pieces in a bag'), ('P10615', 'G', 453.6, 'book: a pound'), ('P10274', 'Oz Fl', 64, 'book and catalog'), ('P10269', 'Oz Fl', 64, 'book'), ('P10273', 'Oz Fl', 64, 'book'), ('P10276', 'Oz Fl', 64, 'book'),
  ('P11344', 'Oz Fl', 64, 'catalog'), ('P11345', 'Oz Fl', 64, 'book and catalog'), ('P11346', 'Oz Fl', 64, 'catalog'), ('P11349', 'Oz Fl', 64, 'catalog'), ('P12208', 'Oz Fl', 64, 'book and catalog'), ('P12209', 'Oz Fl', 64, 'as the other swirls'), ('P12210', 'Oz Fl', 64, 'book and catalog'), ('P12211', 'Oz Fl', 64, 'book'), ('P15312', 'Oz Fl', 64, 'catalog'), ('P15526', 'Oz Fl', 64, 'as the other swirls'), ('P15450', 'Oz Fl', 64, 'as the other swirls'),
  ('P14379', 'Oz Fl', 64, 'book'), ('P14509', 'Oz Fl', 64, 'catalog'), ('P13522', 'Oz Fl', 64, 'book and catalog'), ('P15407', 'Oz Fl', 64, 'book and catalog'), ('P15308', 'Oz Fl', 64, 'catalog'), ('P15510', 'Oz Fl', 64, 'catalog'), ('P16021', 'Oz Fl', 64, 'catalog'), ('P15509', 'Oz Fl', 64, 'as the other energy syrups'), ('P15306', 'Oz Fl', 33.8, 'catalog: a liter'), ('P16015', 'Oz Fl', 33.8, 'catalog: a liter'),
  ('P10522', 'Oz Fl', 30, 'book'), ('P10524', 'Oz Fl', 30, 'book'), ('P10525', 'Oz Fl', 30, 'book'), ('P10526', 'Oz Fl', 30, 'book'), ('P10529', 'Oz Fl', 30, 'book'), ('P10530', 'Oz Fl', 30, 'book'), ('P14775', 'Oz Fl', 30, 'as the other shots'),
  ('P11334', 'Oz Fl', 64, 'book and name'), ('P11335', 'Oz Fl', 320, 'book and name: 2.5 gallons'), ('P11340', 'Tsp', 5670, 'book: 50 pounds at 4 grams a teaspoon'), ('P13183', 'Tsp', 96, 'book'), ('P13347', 'Oz Fl', 128, 'name: a gallon'), ('P14435', 'Oz Fl', 64, 'name'),
  ('P10246', 'Ea', 400, 'book and name'), ('P11336', 'Packet', 2000, 'name'), ('P11337', 'Packet', 2000, 'name'), ('P11338', 'Packet', 2000, 'book and name'), ('P11339', 'Packet', 2000, 'name'), ('P14203', 'Packet', 1000, 'name'), ('P10880', 'Packet', 1500, 'name'), ('P10884', 'Packet', 200, 'name'), ('P10879', 'Packet', 200, 'name'), ('P10885', 'Packet', 100, 'name'), ('P10245', 'Ea', 720, 'name'),
  ('P10283', 'Oz Wt', 48, 'name: 3 pounds'), ('P13476', 'G', 998, 'book and catalog: 2.2 pounds'), ('P14129', 'Oz Fl', 30, 'book and catalog'), ('P14073', 'Oz Fl', 8, 'book and catalog'), ('P14180', 'Oz Fl', 16.9, 'catalog'), ('P15296', 'Oz Wt', 16, 'book'), ('P13176', 'G', 85, 'catalog: 3 ounces'), ('P13186', 'G', 85, 'as the black pepper rub'), ('P14867', 'Oz Fl', 24, 'not printed: taken as 24 ounces'),
  ('P10275', 'Oz Fl', 32, 'not printed: taken as 32 ounces'), ('P11170', 'Oz Fl', 46, 'catalog'), ('P14116', 'Oz Fl', 46, 'as mango pineapple'), ('P15528', 'Oz Fl', 46, 'catalog'), ('P15449', 'Oz Fl', 46, 'book'), ('P15405', 'Oz Fl', 46, 'book'), ('P14633', 'Oz Fl', 20, 'catalog'), ('P14638', 'Oz Fl', 20, 'catalog'), ('P11386', 'Retail Box', 0.0667, 'catalog: 15 bags a box'), ('P11389', 'Retail Box', 0.0667, 'catalog'), ('P13158', 'Retail Box', 0.0667, 'catalog'), ('P13159', 'Retail Box', 0.0667, 'catalog'), ('P13160', 'Retail Box', 0.0667, 'catalog')
on conflict (product, unit) do nothing;

insert into public.menu_fixes (item, product, qty, unit, why)
  select i, p, q, 'Ea', 'The recipe names the 16 ounce cup for a medium. Mediums go in the 24 ounce cup.' from unnest(array['Iced Medium Original Toasted White Chocolate Signature Latte', 'Iced Medium Original Peppermint Mocha Signature Latte', 'Iced Medium Decaf Toasted White Chocolate Signature Latte', 'Iced Medium Decaf Peppermint Mocha Signature Latte']) i, (values ('P10310', -1), ('P10311', 1)) v(p, q)
on conflict (item, product) do nothing;
insert into public.menu_fixes (item, product, qty, unit, why) values
  ('Fried Egg Wrap', 'P10428', -0.5, 'Ea', 'The half egg is in the recipe and again on its own line, so it was charged twice.'),
  ('Turkey Sausage Egg & Cheese Wrap', 'P10782', -0.5, 'Patty', 'The half patty is in the recipe and again on its own line, so it was charged twice.')
on conflict (item, product) do nothing;

-- One month of bills, by area. The donut kitchen's pieces are also added up by kind: P13000 a donut, P13002 a fancy, P13003 a Munchkin, which is how recipes name them
create or replace function public.menu_prices_refresh(p_month date) returns integer language plpgsql security definer set search_path to 'public' set jit to 'off' as $$
declare n integer; a date := date_trunc('month', p_month)::date; z date := (date_trunc('month', p_month) + interval '1 month')::date;
begin
  with l as materialized (select case when g.state = 'IL' then 'IL' else 'IN' end area, o.product_number p, o.vendor_item vi, o.vendor_code vc, sum(o.qty_billed * o.pack_units) u, sum(o.amount) t
      from ct_order_lines o join ct_locations g on g.code = o.location_code where o.invoice_date >= a and o.invoice_date < z and o.qty_billed > 0 and o.amount > 0 and o.pack_units > 0 group by 1, 2, 3, 4),
  x as (select area, p, u, t from l where p is not null union all
        select l.area, case k.kind when 'donut' then 'P13000' when 'fancy' then 'P13002' else 'P13003' end, l.u, l.t from l join donut_kinds k on k.vendor_item = l.vi where l.vc = 'SUP' and k.kind <> 'other' union all
        select area, 'P13004', u, t from l where p in ('P10057', 'P10058', 'P10060'))
  insert into menu_prices as m (month, area, product, units, amount, price, made_at) select a, area, p, sum(u), sum(t), sum(t) / sum(u), now() from x group by 2, 3
  on conflict (month, area, product) do update set units = excluded.units, amount = excluded.amount, price = excluded.price, made_at = excluded.made_at;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.menu_prices_refresh(date) from public, anon, authenticated; grant execute on function public.menu_prices_refresh(date) to service_role;
