-- Donuts > Orders > Suggested, part 3: the order by flavor, the morning job, the score, and what the page reads. Additive only. Nothing here places, changes or sends an order.
-- Needs 20270102120500_donut_suggest_rules.sql.

-- What sold by kind from opening and closing counts, for stores with two weeks or more of it (branch counts makes donut_sold_days). Nothing until then
create or replace function public.donut_kind_sold(p_to date) returns table (c text, product_code text, days int, sold numeric) language plpgsql stable security definer set search_path to 'public' as $$
begin
  if to_regprocedure('public.donut_sold_days(date,date,text)') is null then return; end if;
  return query execute 'with d as (select * from donut_sold_days($1, $2, null) where sure and sold is not null), n as (select location_code, count(distinct day)::int n from d group by 1 having count(distinct day) >= 14)
    select d.location_code, d.product_code, n.n, sum(d.sold * case when d.sold_out then 1.1 else 1 end) from d join n using (location_code) group by 1, 2, 3' using p_to - 27, p_to;
end $$;

-- An order by flavor. Every kind the store took on that weekday last time keeps one pack; what is left goes, pack by pack, to the kind that is shortest of its share.
-- The standing order in Supplyit has each kind's first and last day: a kind that is over by then is out (suggested 0), and one that starts by then and wasn't there last time comes in.
--   share  'counted': what sold by kind in the counts. 'picked': the flavors picked at the register in the last 28 days, leaning on today's share while they are few. 'today': the share it has now (Munchkins, and kinds the register never names)
-- "Chocolate" at the register could be three kinds, so Chocolate Frosted keeps today's share. Coffee rolls and fritters have their own button and are nearly always named, so their picks are brought down to the share at which donuts are.
create or replace function public.donut_split(p_rows jsonb, p_to date) returns table (i int, lines jsonb, pieces numeric) language sql stable security definer set search_path to 'public' set jit to off set enable_nestloop to off as $fn$
  with w as materialized (select r.ordinality::int i, r.v->>'c' c, r.v->>'g' g, (r.v->>'ud')::date ud, (r.v->>'t')::numeric t, (r.v->>'day')::date d from jsonb_array_elements(p_rows) with ordinality r(v, ordinality)),
  pk as (select answer from kept_answers where k = 'donut_packs'),
  packs as materialized (select e.key pc, (e.value->>'pack')::numeric pack from pk, jsonb_each(pk.answer) e),
  raw as materialized (select o.location_code c, o.day ud, donut_group(o.category) g, o.product_code pc, max(o.product) p, max(o.category) cat, sum(o.starting) st, sum(o.invoiced) q, max(o.unit_price) price
    from (select distinct c, ud from w) k join sup_order_lines o on o.location_code = k.c and o.day = k.ud where donut_group(o.category) is not null group by 1, 2, 3, 4 having sum(o.invoiced) > 0),
  pr as materialized (select product_code pc, max(unit_price) price from sup_order_lines where day > p_to - 21 group by 1),
  tp as materialized (select location_code c, product_code pc, max(product) p, max(category) cat, max(start_day) a, max(coalesce(end_day, 'infinity'::date)) z, array[max(mon), max(tue), max(wed), max(thu), max(fri), max(sat), max(sun)] q from sup_order_templates where donut_group(category) is not null group by 1, 2),
  ol as materialized (
    select w.i, w.c, w.g, w.t, raw.pc, raw.p, raw.cat, raw.st, raw.q, raw.price, case when tp.z < w.d then tp.z end over_, false new_ from w join raw on raw.c = w.c and raw.ud = w.ud and raw.g = w.g left join tp on tp.c = w.c and tp.pc = raw.pc
    union all select w.i, w.c, w.g, w.t, tp.pc, tp.p, tp.cat, tp.q[extract(isodow from w.d)::int], 0, pr.price, null, true from w join tp on tp.c = w.c and donut_group(tp.cat) = w.g left join pr on pr.pc = tp.pc
      where tp.a > w.ud and tp.a <= w.d and tp.z >= w.d and tp.q[extract(isodow from w.d)::int] > 0 and not exists (select 1 from raw where raw.c = w.c and raw.ud = w.ud and raw.pc = tp.pc)),
  pc as materialized (select r.location_code c, x.key p, sum(x.value::numeric) n from donut_register_days r cross join lateral jsonb_each_text(r.picks) x where r.day > p_to - 28 and r.day <= p_to group by 1, 2),
  rt as materialized (select location_code c, sum(picked) / nullif(sum(donuts), 0) r from donut_register_days where day > p_to - 28 and day <= p_to group by 1),
  ks as materialized (select * from donut_kind_sold(p_to)),
  l as materialized (select ol.*, coalesce(packs.pack, case ol.cat when 'Fancies' then 6 when 'Munchkins' then 120 else 12 end) pack, pc.n picked, case when ol.cat = 'Fancies' then pc.n * rt.r else pc.n end pn, ks.sold, case when ol.new_ then 'today' when ks.sold is not null then 'counted' when pc.n > 0 and ol.g = 'Donuts' and ol.p <> 'Chocolate Frosted' then 'picked' else 'today' end src
    from ol left join packs on packs.pc = ol.pc left join pc on pc.c = ol.c and pc.p = ol.p left join rt on rt.c = ol.c left join ks on ks.c = ol.c and ks.product_code = ol.pc),
  s as materialized (select l.*, greatest(l.q, case when l.new_ then l.st else 0 end) q1, sum(greatest(l.q, case when l.new_ then l.st else 0 end)) over (partition by i, src) qs, sum(case src when 'counted' then sold when 'picked' then pn end) over (partition by i, src) ps, case src when 'counted' then 0 when 'picked' then 100 end m from l where over_ is null),
  v as materialized (select s.*, case when src = 'today' then q1 else qs * (case src when 'counted' then sold else pn end + m * q1 / qs) / (ps + m) end wt from s),
  mn as materialized (select i, sum(pack) a, greatest(0, ceil((max(t) - sum(pack)) / case max(g) when 'Donuts' then 12 else 120 end - 0.15)) * case max(g) when 'Donuts' then 12 else 120 end more from v group by 1),
  x as (select v.i, v.pc, v.pack, n, sum(v.pack) over (partition by v.i order by v.wt / (v.pack * (n - 0.5)) desc, v.pc, n rows between unbounded preceding and current row) - v.pack before from v join mn on mn.i = v.i cross join generate_series(2, 60) n where v.pack * (n - 1) <= mn.more + v.pack),
  e as (select x.i, x.pc, count(*) n from x join mn using (i) where x.before < mn.more - 0.001 group by 1, 2)
  select l.i, jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code', l.pc, 'product', l.p, 'category', l.cat, 'pack', l.pack, 'price', l.price, 'standing', l.st, 'now', l.q, 'suggested', case when l.over_ is null then l.pack * (1 + coalesce(e.n, 0)) else 0 end, 'picked', l.picked, 'share', l.src, 'over', l.over_, 'new', nullif(l.new_, false))) order by l.cat, l.p),
    sum(case when l.over_ is null then l.pack * (1 + coalesce(e.n, 0)) else 0 end)
  from l left join e on e.i = l.i and e.pc = l.pc group by 1 $fn$;

