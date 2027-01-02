-- SELLING MORE, part 1: one short row a store and day, so weeks and months can be added up without reading the item lines again. Additive: new tables and functions only. See docs/products/sellingmore.md.
--   r   window and counter only, the same checks as Sales > Add-ons (addon_lane): [checks, pieces, with a drink, drink and food or a donut, drink and food, drink and a donut, drinks by cup, large or larger]. Null until the add-ons of that day are read
--   g   pieces and dollars by group, every way of ordering: {"Donuts": [512, 801.20]}. Groups are the menu's own (menu_names), a dozen donuts is 12
--   f   pieces of each food, bakery and bottle item, for "it stopped selling". Drinks come and go with the season, so they are only kept by group
--   src 'ct' is Crunchtime. 'oracle' is Oracle's report for 46 stores, Feb 15 to Mar 28 and Jul 5 to Aug 15, 2026: donuts, Munchkins and bagels only. Its pieces were checked equal to Crunchtime's (docs/oracle_my_reports.md)
create table if not exists public.sellmore_days (code text not null, day date not null, src text not null default 'ct' check (src in ('ct', 'oracle')), r integer[], g jsonb not null, f jsonb, made_at timestamptz not null default now(), primary key (code, day));
create index if not exists sellmore_days_day on public.sellmore_days (day);
-- What the pages read: one answer a store, and '*' for every store together
create table if not exists public.sellmore_kept (code text primary key, answer jsonb not null, took_ms integer, made_at timestamptz not null default now());
-- The same in plain fields, one row a store and topic, for whoever builds on it (the store plans). Read it through sellmore_fields(): a topic a store no longer has keeps its old row
create table if not exists public.sellmore_topics (code text not null, topic text not null, name text not null, kind text not null check (kind in ('add-on', 'group')), unit text not null, rate numeric, like_rate numeric, gap numeric, usd_half integer, hour_from smallint, hour_to smallint, hour_rate numeric, hour_like numeric,
  trend text not null check (trend in ('better', 'worse', 'flat', 'too short')), cause text, say text, alert text, steps jsonb not null default '[]', ord smallint not null, made_at timestamptz not null, primary key (code, topic));
-- Every alert once, with the first and last morning it was true: so the false alarms can be counted later
create table if not exists public.sellmore_alerts (code text not null, kind text not null check (kind in ('slide', 'stopped', 'new')), topic text not null, since date not null, says text not null, first_seen timestamptz not null default now(), last_seen timestamptz not null default now(), primary key (code, kind, topic, since));
alter table public.sellmore_days enable row level security; alter table public.sellmore_kept enable row level security; alter table public.sellmore_topics enable row level security; alter table public.sellmore_alerts enable row level security;
revoke all on public.sellmore_days, public.sellmore_kept, public.sellmore_topics, public.sellmore_alerts from public, anon, authenticated;

-- The group a menu item is counted in. Null: not counted here (gifts, beans, the ice cream side)
create or replace function public.sellmore_group(p_cat text, p_fam text) returns text language sql immutable set search_path to '' as $$
  select case when p_cat = 'Snacks' then case when p_fam ilike '%hash brown%' then 'Hash browns' when p_fam = 'Snacking Bacon' then 'Snacking bacon' else 'Toasts and stuffers' end
    when p_cat = 'Bagels' or p_fam in ('Everything Bagel Minis', 'Plain Bagel Minis') then 'Bagels' when p_cat = 'Bakery' then 'Muffins and croissants'
    when p_cat = 'Donuts' then case when p_fam = 'Donuts' then 'Donuts' else 'Coffee rolls and fritters' end
    when p_cat = 'Iced coffee' then 'Iced coffee and cold brew' when p_cat = 'Espresso drinks' then 'Lattes and espresso' when p_cat = 'Bottles' then 'Bottled drinks'
    when p_cat in ('Sandwiches', 'Wake-Up Wraps', 'Munchkins', 'Hot coffee', 'Refreshers and energy', 'Matcha and chai', 'Frozen drinks', 'Hot chocolate', 'Tea') then p_cat end $$;
