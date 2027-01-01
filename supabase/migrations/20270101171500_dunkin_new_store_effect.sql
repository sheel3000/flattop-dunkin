-- What happened to nearby sister stores when a new store opened. Members only, read-only, no tables.
-- A new store is one whose first day with $100 of sales is two weeks or more after the first day on file. WHICH STORES ARE NEAR IT is a
-- judgement (no map distance is on file): the page sends its list, p_near = {"new store": ["near store", ...], ...}. Nothing about it is kept here.
-- "The rest": stores of the same state group (Illinois, or every other state) with sales on 95% of the days on file, that are neither new nor on any list.
-- Two ways for each near store, holidays left out:
--   step   its sales a day against the middle of the rest, weeks 1 to 10 after the opening against the 10 weeks before (week 0 is skipped).
--          odds = the share of the rest that moved as much as it did over the same weeks.
--   year   weeks 26 to 44 after the opening against the same weekdays a year before, less the middle change of the rest. Only when both are on file.
-- state: both = fell both ways and odds 10% or less; one = fell that clearly, but the second way is not on file yet; early = fewer than ten weeks
-- since it opened; none = anything else. usd_step and usd_year are dollars of sales a day.
-- weeks: net sales a day from 12 weeks before to 30 after, for the new store and the near stores that count; rest = the middle of the rest, 1 = its ten weeks before.
create or replace function public.dunkin_new_store_effect(p_near jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off set work_mem = '48MB' as $fn$
declare v_first date; v_to date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_near is null or jsonb_typeof(p_near) <> 'object' or length(p_near::text) > 20000 or exists (select 1 from jsonb_each(p_near) e where jsonb_typeof(e.value) <> 'array') then
    return jsonb_build_object('allowed', true, 'error', 'near must be a list of stores for each new store'); end if;
  select min(day), max(day) into v_first, v_to from ct_sales_day where net >= 100;
  with hol as (select x::date d from generate_series(v_first::timestamp, v_to::timestamp, interval '1 day') x where sched_holiday(x::date) is not null),
  st as (select code c, case when state = 'IL' then 'IL' else 'Other' end g from ct_locations where active and code <> '000000'),
  s as materialized (select s.location_code c, s.day, s.net::float8 net, s.checks::float8 v from ct_sales_day s join st on st.c = s.location_code where s.net >= 100 and not exists (select 1 from hol where hol.d = s.day)),
  fd as (select location_code c, min(day) a, count(*) n from ct_sales_day where net >= 100 group by 1),
  op as materialized (select fd.c o, st.g, fd.a, (v_to - fd.a + 1) / 7 age from fd join st on st.c = fd.c where fd.a > v_first + 13),
  nr as materialized (select distinct op.o, st.c from op join jsonb_each(p_near) e on e.key = op.o cross join jsonb_array_elements_text(e.value) q(c) join st on st.c = q.c where st.c <> op.o),
  ct as materialized (select st.c, st.g from st join fd on fd.c = st.c where fd.n >= 0.95 * (v_to - v_first + 1) and not exists (select 1 from op where op.o = st.c)
        and not exists (select 1 from jsonb_each(p_near) e where e.value ? st.c)),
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
  r as materialized (select nr.o, nr.c, sa.v, sa.pre, round((select count(*) filter (where abs(z.v) >= abs(sa.v))::numeric / nullif(count(*), 0) from sa z where z.o = nr.o and z.k = 'rest' and z.n0 >= 8 and z.n1 >= 8), 2) odds,
               (exp(sa.v) - 1) * sa.pre usd_step, case when yb.n1 >= 100 and yb.n0 >= 100 then ln(yb.post / yb.pre) - ym.m end y, case when yb.n1 >= 100 and yb.n0 >= 100 then (exp(ln(yb.post / yb.pre) - ym.m) - 1) * yb.pre end usd_year, sa.n0, sa.n1, op.age
         from nr join op on op.o = nr.o left join sa on sa.o = nr.o and sa.c = nr.c and sa.k = 'near' left join yb on yb.o = nr.o and yb.c = nr.c and yb.k = 'near' left join ym on ym.o = nr.o),
  q as materialized (select r.*, case when age < 11 then 'early' when v is null or n0 < 8 or n1 < 8 or v >= 0 or odds > 0.10 then 'none' when y is null then 'one' when y < 0 then 'both' else 'none' end state from r),
  bs as (select o, c, avg(net) b from w where k = 'rest' and wk between -10 and -1 group by 1, 2 having count(*) >= 8),
  ri as (select w.o, w.wk, percentile_cont(0.5) within group (order by w.net / bs.b) i from w join bs using (o, c) where w.k = 'rest' and w.wk < (select op.age from op where op.o = w.o) group by 1, 2),
  wj as (select o, c, k, jsonb_agg(jsonb_build_array(wk, round(net::numeric), round(v::numeric)) order by wk) j from w where k <> 'rest' and wk <= 30 group by 1, 2, 3)
  select jsonb_build_object('allowed', true, 'first', v_first, 'to', v_to,
    'new', (select coalesce(jsonb_agg(jsonb_build_object('code', op.o, 'opened', op.a, 'weeks', op.age, 'listed', coalesce(p_near ? op.o, false),
        'net_day', (select round(avg(s.net)::numeric, 2) from s where s.c = op.o and s.day >= op.a + 28), 'rest_n', (select count(*) from ms where ms.o = op.o and ms.k = 'rest'),
        'near', (select coalesce(jsonb_agg(jsonb_build_object('code', q.c, 'state', q.state, 'step', round((100 * (exp(q.v) - 1))::numeric, 1), 'odds', q.odds, 'usd_step', round(q.usd_step::numeric, 2), 'year', round((100 * (exp(q.y) - 1))::numeric, 1), 'usd_year', round(q.usd_year::numeric, 2),
                    'lines', case when q.state in ('both', 'one') then (select wj.j from wj where wj.o = q.o and wj.c = q.c and wj.k = 'near') end) order by q.usd_step), '[]'::jsonb) from q where q.o = op.o),
        'lines', case when exists (select 1 from q where q.o = op.o and q.state in ('both', 'one')) then (select wj.j from wj where wj.o = op.o and wj.k = 'new') end,
        'rest', case when exists (select 1 from q where q.o = op.o and q.state in ('both', 'one')) then (select jsonb_agg(jsonb_build_array(ri.wk, round(ri.i::numeric, 4)) order by ri.wk) from ri where ri.o = op.o and ri.wk <= 30) end) order by op.a), '[]'::jsonb) from op))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.dunkin_new_store_effect(jsonb) from public, anon;
grant execute on function public.dunkin_new_store_effect(jsonb) to authenticated, service_role;
