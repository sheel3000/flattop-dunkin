-- Two things asked for after Donuts > Orders went live, both worked out from what is on file each morning. Additive only.
--
-- 1. What is left by weekday, and by how often a store changes its order (Donuts > Orders).
--      donut_left_make()     service only: one row a store and weekday, pieces delivered and rung up. Days with both on file, holidays left out.
--      dunkin_donut_left()   members: the kept answer (kept_answers, k = 'donut_left'). The page adds the rows up, so a state or a group of stores adds up to its own stores.
-- 2. The finding "Donut orders don't follow the day" (Find money, kind 'orders').
--      insight_orders()      how the dollars are worked out, for every store:
--        * Each day on file is given another order: the most donuts rung up on the OTHER same weekdays on file, plus a spare (order_spare, 20%), in full packs of 12,
--          never under one smallest pack of every kind the store took that day, and never more than it really got. The day itself is not looked at.
--        * What that order would have saved at the kitchen's price, less every piece it would have run short at the full menu price.
--        * Worked out for each half of the days on file on its own. The smaller half counts, as a share of the store's donut bill, times what the kitchen billed it for donuts in the
--          last 364 days. A store is listed at order_usd ($1,000 a year) or more.
--        * Donuts and fancies only. Munchkins are worked out the same way and handed back apart, because "A second limited-time Munchkin" already has Munchkin dollars.
--      It overlaps with Money back's "order less" and the estimates on Delivered and rung up: the same pieces, looked at another way. Never add them.
--      insight_assume(), insight_rows_of() and insights_refresh() get the new kind by a change to the function as it is now, and stop if they are not what this file expects.
create or replace function public.donut_left_make() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  with j as materialized (
    select o.location_code c, o.day, extract(isodow from o.day)::int dow, coalesce(sum(o.invoiced) filter (where donut_group(o.category) = 'Donuts'), 0) dd, coalesce(sum(o.invoiced) filter (where o.category = 'Munchkins'), 0) md, max(r.donuts) dr, max(r.munchkins) mr
    from donut_register_days r join sup_order_lines o on o.location_code = r.location_code and o.day = r.day where donut_group(o.category) is not null and sched_holiday(r.day) is null group by 1, 2)
  select jsonb_build_object('from', (select min(day) from j), 'to', (select max(day) from j), 'days', (select count(distinct day) from j), 'weekdays', (select jsonb_object_agg(dow, n) from (select dow, count(distinct day) n from j group by 1) x),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(c, dow, n, dd, dr, md, mr) order by c, dow), '[]') from (select c, dow, count(*) n, round(sum(dd)) dd, round(sum(dr)) dr, round(sum(md)) md, round(sum(mr)) mr from j group by 1, 2) q)) $fn$;
revoke all on function public.donut_left_make() from public, anon, authenticated;
grant execute on function public.donut_left_make() to service_role;

create or replace function public.dunkin_donut_left() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer || jsonb_build_object('allowed', true, 'made_at', made_at) into r from kept_answers where k = 'donut_left';
  return coalesce(r, jsonb_build_object('allowed', true, 'rows', '[]'::jsonb));
end $$;
revoke all on function public.dunkin_donut_left() from public, anon;
grant execute on function public.dunkin_donut_left() to authenticated;