-- This morning's suggestions for the next six days, at one, two and three times the cost of running short. A day that has come is never written again
create or replace function public.donut_suggest_make() returns jsonb language plpgsql security definer set search_path to 'public' set jit to off as $$
declare t date := (now() at time zone 'America/Chicago')::date; i int; n int := 0; k int; tm numeric; st numeric := donut_set('step_down'); reg date := (select max(day) from (select day from donut_register_days group by 1 having count(*) >= 20) x);
begin
  for i in 1..6 loop
    insert into donut_expects as x (location_code, day, grp, lead, live, known_to, days_known, same_days, visits, per100, expect, move, move_why, last_sold, mid_sold, sold_low, sold_high, lefts, sold_out_days, sold_out_same, counts, usual_day, usual, standing, kinds, smallest, price, made_at)
    select e.c, e.day, e.grp, i, true, e.known_to, e.days_known, e.same_days, e.visits, e.per100, e.expect, e.move, e.move_why, e.last_sold, e.mid_sold, e.sold_low, e.sold_high, e.lefts, e.sold_out_days, e.sold_out_same, e.counts, e.usual_day, e.usual, e.standing, e.kinds, e.smallest, e.price, now() from donut_expect(t + i, t + i, i) e
    on conflict (location_code, day, grp, lead, live) do update set days_known = excluded.days_known, same_days = excluded.same_days, visits = excluded.visits, per100 = excluded.per100, expect = excluded.expect, move = excluded.move, move_why = excluded.move_why, last_sold = excluded.last_sold, mid_sold = excluded.mid_sold,
      sold_low = excluded.sold_low, sold_high = excluded.sold_high, lefts = excluded.lefts, sold_out_days = excluded.sold_out_days, sold_out_same = excluded.sold_out_same, counts = excluded.counts, usual_day = excluded.usual_day, usual = excluded.usual, standing = excluded.standing, kinds = excluded.kinds, smallest = excluded.smallest, price = excluded.price, made_at = excluded.made_at;
  end loop;
  foreach tm in array array[1, 2, 3]::numeric[] loop
    with o as materialized (select r.*, e.usual_day ud, e.known_to, e.days_known, e.same_days, e.visits, e.per100, e.move, e.move_why, e.sold_low, e.sold_high, e.lefts, e.usual, e.standing stand, e.kinds, e.smallest, row_number() over (order by r.c, r.day, r.grp) i
        from donut_order_rows(t + 1, t + 6, tm, st) r join donut_expects e on e.location_code = r.c and e.day = r.day and e.grp = r.grp and e.lead = r.lead and e.live where r.live and r.lead = r.day - t),
      -- a named day keeps what the store takes now as the least: one year of them says too little to go under it
      a as materialized (select o.*, case when donut_special(o.day) is not null and coalesce(o.move, 0) > -20 then greatest(o.need, o.usual) else o.need end tt from o),
      s as materialized (select * from donut_split((select jsonb_agg(jsonb_build_object('c', a.c, 'g', a.grp, 'ud', a.ud, 't', a.tt, 'day', a.day) order by a.i) from a), t - 1))
    insert into donut_suggestions as x (location_code, day, grp, lead, times, made_day, known_to, days_known, same_days, expect, low, high, visits, per100, move, move_why, sold_low, sold_high, lefts, usual, standing, kinds, smallest, price, suggested, rule, held, sure, lines, made_at)
    select a.c, a.day, a.grp, a.lead, tm, t, least(a.known_to, reg), a.days_known, a.same_days, a.expect, a.low, a.high, a.visits, a.per100, a.move, a.move_why, a.sold_low, a.sold_high, a.lefts, a.usual, a.stand, a.kinds, a.smallest, a.price, s.pieces, a.rule,
      case when a.tt > a.need then 'named day' else a.held end, case when donut_special(a.day) is not null or a.same_days < 3 then 'thin' when a.same_days >= 6 and a.spread <= 0.25 then 'good' else 'fair' end, s.lines, now()
    from a join s on s.i = a.i
    on conflict (location_code, day, grp, lead, times) do update set known_to = excluded.known_to, days_known = excluded.days_known, same_days = excluded.same_days, expect = excluded.expect, low = excluded.low, high = excluded.high, visits = excluded.visits, per100 = excluded.per100, move = excluded.move, move_why = excluded.move_why,
      sold_low = excluded.sold_low, sold_high = excluded.sold_high, lefts = excluded.lefts, usual = excluded.usual, standing = excluded.standing, kinds = excluded.kinds, smallest = excluded.smallest, price = excluded.price, suggested = excluded.suggested, rule = excluded.rule, held = excluded.held, sure = excluded.sure, lines = excluded.lines, made_at = excluded.made_at
      where x.day > t and x.made_day = t;
    get diagnostics k = row_count; n := n + k;
  end loop;
  return jsonb_build_object('rows', n, 'made_day', t, 'register_to', reg);
