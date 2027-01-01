-- Any stretch of days on Labor and Buying (branch period-ops). Every function takes the same dates: the stretch (p_from, p_to), the one just before it (p_prev_from, p_prev_to) and the one a
-- year before (p_year_from, p_year_to), as usePeriod() in core.ts hands them over. New functions only; nothing that exists is changed.
-- How a stretch is held against another:
--   Labor and hours: the same store on the same day (as far into its own stretch), somebody clocked in on both. A share of sales also wants $100 or more in sales on both days.
--   Bills and orders land on delivery days, so a day can't be held against a day: there it is the same stores over the whole stretch. A store is in when it traded ($100 or more) on all its
--   days but a few: none missing under a week, one under four weeks, two in a month (the rule the monthly food cost already has), one in fifteen beyond that.
--   Each side is handed back as sums, so the page divides sums and never averages a share. A side that starts before the first day on file comes back empty, never short.
-- Runs of days as [[first, last], ...], to name what isn't on file
create or replace function public.between_runs(p date[]) returns jsonb language sql immutable set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_array(a, z) order by a), '[]'::jsonb) from (select min(d) a, max(d) z from (select d, d - (row_number() over (order by d))::int g from (select distinct unnest(p) d) u) q group by g) r $$;
-- The first day of the bar a day is in
create or replace function public.between_bar(d date, p_by text) returns date language sql immutable as $$ select case p_by when 'week' then d - (extract(isodow from d)::int - 1) when 'month' then d - (extract(day from d)::int - 1) else d end $$;
-- Trading days a store may miss in a stretch of n days and still be held against another stretch
create or replace function public.between_miss(n integer) returns integer language sql immutable as $$ select case when n < 7 then 0 when n < 28 then 1 else greatest(2, n / 15) end $$;

create or replace function public.r2(v double precision) returns numeric language sql immutable as $$ select round(v::numeric, 2) $$;

