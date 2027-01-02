-- Donuts > Orders > Suggested: the order built kind by kind, and the test that counts a flavor running out. Additive: new functions, one table, settings; donut_suggest_make() and donut_test_make() are changed in place.
-- NOTHING HERE PLACES, CHANGES OR SENDS AN ORDER. docs/donut_types.md has the whole story.
--
-- Why: a day can have plenty of donuts left and still be out of sprinkles. The first test looked at the total only and never saw that. With flavors counted, the first version saved far less than its card said.
--   donut_mix(to)            what people ask for by flavor: a store's own picks (half as much every 28 days back), leaning on all stores as if they were 240 more picks
--   donut_kinds(rows, to)    DONUTS: from what a store is expected to sell to packs by flavor. Pack by pack to the kind where the next dozen is worth most, until the next one isn't worth its price
--   donut_split(rows, to)    still splits Munchkins, as they are split today: nothing has beaten that yet
--   donut_type_test()        the order as it came, the first version, a plain rule and this one, with what each kind would have left and run short
insert into public.donut_suggest_set (k, v, says) values
  ('lean', 240, 'How many picks all stores together count for next to a store''s own when its flavors are split'),
  ('kind_swing', 0.165, 'How much one flavor swings from day to day beyond chance. Measured on the picks of December 3 to 17, 2026'),
  ('take_another', 0.25, 'When a flavor is out, the share of people the order counts on to take another one. Picked on December 9 to 17, 2026. Nobody has measured it'),
  ('score_another', 0.5, 'The same share in the test''s score'),
  ('own_order', 0.5, 'How strongly the store''s own order for that day moves the donut forecast when it is on file and not its usual: 0 not at all')
on conflict (k) do nothing;

-- Pieces a kind runs short on a day when m are wanted, give or take s, and h are there
create or replace function public.donut_short(m float8, s float8, h float8) returns float8 language sql immutable set search_path to '' as $fn$
  select case when s <= 0 or abs(h - m) > 7 * s then greatest(m - h, 0) else s * (exp(-power((h - m) / s, 2) / 2) / 2.506628274631 - (h - m) / s * 0.5 * (1 - erf((h - m) / s / 1.414213562373))) end $fn$;

-- Kinds the register can't be read for: no button (Choc Frosted Cake, Da Donut, Bud's Special and other custom ones), or one that many stores never press. They keep the share they have in the order.
-- pop: the share of picks a kind has at the stores that carry it. seen: picks behind it, all stores. Coffee rolls and fritters have a price button and are nearly always named, so their picks are brought down to the share at which donuts are
create or replace function public.donut_mix(p_to date) returns table (c text, p text, own numeric, own_all numeric, pop numeric, seen numeric) language sql stable security definer set search_path to 'public' set jit to off set enable_nestloop to off as $fn$
  with d as materialized (select r.location_code c, r.day, r.picks, r.picked / nullif(r.donuts, 0) rate, power(0.5, (p_to - r.day) / donut_set('half_life')) w1, power(0.5, (p_to - r.day) / 60.0) w2 from donut_register_days r where r.day <= p_to and r.day > p_to - 120 and donut_special(r.day) is null),
  rt as (select d.c, avg(rate) r from d group by 1),
  k as materialized (select d.c, x.key p, sum(x.value::numeric * d.w1 * case when x.key in ('Coffee Roll', 'Fritter') then rt.r else 1 end) n1, sum(x.value::numeric * d.w2 * case when x.key in ('Coffee Roll', 'Fritter') then rt.r else 1 end) n2, sum(x.value::numeric) n
    from d join rt using (c) cross join lateral jsonb_each_text(d.picks) x where x.key not in ('Chocolate Frosted', 'Strawberry Frosted') group by 1, 2),
  s as materialized (select k.c, sum(n1) n1, sum(n2) n2 from k group by 1),
  ca as materialized (select distinct o.location_code c, o.product p from sup_order_lines o join (select distinct d.c, d.day from d) z on z.c = o.location_code and z.day = o.day where o.invoiced > 0 and donut_group(o.category) = 'Donuts'),
  po as materialized (select ca.p, sum(s.n2) base from ca join s using (c) group by 1),
  kp as materialized (select k.p, sum(k.n2) n2, sum(k.n) n from k group by 1)
  select s.c, po.p, coalesce(k.n1, 0), s.n1, (kp.n2 + 1) / (po.base + 5), kp.n from s cross join po join kp on kp.p = po.p left join k on k.c = s.c and k.p = po.p $fn$;

