-- New stores and their sisters BY DISTANCE, in place of the hand-picked list of the version before (insight_opened, left as it was and no longer used).
-- Straight-line miles between the places in store_places. A store without a place is left out and says so (placed).
-- A new store is one whose first day with $100 of sales is two weeks or more after the first day on file. Every sister within p_far miles gets a dot; those within p_near are judged.
-- "The rest": same state group (Illinois, or every other state), sales on 95% of the days on file, not new, and not within p_near miles of any new store.
-- Two ways, holidays left out:
--   step   sales a day against the middle of the rest, weeks 1 to 10 after the opening against the 10 weeks before (week 0 is skipped). odds = the share of the rest that moved as much.
--   year   weeks 26 to 44 after against the same weekdays a year before, less the middle change of the rest. Only when both are on file.
-- state: both = fell both ways and odds 10% or less; one = fell that clearly, but the second way is not on file; early = fewer than ten full weeks since it opened;
-- none = near and nothing clear; far = between p_near and p_far miles. usd_step and usd_year are dollars of sales a day.
create or replace function public.insight_new_stores(p_near numeric, p_far numeric) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off set work_mem = '48MB' as $fn$
declare v_first date; v_to date; v_out jsonb;
begin
  select min(day), max(day) into v_first, v_to from ct_sales_day where net >= 100;
  with hol as (select x::date d from generate_series(v_first::timestamp, v_to::timestamp, interval '1 day') x where sched_holiday(x::date) is not null),
  st as (select code c, case when state = 'IL' then 'IL' else 'Other' end g from ct_locations where active and code <> '000000'),
  s as materialized (select s.location_code c, s.day, s.net::float8 net, s.checks::float8 v from ct_sales_day s join st on st.c = s.location_code where s.net >= 100 and not exists (select 1 from hol where hol.d = s.day)),
  fd as (select location_code c, min(day) a, count(*) n from ct_sales_day where net >= 100 group by 1),
  op as materialized (select fd.c o, st.g, fd.a, (v_to - fd.a + 1) / 7 age from fd join st on st.c = fd.c where fd.a > v_first + 13),
  nr as materialized (select op.o, st.c, miles(a.lat, a.lng, b.lat, b.lng) mi from op join store_places a on a.code = op.o join st on st.c <> op.o join store_places b on b.code = st.c
        where a.lat is not null and b.lat is not null and miles(a.lat, a.lng, b.lat, b.lng) <= p_far),
  ct as materialized (select st.c, st.g from st join fd on fd.c = st.c where fd.n >= 0.95 * (v_to - v_first + 1) and not exists (select 1 from op where op.o = st.c)
        and not exists (select 1 from nr where nr.c = st.c and nr.mi <= p_near)),
  ms as materialized (select op.o, op.a, x.c, x.k from op join (select o, c, 'near' k from nr union all select op2.o, op2.o, 'new' from op op2 union all select op3.o, ct.c, 'rest' from op op3 join ct on ct.g = op3.g) x on x.o = op.o),
  w as materialized (select ms.o, ms.c, ms.k, (s.day - ms.a + 7000) / 7 - 1000 wk, avg(s.net) net, avg(s.v) v from ms join s on s.c = ms.c and s.day >= ms.a - 84 and s.day < ms.a + 217 group by 1, 2, 3, 4 having count(*) >= 4),
  md as (select o, wk, percentile_cont(0.5) within group (order by ln(net)) m from w where k = 'rest' group by 1, 2),
  sa as materialized (select w.o, w.c, w.k, avg(ln(w.net) - md.m) filter (where w.wk between 1 and 10) - avg(ln(w.net) - md.m) filter (where w.wk between -10 and -1) v, avg(w.net) filter (where w.wk between -10 and -1) pre,
                count(*) filter (where w.wk between -10 and -1) n0, count(*) filter (where w.wk between 1 and 10) n1 from w join md using (o, wk) group by 1, 2, 3),
  yb as materialized (select ms.o, ms.c, ms.k, avg(s.net) filter (where s.day >= ms.a + 182) post, avg(s.net) filter (where s.day < ms.a) pre,
                count(*) filter (where s.day >= ms.a + 182) n1, count(*) filter (where s.day < ms.a) n0
         from ms join s on s.c = ms.c and (s.day >= ms.a + 182 and s.day < ms.a + 308 or s.day >= ms.a + 182 - 364 and s.day < ms.a + 308 - 364)
         where ms.k <> 'new' and ms.a + 307 <= v_to and ms.a + 182 - 364 >= v_first group by 1, 2, 3),
  ym as (select o, percentile_cont(0.5) within group (order by ln(post / pre)) m from yb where k = 'rest' and n1 >= 100 and n0 >= 100 group by 1),
  r as materialized (select nr.o, nr.c, nr.mi, sa.v, sa.pre, round((select count(*) filter (where abs(z.v) >= abs(sa.v))::numeric / nullif(count(*), 0) from sa z where z.o = nr.o and z.k = 'rest' and z.n0 >= 8 and z.n1 >= 8), 2) odds,
               (exp(sa.v) - 1) * sa.pre usd_step, case when yb.n1 >= 100 and yb.n0 >= 100 then ln(yb.post / yb.pre) - ym.m end y, case when yb.n1 >= 100 and yb.n0 >= 100 then (exp(ln(yb.post / yb.pre) - ym.m) - 1) * yb.pre end usd_year, sa.n0, sa.n1, op.age
         from nr join op on op.o = nr.o left join sa on sa.o = nr.o and sa.c = nr.c and sa.k = 'near' left join yb on yb.o = nr.o and yb.c = nr.c and yb.k = 'near' left join ym on ym.o = nr.o),
  q as materialized (select r.*, case when mi > p_near then 'far' when age < 11 then 'early' when v is null or n0 < 8 or n1 < 8 or v >= 0 or odds > 0.10 then 'none' when y is null then 'one' when y < 0 then 'both' else 'none' end state from r),
  bs as (select o, c, avg(net) b from w where k = 'rest' and wk between -10 and -1 group by 1, 2 having count(*) >= 8),
  ri as (select w.o, w.wk, percentile_cont(0.5) within group (order by w.net / bs.b) i from w join bs using (o, c) where w.k = 'rest' and w.wk < (select op.age from op where op.o = w.o) group by 1, 2),
  wj as (select o, c, k, jsonb_agg(jsonb_build_array(wk, round(net::numeric), round(v::numeric)) order by wk) j from w where k <> 'rest' and wk <= 30 group by 1, 2, 3)
  select jsonb_build_object('allowed', true, 'near_miles', p_near, 'far_miles', p_far, 'first', v_first, 'to', v_to,
    'new', (select coalesce(jsonb_agg(jsonb_build_object('code', op.o, 'opened', op.a, 'weeks', op.age, 'placed', exists (select 1 from store_places p where p.code = op.o and p.lat is not null),
        'net_day', (select round(avg(s.net)::numeric, 2) from s where s.c = op.o and s.day >= op.a + 28), 'rest_n', (select count(*) from ms where ms.o = op.o and ms.k = 'rest'),
        'near', (select coalesce(jsonb_agg(jsonb_build_object('code', q.c, 'miles', round(q.mi::numeric, 1), 'state', q.state, 'step', round((100 * (exp(q.v) - 1))::numeric, 1), 'odds', q.odds, 'usd_step', round(q.usd_step::numeric, 2), 'year', round((100 * (exp(q.y) - 1))::numeric, 1), 'usd_year', round(q.usd_year::numeric, 2),
                    'lines', case when q.state in ('both', 'one') then (select wj.j from wj where wj.o = q.o and wj.c = q.c and wj.k = 'near') end) order by q.mi), '[]'::jsonb) from q where q.o = op.o),
        'lines', case when exists (select 1 from q where q.o = op.o and q.state in ('both', 'one')) then (select wj.j from wj where wj.o = op.o and wj.k = 'new') end,
        'rest', case when exists (select 1 from q where q.o = op.o and q.state in ('both', 'one')) then (select jsonb_agg(jsonb_build_array(ri.wk, round(ri.i::numeric, 4)) order by ri.wk) from ri where ri.o = op.o and ri.wk <= 30) end) order by op.a), '[]'::jsonb) from op))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.insight_new_stores(numeric, numeric) from public, anon, authenticated;