end $$;

-- The score: each suggestion against what came and what was rung up, once both are on file. Rows younger than two weeks are scored again, since a late load can move a day
create or replace function public.donut_suggest_score() returns integer language plpgsql security definer set search_path to 'public' as $$
declare n int; so numeric := donut_set('sold_out'); cd numeric := donut_set('short_donuts'); cm numeric := donut_set('short_munchkins');
begin
  update donut_suggestions s set came = q.q, sold = q.x, sold_out = q.x >= so * q.q, left_ours = greatest(s.suggested - q.x, 0), short_ours = greatest(q.x - s.suggested, 0), cost_ours = round(greatest(s.suggested - q.x, 0) * s.price + greatest(q.x - s.suggested, 0) * q.cs * s.times, 2),
    left_theirs = greatest(q.q - q.x, 0), short_theirs = greatest(q.x - q.q, 0), cost_theirs = round(greatest(q.q - q.x, 0) * s.price + greatest(q.x - q.q, 0) * q.cs * s.times, 2), scored_at = now()
  from (select g.location_code, g.day, g.grp, g.delivered q, case g.grp when 'Donuts' then r.donuts else r.munchkins end x, case g.grp when 'Donuts' then cd else cm end cs from donut_group_days g join donut_register_days r on r.location_code = g.location_code and r.day = g.day where g.delivered > 0) q
  where q.location_code = s.location_code and q.day = s.day and q.grp = s.grp and q.x > 0 and s.day < (now() at time zone 'America/Chicago')::date and (s.scored_at is null or s.day > (now() at time zone 'America/Chicago')::date - 14);
  get diagnostics n = row_count; return n;