-- p_rows: [{ i, c, ud (the day its kinds are taken from), day, mean, spread, cs (what one short costs), floor (never under this) }]
-- lines: as from donut_split, and for each kind want (pieces it is likely to sell), left and short with this order, left_now and short_now with what it takes now
create or replace function public.donut_kinds(p_rows jsonb, p_to date) returns table (i int, lines jsonb, pieces numeric, short numeric, short_now numeric, left_ numeric, left_now numeric) language sql stable security definer set search_path to 'public' set jit to off set enable_nestloop to off set work_mem to '64MB' as $fn$
  with z as materialized (select donut_set('lean') lean, donut_set('kind_swing') sw, donut_set('take_another') tk),
  w as materialized (select (r.v->>'i')::int i, r.v->>'c' c, (r.v->>'ud')::date ud, (r.v->>'day')::date d, (r.v->>'mean')::float8 mean, (r.v->>'spread')::float8 sp, (r.v->>'cs')::float8 cs, (r.v->>'floor')::float8 fl from jsonb_array_elements(p_rows) r(v)),
  packs as materialized (select e.key pc, (e.value->>'pack')::numeric pack from kept_answers k, jsonb_each(k.answer) e where k.k = 'donut_packs'),
  raw as materialized (select o.location_code c, o.day ud, o.product_code pc, max(o.product) p, max(o.category) cat, sum(o.starting) st, sum(o.invoiced) q, max(o.unit_price) price
    from (select distinct c, ud from w) k join sup_order_lines o on o.location_code = k.c and o.day = k.ud where donut_group(o.category) = 'Donuts' group by 1, 2, 3 having sum(o.invoiced) > 0),
  pr as materialized (select product_code pc, max(unit_price) price from sup_order_lines where day > p_to - 21 group by 1),
  tp as materialized (select location_code c, product_code pc, max(product) p, max(category) cat, max(start_day) a, max(coalesce(end_day, 'infinity'::date)) z, array[max(mon), max(tue), max(wed), max(thu), max(fri), max(sat), max(sun)] q from sup_order_templates where donut_group(category) = 'Donuts' group by 1, 2),
  ol as materialized (
    select w.*, raw.pc, raw.p, raw.cat, raw.st, raw.q, raw.price, case when tp.z < w.d then tp.z end over_, false new_ from w join raw on raw.c = w.c and raw.ud = w.ud left join tp on tp.c = w.c and tp.pc = raw.pc
    union all select w.*, tp.pc, tp.p, tp.cat, tp.q[extract(isodow from w.d)::int], 0, pr.price, null, true from w join tp on tp.c = w.c left join pr on pr.pc = tp.pc
      where tp.a > w.ud and tp.a <= w.d and tp.z >= w.d and tp.q[extract(isodow from w.d)::int] > 0 and not exists (select 1 from raw where raw.c = w.c and raw.ud = w.ud and raw.pc = tp.pc)),
  mx as materialized (select * from donut_mix(p_to)),
  ks as materialized (select * from donut_kind_sold(p_to)),
  ps as materialized (select r.location_code c, x.key p, sum(x.value::numeric) n from donut_register_days r cross join lateral jsonb_each_text(r.picks) x where r.day > p_to - 28 and r.day <= p_to group by 1, 2),
  l as materialized (select ol.*, coalesce(packs.pack, case ol.cat when 'Fancies' then 6 else 12 end)::float8 pack, greatest(ol.q, case when ol.new_ then ol.st else 0 end)::float8 q1, mx.own, mx.own_all, mx.pop, ks.sold, ps.n picked,
      case when ol.over_ is not null then 'over' when ks.sold is not null then 'counted' when ol.new_ or mx.pop is null or mx.seen < 200 then 'today' else 'picked' end src
    from ol left join packs on packs.pc = ol.pc left join mx on mx.c = ol.c and mx.p = ol.p left join ks on ks.c = ol.c and ks.product_code = ol.pc left join ps on ps.c = ol.c and ps.p = ol.p),
  s as materialized (select l.*, sum(q1) over (partition by i) qa, sum(q1) over (partition by i, src) qs, sum(pop) over (partition by i, src) popa, sum(own) over (partition by i, src) owna, sum(sold) over (partition by i, src) solda from l where src <> 'over'),
  v as materialized (select s.*, greatest(0.3, s.mean * case s.src when 'today' then s.q1 / s.qa when 'counted' then s.qs / s.qa * s.sold / nullif(s.solda, 0) else s.qs / s.qa * (s.own + z.lean * s.pop / s.popa) / (s.owna + z.lean) end) mu from s cross join z),
  u as materialized (select v.*, sqrt(power(v.sp * v.mu, 2) + power(z.sw * v.mu, 2) + v.mu) sd, v.cs * (1 - z.tk) + v.price worth from v cross join z),
  g as materialized (select u.i, u.pc, n, u.pack, u.fl, (donut_short(u.mu, u.sd, u.pack * (n - 1)) - donut_short(u.mu, u.sd, u.pack * n)) * u.worth / u.pack - u.price gain from u cross join generate_series(2, 40) n where n = 2 or u.pack * (n - 1) < u.mu + 4 * u.sd or u.pack * (n - 1) < u.fl),
  r as materialized (select g.*, sum(g.pack) over (partition by g.i order by g.gain desc, g.pc, g.n rows between unbounded preceding and current row) - g.pack before, m.a from g join (select i, sum(pack) a from u group by 1) m using (i)),
  e as (select i, pc, count(*) n from r where gain > 0 or before + a < fl - 0.001 group by 1, 2),
  x as materialized (select u.*, u.pack * (1 + coalesce(e.n, 0)) o, sqrt(power(z.sw * u.mu, 2) + u.mu) s0 from u cross join z left join e using (i, pc)),
  y as materialized (select x.*, donut_short(mu, s0, o) sh, donut_short(mu, s0, q::float8) shn from x)
  select i, jsonb_agg(j order by cat, p), sum(o)::numeric, round(sum(sh)::numeric, 1), round(sum(shn)::numeric, 1), round(sum(o - mu + sh)::numeric, 1), round(sum(q - mu + shn)::numeric, 1) from (
    select i, cat, p, o, mu, sh, shn, q, jsonb_strip_nulls(jsonb_build_object('code', pc, 'product', p, 'category', cat, 'pack', pack, 'price', price, 'standing', st, 'now', q, 'suggested', o, 'picked', picked, 'share', src, 'new', nullif(new_, false), 'want', round(mu::numeric, 1),
      'left', round((o - mu + sh)::numeric, 1), 'short', round(sh::numeric, 1), 'left_now', round((q - mu + shn)::numeric, 1), 'short_now', round(shn::numeric, 1))) j from y
    union all select i, cat, p, 0, 0, 0, 0, 0, jsonb_strip_nulls(jsonb_build_object('code', pc, 'product', p, 'category', cat, 'pack', pack, 'price', price, 'standing', st, 'now', q, 'suggested', 0, 'picked', picked, 'share', 'today', 'over', over_)) from l where src = 'over') q group by i $fn$;

