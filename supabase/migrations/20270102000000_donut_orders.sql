-- Donuts > Orders: what every store ordered from the donut kitchen, one store's week as an order sheet, the same weekday over the last weeks, and the groundwork
-- for suggesting an order later. Nothing here suggests, places or changes an order: it only reads what is on file. Additive only. Applied Jan 1, 2027.
--
-- How a line of sup_order_lines reads (checked on all 600,966 lines, March 2025 to January 1, 2027):
--   starting  the standing order for that day, before anyone touched it
--   cust_adj  the change made for that day on the customer's side (the store or the office: the export doesn't say who)
--   sup_adj   the kitchen's change. In all but 10 of 44,850 cases it rounds the order UP to a full pack (12 donuts, 6 fancies, 120 Munchkins); it never takes off
--   ordered   = starting + cust_adj + sup_adj, on every line. invoiced = what was billed, which is called "delivered" on the page; it differs on about 1 line in 600
--   A product on the standing order that isn't coming that day mostly has no line at all, so what was taken to zero can't be counted in full.
--
--   donut_register_days            one row a store and day: pieces rung up, and the donut flavors picked. Filled from ct_items_day by donut_register_refresh()
--   donut_usual_lines / _groups    the groundwork: one row a store, weekday and product (or Donuts / Munchkins). Filled by donut_usual_refresh()
--   keep_donut_orders()            refreshes all of it and keeps who changes their order (kept_answers, k = 'donut_order_habits') and packs ('donut_packs')
--   dunkin_donut_orders(from, to, store)   members: every store over 1 to 7 days
--   dunkin_donut_sheet(store, week)        members: one store's week, Monday to Sunday
--   dunkin_donut_history(store, what)      members: 26 weeks of one product, or of Donuts or Munchkins
--   dunkin_donut_usual(store, weekday)     members: the groundwork for one store
create index if not exists sup_order_lines_store_day on public.sup_order_lines (location_code, day);