end $$;

-- What the "How good is it" card says: the test on the days that count (from donut_suggest_set 'score_from', a date written as a number), by group, days ahead and cost of running short
create or replace function public.donut_test_make() returns jsonb language sql stable security definer set search_path to 'public' set jit to off as $fn$
  with z as (select to_date(donut_set('score_from')::int::text, 'YYYYMMDD') a, donut_set('score_clean') = 1 clean),
  t as materialized (select x.*, x.times * donut_set(case x.grp when 'Donuts' then 'short_donuts' else 'short_munchkins' end) cs from donut_tests x cross join z where x.day >= z.a and x.step = donut_set('step_down')),
  ok as materialized (select * from t where why_out is null),
  l as materialized (select ok.location_code c, ok.day, ok.grp g, ok.lead, ok.times, v.r, v.o, greatest(v.o - ok.sold, 0) lf, greatest(ok.sold - v.o, 0) sh, greatest(v.o - ok.sold, 0) * ok.price + greatest(ok.sold - v.o, 0) * ok.cs u
    from ok cross join lateral (values ('shown', shown), ('model', model), ('standing', standing), ('last20', last20), ('last40', last40), ('mid20', mid20), ('mid40', mid40)) v(r, o)),
  b as materialized (select g, lead, times, c, r, sum(u) u, count(*) n, sum(o) o, sum(lf) lf, sum(sh) sh, count(*) filter (where sh > 0) sd from l group by 1, 2, 3, 4, 5),
  rl as (select b.g, b.lead, b.times, b.r, sum(b.n) n, sum(b.o) / sum(b.n) o, sum(b.lf) / sum(b.n) lf, sum(b.sh) / sum(b.n) sh, sum(b.sd)::numeric / sum(b.n) sd, sum(b.u) / sum(b.n) u, count(*) stores, count(*) filter (where s.u < b.u - 0.005) better, count(*) filter (where s.u > b.u + 0.005) worse
    from b join b s on s.g = b.g and s.lead = b.lead and s.times = b.times and s.c = b.c and s.r = 'shown' group by 1, 2, 3, 4)
  select jsonb_build_object('from', (select min(day) from ok), 'to', (select max(day) from ok), 'days', (select count(distinct day) from ok), 'clean', (select clean from z), 'history_from', (select min(day) from donut_register_days), 'history_days', (select count(distinct day) from donut_register_days),
    'out', (select coalesce(jsonb_object_agg(why_out, n), '{}') from (select why_out, count(*) n from t where why_out is not null and lead = 1 and times = 1 and grp = 'Donuts' group by 1) x),
    'rules', (select jsonb_agg(jsonb_build_object('g', g, 'lead', lead, 'times', times, 'rule', r, 'n', n, 'order', round(o), 'left', round(lf), 'short', round(sh, 1), 'short_days', round(100 * sd, 1), 'cost', round(u, 2), 'stores', stores, 'better', better, 'worse', worse) order by g, lead, times, r) from rl),
    'stores', (select jsonb_agg(jsonb_build_array(s.g, s.c, s.n, round(s.u / s.n, 2), round(st.u / st.n, 2), round(m.u / m.n, 2), round(s.sh / s.n, 1), s.sd) order by s.g, (st.u - s.u) / s.n desc) from b s join b st using (g, lead, times, c) join b m using (g, lead, times, c) where s.r = 'shown' and st.r = 'standing' and m.r = 'mid20' and s.lead = 1 and s.times = 1),
    'special', (select jsonb_agg(jsonb_build_object('g', grp, 'day', day, 'name', donut_special(day), 'n', n, 'sold', round(x), 'came', round(q), 'expect', round(e), 'suggested', round(o), 'short_days', sd) order by grp, day) from (select grp, day, count(*) n, avg(sold) x, avg(came) q, avg(expect) e, avg(greatest(shown, standing)) o, count(*) filter (where sold > greatest(shown, standing)) sd from t where why_out = 'special day' and sold > 0 and came > 0 and lead = 1 and times = 1 group by 1, 2) y)) $fn$;