create or replace function public.insight_orders() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $$
declare z date := donut_orders_last(); a jsonb := insight_assume(); sp numeric := (a->>'order_spare')::numeric; pk jsonb := (select answer from kept_answers where k = 'donut_packs'); hb jsonb := (select answer from kept_answers where k = 'donut_order_habits'); t jsonb := (select answer->'total' from kept_answers where k = 'sellthrough2'); pd numeric; pm numeric; v_out jsonb;
begin
  -- the menu price of one piece: what every donut (or Munchkin) button rang over the pieces under it
  pd := ((t->>'donut_sales')::numeric + (t->>'donuts_other_sales')::numeric) / nullif((t->>'donuts_rung')::numeric + (t->>'donuts_other')::numeric, 0);
  pm := ((t->>'munchkin_sales')::numeric + (t->>'munchkins_other_sales')::numeric) / nullif((t->>'munchkins_rung')::numeric + (t->>'munchkins_other')::numeric, 0);
  if pk is null or pd is null or pm is null then raise exception 'the packs or the menu prices are not worked out yet'; end if;
  with l as materialized (
    select o.location_code c, o.day, extract(isodow from o.day)::int dow, donut_group(o.category) g, sum(o.invoiced) q, sum(o.invoiced * o.unit_price) m, coalesce(sum((pk->o.product_code->>'pack')::numeric) filter (where o.invoiced > 0), 0) small, max(case when donut_group(o.category) = 'Donuts' then d.donuts else d.munchkins end) r
    from donut_register_days d join sup_order_lines o on o.location_code = d.location_code and o.day = d.day where donut_group(o.category) is not null and sched_holiday(o.day) is null group by 1, 2, 3, 4),
  hf as (select day, case when row_number() over (order by day) * 2 <= count(*) over () then 1 else 2 end h from (select distinct day from l) x),
  w as materialized (select l.*, hf.h, count(*) over p n, max(l.r) over p top, (select max(k.r) from l k where k.c = l.c and k.g = l.g and k.dow = l.dow and k.day <> l.day) other, case when l.g = 'Donuts' then 12 else 120 end pack, case when l.g = 'Donuts' then pd else pm end price
    from l join hf using (day) where l.q > 0 window p as (partition by l.c, l.g, l.dow)),
  o as materialized (select w.*, case when n >= 3 then least(q, greatest(small, ceil(other * (1 + sp) / pack) * pack)) else q end o from w),
  e as materialized (select o.*, q - o cut, greatest(0, least(r, q) - o) short, (q - o) * m / q - greatest(0, least(r, q) - o) * price net from o),
  yr as (select location_code c, donut_group(category) g, sum(invoiced * unit_price) y from sup_order_lines where day > z - 364 and day <= z and donut_group(category) is not null group by 1, 2),
  s as materialized (select e.c, e.g, count(*) days, sum(q) q, sum(r) r, sum(cut) cut, sum(short) short, count(*) filter (where short > 0) short_days, least(sum(net) filter (where h = 1) / nullif(sum(m) filter (where h = 1), 0), sum(net) filter (where h = 2) / nullif(sum(m) filter (where h = 2), 0)) share,
      bool_and(h = 1) or bool_and(h = 2) one_half from e group by 1, 2),
  u as materialized (select s.*, yr.y, case when one_half or share is null then null else round(share * yr.y) end usd from s join yr on yr.c = s.c and yr.g = s.g),
  wd as (select c, g, dow, count(*) n, round(avg(q)) q, round(avg(r)) r, max(top) top, round(sum(net) / count(*), 2) net from e group by 1, 2, 3)
  select jsonb_build_object('allowed', true, 'from', (select min(day) from l), 'to', (select max(day) from l), 'days', (select count(distinct day) from l), 'bill_to', z, 'price', round(pd, 2), 'left', donut_left_make(), 'habits', hb - 'stores',
    'bill', (select round(sum(y)) from u where g = 'Donuts'),
    'test', (select jsonb_build_object('store_days', sum(days), 'short_days', sum(short_days), 'short', round(sum(short)), 'cut', round(sum(cut))) from u where g = 'Donuts' and usd >= (a->>'order_usd')::numeric),
    'munchkins', (select jsonb_build_object('usd', sum(usd), 'stores', count(*)) from u where g = 'Munchkins' and usd >= (a->>'order_usd')::numeric),
    'rounded', (select jsonb_build_object('pieces', sum((x->>'round_up')::numeric), 'usd', round(sum((x->>'round_cost')::numeric)), 'stores', count(*) filter (where (x->>'round_up')::numeric > 0)) from jsonb_array_elements(hb->'stores') x),
    'ahead', (select round((k.answer->'total'->>'over_cost')::numeric) from kept_answers k where k.k = 'moneyback'), 'ahead_days', (select jsonb_array_length(k.answer->'days') from kept_answers k where k.k = 'moneyback'),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', u.c, 'usd_year', u.usd, 'bill', round(u.y), 'days', u.days, 'delivered', round(u.q), 'rung', round(u.r), 'short_days', u.short_days, 'changed', (select jsonb_build_array((x->>'c90')::int, (x->>'d90')::int) from jsonb_array_elements(hb->'stores') x where x->>'code' = u.c),
        'week', (select jsonb_agg(jsonb_build_array(wd.dow, wd.n, wd.q, wd.r, wd.top, wd.net) order by wd.dow) from wd where wd.c = u.c and wd.g = 'Donuts')) order by u.usd desc nulls last), '[]') from u where u.g = 'Donuts')) into v_out;
  return v_out;
