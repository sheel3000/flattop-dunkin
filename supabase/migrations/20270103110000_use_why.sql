-- Kept once a morning at 8:15 Central (`kept-use-why`), because it takes about three seconds.
-- What we think is behind the bacon finding and the food and drink finding: the evidence, worked out when asked, members only. Reads only.
-- pile: packs a listed store bought past what the middle store in its state would have for the same use, over both stretches (is it a freezer's worth?).
-- quarters: bacon dollars for each sales dollar against the middle store, a whole quarter at a time. A listed store at the usual or under (1% of slack)
--   in half or more of them is marked less sure. others: what the same stores buy of other hot food, against the middle store. slow / busy: the share
--   never rung up at the quarter of stores with the fewest and the most sales a day.
create or replace function public.dunkin_use_why() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare v_up date := (select max(upto) from use_store where product = 'P10775'); v jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if v_up is null then return jsonb_build_object('allowed', true, 'none', true); end if;
  with st as materialized (select code c, case when state = 'IL' then 'IL' else 'Other' end g from ct_locations where active and code <> '000000'),
  li as materialized (select distinct code c from insight_rows where kind = 'bacon' and code <> ''),
  u as materialized (select s.location_code c, st.g, s.product p, s.bought1::float8 b1, s.bought2::float8 b2, s.used1::float8 u1, s.used2::float8 u2, s.pack::float8 pack, (s.upto - s.frm) / 7.0 wk from use_store s join st on st.c = s.location_code where s.upto = v_up and s.used1 > 0 and s.used2 > 0 and not coalesce(s.ran_out, false)),
  m as materialized (select p, g, percentile_cont(0.5) within group (order by b1 / u1) m1, percentile_cont(0.5) within group (order by b2 / u2) m2, percentile_cont(0.5) within group (order by (b1 + b2) / (u1 + u2)) m from u group by 1, 2),
  x as materialized (select u.*, (u.b1 + u.b2) / (u.u1 + u.u2) / m.m - 1 o, (u.b1 + u.b2 - m.m1 * u.u1 - m.m2 * u.u2) / nullif(u.pack, 0) packs, (u.u1 + u.u2) / nullif(u.pack, 0) / u.wk used_wk from u join m using (p, g)),
  pile as materialized (select c, packs, packs / used_wk weeks from x where p = 'P10775' and c in (select c from li)),
  sales as materialized (select location_code c, date_trunc('quarter', day)::date q, sum(net)::float8 net, count(*) filter (where net >= 100) n from ct_sales_day where day >= date '2025-07-01' and day < date_trunc('quarter', v_up + 7)::date group by 1, 2),
  paid as materialized (select location_code c, date_trunc('quarter', invoice_date)::date q, sum(amount)::float8 a from ct_order_lines where product_number = 'P10775' and invoice_date >= date '2025-07-01' group by 1, 2),
  r as materialized (select s.c, st.g, s.q, p.a / s.net r from sales s join paid p using (c, q) join st using (c) where s.n >= 80 and s.net > 0),
  rm as (select g, q, percentile_cont(0.5) within group (order by r) m from r group by 1, 2),
  qs as materialized (select r.c, count(*) n, count(*) filter (where r.r / rm.m <= 1.01) normal from r join rm using (g, q) where r.c in (select c from li) group by 1),
  near as (select a.code c, (select b.code from store_places b where b.code <> a.code and b.code in (select c from x where p = 'P10775') order by power(a.lat - b.lat, 2) + power((a.lng - b.lng) * cos(radians(a.lat)), 2) limit 1) n from store_places a where a.code in (select c from li)),
  sis as (select y.o from near join x y on y.c = near.n and y.p = 'P10775'),
  size as (select location_code c, avg(net)::float8 s from ct_sales_day where day > v_up - 154 and day <= v_up and net >= 100 group by 1),
  cut as (select percentile_cont(0.25) within group (order by s) lo, percentile_cont(0.75) within group (order by s) hi from size),
  sb as (select x.p, count(*) n, avg(1 - (u1 + u2) / (b1 + b2)) filter (where size.s <= cut.lo) slow, avg(1 - (u1 + u2) / (b1 + b2)) filter (where size.s >= cut.hi) busy, count(*) filter (where size.s <= cut.lo) n_slow, count(*) filter (where size.s >= cut.hi) n_busy from x join size using (c) cross join cut where x.p in ('P10236', 'P10238', 'P10228', 'P10233', 'P10229', 'P10237') group by 1)
  select jsonb_build_object('allowed', true, 'from', (select min(frm) + 1 from use_store where product = 'P10775' and upto = v_up), 'to', v_up,
    'listed', (select count(*) from li), 'pile', (select jsonb_build_object('n', count(*), 'packs', round((percentile_cont(0.5) within group (order by packs))::numeric), 'top', (select jsonb_build_object('code', c, 'packs', round(packs::numeric), 'weeks', round(weeks::numeric)) from pile order by packs desc limit 1)) from pile),
    'quarters', (select jsonb_build_object('since', (select min(q) from r), 'n', max(n), 'every', count(*) filter (where normal = 0 and n >= 4)) from qs),
    'shaky', (select coalesce(jsonb_agg(c order by c), '[]') from qs where n >= 4 and normal * 2 >= n), 'sisters', (select jsonb_build_object('n', count(*), 'mid', round((100 * percentile_cont(0.5) within group (order by o))::numeric)) from sis),
    'others', (select jsonb_agg(jsonb_build_object('product', q.p, 'name', up.name, 'over', q.o) order by q.o desc) from (select p, round((100 * percentile_cont(0.5) within group (order by o))::numeric) o from x where p in ('P10775', 'P10428', 'P10188', 'P10780') and c in (select c from li) group by 1) q join use_products up on up.product = q.p),
    'drinks', (select jsonb_agg(jsonb_build_object('product', sb.p, 'name', up.name, 'n', n, 'slow', round((100 * slow)::numeric), 'busy', round((100 * busy)::numeric), 'n_slow', n_slow, 'n_busy', n_busy) order by up.name) from sb join use_products up on up.product = sb.p)) into v;
  return v;
end $$;
revoke all on function public.dunkin_use_why() from public, anon, authenticated; grant execute on function public.dunkin_use_why() to authenticated, service_role;

do $do$ declare s text := pg_get_functiondef('public.dunkin_use_why()'::regprocedure); a text := 'if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object(''allowed'', false); end if;'; begin
  if position(a in s) = 0 then raise exception 'the gate is not where it was'; end if;
  execute replace(replace(s, a, ''), 'FUNCTION public.dunkin_use_why()', 'FUNCTION public.use_why_make()');
end $do$;
revoke all on function public.use_why_make() from public, anon, authenticated; grant execute on function public.use_why_make() to service_role;
create or replace function public.keep_use_why() returns void language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz := clock_timestamp(); j jsonb := use_why_make();
begin
  insert into kept_answers (k, answer, took_ms, made_at) values ('use_why', j, (extract(epoch from clock_timestamp() - t) * 1000)::int, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
end $$;
revoke all on function public.keep_use_why() from public, anon, authenticated; grant execute on function public.keep_use_why() to service_role;
create or replace function public.dunkin_use_why() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return coalesce((select answer || jsonb_build_object('made_at', made_at) from kept_answers where k = 'use_why'), '{"allowed":true,"none":true}'::jsonb);
end $$;
revoke all on function public.dunkin_use_why() from public, anon; grant execute on function public.dunkin_use_why() to authenticated, service_role;
select cron.schedule('kept-use-why', '15 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_use_why() end $$);