-- LABOR. One row a store, one row a bar, and the overtime of each store in each bar. ct_labor_used: what the Labor page leaves out is left out here too.
-- stores: [store, days, hours, overtime, cost, share cost, share net, share hours, net, prev, year]; prev and year: [store days, h, h0, ot, ot0, cost, cost0, share cost, share cost0, share net, share net0, share h, share h0],
-- this stretch then the other one (0), on the store days both have. bars: [bar, stores, days, hours, ot, cost, share cost, share net, share hours, then a year before: h0, ot0, cost0, share cost0, share net0, share h0]
create or replace function public.dunkin_labor_between(p_from date, p_to date, p_prev_from date, p_prev_to date, p_year_from date, p_year_to date, p_codes text[] default null, p_by text default 'day')
returns jsonb language plpgsql stable security definer set search_path to 'public' set work_mem to '48MB' as $function$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to < p_from or p_to - p_from > 1100 then return jsonb_build_object('allowed', true, 'error', 'a first and a last day are needed'); end if;
  with st as materialized (select code c from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))),
  w(k, a, z) as (values ('cur', p_from, p_to), ('prev', p_prev_from, p_prev_to), ('year', p_year_from, p_year_to)),
  lab as materialized (select b.location_code c, b.day, (coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0))::float8 h, coalesce(b.ot_hours, 0)::float8 ot, coalesce(b.cost, 0)::float8 cost, s.net::float8 net, coalesce(s.net, 0) >= 100 ok
    from ct_labor_used b join st on st.c = b.location_code left join ct_sales_day s on s.location_code = b.location_code and s.day = b.day where (b.day between p_from and p_to or b.day between p_prev_from and p_prev_to or b.day between p_year_from and p_year_to) and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0),
  d as materialized (select w.k, l.*, l.day - w.a i from w join lab l on l.day between w.a and w.z),
  a as materialized (select c, between_bar(day, p_by) b, count(*) n, sum(h) h, sum(ot) ot, sum(cost) cost, sum(cost) filter (where ok) lc, sum(net) filter (where ok) ln, sum(h) filter (where ok) lh from d where k = 'cur' group by 1, 2),
  p as materialized (select o.k, x.c, between_bar(x.day, p_by) b, count(*) n, min(x.day) since, sum(x.h) h, sum(o.h) h0, sum(x.ot) ot, sum(o.ot) ot0, sum(x.cost) cost, sum(o.cost) cost0, sum(x.cost) filter (where x.ok and o.ok) lc, sum(o.cost) filter (where x.ok and o.ok) lc0,
      sum(x.net) filter (where x.ok and o.ok) ln, sum(o.net) filter (where x.ok and o.ok) ln0, sum(x.h) filter (where x.ok and o.ok) lh, sum(o.h) filter (where x.ok and o.ok) lh0 from d x join d o on o.c = x.c and o.i = x.i and o.k <> 'cur' where x.k = 'cur' group by 1, 2, 3),
  dd as materialized (select k, day, count(*) n from d group by 1, 2), sd as materialized (select s.day, sum(s.net) net from ct_sales_day s join st on st.c = s.location_code where s.day between p_from and p_to and s.net >= 100 group by 1),
  sn as (select s.location_code c, sum(s.net) net from ct_sales_day s where s.day between p_from and p_to group by 1),
  ac as (select c, sum(n) n, sum(h) h, sum(ot) ot, sum(cost) cost, sum(lc) lc, sum(ln) ln, sum(lh) lh from a group by 1),
  ps as (select k, c, jsonb_build_array(sum(n), r2(sum(h)), r2(sum(h0)), r2(sum(ot)), r2(sum(ot0)), r2(sum(cost)), r2(sum(cost0)), r2(sum(lc)), r2(sum(lc0)), r2(sum(ln)), r2(sum(ln0)), r2(sum(lh)), r2(sum(lh0))) j from p group by 1, 2),
  bc as (select b, count(*) stores, sum(h) h, sum(ot) ot, sum(cost) cost, sum(lc) lc, sum(ln) ln, sum(lh) lh from a group by 1), bd as (select between_bar(day, p_by) b, count(*) days from dd where k = 'cur' group by 1),
  bp as (select b, sum(h0) h0, sum(ot0) ot0, sum(cost0) cost0, sum(lc0) lc0, sum(ln0) ln0, sum(lh0) lh0 from p where k = 'year' group by 1)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'by', p_by, 'first', (select min(day) from ct_labor_day where reg_hours + ot_hours > 0), 'last', (select max(day) from dd where k = 'cur'),
    'on_file', (select jsonb_object_agg(w.k, jsonb_build_object('days', x.days, 'store_days', x.n, 'matched', y.n, 'since', y.since)) from w left join (select k, count(*) days, sum(n) n from dd group by 1) x on x.k = w.k left join (select k, sum(n) n, min(since) since from p group by 1) y on y.k = w.k),
    'missing', between_runs((select array_agg(day) from sd where day not in (select day from dd where k = 'cur'))),
    'ot_states', (select coalesce(jsonb_agg(distinct coalesce(l.state, 'No state')), '[]'::jsonb) from ct_locations l where l.code in (select location_code from ct_labor_day where ot_hours > 0)),
    'stores', (select coalesce(jsonb_agg(jsonb_build_array(a.c, a.n, r2(a.h), r2(a.ot), r2(a.cost), r2(a.lc), r2(a.ln), r2(a.lh), round(sn.net, 2), pp.j, py.j) order by a.c), '[]'::jsonb) from ac a left join sn on sn.c = a.c left join ps pp on pp.c = a.c and pp.k = 'prev' left join ps py on py.c = a.c and py.k = 'year'),
    'bars', (select coalesce(jsonb_agg(jsonb_build_array(bc.b, stores, bd.days, r2(h), r2(ot), r2(cost), r2(lc), r2(ln), r2(lh), r2(h0), r2(ot0), r2(cost0), r2(lc0), r2(ln0), r2(lh0)) order by bc.b), '[]'::jsonb) from bc join bd on bd.b = bc.b left join bp on bp.b = bc.b),
    'ot', (select coalesce(jsonb_agg(jsonb_build_array(c, b, r2(ot))), '[]'::jsonb) from a where ot > 0)) into r;
  return r;
end $function$;
revoke all on function public.dunkin_labor_between(date, date, date, date, date, date, text[], text), public.between_runs(date[]), public.between_bar(date, text), public.between_miss(integer), public.r2(double precision) from public, anon;
grant execute on function public.dunkin_labor_between(date, date, date, date, date, date, text[], text) to authenticated, service_role;
