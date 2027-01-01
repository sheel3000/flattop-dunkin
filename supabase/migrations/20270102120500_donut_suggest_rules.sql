-- Donuts > Orders > Suggested, part 2: the demand, the order, and the test. Needs 20270102120000_donut_suggest_tables.sql. Nothing here places, changes or sends an order.
-- What a store will sell on a day, from what was on file the morning it is worked out, p_lead days ahead (known_to = the day before that morning).
--   visits   the middle one of the last 8 same weekdays' checks, moved halfway by how the last two weeks ran against theirs; with last year's change on a holiday that moved 5% or more, and snow of 1 in. or more when it is forecast
--   pieces   per check, newer days counting more, times the weekday (all stores' weekday, and the store's own as far as its days carry it)
-- A day that may have sold out counts for what was rung up and a tenth more, unless sales by hour show donuts selling to the end; where they stopped early, for what the hours after usually bring.
create or replace function public.donut_expect(p_from date, p_to date, p_lead int) returns table (c text, day date, grp text, known_to date, days_known int, same_days int, visits numeric, per100 numeric, expect numeric, move numeric, move_why text,
  last_sold numeric, mid_sold numeric, sold_low numeric, sold_high numeric, lefts jsonb, sold_out_days int, sold_out_same int, counts int, usual_day date, usual numeric, standing numeric, kinds int, smallest numeric, price numeric)
