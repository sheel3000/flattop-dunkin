-- SELLING MORE, part 1b: the donuts, Munchkins and bagels Oracle has for 46 stores, Feb 15 to Mar 28 and Jul 5 to Aug 15, 2026. They give those three a line by month that goes back to February. Only days nothing is on file for.
insert into public.sellmore_days (code, day, src, g)
  select c, day, 'oracle', jsonb_object_agg(g, jsonb_build_array(round(q), null)) from (
    select o.location_code c, o.day, public.sellmore_group(n.cat, n.fam) g, sum(o.qty * n.pieces) q from public.orc_items_day o join public.ct_locations l on l.code = o.location_code and l.active join public.menu_names n on n.item = o.item and n.kind = 'item' group by 1, 2, 3) z
  where g in ('Donuts', 'Munchkins', 'Bagels') group by 1, 2 on conflict (code, day) do nothing;
