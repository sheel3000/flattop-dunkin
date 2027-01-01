-- Three more workings, from the item sales and the bills. Run by the refresh only.

-- Bacon bought next to bacon rung up. Strips come from the register's own recipe lines ("4 Bacon", "8 Seasoned Bacon Default" and so on), so nothing is fitted.
-- rung = strips a visit over the latest item days on file (up to 14, holidays out), times the quarter's visits. bought = the distributor's bacon (product P10775).
-- A day counts as on file when the bacon, egg and cheese, which every store sells every day, is on it for enough stores.
-- Each store's dollars for each strip against the middle store of its state group, in each of the last two stretches of 91 days on their own.
-- usd = what it bought over the middle store's rate in the better of the two, over a year. Crumbled bacon is another product and is left out, and so is a store open less than 182 days.
create or replace function public.insight_bacon() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare v_to date; v_days date[]; v_out jsonb;
begin
  select least((select max(day) from ct_sales_day where net >= 100), (select max(invoice_date) from ct_order_lines where product_number = 'P10775' and invoice_date <= current_date)) into v_to;
  select array_agg(day order by day) into v_days from (select day from ct_items_day where day > (select max(day) from ct_items_day) - 30 and item = 'Bacon Egg & Cheese' and sched_holiday(day) is null group by day having count(*) >= 30 order by day desc limit 14) q;
  if v_to is null or v_days is null then return jsonb_build_object('allowed', true, 'to', null, 'stores', '[]'::jsonb); end if;
  with w(item, n) as (values ('4 Bacon', 4), ('2 Bacon', 2), ('4 Seasoned Bacon Default', 4), ('8 Seasoned Bacon Default', 8), ('2 Seasoned Bacon Default', 2), ('Add 4 Seasoned Bacon', 4), ('Extra Bacon', 2)),
  st as (select l.code c, case when l.state = 'IL' then 'IL' else 'Other' end g from ct_locations l where l.active and l.code <> '000000' and (select min(s.day) from ct_sales_day s where s.location_code = l.code and s.net >= 100) <= v_to - 182),
  id as materialized (select i.location_code c, i.day, sum(i.qty * w.n)::float8 strips from ct_items_day i join w using (item) where i.day = any (v_days) and not i.part group by 1, 2),
  i as (select c, sum(strips) strips, count(*) days from id group by 1),
  v as (select id.c, sum(s.checks)::float8 v from id join ct_sales_day s on s.location_code = id.c and s.day = id.day group by 1),
  q as (select location_code c, case when day > v_to - 91 then 1 else 2 end k, sum(checks)::float8 v from ct_sales_day where day > v_to - 182 and day <= v_to group by 1, 2),
  b as (select location_code c, case when invoice_date > v_to - 91 then 1 else 2 end k, sum(amount)::float8 a from ct_order_lines where product_number = 'P10775' and invoice_date > v_to - 182 and invoice_date <= v_to group by 1, 2),
  r as materialized (select st.c, st.g, q.k, b.a, i.strips / v.v * q.v strips, b.a / (i.strips / v.v * q.v) rate, i.days from st join i using (c) join v using (c) join q using (c) join b on b.c = st.c and b.k = q.k where i.strips > 0 and v.v > 0 and q.v > 0 and i.days >= 3),
  m as (select g, k, percentile_cont(0.5) within group (order by rate) m from r group by 1, 2),
  z as (select r.c, r.g, max(r.a) filter (where r.k = 1) a1, max(r.a) filter (where r.k = 2) a2, max(r.strips) filter (where r.k = 1) s1, max(r.rate / m.m) filter (where r.k = 1) x1, max(r.rate / m.m) filter (where r.k = 2) x2, max(m.m) filter (where r.k = 1) mid, max(r.days) days
        from r join m using (g, k) group by 1, 2 having count(*) = 2)
  select jsonb_build_object('allowed', true, 'from', v_to - 181, 'half', v_to - 90, 'to', v_to, 'item_days', to_jsonb(v_days),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', c, 'group', g, 'bought', round(a1::numeric), 'bought0', round(a2::numeric), 'usual', round((a1 / x1)::numeric), 'strips', round(s1::numeric), 'over', round((100 * (x1 - 1))::numeric, 1), 'over0', round((100 * (x2 - 1))::numeric, 1), 'item_days', days,
        'least', round((100 * (least(x1, x2) - 1))::numeric, 1), 'usd_year', round(((1 - 1 / least(x1, x2)) * (a1 + a2) * 2)::numeric)) order by least(x1, x2) desc), '[]'::jsonb) from z))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.insight_bacon() from public, anon, authenticated;