language sql stable security definer set search_path to 'public' set jit to off set enable_nestloop to off set work_mem to '64MB' as $fn$
  with z as materialized (select donut_set('half_life') hl, donut_set('own_weekday') kap, donut_set('sold_out') so, donut_set('days_needed') need),
  cal as materialized (select g::date d, extract(isodow from g)::int w, donut_special(g::date) sp from generate_series(p_from - 210, p_to, interval '1 day') g),
  st as materialized (select code c from sup_stores),
  gd as materialized (select g.location_code c, g.day d, g.grp g, g.standing, g.changed, g.delivered q, g.kinds, g.smallest, g.dollars, cal.w from donut_group_days g join cal on cal.d = g.day where cal.sp is null and g.day >= p_from - 130 and g.delivered > 0),
  ck as materialized (select s.location_code c, s.day d, s.checks n, cal.w from ct_sales_day s join cal on cal.d = s.day join st on st.c = s.location_code where cal.sp is null and s.net >= 100 and s.checks > 0),
  u as materialized (select c, d, percentile_cont(0.5) within group (order by n) n from (select st.c, cal.d, ck.n, row_number() over (partition by st.c, cal.d order by ck.d desc) r
      from st cross join cal join ck on ck.c = st.c and ck.w = cal.w and ck.d < cal.d and ck.d >= cal.d - 84 where cal.d >= p_from - 24) x where r <= 8 group by 1, 2),
  tg as materialized (select cal.d, cal.w, cal.sp, cal.d - p_lead - 1 k from cal where cal.d between p_from and p_to and (cal.d >= (now() at time zone 'America/Chicago')::date or exists (select 1 from donut_register_days r where r.day = cal.d))),
  tr as materialized (select u.c, tg.d, sum(ck.n) / nullif(sum(u.n), 0) t from tg join u on u.d > tg.k - 14 and u.d <= tg.k join ck on ck.c = u.c and ck.d = u.d group by 1, 2),
  cx as materialized (select x.code c, x.day d, case when x.holiday_move is not null then x.holiday_move when x.snow >= 1 and x.kind = 'ahead' then x.weather_move end mv, case when x.holiday_move is not null then x.holiday when x.snow >= 1 and x.kind = 'ahead' and x.weather_move is not null then 'snow' end why
      from day_contexts((select min(d) from tg where sp is not null or d >= (now() at time zone 'America/Chicago')::date), p_to) x where exists (select 1 from tg where sp is not null or d >= (now() at time zone 'America/Chicago')::date)),
  cn as materialized (select * from donut_counted(p_from - 130, p_to)),
  hr as materialized (select * from donut_stopped(p_from - 130, p_to)),
  rg as materialized (select r.location_code c, r.day d, cal.w, v.g, v.x, gd.q, ck.n, cn.pieces, hr.missed, coalesce(cn.pieces, gd.q - v.x) lft,
      case when cn.pieces is not null then cn.pieces <= 0.03 * gd.q when hr.missed is not null and v.g = 'Donuts' then hr.missed >= 0.03 else v.x >= z.so * gd.q end so,
      case when cn.pieces is not null then greatest(v.x, gd.q - cn.pieces - cn.pieces_out) else v.x end * case when cn.pieces is not null then 1 when hr.missed is not null and v.g = 'Donuts' then 1 / (1 - least(hr.missed, 0.5)) when v.x >= z.so * gd.q then 1.1 else 1 end y
    from donut_register_days r join cal on cal.d = r.day cross join z cross join lateral (values ('Donuts', r.donuts), ('Munchkins', r.munchkins)) v(g, x) join ck on ck.c = r.location_code and ck.d = r.day
      join gd on gd.c = r.location_code and gd.d = r.day and gd.g = v.g left join cn on cn.c = r.location_code and cn.day = r.day and cn.grp = v.g left join hr on hr.c = r.location_code and hr.day = r.day where cal.sp is null and v.x > 0 and r.day >= p_from - 130),
  hs as materialized (select tg.d t, tg.w tw, tg.k, rg.*, power(0.5, (tg.k - rg.d) / z.hl) wt from tg cross join z join rg on rg.d <= tg.k and rg.d > tg.k - 120),
  pw as materialized (select t, g, w, (sum(wt * y) / sum(wt * n)) / nullif(sum(sum(wt * y)) over (partition by t, g) / sum(sum(wt * n)) over (partition by t, g), 0) f from hs group by 1, 2, 3),
  a as materialized (select hs.c, hs.t, hs.g, sum(hs.wt * hs.y) / nullif(sum(hs.wt * hs.n * pw.f), 0) r, avg(hs.n * pw.f) m, count(*)::int days, count(*) filter (where hs.w = hs.tw)::int same,
      sum(hs.wt * hs.y) filter (where hs.w = hs.tw) y2, sum(hs.wt * hs.n * pw.f) filter (where hs.w = hs.tw) n2, count(*) filter (where hs.so and hs.d > hs.k - 28)::int so28, count(*) filter (where hs.so and hs.w = hs.tw and hs.d > hs.k - 35)::int so_same,
      count(*) filter (where hs.pieces is not null and hs.d > hs.k - 28)::int cnts from hs join pw on pw.t = hs.t and pw.g = hs.g and pw.w = hs.w group by 1, 2, 3),
  sm as materialized (select c, t, g, (array_agg(x order by d desc))[1] last_, percentile_cont(0.5) within group (order by x) filter (where r <= 8) mid, min(x) filter (where r <= 4) lo, max(x) filter (where r <= 4) hi, jsonb_agg(jsonb_build_array(d, round(q), round(x), round(lft), pieces is not null, so) order by d desc) filter (where r <= 4) lefts
    from (select hs.*, row_number() over (partition by c, t, g order by d desc) r from hs where w = tw) q group by 1, 2, 3),
  -- what the store takes now on that weekday: the latest one as it came, or the middle of the last four where it was changed that day
  us as materialized (select c, t, g, (array_agg(d order by d desc))[1] ud, case when (array_agg(changed order by d desc))[1] = 0 then (array_agg(q order by d desc))[1] else percentile_disc(0.5) within group (order by q) end q,
      (array_agg(standing order by d desc))[1] st, (array_agg(kinds order by d desc))[1] kinds, (array_agg(smallest order by d desc))[1] small, sum(dollars) / sum(q) price
    from (select gd.*, tg.d t, row_number() over (partition by gd.c, tg.d, gd.g order by gd.d desc) r from tg join gd on gd.w = tg.w and gd.d <= tg.k and gd.d > tg.k - 56) x where r <= 4 group by 1, 2, 3)
  select a.c, a.t, a.g, a.t - p_lead - 1, a.days, coalesce(a.same, 0), round(v.n::numeric, 1), round((100 * v.p)::numeric, 2), round((v.n * v.p)::numeric, 1), cx.mv, cx.why, sm.last_, sm.mid::numeric, sm.lo, sm.hi, sm.lefts, a.so28, a.so_same, a.cnts, us.ud, us.q, us.st, us.kinds, us.small, us.price
  from a cross join z join u on u.c = a.c and u.d = a.t left join tr on tr.c = a.c and tr.d = a.t left join cx on cx.c = a.c and cx.d = a.t left join sm on sm.c = a.c and sm.t = a.t and sm.g = a.g
    join us on us.c = a.c and us.t = a.t and us.g = a.g left join pw on pw.t = a.t and pw.g = a.g and pw.w = extract(isodow from a.t)::int
    cross join lateral (select u.n * (1 + 0.5 * (coalesce(tr.t, 1) - 1)) * (1 + coalesce(cx.mv, 0) / 100) n, a.r * coalesce(pw.f, 1) * (coalesce(a.y2, 0) + z.kap * a.m * a.r) / nullif(coalesce(a.n2 * a.r, 0) + z.kap * a.m * a.r, 0) p) v
  where a.days >= z.need $fn$;