create table if not exists public.donut_register_days (
  location_code text not null, day date not null,
  donuts numeric not null, munchkins numeric not null,   -- pieces under every button (register_pieces); donuts holds coffee rolls and fritters too, as on Delivered and rung up
  picked numeric not null,                                -- donuts with a named flavor beside them; the rest have none ("Assorted", or nothing)
  picks jsonb not null,                                   -- { kitchen's product name: times picked }
  made_at timestamptz not null default now(), primary key (location_code, day));
create table if not exists public.donut_usual_lines (
  location_code text not null, dow int not null check (dow between 1 and 7), product_code text not null, product text not null, category text, grp text,
  standing numeric, standing_day date, template numeric, by_forecast boolean not null default false,
  usual_delivered numeric, low_delivered numeric, high_delivered numeric, taken_days int not null, days_on_file int not null,
  pack numeric, pack_fit numeric, price numeric, changed_days int not null, last_change_day date, last_change numeric, usual_picked numeric, made_at timestamptz not null,
  primary key (location_code, dow, product_code));
create table if not exists public.donut_usual_groups (
  location_code text not null, dow int not null check (dow between 1 and 7), grp text not null,
  standing numeric, usual_delivered numeric, kinds int, smallest numeric, days_on_file int not null,
  usual_rung numeric, usual_left numeric, days_both int not null, days_over int not null, made_at timestamptz not null,
  primary key (location_code, dow, grp));
comment on table public.donut_usual_lines is 'Groundwork for donut ordering: store, weekday (1 Monday to 7 Sunday) and product over the last 8 weeks, holidays left out. usual = the middle day of the days it was taken. Rows with an older made_at than the newest are products no longer taken.';
comment on table public.donut_usual_groups is 'Groundwork for donut ordering: store, weekday and group (Donuts with fancies, or Munchkins). smallest = one smallest pack of every kind usually taken. usual_rung, usual_left and days_both use only days with the register on file too.';
alter table public.donut_register_days enable row level security;
alter table public.donut_usual_lines enable row level security;
alter table public.donut_usual_groups enable row level security;
revoke all on table public.donut_register_days, public.donut_usual_lines, public.donut_usual_groups from public, anon, authenticated;

-- Which of the kitchen's products a flavor button is. Null for anything that names no one product: "Assorted", "Chocolate" (could be three), and every Munchkin
-- flavor (one pick there is a box, not a piece).
create or replace function public.donut_flavor(p_item text) returns text language sql immutable set search_path to '' as $fn$
  select case regexp_replace(btrim(lower(p_item), '" '), '^x?[df]-(variety,|specialty,)?\s*', '')
    when 'glazed' then 'Glazed' when 'glazed 2' then 'Glazed' when 'strawberry frosted sprinkles' then 'Straw Frosted Sprinkles' when 'chocolate frosted sprinkles' then 'Choc Frosted Sprinkles'
    when 'vanilla frosted sprinkles' then 'Van Frosted Sprinkles' when 'chocolate long john' then 'Chocolate Long John' when 'vanilla long john' then 'Vanilla Long John' when 'boston kreme' then 'Boston Kreme'
    when 'cookies n creme' then 'Cookies N'' Crème' when 'coffee roll' then 'Coffee Roll' when 'apple fritter' then 'Fritter' when 'chocolate glazed' then 'Chocolate Glazed' when 'double chocolate' then 'Double Chocolate'
    when 'blueberry glazed ring' then 'Blueberry Glazed' when 'blueberry glazed' then 'Blueberry Glazed' when 'jelly filled' then 'Jelly' when 'jelly' then 'Jelly' when 'old fashion' then 'Old Fashioned' when 'old fashioned' then 'Old Fashioned'
    when 'french glazed cruller' then 'French Cruller' when 'kreme delight' then 'Kreme Delight' when 'chocolate frosted' then 'Chocolate Frosted' when 'strawberry frosted' then 'Strawberry Frosted' when 'banana bread' then 'Banana Bread Cake Ring Glazed' end
  where p_item ~* '^"?x?[DF]-' and p_item !~* 'munchkin'
$fn$;
revoke all on function public.donut_flavor(text) from public, anon, authenticated;
-- Donuts with fancies, or Munchkins: the two groups the register can be held against. Bakery has none
create or replace function public.donut_group(p_category text) returns text language sql immutable set search_path to '' as $fn$
  select case when p_category in ('Donuts', 'Donuts: Custom', 'Fancies') then 'Donuts' when p_category = 'Munchkins' then 'Munchkins' end $fn$;
revoke all on function public.donut_group(text) from public, anon, authenticated;
-- The latest day whose orders are in for nearly every store. A day read early in the evening has only part of them
create or replace function public.donut_orders_last() returns date language sql stable set search_path to 'public' as $fn$
  with d as (select day, count(distinct location_code) n from sup_order_lines where day > (select max(day) - 21 from sup_order_lines) group by 1)
  select max(day) from d where n >= 0.9 * (select max(n) from d) $fn$;
revoke all on function public.donut_orders_last() from public, anon, authenticated;

-- p_from: work out every day from here on. Without it: the last 35 days of items, and any older day not worked out yet
create or replace function public.donut_register_refresh(p_from date default null) returns integer language plpgsql security definer set search_path to 'public' set jit to off as $$
declare n integer;
begin
  with want as materialized (
    select d.day from (select distinct day from ct_items_day) d
    where d.day >= coalesce(p_from, (select max(day) - 35 from ct_items_day)) or (p_from is null and not exists (select 1 from donut_register_days r where r.day = d.day))),
  raw as materialized (select i.location_code c, i.day, i.item, sign(i.amount) sg, i.qty from ct_items_day i join want on want.day = i.day where i.location_code in (select code from sup_stores)),
  nm as materialized (select q.item, q.sg, p.grp, p.pieces, donut_flavor(q.item) fl, q.item ~* '^"?x?[DF]-' and q.item !~* 'munchkin|assorted|specialty donut \$' pick
    from (select distinct item, sg from raw where item ~* 'donut|munchkin' or item ~* '^"?x?[DF][- ]') q left join lateral register_pieces(q.item, q.sg) p on true),
  j as materialized (select raw.c, raw.day, raw.qty, nm.grp, nm.pieces, nm.fl, nm.pick from raw join nm on nm.item = raw.item and nm.sg = raw.sg),
  fl as (select c, day, jsonb_object_agg(fl, q) picks from (select c, day, fl, sum(qty) q from j where fl is not null group by 1, 2, 3) x where q > 0 group by 1, 2)
  insert into donut_register_days (location_code, day, donuts, munchkins, picked, picks, made_at)
  select s.c, s.day, coalesce(t.d, 0), coalesce(t.m, 0), coalesce(t.p, 0), coalesce(fl.picks, '{}'), now()
  from (select distinct c, day from raw) s
  left join (select c, day, sum(qty * pieces) filter (where grp = 'Donuts') d, sum(qty * pieces) filter (where grp = 'Munchkins') m, sum(qty) filter (where pick) p from j group by 1, 2) t on t.c = s.c and t.day = s.day
  left join fl on fl.c = s.c and fl.day = s.day
  on conflict (location_code, day) do update set donuts = excluded.donuts, munchkins = excluded.munchkins, picked = excluded.picked, picks = excluded.picks, made_at = excluded.made_at;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.donut_register_refresh(date) from public, anon, authenticated;
grant execute on function public.donut_register_refresh(date) to service_role;

-- The smallest pack of each product: the smallest quantity on at least 1 line in 100 over the last 90 days. fit = the share of lines that are whole packs of it
create or replace function public.donut_packs_make() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  with l as materialized (select product_code c, invoiced q from sup_order_lines where invoiced > 0 and day > (select max(day) - 90 from sup_order_lines)),
  n as (select c, q, count(*) k, sum(count(*)) over (partition by c) t from l group by 1, 2), p as (select c, min(q) pack from n where k >= 0.01 * t group by 1)
  select coalesce(jsonb_object_agg(p.c, jsonb_build_object('pack', p.pack, 'fit', (select round(avg((mod(l.q, p.pack) = 0)::int), 3) from l where l.c = p.c))), '{}') from p $fn$;
revoke all on function public.donut_packs_make() from public, anon, authenticated;
grant execute on function public.donut_packs_make() to service_role;

-- Who changes their order and who never does, over the last 28 and 90 days ending on the latest whole day
create or replace function public.donut_habits_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $$
declare z date := donut_orders_last(); r jsonb;
begin
  with sd as materialized (
    select location_code c, day, sum(starting) st, count(*) filter (where cust_adj <> 0) n, coalesce(sum(cust_adj) filter (where cust_adj > 0), 0) up, coalesce(-sum(cust_adj) filter (where cust_adj < 0), 0) dn,
      count(*) filter (where sup_adj <> 0) kn, coalesce(sum(sup_adj), 0) kp, coalesce(sum(sup_adj * unit_price), 0) kd
    from sup_order_lines where day > z - 97 and day <= z group by 1, 2),
  s as (
    select a.c, count(*) filter (where a.day > z - 28) d28, count(*) filter (where a.day > z - 28 and a.n > 0) c28, count(*) filter (where a.day > z - 90) d90, count(*) filter (where a.day > z - 90 and a.n > 0) c90,
      sum(a.up) filter (where a.day > z - 90) up, sum(a.dn) filter (where a.day > z - 90) dn, sum(a.n) filter (where a.day > z - 90) lines, max(a.day) filter (where a.n > 0) last,
      count(*) filter (where a.day > z - 90 and a.kn > 0) k90, sum(a.kp) filter (where a.day > z - 90) kp, sum(a.kd) filter (where a.day > z - 90) kd,
      count(*) filter (where a.day > z - 90 and b.st is not null) m, count(*) filter (where a.day > z - 90 and b.st <> a.st) moved
    from sd a left join sd b on b.c = a.c and b.day = a.day - 7 group by 1)
  select jsonb_build_object('to', z, 'from28', z - 27, 'from90', z - 89, 'stores', coalesce(jsonb_agg(jsonb_build_object('code', c, 'd28', d28, 'c28', c28, 'd90', d90, 'c90', c90, 'up', round(up), 'down', round(dn), 'lines', lines, 'last', last,
    'k90', k90, 'round_up', round(kp), 'round_cost', round(kd, 2), 'same_weeks', m, 'moved', moved, 'forecast', (select count(*) from sup_order_templates t where t.location_code = c and t.calculator <> '')) order by c90 desc, c), '[]')) into r from s where d90 > 0;
  return r;
end $$;
revoke all on function public.donut_habits_make() from public, anon, authenticated;
grant execute on function public.donut_habits_make() to service_role;

-- The groundwork: the last 8 weeks, by store, weekday and product
create or replace function public.donut_usual_refresh() returns jsonb language plpgsql security definer set search_path to 'public' set jit to off as $$
declare z date := donut_orders_last(); pk jsonb := coalesce((select answer from kept_answers where k = 'donut_packs'), donut_packs_make()); v_at timestamptz := now(); a int; b int;
begin
  with l as materialized (
    select location_code c, day, extract(isodow from day)::int dow, product_code pc, max(product) product, max(category) category, sum(starting) st, sum(cust_adj) ca, sum(invoiced) q, max(unit_price) price
    from sup_order_lines where day > z - 56 and day <= z and sched_holiday(day) is null group by 1, 2, 3, 4),
  n as (select c, dow, count(distinct day) n from l group by 1, 2),
  p as (select l.c, l.dow, l.pc, max(l.product) product, max(l.category) category, (array_agg(l.st order by l.day desc))[1] st, max(l.day) std, percentile_disc(0.5) within group (order by l.q) filter (where l.q > 0) u,
      min(l.q) filter (where l.q > 0) lo, max(l.q) hi, count(*) filter (where l.q > 0) taken, (array_agg(l.price order by l.day desc))[1] price, count(*) filter (where l.ca <> 0) chg,
      max(l.day) filter (where l.ca <> 0) cd, (array_agg(l.ca order by l.day desc) filter (where l.ca <> 0))[1] ca,
      percentile_disc(0.5) within group (order by coalesce((r.picks->>l.product)::numeric, 0)) filter (where r.day is not null and l.q > 0) pick
    from l left join donut_register_days r on r.location_code = l.c and r.day = l.day group by 1, 2, 3)
  insert into donut_usual_lines (location_code, dow, product_code, product, category, grp, standing, standing_day, template, by_forecast, usual_delivered, low_delivered, high_delivered, taken_days, days_on_file, pack, pack_fit, price, changed_days, last_change_day, last_change, usual_picked, made_at)
  select p.c, p.dow, p.pc, p.product, p.category, donut_group(p.category), p.st, p.std, case when t.start_day <= z and (t.end_day is null or t.end_day >= z) then (array[t.mon, t.tue, t.wed, t.thu, t.fri, t.sat, t.sun])[p.dow] end, coalesce(t.calculator, '') <> '',
    p.u, p.lo, p.hi, p.taken, n.n, (pk->p.pc->>'pack')::numeric, (pk->p.pc->>'fit')::numeric, p.price, p.chg, p.cd, p.ca, p.pick, v_at
  from p join n on n.c = p.c and n.dow = p.dow left join sup_order_templates t on t.location_code = p.c and t.product_code = p.pc
  on conflict (location_code, dow, product_code) do update set product = excluded.product, category = excluded.category, grp = excluded.grp, standing = excluded.standing, standing_day = excluded.standing_day, template = excluded.template, by_forecast = excluded.by_forecast,
    usual_delivered = excluded.usual_delivered, low_delivered = excluded.low_delivered, high_delivered = excluded.high_delivered, taken_days = excluded.taken_days, days_on_file = excluded.days_on_file, pack = excluded.pack, pack_fit = excluded.pack_fit, price = excluded.price,
    changed_days = excluded.changed_days, last_change_day = excluded.last_change_day, last_change = excluded.last_change, usual_picked = excluded.usual_picked, made_at = excluded.made_at;
  get diagnostics a = row_count;
  with l as materialized (
    select o.location_code c, o.day, extract(isodow from o.day)::int dow, donut_group(o.category) g, sum(o.starting) st, sum(o.invoiced) q, count(*) filter (where o.invoiced > 0) kinds, sum((pk->o.product_code->>'pack')::numeric) filter (where o.invoiced > 0) small
    from sup_order_lines o where o.day > z - 56 and o.day <= z and donut_group(o.category) is not null and sched_holiday(o.day) is null group by 1, 2, 3, 4),
  j as (select l.*, case when r.day is null then null when l.g = 'Donuts' then r.donuts else r.munchkins end rung from l left join donut_register_days r on r.location_code = l.c and r.day = l.day)
  insert into donut_usual_groups (location_code, dow, grp, standing, usual_delivered, kinds, smallest, days_on_file, usual_rung, usual_left, days_both, days_over, made_at)
  select c, dow, g, (array_agg(st order by day desc))[1], percentile_disc(0.5) within group (order by q), percentile_disc(0.5) within group (order by kinds), percentile_disc(0.5) within group (order by small), count(*),
    percentile_disc(0.5) within group (order by rung) filter (where rung is not null), percentile_disc(0.5) within group (order by q - rung) filter (where rung is not null), count(rung), count(*) filter (where rung > q), v_at from j group by 1, 2, 3
  on conflict (location_code, dow, grp) do update set standing = excluded.standing, usual_delivered = excluded.usual_delivered, kinds = excluded.kinds, smallest = excluded.smallest, days_on_file = excluded.days_on_file, usual_rung = excluded.usual_rung,
    usual_left = excluded.usual_left, days_both = excluded.days_both, days_over = excluded.days_over, made_at = excluded.made_at;
  get diagnostics b = row_count;
  return jsonb_build_object('lines', a, 'groups', b, 'from', z - 55, 'to', z);
end $$;
revoke all on function public.donut_usual_refresh() from public, anon, authenticated;
grant execute on function public.donut_usual_refresh() to service_role;

create or replace function public.keep_donut_orders() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz; a jsonb; r jsonb := '{}';
begin
  t := clock_timestamp(); r := r || jsonb_build_object('register_days', donut_register_refresh(), 'register_ms', round(extract(epoch from clock_timestamp() - t) * 1000));
  t := clock_timestamp(); a := donut_packs_make();
  insert into kept_answers (k, answer, took_ms, made_at) values ('donut_packs', a, extract(epoch from clock_timestamp() - t) * 1000, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  t := clock_timestamp(); a := donut_habits_make();
  insert into kept_answers (k, answer, took_ms, made_at) values ('donut_order_habits', a, extract(epoch from clock_timestamp() - t) * 1000, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  r := r || jsonb_build_object('habits_ms', round(extract(epoch from clock_timestamp() - t) * 1000));
  t := clock_timestamp(); r := r || jsonb_build_object('usual', donut_usual_refresh());
  return r || jsonb_build_object('usual_ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;
revoke all on function public.keep_donut_orders() from public, anon, authenticated;
grant execute on function public.keep_donut_orders() to service_role;

-- Every store over 1 to 7 days, or one store. habits: who changes their order (kept)
create or replace function public.dunkin_donut_orders(p_from date default null, p_to date default null, p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb; z date; a date; b date; h jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer into h from kept_answers where k = 'donut_order_habits';
  z := coalesce((h->>'to')::date, donut_orders_last()); b := coalesce(p_to, p_from, z); a := greatest(coalesce(p_from, b), b - 6);
  with l as materialized (select * from sup_order_lines where day between a and b and (p_store is null or location_code = p_store)),
  sd as materialized (select location_code c, day, sum(starting) st, coalesce(sum(cust_adj) filter (where cust_adj > 0), 0) up, coalesce(-sum(cust_adj) filter (where cust_adj < 0), 0) dn, sum(sup_adj) k, sum(ordered) o, sum(invoiced) q, sum(invoiced * unit_price) m,
      count(*) filter (where cust_adj <> 0) n, bool_or(status <> 'Invoiced') pend from l group by 1, 2)
  select jsonb_build_object('allowed', true, 'from', a, 'to', b, 'first_day', (select min(day) from sup_order_lines), 'last_day', (select max(day) from sup_order_lines), 'whole_to', z, 'read_at', (select max(loaded_at) from l),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'stores', n, 'delivered', q, 'dollars', m, 'holiday', sched_holiday(day), 'not_invoiced', pend) order by day), '[]') from (select day, count(*) n, round(sum(q)) q, round(sum(m), 2) m, count(*) filter (where pend) pend from sd group by 1) x),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', q.c, 'name', coalesce(l.name, s.name), 'state', l.state, 'days', q.d, 'standing', q.st, 'up', q.up, 'down', q.dn, 'kitchen', q.k, 'ordered', q.o, 'delivered', q.q, 'dollars', q.m, 'changed_days', q.cd, 'changed_lines', q.n) order by q.m desc), '[]')
      from (select c, count(*) d, round(sum(st)) st, round(sum(up)) up, round(sum(dn)) dn, round(sum(k)) k, round(sum(o)) o, round(sum(q)) q, round(sum(m), 2) m, count(*) filter (where n > 0) cd, sum(n) n from sd group by 1) q left join ct_locations l on l.code = q.c left join sup_stores s on s.code = q.c),
    'habits', case when p_store is null then h else jsonb_set(coalesce(h, '{}'), '{stores}', coalesce((select jsonb_agg(x) from jsonb_array_elements(h->'stores') x where x->>'code' = p_store), '[]')) end) into r;
  return r;