-- Each store's five nearest sister stores, and every store on the map with its sales change on a year before (the last 91 days, same days 364 back).
create or replace function public.insight_places() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare v_to date; v_out jsonb;
begin
  select max(day) into v_to from ct_sales_day where net >= 100;
  with st as materialized (select l.code c, l.state, p.lat::float8 lat, p.lng::float8 lng from ct_locations l left join store_places p on p.code = l.code where l.active and l.code <> '000000' and exists (select 1 from ct_sales_day s where s.location_code = l.code and s.net >= 100)),
  pr as (select a.location_code c, sum(a.net) n1, sum(b.net) n0, count(*) n from ct_sales_day a join ct_sales_day b on b.location_code = a.location_code and b.day = a.day - 364 where a.day > v_to - 91 and a.day <= v_to and a.net >= 100 and b.net >= 100 group by 1),
  nn as (select a.c, b.c o, miles(a.lat, a.lng, b.lat, b.lng) mi, row_number() over (partition by a.c order by miles(a.lat, a.lng, b.lat, b.lng)) r from st a join st b on b.c <> a.c where a.lat is not null and b.lat is not null)
  select jsonb_build_object('allowed', true, 'from', v_to - 90, 'to', v_to, 'missing', (select coalesce(jsonb_agg(c order by c), '[]'::jsonb) from st where lat is null),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', st.c, 'state', st.state, 'lat', round(st.lat::numeric, 5), 'lng', round(st.lng::numeric, 5), 'change', case when pr.n >= 60 then round((100 * (pr.n1 / pr.n0 - 1))::numeric, 1) end,
        'near', (select jsonb_agg(jsonb_build_array(nn.o, round(nn.mi::numeric, 1)) order by nn.r) from nn where nn.c = st.c and nn.r <= 5)) order by st.c), '[]'::jsonb) from st left join pr on pr.c = st.c where st.lat is not null))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.insight_places() from public, anon, authenticated;