-- From what a store is expected to sell to an order, for every row of donut_expects in the stretch. p_times: one piece short costs so many times the menu price. p_step: the most an order may drop at once.
--   spare    the forecasts' own misses up to known_to say how far a day can run over. The order covers the share of days at which one more piece left costs as much as one more short
--   packs    one of every kind the store takes that weekday, and full packs on top
--   need     the pieces behind it before packs, for the day a kind leaves or joins and one pack of each is another number
--   held     'sold out': never under what the store takes now. 'step': not more than p_step under it. 'smallest': one pack of each kind is already the whole order
--   plain    standing (as it is), last20 and last40 (the same weekday a week before and 20% or 40%), mid20 and mid40 (the middle of the last 8 and the same). Where one of them did better at that store on the test days known by then, it is shown instead
create or replace function public.donut_order_rows(p_from date, p_to date, p_times numeric, p_step numeric) returns table (c text, day date, grp text, lead int, live boolean, why_out text, sold numeric, came numeric, price numeric, expect numeric, low numeric, high numeric, spread numeric,
  rule text, held text, need numeric, shown numeric, model numeric, standing numeric, last20 numeric, last40 numeric, mid20 numeric, mid40 numeric)
language sql stable security definer set search_path to 'public' set jit to off set enable_nestloop to off set work_mem to '64MB' as $fn$
  with z as materialized (select donut_set('own_spread') ks, donut_set('sold_out_often') oft, donut_set('round_up') ru, donut_set('plain_needed') pn, donut_set('plain_better') pb, donut_set('counts_needed') cn, donut_set('sold_out') so),
  sp as materialized (select d, donut_special(d) sp from (select distinct day d from donut_expects) q),
  rg as materialized (select r.location_code c, r.day d, v.g, v.x from donut_register_days r cross join lateral (values ('Donuts', r.donuts), ('Munchkins', r.munchkins)) v(g, x)),
  cs as materialized (select g, p_times * donut_set(k) cs, lc from (values ('Donuts', 'short_donuts', 0.345), ('Munchkins', 'short_munchkins', 0.089)) v(g, k, lc)),
  e as materialized (select x.*, least(x.lead, 2) l2, case x.grp when 'Donuts' then 12 else 120 end pk, cs.cs, cs.lc, rg.x s, g.delivered q, g.standing st,
      case when sp.sp is not null then 'special day' when g.delivered is null or g.delivered = 0 then 'no delivery on file' when rg.x is null or rg.x = 0 then 'no register on file' when rg.x >= z.so * g.delivered then 'may have sold out' when x.last_sold is null then 'first such weekday' end out_
    from donut_expects x cross join z join cs on cs.g = x.grp join sp on sp.d = x.day left join rg on rg.c = x.location_code and rg.d = x.day and rg.g = x.grp
      left join donut_group_days g on g.location_code = x.location_code and g.day = x.day and g.grp = x.grp where x.expect > 0),
  m as materialized (select e.location_code c, e.day, e.grp, e.lead, least(e.s / e.expect - 1, 1.5) v from e where not e.live and e.out_ is null),
  kd as materialized (select distinct known_to k, grp, l2 from e where day between p_from and p_to),
  p0 as materialized (select kd.k, kd.grp, kd.l2, m.c, m.v from kd join m on m.grp = kd.grp and m.lead = kd.l2 and m.day <= kd.k and m.day > kd.k - 56),
  pv as materialized (select k, grp, l2, count(*) n, avg(v * v) s2 from p0 group by 1, 2, 3),
  sd as materialized (select p0.k, p0.grp, p0.l2, p0.c, sqrt((sum(p0.v * p0.v) + z.ks * pv.s2) / (count(*) + z.ks)) s from p0 join pv using (k, grp, l2) cross join z group by 1, 2, 3, 4, pv.s2, z.ks),
  zq as materialized (select p0.k, p0.grp, p0.l2, array[percentile_cont(0.1) within group (order by p0.v / sd.s), percentile_cont(0.9) within group (order by p0.v / sd.s), percentile_cont((cs.cs / (cs.lc + cs.cs))::float8) within group (order by p0.v / sd.s)] q
    from p0 join sd using (k, grp, l2, c) join cs on cs.g = p0.grp group by 1, 2, 3, cs.cs, cs.lc),
  o as materialized (select e.*, coalesce(sd.s, sqrt(pv.s2), case e.grp when 'Donuts' then 0.25 else 0.35 end) s_, case when pv.n >= 60 then zq.q else array[-1.1, 1.3, 0.95 + 0.35 * (p_times - 1) / p_times] end q_
    from e left join pv on pv.k = e.known_to and pv.grp = e.grp and pv.l2 = e.l2 left join sd on sd.k = e.known_to and sd.grp = e.grp and sd.l2 = e.l2 and sd.c = e.location_code left join zq on zq.k = e.known_to and zq.grp = e.grp and zq.l2 = e.l2 where e.day between p_from and p_to or not e.live),
  f as materialized (select o.*, sm.a small_, sm.a + greatest(0, ceil((o.expect * (1 + o.q_[3] * o.s_) - sm.a) / o.pk - (1 - z.ru))) * o.pk mo,
      sm.a + greatest(0, ceil((o.last_sold * 1.2 - sm.a) / o.pk)) * o.pk a20, sm.a + greatest(0, ceil((o.last_sold * 1.4 - sm.a) / o.pk)) * o.pk a40, sm.a + greatest(0, ceil((o.mid_sold * 1.2 - sm.a) / o.pk)) * o.pk m20, sm.a + greatest(0, ceil((o.mid_sold * 1.4 - sm.a) / o.pk)) * o.pk m40,
      o.sold_out_same > 0 or o.sold_out_days >= z.oft * least(28, greatest(o.days_known, 1)) keep_, case when o.counts >= z.cn then 0 else o.usual * (1 - p_step) end floor_
    from o cross join z cross join lateral (select least(o.smallest, o.usual) a) sm),
  h as materialized (select f.*, v.* from f cross join lateral (select greatest(mo, case when keep_ then usual else floor_ end) raw) w cross join lateral (select case when w.raw > mo then small_ + ceil((w.raw - small_) / pk - 0.001) * pk else mo end mh) v),
  w as materialized (select h.location_code c, h.day, h.grp, h.lead, sum(greatest(h.mh - h.s, 0) * h.price + greatest(h.s - h.mh, 0) * h.cs) mc, array[sum(greatest(h.st - h.s, 0) * h.price + greatest(h.s - h.st, 0) * h.cs), sum(greatest(h.a20 - h.s, 0) * h.price + greatest(h.s - h.a20, 0) * h.cs), sum(greatest(h.a40 - h.s, 0) * h.price + greatest(h.s - h.a40, 0) * h.cs),
      sum(greatest(h.m20 - h.s, 0) * h.price + greatest(h.s - h.m20, 0) * h.cs), sum(greatest(h.m40 - h.s, 0) * h.price + greatest(h.s - h.m40, 0) * h.cs)] pc from h where not h.live and h.out_ is null group by 1, 2, 3, 4),
  y as materialized (select h.location_code c, h.day, h.grp, h.lead, h.live, count(*) n, sum(w.mc) mc, array[sum(w.pc[1]), sum(w.pc[2]), sum(w.pc[3]), sum(w.pc[4]), sum(w.pc[5])] t
      from h join w on w.c = h.location_code and w.grp = h.grp and w.lead = h.l2 and w.day <= h.known_to where h.day between p_from and p_to group by 1, 2, 3, 4, 5),
  b as materialized (select y.c, y.day, y.grp, y.lead, y.live, (select i::int from unnest(y.t) with ordinality q(v, i) where y.n >= z.pn and v < y.mc * (1 - z.pb) order by v limit 1) r from y cross join z)
  select h.location_code, h.day, h.grp, h.lead, h.live, h.out_, h.s, h.q, h.price, h.expect, round(greatest(0, h.expect * (1 + h.q_[1] * h.s_))::numeric), round((h.expect * (1 + h.q_[2] * h.s_))::numeric), round(h.s_::numeric, 3),
    coalesce((array['standing', 'last20', 'last40', 'mid20', 'mid40'])[b.r], 'model'), case when x.v < y.g and h.keep_ then 'sold out' when x.v < y.g then 'step' when y.v <= h.small_ then 'smallest' end, case when y.v > h.small_ then y.v else greatest(y.g, round((case b.r when 1 then h.usual when 2 then h.last_sold * 1.2 when 3 then h.last_sold * 1.4 when 4 then h.mid_sold * 1.2 when 5 then h.mid_sold * 1.4 else h.expect * (1 + h.q_[3] * h.s_) end)::numeric)) end, y.v, h.mh, h.st, h.a20, h.a40, h.m20, h.m40
  from h left join b on b.c = h.location_code and b.day = h.day and b.grp = h.grp and b.lead = h.lead and b.live = h.live
    cross join lateral (select case b.r when 1 then h.usual when 2 then h.a20 when 3 then h.a40 when 4 then h.m20 when 5 then h.m40 else h.mo end v) x
    cross join lateral (select case when h.keep_ then h.usual else h.floor_ end g, case when x.v < case when h.keep_ then h.usual else h.floor_ end then h.small_ + ceil((case when h.keep_ then h.usual else h.floor_ end - h.small_) / h.pk - 0.001) * h.pk else x.v end v) y
  where h.day between p_from and p_to $fn$;