end $$;
revoke all on function public.dunkin_donut_orders(date, date, text) from public, anon;
grant execute on function public.dunkin_donut_orders(date, date, text) to authenticated;

-- One store's week, Monday to Sunday. cells: { day: [standing, store change, kitchen change, ordered, delivered, price each] }; a day with no line for a product has no cell
create or replace function public.dunkin_donut_sheet(p_store text, p_week date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb; w date; z date; pk jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(day) into z from sup_order_lines where location_code = p_store;
  w := date_trunc('week', coalesce(p_week, (select least(z, (answer->>'to')::date) from kept_answers where k = 'donut_order_habits'), z))::date; select answer into pk from kept_answers where k = 'donut_packs';
  with l as materialized (select product_code pc, day, max(product) product, max(category) category, sum(starting) st, sum(cust_adj) ca, sum(sup_adj) sa, sum(ordered) o, sum(invoiced) q, round(sum(invoiced * unit_price) / nullif(sum(invoiced), 0), 4) p0, max(unit_price) p1, max(status) status, max(loaded_at) at
      from sup_order_lines where location_code = p_store and day between w and w + 6 group by 1, 2)
  select jsonb_build_object('allowed', true, 'code', p_store, 'name', (select coalesce(l.name, s.name) from sup_stores s left join ct_locations l on l.code = s.code where s.code = p_store), 'week', w,
    'first_day', (select min(day) from sup_order_lines where location_code = p_store), 'last_day', z, 'read_at', (select max(at) from l),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'on_file', exists (select 1 from l where l.day = d::date), 'invoiced', (select bool_and(status = 'Invoiced') from l where l.day = d::date), 'holiday', sched_holiday(d::date),
        'rung', (select jsonb_build_object('donuts', round(g.donuts), 'munchkins', round(g.munchkins), 'picked', round(g.picked), 'picks', g.picks) from donut_register_days g where g.location_code = p_store and g.day = d::date)) order by d) from generate_series(w, w + 6, interval '1 day') d),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('product', product, 'code', pc, 'category', category, 'pack', (pk->pc->>'pack')::numeric, 'fit', (pk->pc->>'fit')::numeric, 'cells', cells) order by category, product), '[]')
      from (select pc, max(product) product, max(category) category, jsonb_object_agg(day, jsonb_build_array(st, ca, sa, o, q, coalesce(p0, p1))) cells from l group by pc) x)) into r;
  return r;
