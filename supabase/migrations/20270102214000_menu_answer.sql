-- PROFIT BY MENU ITEM, part 6: what the page reads (Profit > By menu item), kept each morning, and a question for Bud. Additive.
-- A menu item is left out, and counted, when its recipe can't be trusted: no recipe, a product in it that no bill has a price for, or a latte with no milk in it.
create or replace function public.menu_answer(p_from date, p_to date, p_store text default null) returns jsonb language sql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '32MB' as $fn$
  with c as materialized (select *, case when kind = 'item' then case when not recipe then 'no recipe on file' when 'MILK' = any (missing) then 'no milk in its recipe' when cardinality(missing) > 0 then 'no price on file for ' || missing[1] end end bad from menu_calc(p_from, p_to, p_store)),
  on_ as materialized (select o.day, cardinality(o.codes) n, o.codes from item_days_on o where p_store is null and o.day between p_from and p_to and cardinality(o.codes) > 0
    union all select i.day, 1, array[p_store] from ct_items_day i where p_store is not null and i.location_code = p_store and i.day between p_from and p_to group by 1),
  g as (select fam, cat, size, max(rank) rank, max(pieces) pieces, sum(q) q, sum(gross) gross, sum(off) off, menu_sum(now_) n, menu_sum(jul) j from c where kind = 'item' and bad is null and q > 0 group by 1, 2, 3),
  ex as (select fam, size, sum(q) q, sum(gross - off) net, sum(off) off, case when bool_and(recipe) then (select sum(x) from unnest(menu_sum(now_)) x) end cost from c where kind = 'extra' and q > 0 group by 1, 2 having sum(q) >= 20),
  -- what an offer's items ring up at and cost, by the press
  pl as materialized (select h.pool, sum(c.gross * h.w) / sum(c.q * h.w) list, sum((select sum(x) from unnest(c.now_) x) * h.w) / sum(c.q * h.w) cost from c join menu_shares h on h.item = c.item and h.pool like 'o:%' where c.kind = 'item' and c.bad is null and c.q > 0 and c.gross > 0 group by 1),
  o as (select c.fam, c.pool, sum(c.q) q, -sum(c.gross) amt from c where c.kind = 'offer' and c.gross < 0 group by 1, 2),
  -- products that cost more or less than in July, on the last whole month of bills at every store. Kitchen kinds once: P13002 and P13004 only add up others
  up as (select q.product p, q.name, q.area, q.now_, q.jul * coalesce(x.r, 1) jul, b.units u, b.units * (q.now_ - q.jul * coalesce(x.r, 1)) usd from menu_price_now q
    join menu_prices b on b.area = q.area and b.product = q.product and b.month = (select (date_trunc('month', max(invoice_date) + 2) - interval '1 month')::date from ct_order_lines where vendor_code = 'NDCP' and invoice_date > current_date - 40)
    left join (select product, max(per / per_jul) r from menu_units where per_jul is not null group by 1) x on x.product = q.product
    where q.jul is not null and q.now_ <> q.jul and q.product not in ('P13002', 'P13004') and exists (select 1 from menu_lines l where l.product = q.product))
  select jsonb_build_object('from', (select min(day) from on_), 'to', (select max(day) from on_), 'days', (select count(distinct day) from on_), 'store_days', (select coalesce(sum(n), 0) from on_), 'stores', (select count(distinct x) from on_, unnest(codes) x), 'on_file', between_runs((select array_agg(distinct day) from on_)),
    'all_on_file', (select jsonb_build_array(min(day), max(day)) from item_days_on where cardinality(codes) > 0),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(fam, cat, size, rank, pieces, q, round(gross, 2), round(off, 2), (select jsonb_agg(round(x, 2)) from unnest(n) x), (select jsonb_agg(round(x, 2)) from unnest(j) x)) order by gross desc), '[]'::jsonb) from g),
    'extras', (select coalesce(jsonb_agg(jsonb_build_array(fam, size, q, round(net, 2), round(cost, 2), round(off, 2)) order by q desc), '[]'::jsonb) from ex),
    'offers', (select coalesce(jsonb_agg(jsonb_build_array(o.fam, o.q, round(o.amt, 2), (select jsonb_agg(jsonb_build_array(substr(x, 3), round(pl.list, 4), round(pl.cost, 4)) order by r) from unnest(string_to_array(o.pool, ',')) with ordinality u(x, r) join pl on pl.pool = x)) order by o.amt desc), '[]'::jsonb) from o),
    'left', (select coalesce(jsonb_agg(jsonb_build_array(item, round(gross - off, 2), bad) order by gross desc), '[]'::jsonb) from c where bad is not null and gross > 0),
    'out', (select coalesce(jsonb_object_agg(cat, usd), '{}'::jsonb) from (select cat, round(sum(gross - off), 2) usd from c where kind = 'out' group by 1) q),
    'net', (select round(sum(gross - off), 2) from c where kind in ('item', 'extra', 'out', 'name')),
    'ups', (select coalesce(jsonb_agg(jsonb_build_array(name, area, round(jul, 4), round(now_, 4), round(u, 1), round(usd, 2), p) order by abs(usd) desc), '[]'::jsonb) from (select * from up order by abs(usd) desc limit 30) q),
    'month', (select max(at) from menu_price_now))
