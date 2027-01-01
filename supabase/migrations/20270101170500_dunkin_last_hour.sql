-- What each store rings in its first and last full hour open, and what an hour of labor costs there. Members only, read-only, no tables.
-- Opening and closing: Oracle's quarter-hours (orc_store_quarter), the middle of the last 28 days on file (today that is one day). A store
-- is taken to close half an hour after its last check, rounded down to the hour, and to open with its first: the last FULL hour is the
-- one before that, so a store that closes at 8:30 is not judged on half an hour.
-- The 92 days to the latest day with hourly sales, cut in two halves, and the same days a year before where they are on file. Each
-- number is an average over every day the store rang anything. Holidays are left out (sched_holiday). A store that rings at 1 AM on
-- most days is open all night and is only marked as such. Stores are left out of a half with fewer than 10 days.
-- rate: labor dollars an hour over the same 92 days, as it is. People clocked at no cost pull it down; the page puts a floor under it.
-- How many people would go home and how much of a sale is kept are not in here: the page sets both, in sight.
create or replace function public.dunkin_last_hour(p_to date default null) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare v_to date; v_q date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(h.day) into v_to from ct_hours_day h; v_to := least(coalesce(p_to, v_to), v_to);
  select max(q.day) into v_q from orc_store_quarter q;
  if v_to is null or v_q is null then return jsonb_build_object('allowed', true, 'to', v_to, 'stores', '[]'::jsonb); end if;
  with qd as (select location_code c, day, min(minute) a, max(minute) z from orc_store_quarter where day > v_q - 28 and checks > 0 group by 1, 2),
  oc as (select c, ceil((percentile_cont(0.5) within group (order by a) - 15) / 60.0)::int fh, floor((percentile_cont(0.5) within group (order by z) + 30) / 60.0)::int - 1 lh, count(*) n from qd group by 1),
  -- the days that count, and which stretch each belongs to
  dd as (select x::date d, case when x::date > v_to - 46 then 'b' else 'a' end p from generate_series((v_to - 91)::timestamp, v_to::timestamp, interval '1 day') x where sched_holiday(x::date) is null
         union all select x::date, 'y' from generate_series((v_to - 91 - 364)::timestamp, (v_to - 364)::timestamp, interval '1 day') x where sched_holiday(x::date) is null),
  h0 as materialized (select h.location_code c, h.day, dd.p, h.hour, h.checks, h.amount from dd join ct_hours_day h on h.day = dd.d),
  hd as materialized (select h0.c, h0.p, h0.day from h0 join ct_locations l on l.code = h0.c where l.active and l.code <> '000000' group by 1, 2, 3),
  n as materialized (select c, p, count(*) n from hd group by 1, 2),
  h as materialized (select h0.* from h0 left join oc on oc.c = h0.c where (h0.hour in (oc.fh, oc.lh) or h0.hour = 1) and h0.c in (select c from n)),
  ng as (select h.c from h join n on n.c = h.c and n.p = h.p where h.hour = 1 and h.p <> 'y' and h.checks > 0 group by h.c having count(*) > 0.5 * (select sum(x.n) from n x where x.c = h.c and x.p <> 'y')),
  e as (select h.c, h.p, case when h.hour = oc.lh then 'last' else 'first' end w, h.hour, sum(h.checks) visits, sum(h.amount) sales, count(*) filter (where h.checks > 0) days
        from h join oc on oc.c = h.c and h.hour in (oc.fh, oc.lh) group by 1, 2, 3, 4),
  j as (select e.c, e.w, jsonb_build_object('hour', e.hour,
               'sales', round(sum(e.sales) filter (where e.p <> 'y') / sum(n.n) filter (where e.p <> 'y'), 2), 'visits', round(sum(e.visits) filter (where e.p <> 'y')::numeric / sum(n.n) filter (where e.p <> 'y'), 2),
               'open', round(sum(e.days) filter (where e.p <> 'y')::numeric / sum(n.n) filter (where e.p <> 'y'), 2),
               'a', round(max(e.sales / n.n) filter (where e.p = 'a' and n.n >= 10), 2), 'b', round(max(e.sales / n.n) filter (where e.p = 'b' and n.n >= 10), 2), 'year', round(max(e.sales / n.n) filter (where e.p = 'y' and n.n >= 10), 2)) j
        from e join n on n.c = e.c and n.p = e.p group by 1, 2, e.hour),
  r as (select b.location_code c, sum(b.cost) / nullif(sum(coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0)), 0) rate from ct_labor_day b where b.day between v_to - 91 and v_to group by 1)
  select jsonb_build_object('allowed', true, 'from', v_to - 91, 'to', v_to, 'half', v_to - 45, 'times_day', v_q, 'times_days', (select count(distinct day) from qd),
    'year_days', (select count(distinct day) from hd where p = 'y'), 'year_from', (select min(day) from hd where p = 'y'), 'year_to', (select max(day) from hd where p = 'y'),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', oc.c, 'night', exists (select 1 from ng where ng.c = oc.c), 'rate', round(r.rate, 2),
        'first', (select j.j from j where j.c = oc.c and j.w = 'first'), 'last', (select j.j from j where j.c = oc.c and j.w = 'last')) order by oc.c), '[]'::jsonb)
      from oc left join r on r.c = oc.c where exists (select 1 from n where n.c = oc.c)))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.dunkin_last_hour(date) from public, anon;
grant execute on function public.dunkin_last_hour(date) to authenticated, service_role;