-- THE ONE COMMAND. select public.donut_test();  Works the whole test out again over every day with the register on file, one and two days ahead, at three costs of running short.
create or replace function public.donut_test(p_from date default null) returns jsonb language plpgsql security definer set search_path to 'public' set jit to off as $$
declare t timestamptz := clock_timestamp(); a date; b date; i int; n int; tot int := 0; tm numeric; r jsonb := '{}';
begin
  select min(day), max(day) into a, b from donut_register_days; a := greatest(a, coalesce(p_from, a));
  for i in 1..2 loop
    insert into donut_expects as x (location_code, day, grp, lead, live, known_to, days_known, same_days, visits, per100, expect, move, move_why, last_sold, mid_sold, sold_low, sold_high, lefts, sold_out_days, sold_out_same, counts, usual_day, usual, standing, kinds, smallest, price, made_at)
    select e.c, e.day, e.grp, i, false, e.known_to, e.days_known, e.same_days, e.visits, e.per100, e.expect, e.move, e.move_why, e.last_sold, e.mid_sold, e.sold_low, e.sold_high, e.lefts, e.sold_out_days, e.sold_out_same, e.counts, e.usual_day, e.usual, e.standing, e.kinds, e.smallest, e.price, now() from donut_expect(a, b, i) e
    on conflict (location_code, day, grp, lead, live) do update set known_to = excluded.known_to, days_known = excluded.days_known, same_days = excluded.same_days, visits = excluded.visits, per100 = excluded.per100, expect = excluded.expect, move = excluded.move, move_why = excluded.move_why, last_sold = excluded.last_sold, mid_sold = excluded.mid_sold,
      sold_low = excluded.sold_low, sold_high = excluded.sold_high, lefts = excluded.lefts, sold_out_days = excluded.sold_out_days, sold_out_same = excluded.sold_out_same, counts = excluded.counts, usual_day = excluded.usual_day, usual = excluded.usual, standing = excluded.standing, kinds = excluded.kinds, smallest = excluded.smallest, price = excluded.price, made_at = excluded.made_at;
    get diagnostics n = row_count; r := r || jsonb_build_object('expects_' || i, n, 'ms_' || i, round(extract(epoch from clock_timestamp() - t) * 1000));
  end loop;
  foreach tm in array array[1, 2, 3]::numeric[] loop
    insert into donut_tests as x (location_code, day, grp, lead, times, step, why_out, sold, came, price, expect, low, high, rule, shown, model, standing, last20, last40, mid20, mid40, made_at)
    select o.c, o.day, o.grp, o.lead, tm, donut_set('step_down'), o.why_out, o.sold, o.came, o.price, o.expect, o.low, o.high, o.rule, o.shown, o.model, o.standing, o.last20, o.last40, o.mid20, o.mid40, now() from donut_order_rows(a, b, tm, donut_set('step_down')) o where not o.live
    on conflict (location_code, day, grp, lead, times, step) do update set why_out = excluded.why_out, sold = excluded.sold, came = excluded.came, price = excluded.price, expect = excluded.expect, low = excluded.low, high = excluded.high, rule = excluded.rule, shown = excluded.shown, model = excluded.model, standing = excluded.standing,
      last20 = excluded.last20, last40 = excluded.last40, mid20 = excluded.mid20, mid40 = excluded.mid40, made_at = excluded.made_at;
    get diagnostics n = row_count; tot := tot + n;
  end loop;
  return r || jsonb_build_object('from', a, 'to', b, 'rows', tot, 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;
revoke all on function public.donut_expect(date, date, int), public.donut_order_rows(date, date, numeric, numeric), public.donut_test(date) from public, anon, authenticated;
grant execute on function public.donut_expect(date, date, int), public.donut_order_rows(date, date, numeric, numeric), public.donut_test(date) to service_role;