$fn$;
revoke all on function public.menu_answer(date, date, text) from public, anon, authenticated; grant execute on function public.menu_answer(date, date, text) to service_role;

-- Each store's presses of each item over the last 28 days, in two halves, beside its visits. Only stores with items on file for nearly all of those days: the same days at every store
create or replace function public.menu_stores_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '32MB' as $fn$
declare z date; a date; r jsonb; v_days date[];
begin
  -- the last day with nearly every store in; Christmas and other days most stores are shut stay out
  select max(day) into z from (select day, sum(cardinality(codes)) n from item_days_on where day > (select max(day) from item_days_on) - 14 group by 1) q where n >= 0.8 * (select max(n) from (select sum(cardinality(codes)) n from item_days_on where day > (select max(day) from item_days_on) - 14 group by day) m);
  if z is null then return jsonb_build_object('none', true); end if;
  a := z - 27;
  select array_agg(distinct day order by day) into v_days from item_days_on where day between a and z and cardinality(codes) > 0;
  with s0 as (select x c, count(*) n from item_days_on o, unnest(o.codes) x where o.day between a and z group by 1),
  st as materialized (select c from s0 where n >= 24),
  v as materialized (select d.location_code c, sum(d.checks) filter (where d.day <= z - 14) v1, sum(d.checks) filter (where d.day > z - 14) v2, count(*) n, sum(d.net) net from ct_sales_day d join st on st.c = d.location_code where d.day between a and z and d.checks > 0 group by 1),
  f as materialized (select i.location_code c, n.fam, sum(i.qty) filter (where i.day <= z - 14) q1, sum(i.qty) filter (where i.day > z - 14) q2 from ct_items_day i join st on st.c = i.location_code join menu_names n on n.item = i.item and n.kind = 'item' where i.day between a and z group by 1, 2),
  t as (select fam, sum(coalesce(q1, 0) + coalesce(q2, 0)) q from f group by 1 order by 2 desc limit 60)
  select jsonb_build_object('from', a, 'to', z, 'days', cardinality(v_days), 'all', (select count(*) from ct_locations l where l.active and l.code <> '000000' and l.state in ('IL', 'IN', 'MI')),
    'stores', (select jsonb_agg(jsonb_build_array(v.c, v.v1, v.v2, v.n, round(v.net)) order by v.c) from v),
    'fams', (select jsonb_object_agg(t.fam, (select jsonb_agg(jsonb_build_array(coalesce(f.q1, 0), coalesce(f.q2, 0)) order by v.c) from v left join f on f.c = v.c and f.fam = t.fam)) from t)) into r;
  return r;
