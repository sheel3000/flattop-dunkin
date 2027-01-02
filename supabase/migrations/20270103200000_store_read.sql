-- What we'd do at each store: signals put together, with the rules that rule out the dull explanation. Reads only, store totals only, nobody's name, no language model. See docs/products/storeread.md.
-- The cut-offs are in r. They were written down before looking at which stores they pick, and changed once since, when the past tests came in (docs/levers.md): hire no longer says hire, and a trim has to be over in dollars too, two stretches running.
--   usual hours   clocked hours a day against stores in the same state group: a line on visits a day (peer_usual, which pulls far-off stores in), then the same on hours open a day. 24-hour stores are never held against it
--   steady        10 hours or more of overtime in at least 8 of the last 12 pay weeks (Sunday to Saturday) with no holiday in them
--   over          hours 8% or more over usual in both stretches of 12 weeks, AND labor dollars $40 a day or more over in the labor finding: now by visits, now by sales, and in the 92 days before
--   trim_ot       over, and steady overtime: trim, starting with the overtime
--   trim          over, no steady overtime. With visits 3% or more down on a year ago it stands; without, it is a question (baking, trainers, shared crew)
--   hire          steady overtime on hours 7% or more UNDER usual: short of people. The answer is still to move the overtime, not to add hours: adding hasn't paid
--   spread        steady overtime on any other hours. A 24-hour store comes here too, as a question
--   food          food share 2 points or more over stores its size in the same state group, in both of the last two whole quarters
--   copy          sales on a year ago in the top third, hours at or under usual, overtime under 5 hours a week, food at or under stores its size, stars at or over the middle
-- A store whose visits fell by a third or more isn't read: something happened there (see "Sales broke away"). A store in labor_clock_stores waits for payroll: it is asked about, with no dollars. A store under 78 weeks old is still finding its hours, so its overtime is a question too.
-- Dollars are a year and an estimate: the store's own labor dollars an hour. usd is the low end, usd_high the high end.
--   Moving overtime: the extra half of 40% of it, which is what stores that did it moved, to all of it. Trimming: 17 to 42 cents of each labor dollar over, because the rest went back in lost sales. Food: half the gap to all of it, at stake and not a saving.
-- What the past showed. cut, over, added, short and ot: docs/levers.md (January 2, 2027): each change against up to 8 stores like it, weeks 2 to 13 after, 95% ranges, usd a day a store after lost sales at 55 cents a dollar.
-- shifts: our own count behind the "why" line. Illinois stores with steady overtime, one 12-week stretch against the next, every fourth week since April 30, 2025: average shift 3% shorter and 3% more people a day, against both within 3%. 90% ranges, stores redrawn. ot is hours a week.
create or replace function public.store_read_past() returns jsonb language sql immutable set search_path to 'public' as $$ select '{"made":"2027-01-02",
  "cut":{"n":101,"stores":64,"usd":33,"lo":13,"hi":54},"over":{"n":51,"usd":39,"lo":3,"hi":73},"added":{"n":122,"stores":73,"usd":-45,"lo":-68,"hi":-20},
  "short":{"n":14,"ot":-0.8,"labor":11,"usd":-44,"lo":-93,"hi":-7},"ot":{"n":12,"stores":11,"labor":-7.1,"lo":-11.3,"hi":-3.2,"same_n":7,"same":-2.1,"same_lo":-3.6,"same_hi":-0.3},
  "shifts":{"n":58,"stores":21,"ot":-10.9,"lo":-14.7,"hi":-7.0,"first":-14.7,"later":-8.9,"hours":2.9,"held":-2.0,"held_n":57},
  "keep":[0.17,0.42]}'::jsonb $$;
revoke all on function public.store_read_past() from public, anon, authenticated; grant execute on function public.store_read_past() to service_role;