end $$;
revoke all on function public.dunkin_donut_sheet(text, date) from public, anon;
grant execute on function public.dunkin_donut_sheet(text, date) to authenticated;

-- 26 weeks of one store: p_what is Donuts (with fancies), Munchkins, or a product's name.
-- rows: [day, standing, store change, delivered, rung up (null where the register isn't on file, or for a product), times this flavor was picked (null for a group), donuts with a flavor picked, donuts rung up]
create or replace function public.dunkin_donut_history(p_store text, p_what text default 'Donuts') returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb; z date; g boolean := p_what in ('Donuts', 'Munchkins');
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select least(max(day), (select (answer->>'to')::date from kept_answers where k = 'donut_order_habits')) into z from sup_order_lines where location_code = p_store;
  with l as materialized (select * from sup_order_lines where location_code = p_store and day > z - 182 and day <= z),
  d as (select day, coalesce(sum(starting) filter (where hit), 0) st, coalesce(sum(cust_adj) filter (where hit), 0) ca, coalesce(sum(invoiced) filter (where hit), 0) q
    from (select l.*, case when g then donut_group(category) = p_what else product = p_what end hit from l) x group by 1)
  select jsonb_build_object('allowed', true, 'store', p_store, 'what', p_what, 'from', z - 181, 'to', z, 'group', case when g then p_what else (select donut_group(max(category)) from l where product = p_what) end,
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(d.day, round(d.st), round(d.ca), round(d.q), case when not g then null when p_what = 'Donuts' then round(e.donuts) else round(e.munchkins) end,
        case when g or e.day is null then null else coalesce((e.picks->>p_what)::numeric, 0) end, round(e.picked), round(e.donuts)) order by d.day), '[]') from d left join donut_register_days e on e.location_code = p_store and e.day = d.day),
    'holidays', (select coalesce(jsonb_object_agg(day, sched_holiday(day)), '{}') from d where sched_holiday(day) is not null),
    'products', (select coalesce(jsonb_agg(product order by category, product), '[]') from (select product, max(category) category from l where day > z - 28 and invoiced > 0 group by 1) q)) into r;
  return r;
