-- Labor dollars a day next to what stores with the same visits spend. Members only, read-only, no tables.
-- Peers: Illinois against Illinois; every other state together (Michigan has too few stores for a line of its own).
-- The usual: labor dollars a day on visits a day, one line a group, fitted so that a few far-off stores do not pull it (Huber
-- weights, one spread for all stores). Four tests, each store held against the line in every one of them:
--   recent   the 92 days to the latest day with labor, on visits        by sales   the same days, on net sales
--   before   the 92 days before those, on visits                         early      the 181 days before those, on visits
-- least = the smallest of the four gaps, and only when a store has all four (30 days or more in each): a new store has no early
-- test and is never listed. Nothing is listed or judged here; the page decides what gap is worth a row.
-- Days count with $100 or more of sales and a labor cost. Reads ct_sales_day and ct_labor_day by day range.

-- The line, for any number of points. Internal: what each point would be if it sat on its group's line.
create or replace function public.peer_usual(p_x float8[], p_y float8[], p_g text[]) returns float8[]
language plpgsql immutable set search_path = public as $fn$
declare v_w float8[]; v_new float8[]; v_f float8[]; i int;
begin
  if coalesce(cardinality(p_x), 0) = 0 then return '{}'; end if;
  v_w := array_fill(1::float8, array[cardinality(p_x)]);
  for i in 1..50 loop
    with d as (select u.n, u.x, u.y, u.g, u.w from unnest(p_x, p_y, p_g, v_w) with ordinality u(x, y, g, w, n)),
    s as (select g, sum(w) w, sum(w * x) / sum(w) mx, sum(w * y) / sum(w) my from d group by g),
    f as (select d.g, s.mx, s.my, coalesce(sum(d.w * (d.x - s.mx) * (d.y - s.my)) / nullif(sum(d.w * (d.x - s.mx) ^ 2), 0), 0) k from d join s using (g) group by 1, 2, 3),
    e as (select d.n, f.my + f.k * (d.x - f.mx) fit, d.y - f.my - f.k * (d.x - f.mx) r from d join f using (g)),
    m as (select percentile_cont(0.5) within group (order by r) m from e),
    c as (select 1.345 * 1.4826 * percentile_cont(0.5) within group (order by abs(e.r - m.m)) c from e, m)
    select array_agg(e.fit order by e.n), array_agg(least(1, c.c / greatest(abs(e.r), 1e-9)) order by e.n) into v_f, v_new from e, c;
    exit when (select max(abs(a - b)) from unnest(v_w, v_new) q(a, b)) < 1e-6;
    v_w := v_new;
  end loop;
  return v_f;
end $fn$;
revoke all on function public.peer_usual(float8[], float8[], text[]) from public, anon, authenticated;

create or replace function public.dunkin_peer_labor(p_to date default null) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare v_to date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(b.day) into v_to from ct_labor_day b where b.cost > 0;
  v_to := least(coalesce(p_to, v_to), v_to);
  if v_to is null then return jsonb_build_object('allowed', true, 'to', null, 'stores', '[]'::jsonb); end if;
  with sp(k, a, z) as (values ('recent', v_to - 91, v_to), ('before', v_to - 183, v_to - 92), ('early', v_to - 364, v_to - 184)),
  d as materialized (
    select sp.k, s.location_code c, case when l.state = 'IL' then 'IL' else 'Other' end g, count(*) n, avg(s.checks)::float8 visits, avg(s.net)::float8 net, avg(b.cost)::float8 cost
    from sp join ct_sales_day s on s.day between sp.a and sp.z join ct_labor_day b on b.location_code = s.location_code and b.day = s.day
    join ct_locations l on l.code = s.location_code
    where l.active and l.code <> '000000' and s.net >= 100 and b.cost > 0 group by 1, 2, 3 having count(*) >= 30),
  t as (select k, k test, c, visits x, cost y, g from d union all select k, 'sales', c, net, cost, g from d where k = 'recent'),
  f as materialized (select test, array_agg(c order by c) c, array_agg(y order by c) y, peer_usual(array_agg(x order by c), array_agg(y order by c), array_agg(g order by c)) u from t group by test),
  o as (select f.test, q.c, q.u usual, q.y - q.u gap from f, unnest(f.c, f.y, f.u) q(c, y, u)),
  w as (select c, max(usual) filter (where test = 'recent') usual, max(gap) filter (where test = 'recent') g_now, max(gap) filter (where test = 'sales') g_sales,
               max(gap) filter (where test = 'before') g_before, max(gap) filter (where test = 'early') g_early, count(*) n, min(gap) g_least from o group by c),
  ln as (select d.g, regr_slope(w.usual, d.visits) k, regr_intercept(w.usual, d.visits) a, min(d.visits) lo, max(d.visits) hi, count(*) n from d join w using (c) where d.k = 'recent' group by d.g)
  select jsonb_build_object('allowed', true, 'from', v_to - 91, 'to', v_to, 'early_from', v_to - 364,
    'lines', (select jsonb_agg(jsonb_build_object('group', g, 'base', round(a::numeric, 2), 'per_visit', round(k::numeric, 4), 'lo', round(lo::numeric, 1), 'hi', round(hi::numeric, 1), 'stores', n) order by g) from ln),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', d.c, 'group', d.g, 'days', d.n, 'visits', round(d.visits::numeric, 1), 'net', round(d.net::numeric, 2), 'cost', round(d.cost::numeric, 2),
        'usual', round(w.usual::numeric, 2), 'over', round(w.g_now::numeric, 2), 'by_sales', round(w.g_sales::numeric, 2), 'before', round(w.g_before::numeric, 2), 'early', round(w.g_early::numeric, 2),
        'least', case when w.n = 4 then round(w.g_least::numeric, 2) end) order by w.g_least desc), '[]'::jsonb) from d join w using (c) where d.k = 'recent'))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.dunkin_peer_labor(date) from public, anon;
grant execute on function public.dunkin_peer_labor(date) to authenticated, service_role;