-- Menu prices next to the other stores in the same state. The latest seven item days that nine in ten stores have on file, holidays out. Price = what an item rang divided by how many.
-- The 30 items that ring the most. Each against the middle of the OTHER stores in the state; an item more than p_odd away is another kind of button (a refill, a special) and is left out.
-- index = what the store rang over what the same items would have rung at the middle prices. usd_year = that gap over a year, if just as many sell: an upper limit.
create or replace function public.insight_prices(p_odd numeric) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare v_days date[]; v_out jsonb;
begin
  select array_agg(day order by day) into v_days from (select day from ct_items_day where day > (select max(day) from ct_items_day) - 30 and item = 'Bacon Egg & Cheese' and not part and sched_holiday(day) is null group by day having count(*) >= 0.9 * (select count(*) from ct_sales_day where net >= 100 and day = (select max(day) from ct_items_day)) order by day desc limit 7) q;
  if v_days is null then return jsonb_build_object('allowed', true, 'days', '[]'::jsonb, 'stores', '[]'::jsonb); end if;
  with a as materialized (select i.location_code c, l.state st, i.item, sum(i.qty)::float8 q, sum(i.amount)::float8 a, count(distinct i.day) d from ct_items_day i join ct_locations l on l.code = i.location_code
        where i.day = any (v_days) and not i.part and i.amount > 0 and i.qty > 0 and l.active group by 1, 2, 3),
  t as (select item, sum(a) a from a group by 1 order by 2 desc limit 30),
  p as materialized (select a.*, a.a / a.q p from a join t using (item) where a.q >= 3),
  m as materialized (select p.c, p.st, p.item, p.q, p.a, p.p, percentile_cont(0.5) within group (order by o.p) mid, count(*) peers from p join p o on o.item = p.item and o.st = p.st and o.c <> p.c group by 1, 2, 3, 4, 5, 6),
  u as materialized (select *, p / mid - 1 gap, (p - mid) * q * 365 / cardinality(v_days) usd from m where peers >= 2 and mid > 0 and abs(p / mid - 1) <= p_odd),
  s as (select c, st, sum(a) a, sum(mid * q) w, sum(usd) usd, count(*) n, count(*) filter (where gap <= -0.02) low from u group by 1, 2 having count(*) >= 15)
  select jsonb_build_object('allowed', true, 'days', to_jsonb(v_days), 'items', (select jsonb_agg(item order by a desc) from t),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', c, 'state', st, 'index', round((100 * (a / w - 1))::numeric, 1), 'usd_year', round(usd::numeric), 'items', n, 'low', low,
        'lines', case when a / w - 1 <= -0.01 then (select jsonb_agg(jsonb_build_array(x.item, round(x.p::numeric, 2), round(x.mid::numeric, 2), round(x.usd::numeric)) order by x.usd) from (select * from u where u.c = s.c order by u.usd limit 8) x) end) order by a / w), '[]'::jsonb) from s))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.insight_prices(numeric) from public, anon, authenticated;