create or replace function public.sellmore_is_drink(p_group text) returns boolean language sql immutable set search_path to '' as $$
  select p_group in ('Hot coffee', 'Iced coffee and cold brew', 'Lattes and espresso', 'Refreshers and energy', 'Matcha and chai', 'Frozen drinks', 'Hot chocolate', 'Tea', 'Bottled drinks') $$;
revoke all on function public.sellmore_group(text, text), public.sellmore_is_drink(text) from public, anon, authenticated;

-- Fills the days that are new, were read again, or have add-ons since. p_days: how many at most, newest first
create or replace function public.sellmore_fill(p_days integer default 10) returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $$
declare t timestamptz := clock_timestamp(); v_now timestamptz := now(); d date; n integer := 0; v_left integer := 0; m integer := 0;
begin
  for d, v_left in
    with b as (select day, sum(cardinality(codes))::int n, max(made_at) at from item_days_on where cardinality(codes) > 0 group by 1),
      -- a late load of past days can be on file before item_days_on counts it: the last 100 days are counted from the lines themselves
      c as (select x.day::date as day, (select count(*) from ct_locations l where l.active and l.code <> '000000' and exists (select 1 from ct_items_day i where i.location_code = l.code and i.day = x.day::date))::int n from generate_series(current_date - 100, current_date, interval '1 day') x(day)),
      o as (select coalesce(b.day, c.day) as day, greatest(b.n, c.n) n, b.at from b full join c on c.day = b.day where greatest(b.n, c.n) > 0), k as (select day, count(*)::int n, max(made_at) at from sellmore_days where src = 'ct' group by 1)
    select o.day, (count(*) over ())::int from o left join k using (day) where k.day is null or k.n < o.n or o.at > k.at order by o.day desc limit greatest(p_days, 1)
  loop
    insert into sellmore_days as s (code, day, src, r, g, f, made_at)
      with i as materialized (select i.location_code c, sellmore_group(n.cat, n.fam) g, n.fam, sum(i.qty * n.pieces) q, sum(i.amount) a from ct_items_day i join ct_locations l on l.code = i.location_code and l.active and l.code <> '000000' join menu_names n on n.item = i.item and n.kind = 'item' where i.day = d group by 1, 2, 3),
      g as (select c, jsonb_object_agg(g, jsonb_build_array(round(q), round(a, 2))) j from (select c, g, sum(q) q, sum(a) a from i where g is not null group by 1, 2) z group by 1),
      f as (select c, jsonb_object_agg(fam, round(q)) j from i where g is not null and q > 0 and (not sellmore_is_drink(g) or g = 'Bottled drinks') group by 1)
      select g.c, d, 'ct', null, g.j, f.j, v_now from g left join f using (c)
      on conflict (code, day) do update set src = 'ct', r = null, g = excluded.g, f = excluded.f, made_at = excluded.made_at;
    n := n + 1;
  end loop;
  -- the add-ons come from the same read, or a later one
  with w as (select s.code, s.day from sellmore_days s where s.r is null and s.src = 'ct' and exists (select 1 from ct_addons_hour a where a.location_code = s.code and a.day = s.day)),
  x as (select a.location_code c, a.day, array[sum(checks), sum(items), sum(drink), sum(drink_any), sum(drink_food), sum(drink_donut), sum(cup_s + cup_m + cup_l + cup_xl), sum(cup_l + cup_xl)]::int[] r from w join ct_addons_hour a on a.location_code = w.code and a.day = w.day where addon_lane(a.way) in ('dt', 'in') group by 1, 2)
  update sellmore_days s set r = x.r from x where s.code = x.c and s.day = x.day;
  get diagnostics m = row_count;
  return jsonb_build_object('days', n, 'left', greatest(coalesce(v_left, 0) - n, 0), 'addons', m, 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;
revoke all on function public.sellmore_fill(integer) from public, anon, authenticated; grant execute on function public.sellmore_fill(integer) to service_role;
