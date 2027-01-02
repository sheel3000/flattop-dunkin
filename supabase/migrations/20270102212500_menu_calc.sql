-- PROFIT BY MENU ITEM, part 4: the sum for any days. Additive.
-- Every line sold on some days, with its parts, its share of the offers and its cost put on it. One store, or all together (then from the days already added up).
--   gross: rung up, with charges that belong to it. off: its share of the offers. now_, jul: dollars for all of them, in the eight parts
create or replace function public.menu_calc(p_from date, p_to date, p_store text default null)
returns table (item text, kind text, cat text, fam text, size text, rank integer, pieces numeric, pool text, q numeric, gross numeric, off numeric, now_ numeric[], jul numeric[], recipe boolean, missing text[])
language sql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '32MB' as $fn$
  with s as materialized (
    select case when k.grp like 'IL%' then 'IL' else 'IN' end area, k.item, sum(k.qty) q, sum(k.amount) a from item_days_kept k where p_store is null and k.day between p_from and p_to group by 1, 2
    union all select case when l.state = 'IL' then 'IL' else 'IN' end, i.item, sum(i.qty), sum(i.amount) from ct_items_day i join ct_locations l on l.code = i.location_code where p_store is not null and i.location_code = p_store and i.day between p_from and p_to group by 1, 2),
  j as materialized (select s.area, s.item, s.q, s.a, n.kind, n.pool, n.key, c.now_ c, c.jul y, coalesce(c.recipe, false) recipe, coalesce(c.missing, '{}') missing from s join menu_names n on n.item = s.item left join menu_costs c on c.area = s.area and c.item = s.item where s.q <> 0 or s.a <> 0),
  -- how much there is of each pool's items to share over
  d as materialized (select j.area, h.pool, sum(j.q * h.w) qw, sum(greatest(j.a, 0) * h.w) aw, sum(j.q) qn from j join menu_shares h on h.item = j.item where j.q > 0 group by 1, 2),
  -- a syrup goes to the drinks named after it first, a push for each unit of size, and the rest to every drink that takes one. Bagels and muffins go by the piece: not every flavor is rung
  p0 as (select j.*, case when j.key is null then 0 else least(1, coalesce(d.qw, 0) / nullif(j.q, 0)) end sh from j left join d on d.area = j.area and d.pool = 'k:' || j.key where j.kind = 'in' and j.q > 0),
  p1 as (select area, 'k:' || key pool, q * sh q, a * sh a, c, y from p0 where sh > 0 union all select area, pool, q * (1 - sh), a * (1 - sh), c, y from p0 where sh < 1),
  sup as materialized (select p1.area, p1.pool, case when p1.pool in ('bagel', 'muffin') then sum(p1.q) else max(d.qw) end dv, max(d.qw) qw, sum(p1.a) a, menu_sum(menu_times(p1.c, p1.q)) c, menu_sum(menu_times(p1.y, p1.q)) y from p1 join d on d.area = p1.area and d.pool = p1.pool where d.qw > 0 group by 1, 2),
  got as materialized (select j.area, j.item, sum(sup.a * j.q * h.w / sup.qw) a, menu_sum(menu_times(sup.c, j.q * h.w / sup.dv)) c, menu_sum(menu_times(sup.y, j.q * h.w / sup.dv)) y from j join menu_shares h on h.item = j.item join sup on sup.area = j.area and sup.pool = h.pool where j.kind = 'item' and j.q > 0 group by 1, 2),
  -- offers: an offer on more than one item is split by what each sells for
  o1 as materialized (select j.area, j.item, -j.a amt, x.pool from j cross join lateral unnest(string_to_array(j.pool, ',')) x(pool) where j.kind = 'offer' and j.a < 0),
  o2 as (select o1.area, o1.amt, case when coalesce(d.aw, 0) > 0 then o1.pool else 'o:all' end pool, coalesce(d.aw / nullif(d.qw, 0), 1) pr, sum(coalesce(d.aw / nullif(d.qw, 0), 1)) over (partition by o1.area, o1.item) prs from o1 left join d on d.area = o1.area and d.pool = o1.pool),
  o3 as materialized (select area, pool, sum(amt * pr / prs) amt from o2 group by 1, 2),
  offs as materialized (select j.area, j.item, sum(o3.amt * j.a * h.w / d.aw) amt from j join menu_shares h on h.item = j.item and h.pool like 'o:%' join o3 on o3.area = j.area and o3.pool = h.pool join d on d.area = j.area and d.pool = h.pool where j.a > 0 and j.q > 0 group by 1, 2)
  select j.item, n.kind, n.cat, n.fam, n.size, n.rank, n.pieces, n.pool, sum(j.q), sum(j.a + coalesce(g.a, 0)), sum(coalesce(f.amt, 0)), menu_add(menu_sum(menu_times(j.c, j.q)), menu_sum(g.c)), menu_add(menu_sum(menu_times(j.y, j.q)), menu_sum(g.y)), bool_and(j.recipe or g.item is not null), (select coalesce(array_agg(distinct v), '{}') from unnest(array_agg(array_to_string(j.missing, '|'))) w, unnest(string_to_array(nullif(w, ''), '|')) v)
  from j join menu_names n on n.item = j.item left join got g on g.area = j.area and g.item = j.item left join offs f on f.area = j.area and f.item = j.item group by 1, 2, 3, 4, 5, 6, 7, 8
$fn$;
revoke all on function public.menu_calc(date, date, text) from public, anon, authenticated;
grant execute on function public.menu_calc(date, date, text) to service_role;