create or replace function public.store_read_make(p_to date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare r constant jsonb := '{"weeks":12,"steady_h":10,"steady_n":8,"band":0.07,"over":0.08,"over_usd":40,"low_ot":5,"fell":0.03,"food":2,"broke":0.3333,"part":25,"move":0.4,"keep":[0.17,0.42]}';
  v_last date; v_w date[]; v_b date[]; v_out jsonb; v_q date[];
begin
  select least(max(b.day), coalesce(p_to, max(b.day))) into v_last from ct_labor_used b where b.cost > 0;
  select array_agg(w order by w desc) into v_w from (select w::date w from generate_series(v_last - extract(dow from v_last)::int - 7 * 60, v_last, interval '7 days') w where w::date + 6 <= v_last and not exists (select 1 from generate_series(0, 6) i where sched_holiday(w::date + i) is not null) order by 1 desc limit 24) q;
  v_b := v_w[13:24]; v_w := v_w[1:12];
  select array_agg(q order by q desc) into v_q from (select (date_trunc('quarter', v_last + 1) - g * interval '3 months')::date q from generate_series(1, 2) g) z;
  with st as materialized (select l.code c, case when l.state = 'IL' then 'IL' else 'Other' end g, coalesce(o.op, 16) op, coalesce(o.a24, false) a24, s.from_day sf, exists (select 1 from labor_clock_state k where k.code = l.code and k.paid is null) clk, coalesce(s.from_day > v_last, false) yng
      from ct_locations l left join (select h.code, sum(h.closes - h.opens) / 7.0::float8 op, bool_or(h.all_day) a24 from store_hours h group by 1) o on o.code = l.code left join same_store_from() s on s.code = l.code where l.active and l.code <> '000000'),
  d as materialized (select b.location_code c, b.day, b.day - extract(dow from b.day)::int w, extract(dow from b.day)::int dw, (b.reg_hours + b.ot_hours)::float8 h, b.ot_hours::float8 o, b.cost::float8 y, b.people::float8 p, s.net::float8 net, s.checks::float8 v
      from ct_labor_used b join sales_day s on s.location_code = b.location_code and s.day = b.day where b.day between v_last - 560 and v_last and s.net >= 100 and b.cost > 0),
  wk as materialized (select c, w, count(*) n, sum(h) h, sum(o) o, sum(y) y, sum(p) p, sum(net) net, sum(v) v from d group by 1, 2 having count(*) >= 6),
  a as materialized (select wk.c, st.g, st.op, st.a24, st.clk, st.yng, count(*) nw, sum(n) n, sum(h) / sum(n) hd, sum(v) / sum(n) vd, sum(p) / sum(n) pd, sum(h) / nullif(sum(p), 0) len, 7 * sum(o) / sum(n) ot, count(*) filter (where o >= (r->>'steady_h')::float8) otk, sum(y) / nullif(sum(h) + 0.5 * sum(o), 0) rate, sum(net) / sum(n) nd, 100 * sum(y) / sum(net) lab
      from wk join st using (c) where w = any (v_w) group by 1, 2, 3, 4, 5, 6 having count(*) >= 10),
  b as materialized (select wk.c, st.g, st.op, st.a24, sum(h) / sum(n) hd, sum(v) / sum(n) vd from wk join st using (c) where w = any (v_b) group by 1, 2, 3, 4 having count(*) >= 10),
  -- the fit leaves 24-hour stores out
  f1 as (select z.* from (select array_agg(c order by c) c, array_agg(op::float8 order by c) op, array_agg(hd order by c) h, array_agg(g order by c) g, peer_usual(array_agg(vd order by c), array_agg(hd order by c), array_agg(g order by c)) u from a where not a24) q, unnest(q.c, q.op, q.h, q.g, q.u) z(c, op, h, g, u)),
  u1 as materialized (select z.c, z.u + z.e u from (select array_agg(c order by c) c, array_agg(u order by c) u, peer_usual(array_agg(op order by c), array_agg(h - u order by c), array_agg(g order by c)) e from f1) q, unnest(q.c, q.u, q.e) z(c, u, e)),
  f2 as (select z.* from (select array_agg(c order by c) c, array_agg(op::float8 order by c) op, array_agg(hd order by c) h, array_agg(g order by c) g, peer_usual(array_agg(vd order by c), array_agg(hd order by c), array_agg(g order by c)) u from b where not a24) q, unnest(q.c, q.op, q.h, q.g, q.u) z(c, op, h, g, u)),
  u2 as materialized (select z.c, z.u + z.e u from (select array_agg(c order by c) c, array_agg(u order by c) u, peer_usual(array_agg(op order by c), array_agg(h - u order by c), array_agg(g order by c)) e from f2) q, unnest(q.c, q.u, q.e) z(c, u, e)),
  -- which weekdays the extra hours sit on: each weekday against the same weekday at the other stores
  dd as (select d.c, d.dw, a.g || d.dw k, avg(h) h, avg(v) v from d join a using (c) where not a.a24 and d.w = any (v_w) group by 1, 2, 3 having count(*) >= 8),
  dow as materialized (select z.c, jsonb_agg(jsonb_build_array(z.w, round((z.h - z.u)::numeric, 1)) order by z.h - z.u desc) j from (select array_agg(c order by c, dw) c, array_agg(dw order by c, dw) w, array_agg(h order by c, dw) h, peer_usual(array_agg(v order by c, dw), array_agg(h order by c, dw), array_agg(k order by c, dw)) u from dd) q, unnest(q.c, q.w, q.h, q.u) z(c, w, h, u) group by 1),
  pk as materialized (select c, max(o) o from (select c, dw, avg(o) o from d where w = any (v_w) group by 1, 2) q group by 1),
  -- visits and sales against the same weekdays a year before, on days both years have
  yr as materialized (select s.location_code c, count(*) n, sum(s.checks)::float8 / nullif(sum(y.checks), 0) - 1 vy, (sum(s.net) / nullif(sum(y.net), 0) - 1)::float8 ny from sales_day s join sales_day y on y.location_code = s.location_code and y.day = s.day - 364 join st on st.c = s.location_code
      where s.day >= v_w[12] and s.day - extract(dow from s.day)::int = any (v_w) and s.net >= 100 and y.net >= 100 and y.day >= st.sf and sched_holiday(y.day) is null group by 1 having count(*) >= 60),
  -- the 12 weeks in a row when this store had the least overtime with about the same hours, since labor is on file: has it done it before, and how?
  ro as (select c, w, count(*) over z n, avg(7 * o / n) over z o, avg(h / n) over z h, avg(p / n) over z p, sum(h) over z / nullif(sum(p) over z, 0) len, min(w) over z a from wk where w >= date '2025-05-04' window z as (partition by c order by w rows between 11 preceding and current row)),
  best as materialized (select distinct on (ro.c) ro.c, ro.a, ro.w + 6 z, ro.o, ro.p, ro.len, ro.h from ro join a using (c) where ro.n = 12 and ro.w < v_w[12] and abs(ro.h / a.hd - 1) <= 0.10 and ro.o <= 0.7 * a.ot order by ro.c, ro.o),
  ly as materialized (select wk.c, sum(p) / sum(n) pd, sum(h) / nullif(sum(p), 0) len, 7 * sum(o) / sum(n) ot, sum(h) / sum(n) hd from wk where w in (select x - 364 from unnest(v_w) x) group by 1 having count(*) >= 9),
  -- food: whole quarters, against stores its size in the same state group (one over sales a day, because a full case weighs more on a small store)
  fq as (select f.location_code c, st.g, date_trunc('quarter', f.month)::date q, 100 * sum(f.food) / sum(s.net) fp, sum(s.net) / sum(s.n) nd, sum(s.net) net from ct_food_month f join st on st.c = f.location_code
      join (select location_code, date_trunc('month', day)::date m, sum(net)::float8 net, count(*) n from ct_sales_day where net >= 100 and day >= v_q[2] and day < v_q[1] + interval '3 months' group by 1, 2) s on s.location_code = f.location_code and s.m = f.month where f.month >= v_q[2] and f.month < v_q[1] + interval '3 months' and s.n >= 20 group by 1, 2, 3 having count(*) = 3),
  fu as materialized (select z.* from (select array_agg(c order by c, q) c, array_agg(q order by c, q) q, array_agg(fp::float8 order by c, q) fp, array_agg(net::float8 order by c, q) net, peer_usual(array_agg((1000 / nd)::float8 order by c, q), array_agg(fp::float8 order by c, q), array_agg(g || q order by c, q)) u from fq) q, unnest(q.c, q.q, q.fp, q.net, q.u) z(c, q, fp, net, u)),
  fo as materialized (select c, min(fp - u) lo, max(fp) filter (where q = v_q[1]) fp, max(u) filter (where q = v_q[1]) u, sum(net) * 2 yr, count(*) n from fu group by 1),
  dn as materialized (select z->>'code' c, (z->>'donut_all_pct')::float8 pct from kept_answers k, jsonb_array_elements(k.answer->'stores') z where k.k = 'sellthrough2'),
  dm as (select percentile_cont(0.25) within group (order by pct) lo, percentile_cont(0.5) within group (order by pct) mid from dn),
  sr as materialized (select gr.code c, avg(gr.stars)::float8 s, count(*) n from gr_reviews gr where gr.gone_at is null and gr.reviewed_at > v_last - 365 and gr.reviewed_at < v_last + 1 group by 1 having count(*) >= 20),
  hr as materialized (select i.code c, i.x from insight_rows i where i.kind = 'hour' and i.code <> ''),
  lf as materialized (select e->>'code' c, least((e->>'over')::float8, (e->>'by_sales')::float8, (e->>'before')::float8) usd from insight_answers i, jsonb_array_elements(i.answer->'stores') e where i.what = 'labor'),
  cut as (select (select percentile_cont(2 / 3.0::float8) within group (order by ny) from yr) ny, (select percentile_cont(0.5) within group (order by s) from sr) s, (select percentile_cont(0.5) within group (order by len) from a where g = 'IL' and not a24) len, (select percentile_cont(0.5) within group (order by lab) from a) lab),
  x as materialized (select a.*, u1.u, a.hd / u1.u - 1 gap, b.hd / u2.u - 1 gap0, yr.vy, yr.ny, pk.o pk, a.otk >= (r->>'steady_n')::int steady, fo.lo flo, fo.fp, fo.u fu, fo.yr fyr, dn.pct dpct, sr.s stars, dow.j dows, 26 * a.rate * a.ot prem, ly.pd lpd, ly.len llen, ly.ot lot, ly.hd lhd, coalesce(yr.vy, 0) <= -(r->>'broke')::float8 broke, lf.usd lusd,
      coalesce(not a.a24 and a.hd / u1.u - 1 >= (r->>'over')::float8 and b.hd / u2.u - 1 >= (r->>'over')::float8 and lf.usd >= (r->>'over_usd')::float8, false) ov
      from a left join u1 using (c) left join b using (c) left join u2 using (c) left join yr using (c) left join pk using (c) left join fo using (c) left join dn using (c) left join sr using (c) left join dow using (c) left join ly using (c) left join lf using (c)),
  k as (
    select c, case when ov then 'trim_ot' when gap <= -(r->>'band')::float8 then 'hire' else 'spread' end kind, case when a24 or clk or yng then 'ask' else 'do' end sure,
        case when clk then null when ov then 365 * lusd * (r->'keep'->>0)::float8 else prem * (r->>'move')::float8 end usd, case when clk then null when ov then 365 * lusd * (r->'keep'->>1)::float8 else prem end usd_high from x where steady and not broke
    union all select c, 'trim', case when not yng and not clk and vy <= -(r->>'fell')::float8 then 'do' else 'ask' end, 365 * lusd * (r->'keep'->>0)::float8, 365 * lusd * (r->'keep'->>1)::float8 from x where ov and not steady and not broke
    union all select c, 'food', 'ask', flo / 100 * fyr / 2, flo / 100 * fyr from x where not broke and flo >= (r->>'food')::float8 and c in (select c from fo where n = 2)
    union all select c, 'copy', 'do', null, null from x, cut where not a24 and x.ny >= cut.ny and gap <= 0 and ot < (r->>'low_ot')::float8 and flo is not null and fp - fu <= 0 and stars >= cut.s),
  cards as (select k.c, jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', k.kind, 'sure', k.sure, 'usd', round(k.usd::numeric, -2), 'usd_high', round(k.usd_high::numeric, -2))) order by k.usd desc nulls last, k.kind) j, sum(k.usd) filter (where k.kind <> 'food') usd, sum(k.usd) filter (where k.kind = 'food') stake from k group by 1),
  ot as (select i.code c, sum(i.usd) usd, jsonb_agg(jsonb_build_array(i.kind, round(i.usd, -2)) order by i.usd desc) j from insight_rows i where i.code <> '' and i.tag = 'cost' and i.usd > 0 and not exists (select 1 from k where k.c = i.code and (i.kind in ('labor', 'hour') and k.kind in ('trim', 'trim_ot', 'hire', 'spread') or i.kind in ('bacon', 'use') and k.kind = 'food')) group by 1)
  select jsonb_build_object('allowed', true, 'upto', v_last, 'weeks', jsonb_build_array(v_w[12], v_w[1] + 6), 'quarter', v_q[1], 'rules', r, 'past', store_read_past(),
      'mid', (select jsonb_build_object('len', round(cut.len::numeric, 1), 'lab', round(cut.lab::numeric, 1), 'donut', round(dm.mid::numeric), 'donut_low', round(dm.lo::numeric)) from cut, dm),
      'read', (select count(*) from x), 'not_read', (select coalesce(jsonb_agg(st.c order by st.c), '[]') from st where st.c not in (select c from x where not broke) and exists (select 1 from ct_sales_day s where s.location_code = st.c and s.day > v_last - 7 and s.net >= 100)),
      'stores', (select jsonb_object_agg(x.c, jsonb_strip_nulls(jsonb_build_object('cards', coalesce(cards.j, '[]'), 'usd', round(cards.usd::numeric, -2), 'stake', round(cards.stake::numeric, -2), 'other', round(ot.usd, -2), 'others', ot.j, 'g', x.g, 'all24', case when x.a24 then true end, 'clock', case when x.clk then true end, 'young', case when x.yng then true end, 'broke', case when x.broke then true end,
          'visits', round(x.vd::numeric), 'over', case when x.ov then round(x.lusd::numeric) end, 'hours', round((7 * x.hd)::numeric), 'usual', round((7 * x.u)::numeric), 'gap', round(100 * x.gap::numeric, 1), 'gap0', round(100 * x.gap0::numeric, 1), 'lab', round(x.lab::numeric, 1), 'ot', round(x.ot::numeric, 1), 'otk', x.otk, 'peak', round(x.pk::numeric, 1), 'rate', round(x.rate::numeric, 2),
          'people', round(x.pd::numeric, 1), 'len', round(x.len::numeric, 1), 'vy', round(100 * x.vy::numeric, 1), 'ny', round(100 * x.ny::numeric, 1), 'days', case when x.gap >= 0.07 then (select jsonb_agg(e) from (select e from jsonb_array_elements(x.dows) with ordinality q(e, i) where i <= 3) z) end,
          'ly', case when x.llen is not null then jsonb_build_object('people', round(x.lpd::numeric, 1), 'len', round(x.llen::numeric, 1), 'ot', round(x.lot::numeric, 1), 'hours', round((7 * x.lhd)::numeric)) end,
          'best', case when x.steady and best.c is not null then jsonb_build_object('from', best.a, 'to', best.z, 'ot', round(best.o::numeric), 'people', round(best.p::numeric, 1), 'len', round(best.len::numeric, 1), 'hours', round((7 * best.h)::numeric)) end,
          'hour', case when hr.c is not null then hr.x end, 'food', round(x.fp::numeric, 1), 'food_usual', round(x.fu::numeric, 1), 'food_over', round(x.flo::numeric, 1), 'donut', x.dpct, 'stars', round(x.stars::numeric, 1))))
        from x left join cards using (c) left join ot using (c) left join best using (c) left join hr using (c))) into v_out;
  return v_out;
end $$;
revoke all on function public.store_read_make(date) from public, anon, authenticated; grant execute on function public.store_read_make(date) to service_role;

create or replace function public.keep_store_read() returns void language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz := clock_timestamp(); j jsonb := store_read_make();
begin
  insert into kept_answers (k, answer, took_ms, made_at) values ('store_read', j, (extract(epoch from clock_timestamp() - t) * 1000)::int, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
end $$;
revoke all on function public.keep_store_read() from public, anon, authenticated; grant execute on function public.keep_store_read() to service_role;

-- What the pages read, members only. A store: its own part and what every card shares. None: every store
create or replace function public.dunkin_store_read(p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare j jsonb; v_at timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer, made_at into j, v_at from kept_answers where k = 'store_read';
  if j is null then return '{"allowed":true,"none":true}'::jsonb; end if;
  if p_store is not null then j := (j - 'stores') || jsonb_build_object('stores', case when j->'stores' ? p_store then jsonb_build_object(p_store, j->'stores'->p_store) else '{}'::jsonb end); end if;
  return j || jsonb_build_object('made_at', v_at);
end $$;
revoke all on function public.dunkin_store_read(text) from public, anon; grant execute on function public.dunkin_store_read(text) to authenticated, service_role;