end $$;
revoke all on function public.dunkin_donut_history(text, text) from public, anon;
grant execute on function public.dunkin_donut_history(text, text) to authenticated;

-- The groundwork for one store, every weekday or one (1 Monday to 7 Sunday). What a later ordering feature starts from: it suggests nothing
create or replace function public.dunkin_donut_usual(p_store text, p_dow int default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb; v_at timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(made_at) into v_at from donut_usual_lines;
  select jsonb_build_object('allowed', true, 'store', p_store, 'made_at', v_at, 'weeks', 8,
    'groups', (select coalesce(jsonb_agg(to_jsonb(g) - 'location_code' - 'made_at' order by g.dow, g.grp), '[]') from donut_usual_groups g where g.location_code = p_store and g.made_at = v_at and (p_dow is null or g.dow = p_dow)),
    'lines', (select coalesce(jsonb_agg(to_jsonb(l) - 'location_code' - 'made_at' order by l.dow, l.category, l.product), '[]') from donut_usual_lines l where l.location_code = p_store and l.made_at = v_at and (p_dow is null or l.dow = p_dow))) into r;
  return r;
end $$;
revoke all on function public.dunkin_donut_usual(text, int) from public, anon;
grant execute on function public.dunkin_donut_usual(text, int) to authenticated;
