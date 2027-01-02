-- Donut orders, version 3 as it will be tested (docs/donut_test_plan.md): a store's own standing order, trimmed. NOTHING HERE PLACES, CHANGES OR SENDS AN ORDER.
-- Takes the place of a draft (applied for an hour as donut_trim, never used): simpler, and no setting of ours is read. All its numbers stand in this function. Changing one makes a new version.
--   sheet       what the store took on its latest normal same weekday: not a named day, and not one it raised itself (its own change a tenth of its standing order or more). Kinds that have ended are out, kinds that have started are in
--   share       of what came, how much was rung up, day by day, over the last 8 weeks without named days, never counted over 1
--   MUNCHKINS   the main rule. Packs come off while the order stays at or over the sheet times the share that covers 79 days in 100, a pack of every kind stays, and no order drops more than a fifth (less). Needs 10 days. full_ is the same without the fifth, for reading
--   DONUTS      no general cut: nobody can tell which flavors run out. One exception: where a store never rang up 70% of its order on any day, and 14 days or more are on file, up to a tenth comes off in full packs
--   which pack  from the kind that comes in the most packs, and only a kind that came two packs or more in most of its last 4 same weekdays
--   more        one pack more where at least 2 of the last 4 same weekdays rang up 95% or more of what came. Which kind is the store's call
-- p_to: the last day known. p_day: one day to work out; without it the next seven from two days after p_to, one of each weekday
drop function if exists public.donut_trim(date, date, int);
create or replace function public.donut_trim(p_to date, p_day date default null)
returns table (c text, w int, day date, grp text, days int, share numeric, most numeric, usual_share numeric, base numeric, weeks jsonb, raised int, sheet_day date, kinds jsonb, less numeric, full_ numeric, more numeric, why text)
language sql stable security definer set search_path to 'public' set jit to off set enable_nestloop to off as $fn$
  with dy as materialized (select g::date d, extract(isodow from g)::int w from generate_series(coalesce(p_day, p_to + 2), coalesce(p_day, p_to + 8), interval '1 day') g),
  h as materialized (select g.location_code c, g.day, g.grp, extract(isodow from g.day)::int w, g.delivered q, v.x, coalesce(g.changed >= 0.1 * nullif(g.standing, 0), false) up
    from donut_group_days g join donut_register_days r on r.location_code = g.location_code and r.day = g.day cross join lateral (select case g.grp when 'Donuts' then r.donuts else r.munchkins end x) v
    where g.day <= p_to and g.day > p_to - 56 and g.delivered > 0 and v.x > 0 and donut_special(g.day) is null),
  s as materialized (select c, grp, count(*)::int n, percentile_cont(0.79) within group (order by least(1, x / q))::numeric sh, max(x / q) mx, sum(least(x, q)) / sum(q) us from h group by 1, 2),
  hd as materialized (select h.*, dy.d from h join dy using (w)),
  al as materialized (select c, grp, w, jsonb_agg(jsonb_build_array(day, q, round(x), up) order by day desc) weeks from (select hd.*, row_number() over (partition by c, grp, w order by day desc) rn from hd) z where rn <= 4 group by 1, 2, 3),
  r as materialized (select hd.*, row_number() over (partition by c, grp, w order by day desc) rn from hd where not up),
  wk as materialized (select c, grp, w, max(d) d, count(*)::int n, count(*) filter (where x >= 0.95 * q) hot, max(day) ud from r where rn <= 4 group by 1, 2, 3),
  ra as (select c, grp, w, count(*)::int k from hd where up and day > p_to - 28 group by 1, 2, 3),
  packs as materialized (select e.key pc, (e.value->>'pack')::numeric pack from kept_answers k, jsonb_each(k.answer) e where k.k = 'donut_packs'),
  ln as materialized (select r.c, r.grp, r.w, r.day, o.product_code pc, max(o.product) p, sum(o.invoiced) q, max(o.unit_price) price, coalesce(max(packs.pack), case max(o.category) when 'Munchkins' then 120 when 'Fancies' then 6 else 12 end) pack
    from r join sup_order_lines o on o.location_code = r.c and o.day = r.day and donut_group(o.category) = r.grp left join packs on packs.pc = o.product_code where r.rn <= 4 and o.invoiced > 0 group by 1, 2, 3, 4, 5),
  st as (select c, grp, w, pc, count(*) filter (where q >= 2 * pack) big from ln group by 1, 2, 3, 4),
  pr as materialized (select product_code pc, max(unit_price) price from sup_order_lines where day > p_to - 21 and day <= p_to group by 1),
  tp as materialized (select location_code c, donut_group(category) grp, product_code pc, max(product) p, max(category) cat, max(start_day) a, max(coalesce(end_day, 'infinity'::date)) z, array[max(mon), max(tue), max(wed), max(thu), max(fri), max(sat), max(sun)] q from sup_order_templates where donut_group(category) is not null group by 1, 2, 3),
  sh as materialized (
    select wk.c, wk.grp, wk.w, ln.pc, ln.p, ln.q, ln.price, ln.pack, 2 * st.big > wk.n can, false new_ from wk join ln on ln.c = wk.c and ln.grp = wk.grp and ln.w = wk.w and ln.day = wk.ud join st on st.c = ln.c and st.grp = ln.grp and st.w = ln.w and st.pc = ln.pc left join tp on tp.c = ln.c and tp.pc = ln.pc where coalesce(tp.z, 'infinity'::date) >= wk.d
    union all select wk.c, wk.grp, wk.w, tp.pc, tp.p, ceil(tp.q[wk.w] / k.pack) * k.pack, pr.price, k.pack, false, true from wk join tp on tp.c = wk.c and tp.grp = wk.grp left join pr on pr.pc = tp.pc left join packs on packs.pc = tp.pc cross join lateral (select coalesce(packs.pack, case tp.cat when 'Munchkins' then 120 when 'Fancies' then 6 else 12 end) pack) k
      where tp.a > wk.ud and tp.a <= wk.d and tp.z >= wk.d and tp.q[wk.w] > 0 and not exists (select 1 from ln where ln.c = wk.c and ln.grp = wk.grp and ln.w = wk.w and ln.day = wk.ud and ln.pc = tp.pc)),
  b as materialized (select sh.*, sum(sh.q) over (partition by sh.c, sh.grp, sh.w) base, s.n, s.sh, s.mx from sh join s using (c, grp)),
  m as materialized (select b.*, case when grp = 'Munchkins' and n >= 10 then base - greatest(sh, 0.8) * base when grp = 'Donuts' and n >= 14 and mx < 0.7 then 0.1 * base else 0 end rl, case when grp = 'Munchkins' and n >= 10 then base - sh * base else 0 end rf from b),
  pk as materialized (select m.c, m.grp, m.w, m.pc, m.pack, rl, rf, sum(m.pack) over (partition by m.c, m.grp, m.w order by i desc, m.q desc, m.pc rows unbounded preceding) cum from m cross join lateral generate_series(2, floor(m.q / m.pack)::int) i where m.can),
  o as (select c, grp, w, pc, coalesce(sum(pack) filter (where cum <= rl + 0.001), 0) l, coalesce(sum(pack) filter (where cum <= rf + 0.001), 0) f from pk group by 1, 2, 3, 4),
  z as (select m.c, m.grp, m.w, max(m.base) base, sum(coalesce(o.l, 0)) l, sum(coalesce(o.f, 0)) f,
      jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code', m.pc, 'product', m.p, 'pack', m.pack, 'price', m.price, 'now', m.q, 'less', nullif(coalesce(o.l, 0), 0), 'full', nullif(coalesce(o.f, 0), 0), 'new', nullif(m.new_, false))) order by m.q desc, m.p) kinds
    from m left join o on o.c = m.c and o.grp = m.grp and o.w = m.w and o.pc = m.pc group by 1, 2, 3),
  f as (select wk.*, z.base, z.l, z.f, z.kinds, case when wk.hot >= 2 and z.l = 0 then case wk.grp when 'Munchkins' then 120 else 12 end else 0 end a from wk join z using (c, grp, w))
  select f.c, f.w, f.d, f.grp, s.n, round(s.sh, 4), round(s.mx, 4), round(s.us, 4), f.base, al.weeks, coalesce(ra.k, 0), f.ud, f.kinds, f.l, f.f, f.a,
    case when f.a > 0 then 'sells out' when f.l > 0 then 'room' when s.n < case f.grp when 'Munchkins' then 10 else 14 end then 'few days' when f.grp = 'Donuts' then 'leave it' when s.sh > 0.8 then 'sells enough' when f.f > 0 then 'a fifth' else 'one pack a kind' end
  from f join s using (c, grp) join al using (c, grp, w) left join ra using (c, grp, w) $fn$;
revoke all on function public.donut_trim(date, date) from public, anon, authenticated;
grant execute on function public.donut_trim(date, date) to service_role;
