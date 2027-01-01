-- Donuts > Orders > Suggested: a better forecast of what a store will sell. Replaces donut_expect() in place, with the same arguments and answer. Additive otherwise: two settings.
-- Tried side by side on the days on file (docs/donut_suggestions.md has the table). Three things made it better, and the rest didn't: last year's season from two years of checks,
-- the way a store spreads its own orders over the week, and last year's orders on a named day.
insert into public.donut_suggest_set (k, v, says) values
  ('own_orders', 0.5, 'How much of a store''s weekday pattern comes from its own orders; the rest is what all stores ring up on that weekday'),
  ('season', 1, 'How strongly last year''s checks in the same week move the forecast: 0 not at all, 1 as much as the checks moved')
on conflict (k) do nothing;
-- A plain rule takes a store over only after ten test days and when it was a fifth cheaper: with six days and 5% it was mostly luck, and cost more than it saved. The card counts from the first day with a week of history before it
update public.donut_suggest_set set v = 10, changed_at = now() where k = 'plain_needed';
update public.donut_suggest_set set v = 0.2, changed_at = now() where k = 'plain_better';
update public.donut_suggest_set set v = 20261212, changed_at = now(), says = 'The first day the test card counts, as a number: 20261212 is December 12, 2026' where k = 'score_from';
-- What a store will sell on a day, from what was on file the morning it is worked out, p_lead days ahead (known_to = the day before that morning).
--   visits   the middle one of the last 8 same weekdays' checks, moved halfway by how the last two weeks ran against theirs; with last year's change on a holiday that moved 5% or more, and snow of 1 in. or more when it is forecast
--   season   how last year's checks ran in the same week (all stores, the seven days around the same weekday) against the four weeks before it. Not on a named day
--   pieces   per check, newer days counting more, times the weekday: half from what all stores ring up on it, half from how the store itself spreads its own orders over the week in the last 8, and then the store's own weekday as far as its days carry it
--   named days   last year on the same day: halfway (the geometric middle) between how its checks moved and how much more it ordered than usual then
-- A day that may have sold out counts for what was rung up and a tenth more, unless sales by hour show donuts selling to the end; where they stopped early, for what the hours after usually bring.
create or replace function public.donut_expect(p_from date, p_to date, p_lead int) returns table (c text, day date, grp text, known_to date, days_known int, same_days int, visits numeric, per100 numeric, expect numeric, move numeric, move_why text,
  last_sold numeric, mid_sold numeric, sold_low numeric, sold_high numeric, lefts jsonb, sold_out_days int, sold_out_same int, counts int, usual_day date, usual numeric, standing numeric, kinds int, smallest numeric, price numeric)