end $fn$;
revoke all on function public.menu_stores_make() from public, anon, authenticated; grant execute on function public.menu_stores_make() to service_role;

-- Each morning: this month's prices, new names, costs, then the answers people open first. A month kept is asked for by its own dates
create or replace function public.keep_item_profit() returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $fn$
declare t timestamptz := clock_timestamp(); t1 timestamptz; z date; a date; b date; v jsonb; n integer := 0; r record;
begin
  select max(day) into z from ct_sales_day where net > 0;
  perform menu_prices_refresh(z); if extract(day from z) <= 10 then perform menu_prices_refresh((date_trunc('month', z) - interval '1 day')::date); end if;
  perform menu_refresh(); perform menu_costs_make();
  for r in select * from (values (z - 27, z), (date_trunc('month', z)::date, z), ((date_trunc('month', z) - interval '1 month')::date, (date_trunc('month', z) - interval '1 day')::date)) q(a, b) loop
    t1 := clock_timestamp(); v := menu_answer(r.a, r.b);
    insert into kept_answers (k, answer, took_ms, made_at) values ('itemprofit:' || r.a || ':' || r.b, v, round(1000 * extract(epoch from clock_timestamp() - t1)), now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at; n := n + 1;
  end loop;
  t1 := clock_timestamp(); v := menu_check_make();
  insert into kept_answers (k, answer, took_ms, made_at) values ('itemprofit:check', v, round(1000 * extract(epoch from clock_timestamp() - t1)), now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  t1 := clock_timestamp(); v := menu_stores_make();
  insert into kept_answers (k, answer, took_ms, made_at) values ('itemprofit:stores', v, round(1000 * extract(epoch from clock_timestamp() - t1)), now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return jsonb_build_object('kept', n + 1, 'to', z, 'ms', round(1000 * extract(epoch from clock_timestamp() - t)));
end $fn$;
revoke all on function public.keep_item_profit() from public, anon, authenticated; grant execute on function public.keep_item_profit() to service_role;

-- Members only. A stretch that is kept and newer than the last items read comes from there; any other is added up when asked
create or replace function public.dunkin_item_profit(p_from date, p_to date, p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then return jsonb_build_object('allowed', true, 'rows', '[]'::jsonb); end if;
  if p_store is null then
    select k.answer into r from kept_answers k where k.k = 'itemprofit:' || p_from || ':' || p_to and k.made_at > (select coalesce(max(o.made_at), '-infinity') from item_days_on o where o.day between p_from and p_to);
  end if;
  return coalesce(r, menu_answer(p_from, p_to, p_store)) || jsonb_build_object('allowed', true, 'check', (select k.answer from kept_answers k where k.k = 'itemprofit:check'));
end $fn$;
create or replace function public.dunkin_item_stores() returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return coalesce((select k.answer from kept_answers k where k.k = 'itemprofit:stores'), jsonb_build_object('none', true)) || jsonb_build_object('allowed', true);
end $fn$;
revoke all on function public.dunkin_item_profit(date, date, text), public.dunkin_item_stores() from public, anon;
grant execute on function public.dunkin_item_profit(date, date, text), public.dunkin_item_stores() to authenticated, service_role;

insert into public.store_questions (seed, kind, stores, question, why, live) values
  ('kitchen-august', 'fees', '{}', 'What changed with the donut kitchen in Indiana and Michigan on August 2, 2026?', 'That day a plain Munchkin went from 7.5 to 11 cents, a glazed donut from 33.3 to 37.5 (35.4 since) and a fancy from 69 to 89, at every store there. Illinois did not move. On the flavors sold before and after, it came to about $267,000 more from August to December. If a weekly fee went away at the same time, it isn''t on file.', null)
on conflict (seed) do nothing;
