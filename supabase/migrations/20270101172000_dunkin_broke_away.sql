-- Stores that broke away from the rest. Members only, read-only, no tables.
-- Each store's net sales a day against the same days a year before (364 back), less the middle store of the same state group (Illinois, or
-- every other state), for the last 91 days and, on their own, for the 91 days before those. A store is listed when it is p_drop or more below the
-- middle in BOTH. p_leave_out: stores near a new sister store (the page's list), which have their own explanation. Stores with sales on
-- fewer than 95% of the days on file are not judged. Holidays are left out.
-- usd_year: what the drop of the last 91 days is worth over a year, at the store's sales a day a year before and 362 open days.
-- months: net sales and visits a day by month, labor as a share of sales where labor is on file, and middle = the store's own first year on file
-- carried along the middle store's path, which is where it would be if it had moved like the rest. Months that are not over are left out.
create or replace function public.dunkin_broke_away(p_leave_out text[] default '{}', p_drop numeric default 0.15) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off set work_mem = '32MB' as $fn$
declare v_first date; v_to date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select min(day), max(day) into v_first, v_to from ct_sales_day where net >= 100;
  if v_to is null then return jsonb_build_object('allowed', true, 'to', null, 'stores', '[]'::jsonb); end if;
  with hol as (select x::date d from generate_series(v_first::timestamp, v_to::timestamp, interval '1 day') x where sched_holiday(x::date) is not null),
  s as materialized (select s.location_code c, case when l.state = 'IL' then 'IL' else 'Other' end g, s.day, s.net::float8 net, s.checks::float8 v, date_trunc('month', s.day::timestamp)::date m
        from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.net >= 100 and not exists (select 1 from hol where hol.d = s.day)),
  fu as (select c from s group by c having count(*) >= 0.95 * (v_to - v_first + 1 - (select count(*) from hol))),
  av as (select c, g, avg(net) filter (where day > v_to - 91) n1, avg(net) filter (where day > v_to - 91 - 364 and day <= v_to - 364) p1,
                      avg(net) filter (where day > v_to - 182 and day <= v_to - 91) n2, avg(net) filter (where day > v_to - 182 - 364 and day <= v_to - 91 - 364) p2,
                      avg(v) filter (where day > v_to - 91) v1, avg(v) filter (where day > v_to - 91 - 364 and day <= v_to - 364) w1 from s join fu using (c) group by 1, 2),
  md as (select g, percentile_cont(0.5) within group (order by ln(n1 / p1)) m1, percentile_cont(0.5) within group (order by ln(n2 / p2)) m2, count(*) n from av where n1 > 0 and p1 > 0 and n2 > 0 and p2 > 0 group by g),
  r as materialized (select av.*, exp(ln(n1 / p1) - m1) - 1 d1, exp(ln(n2 / p2) - m2) - 1 d2, md.n from av join md using (g)),
  hit as (select * from r where d1 <= -p_drop and d2 <= -p_drop and not c = any (coalesce(p_leave_out, '{}'))),
  mo as materialized (select c, g, m, avg(net) net, avg(v) v from s join fu using (c) where (m + interval '1 month')::date - 1 <= v_to group by 1, 2, 3 having count(*) >= 15),
  ba as (select c, avg(net) b, avg(v) bv from mo where m < v_first + 365 group by 1),
  mp as (select mo.g, mo.m, percentile_cont(0.5) within group (order by mo.net / ba.b) i, percentile_cont(0.5) within group (order by mo.v / ba.bv) iv from mo join ba using (c) group by 1, 2),
  lb as (select b.location_code c, date_trunc('month', b.day::timestamp)::date m, sum(b.cost) / nullif(sum(x.net), 0) p, avg(b.cost) cost from ct_labor_day b join hit on hit.c = b.location_code join s x on x.c = b.location_code and x.day = b.day where b.cost > 0 group by 1, 2)
  select jsonb_build_object('allowed', true, 'from', v_to - 90, 'to', v_to, 'drop', p_drop, 'judged', (select count(*) from r), 'left_out', (select count(*) from r where c = any (coalesce(p_leave_out, '{}'))),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', h.c, 'recent', round((100 * h.d1)::numeric, 1), 'before', round((100 * h.d2)::numeric, 1), 'net', round(h.n1::numeric, 2), 'net0', round(h.p1::numeric, 2), 'visits', round(h.v1::numeric, 1), 'visits0', round(h.w1::numeric, 1),
        'usd_year', round((h.d1 * h.p1 * 362)::numeric),
        'months', (select jsonb_agg(jsonb_build_array(to_char(mo.m, 'YYYY-MM'), round(mo.net::numeric), round((ba.b * mp.i)::numeric), round(mo.v::numeric), round((ba.bv * mp.iv)::numeric), round((100 * lb.p)::numeric, 1), round(lb.cost::numeric)) order by mo.m)
                   from mo join ba on ba.c = mo.c join mp on mp.g = mo.g and mp.m = mo.m left join lb on lb.c = mo.c and lb.m = mo.m where mo.c = h.c)) order by h.d1 * h.p1), '[]'::jsonb) from hit h))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.dunkin_broke_away(text[], numeric) from public, anon;
grant execute on function public.dunkin_broke_away(text[], numeric) to authenticated, service_role;