language sql stable security definer set search_path to 'public' set jit to off set enable_nestloop to off set work_mem to '64MB' as $fn$
  with z as materialized (select donut_set('half_life') hl, donut_set('own_weekday') kap, donut_set('sold_out') so, donut_set('days_needed') need, donut_set('own_orders') oo, donut_set('season') se),
  cal as materialized (select g::date d, extract(isodow from g)::int w, donut_special(g::date) sp from generate_series(p_from - 450, p_to, interval '1 day') g),
  st as materialized (select code c from sup_stores),
  gd as materialized (select g.location_code c, g.day d, g.grp g, g.standing, g.changed, g.delivered q, g.kinds, g.smallest, g.dollars, cal.w from donut_group_days g join cal on cal.d = g.day where cal.sp is null and g.day >= p_from - 130 and g.delivered > 0),
  cka as materialized (select s.location_code c, s.day d, s.checks n, cal.sp from ct_sales_day s join cal on cal.d = s.day join st on st.c = s.location_code where s.net >= 100 and s.checks > 0),
  ck as materialized (select cka.c, cka.d, cka.n, cal.w from cka join cal on cal.d = cka.d where cka.sp is null and cka.d >= p_from - 210),
  -- last year's season: stores open all through that stretch, added up by day
  lc as materialized (select c from cka where d between p_from - 364 - 31 and p_to - 364 + 3 group by 1 having count(*) >= 0.93 * (p_to - p_from + 35)),
  ld as materialized (select cka.d, sum(cka.n) n from cka join lc using (c) where cka.sp is null and cka.d between p_from - 364 - 31 and p_to - 364 + 3 group by 1),
  lb as materialized (select a.d, max(a.n) n, avg(b.n) b from ld a join generate_series(1, 4) i on true join ld b on b.d = a.d - 7 * i group by 1),
  u as materialized (select c, d, percentile_cont(0.5) within group (order by n) n from (select st.c, cal.d, ck.n, row_number() over (partition by st.c, cal.d order by ck.d desc) r
      from st cross join cal join ck on ck.c = st.c and ck.w = cal.w and ck.d < cal.d and ck.d >= cal.d - 84 where cal.d >= p_from - 24) x where r <= 8 group by 1, 2),
  tg as materialized (select cal.d, cal.w, cal.sp, cal.d - p_lead - 1 k from cal where cal.d between p_from and p_to and (cal.d >= (now() at time zone 'America/Chicago')::date or exists (select 1 from donut_register_days r where r.day = cal.d))),
  se as materialized (select tg.d, sum(lb.n) / nullif(sum(lb.b), 0) r from tg join lb on lb.d between tg.d - 367 and tg.d - 361 where tg.sp is null group by 1 having count(*) >= 4),
  tr as materialized (select u.c, tg.d, sum(ck.n) / nullif(sum(u.n), 0) t from tg join u on u.d > tg.k - 14 and u.d <= tg.k join ck on ck.c = u.c and ck.d = u.d group by 1, 2),
  cx as materialized (select x.code c, x.day d, case when x.holiday_move is not null then x.holiday_move when x.snow >= 1 and x.kind = 'ahead' then x.weather_move end mv, case when x.holiday_move is not null then x.holiday when x.snow >= 1 and x.kind = 'ahead' and x.weather_move is not null then 'snow' end why
      from day_contexts((select min(d) from tg where sp is not null or d >= (now() at time zone 'America/Chicago')::date), p_to) x where exists (select 1 from tg where sp is not null or d >= (now() at time zone 'America/Chicago')::date)),
  -- how much more than usual each store ordered on the same named day last year
  lh as materialized (select tg.d t, max(c2.d) l from tg join cal c2 on c2.sp = tg.sp and c2.d < tg.d - 300 and c2.d >= tg.d - 400 where tg.sp is not null group by 1),
  lo as materialized (select x.location_code c, lh.t, x.grp g, x.delivered / nullif(percentile_cont(0.5) within group (order by y.delivered), 0) up from lh join donut_group_days x on x.day = lh.l join generate_series(1, 6) i on true join cal c2 on c2.d = lh.l - 7 * i and c2.sp is null
      join donut_group_days y on y.location_code = x.location_code and y.grp = x.grp and y.day = c2.d and y.delivered > 0 where x.delivered > 0 group by 1, 2, 3, x.delivered having count(*) >= 2),
  cn as materialized (select * from donut_counted(p_from - 130, p_to)),
  hr as materialized (select * from donut_stopped(p_from - 130, p_to)),
  rg as materialized (select r.location_code c, r.day d, cal.w, v.g, v.x, gd.q, ck.n, cn.pieces, hr.missed, coalesce(cn.pieces, gd.q - v.x) lft,
      case when cn.pieces is not null then cn.pieces <= 0.03 * gd.q when hr.missed is not null and v.g = 'Donuts' then hr.missed >= 0.03 else v.x >= z.so * gd.q end so,
      case when cn.pieces is not null then greatest(v.x, gd.q - cn.pieces - cn.pieces_out) else v.x end * case when cn.pieces is not null then 1 when hr.missed is not null and v.g = 'Donuts' then 1 / (1 - least(hr.missed, 0.5)) when v.x >= z.so * gd.q then 1.1 else 1 end y
    from donut_register_days r join cal on cal.d = r.day cross join z cross join lateral (values ('Donuts', r.donuts), ('Munchkins', r.munchkins)) v(g, x) join ck on ck.c = r.location_code and ck.d = r.day
      join gd on gd.c = r.location_code and gd.d = r.day and gd.g = v.g left join cn on cn.c = r.location_code and cn.day = r.day and cn.grp = v.g left join hr on hr.c = r.location_code and hr.day = r.day where cal.sp is null and v.x > 0 and r.day >= p_from - 130),
  hs as materialized (select tg.d t, tg.w tw, tg.k, rg.*, power(0.5, (tg.k - rg.d) / z.hl) wt from tg cross join z join rg on rg.d <= tg.k and rg.d > tg.k - 120),
  pa as materialized (select t, g, w, (sum(wt * y) / sum(wt * n)) / nullif(sum(sum(wt * y)) over (partition by t, g) / sum(sum(wt * n)) over (partition by t, g), 0) f from hs group by 1, 2, 3),
  ow as materialized (select tg.d t, gd.c, gd.g, gd.w, sum(gd.q) / sum(ck.n) r, sum(sum(gd.q)) over (partition by tg.d, gd.c, gd.g) / sum(sum(ck.n)) over (partition by tg.d, gd.c, gd.g) m from tg join gd on gd.d <= tg.k and gd.d > tg.k - 56 join ck on ck.c = gd.c and ck.d = gd.d group by 1, 2, 3, 4),
  pw as materialized (select ow.c, pa.t, pa.g, pa.w, power(pa.f, 1 - z.oo) * power((ow.r / ow.m)::numeric, z.oo) f from pa cross join z join ow on ow.t = pa.t and ow.g = pa.g and ow.w = pa.w),
  a as materialized (select hs.c, hs.t, hs.g, sum(hs.wt * hs.y) / nullif(sum(hs.wt * hs.n * pw.f), 0) r, avg(hs.n * pw.f) m, count(*)::int days, count(*) filter (where hs.w = hs.tw)::int same,
      sum(hs.wt * hs.y) filter (where hs.w = hs.tw) y2, sum(hs.wt * hs.n * pw.f) filter (where hs.w = hs.tw) n2, count(*) filter (where hs.so and hs.d > hs.k - 28)::int so28, count(*) filter (where hs.so and hs.w = hs.tw and hs.d > hs.k - 35)::int so_same,
      count(*) filter (where hs.pieces is not null and hs.d > hs.k - 28)::int cnts from hs join pw on pw.c = hs.c and pw.t = hs.t and pw.g = hs.g and pw.w = hs.w group by 1, 2, 3),
  sm as materialized (select c, t, g, (array_agg(x order by d desc))[1] last_, percentile_cont(0.5) within group (order by x) filter (where r <= 8) mid, min(x) filter (where r <= 4) lo, max(x) filter (where r <= 4) hi, jsonb_agg(jsonb_build_array(d, round(q), round(x), round(lft), pieces is not null, so) order by d desc) filter (where r <= 4) lefts
    from (select hs.*, row_number() over (partition by c, t, g order by d desc) r from hs where w = tw) q group by 1, 2, 3),
  -- what the store takes now on that weekday: the latest one as it came, or the middle of the last four where it was changed that day
  us as materialized (select c, t, g, (array_agg(d order by d desc))[1] ud, case when (array_agg(changed order by d desc))[1] = 0 then (array_agg(q order by d desc))[1] else percentile_disc(0.5) within group (order by q) end q,
      (array_agg(standing order by d desc))[1] st, (array_agg(kinds order by d desc))[1] kinds, (array_agg(smallest order by d desc))[1] small, sum(dollars) / sum(q) price
    from (select gd.*, tg.d t, row_number() over (partition by gd.c, tg.d, gd.g order by gd.d desc) r from tg join gd on gd.w = tg.w and gd.d <= tg.k and gd.d > tg.k - 56) x where r <= 4 group by 1, 2, 3)
  select a.c, a.t, a.g, a.t - p_lead - 1, a.days, coalesce(a.same, 0), round(v.n::numeric, 1), round((100 * v.p * v.up)::numeric, 2), round((v.n * v.p * v.up)::numeric, 1), case when lo.up is not null then round((100 * ((1 + coalesce(cx.mv, 0) / 100) * v.up - 1))::numeric, 1) else cx.mv end, case when lo.up is not null then tn.sp else cx.why end, sm.last_, sm.mid::numeric, sm.lo, sm.hi, sm.lefts, a.so28, a.so_same, a.cnts, us.ud, us.q, us.st, us.kinds, us.small, us.price
  from a cross join z join tg tn on tn.d = a.t join u on u.c = a.c and u.d = a.t left join tr on tr.c = a.c and tr.d = a.t left join cx on cx.c = a.c and cx.d = a.t left join sm on sm.c = a.c and sm.t = a.t and sm.g = a.g
    join us on us.c = a.c and us.t = a.t and us.g = a.g left join pw on pw.c = a.c and pw.t = a.t and pw.g = a.g and pw.w = extract(isodow from a.t)::int left join se on se.d = a.t left join lo on lo.c = a.c and lo.t = a.t and lo.g = a.g
    cross join lateral (select u.n * (1 + 0.5 * (coalesce(tr.t, 1) - 1)) * (1 + coalesce(cx.mv, 0) / 100) * power(coalesce(se.r, 1)::numeric, z.se) n, case when lo.up is not null then sqrt(lo.up / (1 + coalesce(cx.mv, 0) / 100)) else 1 end up, a.r * coalesce(pw.f, 1) * (coalesce(a.y2, 0) + z.kap * a.m * a.r) / nullif(coalesce(a.n2 * a.r, 0) + z.kap * a.m * a.r, 0) p) v
  where a.days >= z.need $fn$;