-- The morning job. Also safe by hand at any time: select public.keep_donut_suggestions();
create or replace function public.keep_donut_suggestions() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz := clock_timestamp(); r jsonb := '{}'; a date; j jsonb;
begin
  -- store-days that came in by a late load and aren't worked out yet
  select min(i.day) into a from (select distinct location_code c, day from ct_items_day where day >= date '2026-09-01') i where i.c in (select code from sup_stores) and not exists (select 1 from donut_register_days d where d.location_code = i.c and d.day = i.day);
  if a is not null then r := r || jsonb_build_object('register_from', a, 'register_rows', donut_register_refresh(a)); end if;
  r := r || jsonb_build_object('group_days', donut_group_refresh(case when not exists (select 1 from donut_group_days) then date '2025-01-01' end));
  r := r || jsonb_build_object('test', donut_test(case when a is null then (select max(day) - 14 from donut_register_days) end));
  r := r || jsonb_build_object('made', donut_suggest_make(), 'scored', donut_suggest_score());
  j := donut_test_make();
  insert into kept_answers (k, answer, took_ms, made_at) values ('donut_test', j, extract(epoch from clock_timestamp() - t) * 1000, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return r || jsonb_build_object('ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;

-- ---- what the page reads, members only ----
-- Every store for one day. Without p_day: the next day. rows: [store, group, now, suggested, price, expect, low, high, sold low, sold high, rule, held, sure, smallest, kinds, same weekdays on file]
create or replace function public.dunkin_donut_suggest(p_day date default null, p_times numeric default 1) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare t date := (now() at time zone 'America/Chicago')::date; d date; r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  d := coalesce(p_day, (select min(day) from donut_suggestions where day > t), (select max(day) from donut_suggestions));
  select jsonb_build_object('allowed', true, 'day', d, 'today', t, 'times', p_times, 'holiday', donut_special(d), 'special', donut_special(d) is not null,
    'days', (select jsonb_agg(jsonb_build_object('day', x.day, 'name', donut_special(x.day)) order by x.day) from (select distinct day from donut_suggestions where day > t - 7) x),
    'made_at', (select max(made_at) from donut_suggestions where day = d), 'known_to', (select max(known_to) from donut_suggestions where day = d), 'orders_to', (select max(day) from donut_group_days),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(s.location_code, s.grp, s.usual, s.suggested, s.price, s.expect, s.low, s.high, s.sold_low, s.sold_high, s.rule, s.held, s.sure, s.smallest, s.kinds, s.same_days) order by s.location_code, s.grp), '[]')
      from (select distinct on (location_code, grp) * from donut_suggestions where day = d and times = p_times order by location_code, grp, lead) s),
    'names', (select jsonb_object_agg(s.code, coalesce(l.name, s.name)) from sup_stores s left join ct_locations l on l.code = s.code),
    'set', (select jsonb_object_agg(k, v) from donut_suggest_set), 'test', (select answer || jsonb_build_object('made_at', made_at) from kept_answers where k = 'donut_test'),
    'score', (select jsonb_build_object('from', min(day), 'to', max(day), 'rows', coalesce(jsonb_agg(jsonb_build_object('day', day, 'g', grp, 'stores', n, 'out', o, 'ours', a, 'theirs', b, 'sold', x, 'cost_ours', ca, 'cost_theirs', cb, 'short', sh) order by day desc, grp), '[]')) from (
      select day, grp, count(*) filter (where not sold_out) n, count(*) filter (where sold_out) o, round(sum(suggested) filter (where not sold_out)) a, round(sum(came) filter (where not sold_out)) b, round(sum(sold) filter (where not sold_out)) x, round(sum(cost_ours) filter (where not sold_out), 2) ca, round(sum(cost_theirs) filter (where not sold_out), 2) cb, count(*) filter (where not sold_out and short_ours > 0) sh
      from donut_suggestions where scored_at is not null and lead = 1 and times = p_times and day > t - 29 group by 1, 2) q),
    'question', (select jsonb_build_object('id', q.id, 'state', q.state, 'answer', q.answer) from store_questions q where q.seed = 'order-short')) into r;
  return r;