create table if not exists public.donut_type_tests (
  location_code text not null, day date not null, times numeric not null, picks numeric not null, sold numeric not null, price numeric not null,
  own_order numeric, own_left numeric, own_short numeric, own_cost numeric, first_order numeric, first_left numeric, first_short numeric, first_cost numeric,
  plain_order numeric, plain_left numeric, plain_short numeric, plain_cost numeric, new_order numeric, new_left numeric, new_short numeric, new_cost numeric, kinds jsonb, made_at timestamptz not null default now(),
  primary key (location_code, day, times));
comment on table public.donut_type_tests is 'The donut test with flavors counted. An ESTIMATE: what people wanted of each kind is the store''s own picks over the scored days, spread over what it really rang up that day. Nobody counts what is left of a kind yet.';
alter table public.donut_type_tests enable row level security;
revoke all on table public.donut_type_tests from public, anon, authenticated;

-- own: the order as it came. first: the first version's total, split by picks. plain: the middle of the last 8 same weekdays and 20%, split as the store splits today. new: kind by kind.
-- The flavors are split from picks up to the day before score_from, so no scored day helps its own split. What was wanted: the store's picks on the scored days. Stores with under 100 picks there are left out
create or replace function public.donut_type_test() returns jsonb language plpgsql security definer set search_path to 'public' set jit to off set enable_nestloop to off set work_mem to '64MB' as $$
declare t timestamptz := clock_timestamp(); a date := to_date(donut_set('score_from')::int::text, 'YYYYMMDD'); tm numeric; v_all int := 0; v_got int; st numeric := donut_set('step_down'); ev float8 := donut_set('score_another'); sw float8 := donut_set('kind_swing');
begin
  foreach tm in array array[1, 2, 3]::numeric[] loop
    with b as materialized (select x.location_code c, x.day, x.sold, x.came, x.price, x.shown, x.mid20, x.expect, greatest(x.high - x.low, 0) / 2.56 / nullif(x.expect, 0) sp, tm * donut_set('short_donuts') cs, e.usual, e.usual_day ud, row_number() over (order by x.location_code, x.day)::int i,
          case when e.sold_out_same > 0 or e.sold_out_days >= donut_set('sold_out_often') * least(28, greatest(e.days_known, 1)) then e.usual else e.usual * (1 - st) end fl
        from donut_tests x join donut_expects e on e.location_code = x.location_code and e.day = x.day and e.grp = x.grp and e.lead = x.lead and not e.live
        where x.grp = 'Donuts' and x.lead = 1 and x.times = tm and x.step = st and x.day >= a and (x.why_out is null or x.why_out = 'may have sold out') and x.expect > 0),
    ln as materialized (select b.i, o.product p, max(o.category) cat, sum(o.invoiced)::float8 q, case max(o.category) when 'Fancies' then 6 else 12 end::float8 pack from b join sup_order_lines o on o.location_code = b.c and o.day = b.day where donut_group(o.category) = 'Donuts' group by 1, 2 having sum(o.invoiced) > 0),
    tr as materialized (select r.location_code c, x.key p, sum(x.value::numeric) n, avg(r.picked / nullif(r.donuts, 0)) rate from donut_register_days r cross join lateral jsonb_each_text(r.picks) x where r.day >= a and donut_special(r.day) is null and x.key not in ('Chocolate Frosted', 'Strawberry Frosted') group by 1, 2),
    od as materialized (select b.c, ln.p, count(*) n from ln join b using (i) group by 1, 2),
    rd as materialized (select tr.c, tr.p, tr.n * case when tr.p in ('Coffee Roll', 'Fritter') then tr.rate else 1 end / od.n r, tr.n from tr join od using (c, p)),
    tn as materialized (select c, sum(n) n from rd group by 1),
    sh as materialized (select ln.*, b.c, rd.r, sum(ln.q) over (partition by i) qa, sum(ln.q) filter (where rd.r is not null) over (partition by i) qr, sum(rd.r) over (partition by i) ra from ln join b using (i) left join rd on rd.c = b.c and rd.p = ln.p),
    mu as materialized (select sh.*, greatest(0.3, b.sold * case when sh.r is null then sh.q / sh.qa else sh.qr / sh.qa * sh.r / sh.ra end)::float8 mu from sh join b using (i) join tn on tn.c = sh.c and tn.n >= 100),
    nw as materialized (select * from donut_kinds((select jsonb_agg(jsonb_build_object('i', b.i, 'c', b.c, 'ud', b.day, 'day', b.day, 'mean', b.expect, 'spread', b.sp, 'cs', b.cs, 'floor', b.fl)) from b join tn using (c) where tn.n >= 100), a - 1)),
    nl as materialized (select nw.i, x->>'product' p, sum((x->>'suggested')::float8) o from nw cross join lateral jsonb_array_elements(nw.lines) x group by 1, 2),
    sp as materialized (select s.i, x->>'product' p, sum((x->>'suggested')::float8) o from donut_split((select jsonb_agg(jsonb_build_object('c', b.c, 'g', 'Donuts', 'ud', b.day, 't', b.shown, 'day', b.day) order by b.i) from b), a - 1) s cross join lateral jsonb_array_elements(s.lines) x group by 1, 2),
    px as materialized (select mu.i, mu.p, mu.pack, m, sum(mu.pack) over (partition by mu.i order by mu.q / (mu.pack * (m - 0.5)) desc, mu.p, m rows between unbounded preceding and current row) - mu.pack before, greatest(0, b.mid20 - k0.a) more from mu join b using (i) join (select i, sum(pack) a from mu group by 1) k0 using (i) cross join generate_series(2, 30) m where mu.pack * (m - 1) < mu.q * 1.6 + 12),
    pl as materialized (select mu.i, mu.p, mu.pack * (1 + count(px.m)) o from mu left join px on px.i = mu.i and px.p = mu.p and px.before < px.more - 6 group by 1, 2, mu.pack),
    al as materialized (select mu.i, mu.p, mu.pack pack_, mu.mu, sqrt(power(sw * mu.mu, 2) + mu.mu) s, mu.q o1, sp.o o2, pl.o o3, nl.o o4 from mu left join sp using (i, p) left join pl using (i, p) left join nl using (i, p)),
    f as materialized (select al.i, v.k, sum(v.o) o, sum(donut_short(al.mu, al.s, v.o)) sh, sum(al.mu) m, jsonb_object_agg(al.p, jsonb_build_array(round(al.mu::numeric, 1), v.o)) ks from al cross join lateral (values (1, al.o1), (2, coalesce(al.o2, al.pack_)), (3, al.o3), (4, coalesce(al.o4, al.pack_))) v(k, o) group by 1, 2),
    c as materialized (select f.i, f.k, f.o, f.ks, b.cs, b.price, greatest(0, f.m - f.o) + (f.sh - greatest(0, f.m - f.o)) * (1 - ev) s, f.o - f.m lo from f join b using (i))
    insert into donut_type_tests as q (location_code, day, times, picks, sold, price, own_order, own_left, own_short, own_cost, first_order, first_left, first_short, first_cost, plain_order, plain_left, plain_short, plain_cost, new_order, new_left, new_short, new_cost, kinds, made_at)
    select b.c, b.day, tm, tn.n, b.sold, b.price, c1.o, c1.lo + c1.s, c1.s, (c1.lo + c1.s) * b.price + c1.s * b.cs, c2.o, c2.lo + c2.s, c2.s, (c2.lo + c2.s) * b.price + c2.s * b.cs, c3.o, c3.lo + c3.s, c3.s, (c3.lo + c3.s) * b.price + c3.s * b.cs, c4.o, c4.lo + c4.s, c4.s, (c4.lo + c4.s) * b.price + c4.s * b.cs,
      case when tm = 1 then (select jsonb_object_agg(x.key, x.value || jsonb_build_array((c4.ks->x.key->>1)::numeric)) from jsonb_each(c1.ks) x) end, now()
    from b join tn on tn.c = b.c join c c1 on c1.i = b.i and c1.k = 1 join c c2 on c2.i = b.i and c2.k = 2 join c c3 on c3.i = b.i and c3.k = 3 join c c4 on c4.i = b.i and c4.k = 4
    on conflict (location_code, day, times) do update set picks = excluded.picks, sold = excluded.sold, price = excluded.price, own_order = excluded.own_order, own_left = excluded.own_left, own_short = excluded.own_short, own_cost = excluded.own_cost, first_order = excluded.first_order, first_left = excluded.first_left, first_short = excluded.first_short, first_cost = excluded.first_cost,
      plain_order = excluded.plain_order, plain_left = excluded.plain_left, plain_short = excluded.plain_short, plain_cost = excluded.plain_cost, new_order = excluded.new_order, new_left = excluded.new_left, new_short = excluded.new_short, new_cost = excluded.new_cost, kinds = excluded.kinds, made_at = excluded.made_at;
    get diagnostics v_got = row_count; v_all := v_all + v_got;
  end loop;
  return jsonb_build_object('rows', v_all, 'from', a, 'mix_to', a - 1, 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;
revoke all on function public.donut_short(float8, float8, float8), public.donut_mix(date), public.donut_kinds(jsonb, date), public.donut_type_test() from public, anon, authenticated;
grant execute on function public.donut_short(float8, float8, float8), public.donut_mix(date), public.donut_kinds(jsonb, date), public.donut_type_test() to service_role;
