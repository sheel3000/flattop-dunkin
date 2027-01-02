-- Buying > Orders > What to order: what a store usually takes from National DCP on a truck. NOTHING HERE PLACES, CHANGES OR SENDS AN ORDER. Additive: one table, five functions, one timer.
--
-- The number is the average of the last 8 trucks, rounded to a case. A cleverer rule (use a visit, the visits forecast, what is likely left, a spare) was tested on trucks the rule had never seen
-- (Nov 22 to Dec 31, 2026) and did worse, so the simple one is used: docs/order_guide.md. Only things on 4 or more of the last 8 trucks get a number: below that the average was short one time in four.
-- When somebody types what is on the shelf, the page works out the cases from use a visit, the visits forecast and a quarter spare. That needs the store's visits: v_all, v_to, v_after.
--
-- Where it comes from: ct_order_lines (vendor NDCP: what was billed, not what was asked for: National DCP's bills carry no asked-for amount), ct_sales_day, forecast_days().
-- A truck is a day with $800 or more on National DCP's bills. Smaller bills are left out of the count of trucks.
-- A weekday is the store's truck day when 4 or more of the last 6 weeks had it. The next truck is the first such day at least half a usual gap after the last one: a holiday week moves trucks by a day.
create table if not exists public.order_guide_kept (code text primary key, answer jsonb not null, made_at timestamptz not null default now());
alter table public.order_guide_kept enable row level security;
revoke all on public.order_guide_kept from public, anon, authenticated;
comment on table public.order_guide_kept is 'Each store''s usual National DCP order, worked out each morning (order_guide_store). Shown only: nothing is ordered from it';

-- Things that are new, for a season, or going away: packs a day over all stores in the last 3 weeks against the 8 weeks before. {"P12210": "going"}
create or replace function public.order_guide_moves(p_today date) returns jsonb language sql stable security definer set search_path to 'public' set jit to off as $fn$
  with q as (select l.product_number p, coalesce(sum(l.qty_billed) filter (where l.invoice_date >= p_today - 21), 0) / 21.0 a, coalesce(sum(l.qty_billed) filter (where l.invoice_date < p_today - 21), 0) / 56.0 b
      from ct_order_lines l where l.vendor_code = 'NDCP' and l.invoice_date between p_today - 77 and p_today - 1 and l.qty_billed > 0 group by 1),
  o as (select q.*, not exists (select 1 from ct_order_lines l where l.product_number = q.p and l.vendor_code = 'NDCP' and l.invoice_date between p_today - 200 and p_today - 71 and l.qty_billed > 0) young from q)
  select coalesce(jsonb_object_agg(p, case when a < 0.5 * b then 'going' else 'new' end), '{}'::jsonb) from o where a < 0.5 * b or young or b < 0.4 * a
$fn$;

-- One store. items: [product, name, category, pack as written, cases on each of the last 8 trucks (oldest first), average, usual, price of a case, steady 1/0]
create or replace function public.order_guide_store(p_store text, p_today date, p_moves jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $fn$
declare v_days date[]; v_last date; v_dows int[]; v_gap int; v_next date; v_after date; d date; v jsonb; n int;
begin
  select array_agg(x.day order by x.day) into v_days from (select l.invoice_date as day from ct_order_lines l where l.location_code = p_store and l.vendor_code = 'NDCP' and l.invoice_date between p_today - 140 and p_today group by 1 having sum(l.qty_billed * l.price_billed) >= 800) x;
  n := coalesce(cardinality(v_days), 0);
  if n < 8 then return jsonb_build_object('code', p_store, 'trucks', n, 'why', 'few'); end if;
  v_last := v_days[n];
  if v_last < p_today - 21 then return jsonb_build_object('code', p_store, 'trucks', n, 'last', v_last, 'why', 'quiet'); end if;
  select array_agg(q.w) into v_dows from (select extract(dow from u)::int w from unnest(v_days) u where u > v_last - 42 group by 1 having count(*) >= 4) q;
  if v_dows is null then return jsonb_build_object('code', p_store, 'trucks', n, 'last', v_last, 'why', 'no day'); end if;
  v_gap := round(7.0 / cardinality(v_dows));
  d := v_last;
  loop d := d + 1; exit when d > v_last + 28 or v_after is not null;
    if extract(dow from d)::int = any (v_dows) and d >= coalesce(v_next, v_last) + (v_gap + 1) / 2 then
      if v_next is null then if d > p_today then v_next := d; end if; else v_after := d; end if;
    end if;
  end loop;
  with t as materialized (select u.day, u.i from unnest(v_days) with ordinality u(day, i) where u.i > n - 16),
  l as materialized (select o.product_number p, t.i - (n - 8) as k, t.day, sum(o.qty_billed * coalesce(o.pack_units, 1)) units, max(o.pack_units) pu, (array_agg(o.package order by o.line desc))[1] pk, (array_agg(o.price_billed order by o.line desc) filter (where o.price_billed > 0))[1] pr
      from t join ct_order_lines o on o.location_code = p_store and o.invoice_date = t.day where o.vendor_code = 'NDCP' and o.qty_billed <> 0 group by 1, 2, 3),
  e as (select distinct on (p) p, coalesce(pu, 1) pu, pk, pr from l where pr is not null order by p, k desc),
  g as materialized (select l.p, sum(l.units / nullif(e.pu, 0)) filter (where l.k > 0) s8, count(*) filter (where l.k > 0) n8, count(*) filter (where l.k <= 0) n0, count(*) filter (where l.k > 4) n4, min(l.day) a, max(l.day) z,
        (select jsonb_agg(coalesce((select round(x.units / nullif(e.pu, 0), 2) from l x where x.p = l.p and x.k = j), 0) order by j) from generate_series(1, 8) j) q, max(e.pk) pk, max(e.pr) pr
      from l join e on e.p = l.p group by l.p, e.pu),
  nm as (select g.*, coalesce(up.name, s.product) name, s.category cat, p_moves->>g.p mv, up.grp from g left join use_products up on up.product = g.p
      left join lateral (select c.product, c.category from ct_stock c where c.product_number = g.p order by (c.location_code = p_store) desc limit 1) s on true where coalesce(s.category, '') <> 'Service'),
  vis as (select sum(c) filter (where day < v_next) v_all, sum(c) filter (where day >= p_today and day < v_next) v_to, sum(c) filter (where day >= v_next) v_after, count(*) filter (where c is null) gone from
      (select x.day, coalesce(case when x.day < p_today then s.checks end, f.checks) c from (select v_days[n - 7] + i as day from generate_series(0, v_after - 1 - v_days[n - 7]) i) x
        left join ct_sales_day s on s.location_code = p_store and s.day = x.day left join forecast_days(p_today - 2, v_after - 1, p_store) f on f.day = x.day) y)
  select jsonb_build_object('code', p_store, 'trucks', n, 'last', v_last, 'next', v_next, 'after', v_after, 'days', to_jsonb(v_days[n - 7:n]), 'dows', to_jsonb(v_dows),
      'v', (select case when gone = 0 then jsonb_build_array(round(v_all), round(v_to::numeric), round(v_after::numeric)) end from vis),
      'holiday', (select jsonb_build_array(h.day, h.name) from (select (v_last + i) as day, (select x.name from holiday_on(v_last + i) x) as name from generate_series(1, v_after - v_last) i) h where h.name is not null order by h.day limit 1),
      'items', (select coalesce(jsonb_agg(jsonb_build_array(p, name, cat, pk, q, round(s8 / 8, 2), floor(s8 / 8 + 0.5), pr, case when cat in ('DD Food COGS', 'DD Paper COGS') then 1 else 0 end, grp) order by s8 / 8 * pr desc), '[]'::jsonb) from nm where name is not null and mv is null and n8 >= 4 and n4 > 0 and not (n0 = 0 and n8 <= 4 and a >= v_days[n - 3])),
      -- left out: why, name, last day, cases that day
      'out', (select coalesce(jsonb_agg(jsonb_build_array(case when mv is not null then mv when n4 = 0 and n8 + n0 >= 5 then 'stopped' when n0 = 0 and a >= v_days[n - 3] then 'new here' else 'now and then' end, coalesce(name, p), z, n8, q->-1) order by z desc, name), '[]'::jsonb)
         from nm where mv is not null or name is null or n8 < 4 or n4 = 0 or (n0 = 0 and n8 <= 4 and a >= v_days[n - 3]))) into v from (select 1) one;
  return v;
end $fn$;

-- Every store's answer, one at a time, and the list across stores.
create or replace function public.keep_order_guide() returns jsonb language plpgsql security definer set search_path to 'public' set jit to off as $fn$
declare t timestamptz := clock_timestamp(); v_today date := (now() at time zone 'America/Chicago')::date; v_moves jsonb; r record; n int := 0; j jsonb; ms numeric;
begin
  v_moves := order_guide_moves(v_today);
  for r in select l.code from ct_locations l where l.active and l.code <> '000000' order by 1 loop
    insert into order_guide_kept as k (code, answer, made_at) values (r.code, order_guide_store(r.code, v_today, v_moves), now()) on conflict (code) do update set answer = excluded.answer, made_at = excluded.made_at;
    n := n + 1;
  end loop;
  with s as materialized (select k.code, k.answer a from order_guide_kept k join ct_locations l on l.code = k.code where l.active and k.made_at = now()),
  i as materialized (select s.code, x->>0 p, x->>1 name, (x->4->>7)::numeric last, (x->>6)::numeric usual, (x->>5)::numeric av, (x->>7)::numeric pr, (select avg(abs(z::numeric - (x->>5)::numeric)) from jsonb_array_elements_text(x->4) z) sw, x->>8 food from s, jsonb_array_elements(s.a->'items') x),
  f as materialized (select i.code, count(*) n, sum(usual * pr) usual, sum(last * pr) last, sum(sw * pr) filter (where food = '1') sw, sum(2 * (av - floor(av)) * (1 - av + floor(av)) * pr) filter (where food = '1') fl, sum(av * pr) filter (where food = '1') av from i group by 1),
  df as (select i.*, (last - usual) * pr usd from i where abs(last - usual) >= 2)
  select jsonb_build_object('made_at', now(), 'today', v_today, 'orders_to', (select max((a->>'last')::date) from s),
    'stores', (select jsonb_agg(jsonb_build_array(s.code, s.a->>'next', s.a->>'last', f.n, round(f.usual), round(f.last), round(f.sw / nullif(f.av, 0), 3), round(f.fl / nullif(f.av, 0), 3), s.a->>'why') order by s.code) from s left join f using (code)),
    'over', (select jsonb_agg(jsonb_build_array(code, name, last, usual, round(usd)) order by usd desc) from (select * from df where usd > 0 order by usd desc limit 40) q),
    'under', (select jsonb_agg(jsonb_build_array(code, name, last, usual, round(usd)) order by usd) from (select * from df where usd < 0 order by usd limit 40) q)) into j;
  ms := round(extract(epoch from clock_timestamp() - t) * 1000);
  insert into kept_answers (k, answer, took_ms, made_at) values ('order_guide', j, ms, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return jsonb_build_object('ms', ms, 'stores', n);
end $fn$;

-- The page. p_store null: the list across stores. With a store: that store's usual order too.
create or replace function public.dunkin_order_guide(p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true, 'now', (now() at time zone 'America/Chicago')::date, 'names', (select jsonb_object_agg(l.code, l.name) from ct_locations l where l.active and l.code <> '000000'),
    'all', (select k.answer from kept_answers k where k.k = 'order_guide'), 'store', (select k.answer || jsonb_build_object('made_at', k.made_at) from order_guide_kept k where k.code = p_store));
end $fn$;
revoke all on function public.order_guide_moves(date), public.order_guide_store(text, date, jsonb), public.keep_order_guide(), public.dunkin_order_guide(text) from public, anon, authenticated;
grant execute on function public.order_guide_moves(date), public.order_guide_store(text, date, jsonb), public.keep_order_guide() to service_role;
grant execute on function public.dunkin_order_guide(text) to authenticated, service_role;
-- 8:14 AM Central, after the night's bills are in
select cron.schedule('kept-order-guide', '14 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_order_guide() end $$);