-- Limited-time Munchkins: the kitchen's Munchkins by week (Monday to Sunday), and what was rung up where a whole week of item sales is on file.
-- A limited flavor costs 15% or more above the cheapest that week; it counts as running when it is a twentieth of the week's pieces or more.
-- pairs: the latest whole item week with one or none running, against each later one with two or more, the same stores all along. extra = more cost less more sales at menu price, a week.
-- usd_low and usd_high: the smallest and the largest of those, times the weeks of the last 52 that had two or more.
create or replace function public.insight_munchkins() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare v_to date; v_out jsonb;
begin
  select max(day) into v_to from sup_order_lines where status = 'Invoiced' and category = 'Munchkins';
  if v_to is null then return jsonb_build_object('allowed', true, 'weeks', '[]'::jsonb); end if;
  with o as materialized (select location_code c, day - extract(isodow from day)::int + 1 wk, product, coalesce(invoiced, ordered)::float8 q, unit_price::float8 p from sup_order_lines where category = 'Munchkins' and status = 'Invoiced' and day > v_to - 430 and coalesce(invoiced, ordered) > 0 and unit_price > 0),
  f as (select wk, product, sum(q) q, sum(q * p) a, sum(q * p) / sum(q) p, count(distinct c) n from o group by 1, 2),
  fl as materialized (select f.*, f.p > 1.15 * min(f.p) over (partition by wk) lim, f.q >= 0.05 * sum(f.q) over (partition by wk) big from f),
  w as materialized (select wk, round(sum(q)) q, sum(a) a, coalesce(sum(a) filter (where lim), 0) la, count(*) filter (where lim and big) flavors, string_agg(regexp_replace(product, '\s*Munchkins?$', ''), ', ' order by a desc) filter (where lim and big) names, max(n) n from fl group by 1),
  it as materialized (select i.location_code c, i.day - extract(isodow from i.day)::int + 1 wk, sum(i.qty * substring(i.item from '^\d+')::int)::float8 q, sum(i.amount)::float8 a, count(distinct i.day) d from ct_items_day i where not i.part and i.item ~ '^(1|3|5|10|25|50) Munchkins?$' group by 1, 2 having count(distinct i.day) = 7),
  iw as (select wk from it group by 1 having count(*) >= 20),
  ba as (select w.wk from w join iw using (wk) where w.flavors <= 1 order by w.wk desc limit 1),
  la as (select w.wk from w join iw using (wk) where w.flavors >= 2 and w.wk > (select wk from ba)),
  al as (select c from it where wk in (select wk from ba union select wk from la) group by 1 having count(*) = 1 + (select count(*) from la)),
  cw as (select o.wk, sum(o.q * o.p) cost, sum(o.q) q from o join al using (c) where o.wk in (select wk from ba union select wk from la) group by 1),
  sw as (select it.wk, sum(it.a) sales, sum(it.q) q from it join al using (c) where it.wk in (select wk from ba union select wk from la) group by 1),
  pa as (select la.wk, c1.cost - c0.cost dc, s1.sales - s0.sales ds, c0.cost c0, c1.cost c1, c0.q p0, c1.q p1, s0.q r0, s1.q r1, s0.sales s0, s1.sales s1 from la join cw c1 on c1.wk = la.wk join sw s1 on s1.wk = la.wk cross join ba join cw c0 on c0.wk = ba.wk join sw s0 on s0.wk = ba.wk),
  n2 as (select count(*) n from w where flavors >= 2 and wk > v_to - 364)
  select jsonb_build_object('allowed', true, 'to', v_to, 'stores', (select count(*) from al), 'base', (select wk from ba), 'weeks_two', (select n from n2),
    'usd_low', (select round((min(dc - ds) * (select n from n2))::numeric) from pa), 'usd_high', (select round((max(dc - ds) * (select n from n2))::numeric) from pa),
    'pairs', (select coalesce(jsonb_agg(jsonb_build_object('week', wk, 'cost', round(c1::numeric), 'cost0', round(c0::numeric), 'sales', round(s1::numeric), 'sales0', round(s0::numeric), 'billed', round(p1::numeric), 'billed0', round(p0::numeric), 'rung', round(r1::numeric), 'rung0', round(r0::numeric), 'extra', round((dc - ds)::numeric)) order by wk), '[]'::jsonb) from pa),
    'weeks', (select jsonb_agg(jsonb_build_array(wk, q, round(a::numeric), round(la::numeric), flavors, names, n) order by wk) from w where wk > v_to - 371 and wk + 6 <= v_to))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.insight_munchkins() from public, anon, authenticated;