end $$;

-- One store's order sheet for one day
create or replace function public.dunkin_donut_suggest_store(p_store text, p_day date default null, p_times numeric default 1) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare t date := (now() at time zone 'America/Chicago')::date; d date; r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  d := coalesce(p_day, (select min(day) from donut_suggestions where day > t), (select max(day) from donut_suggestions));
  select jsonb_build_object('allowed', true, 'code', p_store, 'name', (select coalesce(l.name, s.name) from sup_stores s left join ct_locations l on l.code = s.code where s.code = p_store), 'day', d, 'today', t, 'holiday', donut_special(d),
    'days', (select jsonb_agg(jsonb_build_object('day', x.day, 'name', donut_special(x.day)) order by x.day) from (select distinct day from donut_suggestions where day > t - 7) x), 'orders_to', (select max(day) from donut_group_days where location_code = p_store),
    'groups', (select coalesce(jsonb_agg(to_jsonb(s) - 'location_code' order by s.grp), '[]') from (select distinct on (grp) * from donut_suggestions where location_code = p_store and day = d and times = p_times order by grp, lead) s),
    'kinds', (select jsonb_build_object('days', count(*), 'from', min(day), 'picks', (select jsonb_object_agg(k, n) from (select x.key k, round(sum(x.value::numeric)) n from donut_register_days g cross join lateral jsonb_each_text(g.picks) x where g.location_code = p_store and g.day > t - 29 group by 1) q)) from donut_register_days where location_code = p_store and day > t - 29),
    'score', (select coalesce(jsonb_agg(jsonb_build_array(day, grp, suggested, came, sold, sold_out, cost_ours, cost_theirs) order by day desc, grp), '[]') from donut_suggestions where location_code = p_store and scored_at is not null and lead = 1 and times = p_times and day > t - 29),
    'test', (select jsonb_object_agg(x->>0, x) from kept_answers k, jsonb_array_elements(k.answer->'stores') x where k.k = 'donut_test' and x->>1 = p_store)) into r;
  return r;
end $$;
revoke all on function public.donut_kind_sold(date), public.donut_split(jsonb, date), public.donut_suggest_make(), public.donut_suggest_score(), public.donut_test_make(), public.keep_donut_suggestions(), public.dunkin_donut_suggest(date, numeric), public.dunkin_donut_suggest_store(text, date, numeric) from public, anon, authenticated;
grant execute on function public.donut_kind_sold(date), public.donut_split(jsonb, date), public.donut_suggest_make(), public.donut_suggest_score(), public.donut_test_make(), public.keep_donut_suggestions() to service_role;
grant execute on function public.dunkin_donut_suggest(date, numeric), public.dunkin_donut_suggest_store(text, date, numeric) to authenticated;

-- What only people can answer. Asked already, and not asked again: order-cutoff, order-who, order-flavors, order-shelf, order-count
insert into public.store_questions (seed, kind, stores, question, why, live) values
  ('order-short', 'donuts', '{}', 'When a donut runs out, what do you lose: just that sale, or the drink with it?', 'This one answer moves a suggested order more than anything else. We count $1.60, the donut alone. With the drink it is two or three times that, and orders should stay fuller.', null),
  ('order-offers', 'donuts', '{}', 'Who knows ahead of time when a free donut offer is coming, and for which days?', 'Those days sell far more donuts. Nothing on file says they are coming.', null),
  ('order-big', 'donuts', '{}', 'Do big donut pre-orders get written down anywhere before the day?', 'An office order of ten dozen looks like a busy day, and the next order would be too high.', null),
  ('order-kinds', 'donuts', '{}', 'Could a slow store carry one kind fewer on slow days?', 'Every kind is at least one full pack: 12 donuts or 120 Munchkins. Many orders are already one pack of each, so only fewer kinds can bring them down.', null),
  ('order-over', 'donuts', '{}', 'How can a store ring up more donuts than the kitchen sent that day?', 'It happens on about 1 day in 25, and donuts were still selling at closing time. Yesterday''s donuts, a loan from another store, or a button that means something else?', null)
on conflict (seed) do nothing;