end $$;
revoke all on function public.insight_orders() from public, anon, authenticated;
grant execute on function public.insight_orders() to service_role;

do $do$
declare f text; a text; b text;
begin
  f := pg_get_functiondef('public.insight_assume()'::regprocedure);
  if f !~ 'order_spare' then
    a := '"keyed_share":0.9}'; b := '"keyed_share":0.9,"order_spare":0.2,"order_usd":1000}';
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'insight_assume is not the one this file was written for'; end if;
    execute replace(f, a, b);
  end if;
  f := pg_get_functiondef('public.insight_rows_of(text, jsonb)'::regprocedure);
  if f !~ 'insight_orders|''orders''' then
    a := $a$  elsif p_what = 'cash' then$a$;
    b := $b$  elsif p_what = 'orders' then
    return query with s as (select e->>'code' c, (e->>'usd_year')::numeric u, e from jsonb_array_elements(j->'stores') e where (e->>'usd_year')::numeric >= (z->>'order_usd')::numeric),
      d as (select distinct on (s.c) s.c, (w->>0)::int dow from s, jsonb_array_elements(s.e->'week') w order by s.c, (w->>5)::numeric desc)
      select 'orders', s.c, 'cost', s.u, null::numeric, null::int, 'Takes more donuts than its busiest days ring up, most on ' || (array['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'])[d.dow], jsonb_build_object('dow', d.dow, 'changed', s.e->'changed') from s join d on d.c = s.c
      union all select 'orders', '', 'cost', sum(s.u), null, count(*)::int, 'Donut orders don''t follow the day at ' || count(*) || ' stores', jsonb_build_object('never', count(*) filter (where (s.e->'changed'->>0)::int = 0)) from s having count(*) > 0;
$b$ || a;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'insight_rows_of is not the one this file was written for'; end if;
    execute replace(f, a, b);
  end if;
  f := pg_get_functiondef('public.insights_refresh(text)'::regprocedure);
  if f !~ 'insight_orders' then
    a := $a$'munchkins', 'cash']$a$; b := $b$'munchkins', 'orders', 'cash']$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'insights_refresh is not the one this file was written for'; end if;
    f := replace(f, a, b);
    a := $a$        when 'cash' then j := insight_cash();$a$; b := $b$        when 'orders' then j := insight_orders();
$b$ || a;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'insights_refresh is not the one this file was written for'; end if;
    execute replace(f, a, b);
  end if;
end $do$;

-- The 7:45 AM refresh of Donuts > Orders also keeps the weekdays and works the finding out again, from that morning's register days and packs. The body is the one in
-- 20270102000000_donut_orders.sql with the last two steps added. (insights_refresh() at 7:40 works it out too, from the register days of the morning before.)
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
  r := r || jsonb_build_object('usual_ms', round(extract(epoch from clock_timestamp() - t) * 1000));
  t := clock_timestamp(); a := donut_left_make();
  insert into kept_answers (k, answer, took_ms, made_at) values ('donut_left', a, extract(epoch from clock_timestamp() - t) * 1000, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return r || jsonb_build_object('left_ms', round(extract(epoch from clock_timestamp() - t) * 1000), 'finding', insights_refresh('orders'));
end $$;
revoke all on function public.keep_donut_orders() from public, anon, authenticated;
grant execute on function public.keep_donut_orders() to service_role;
select public.keep_donut_orders();
