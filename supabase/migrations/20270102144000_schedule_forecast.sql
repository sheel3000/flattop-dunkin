-- The schedule's expected visits follow the forecast (the owner said yes on Jan 1, 2027). Additive: everything dunkin_schedule_demand answered before is still there, with the same names and the same numbers.
--
--   forecast_hours_between(store, from, to)   forecast_hours() for several days at once. forecast_hours() is now this for one day: the rule is written once
--   schedule_forecast(store, from, to)        the forecast as the schedule counts it. Service only
--   dunkin_schedule_demand(store, week)       each day gains
--       forecast  {made, ahead, checks, sales, hours: [{hour, checks, sales}]}: only for a day with a real morning's forecast at most 14 days ahead. The app plans on it where it is there and on the day's own average where it isn't
--       came      {checks, sales, hours}: what was rung up, for a day that is over
--     The day's own hours, checks and sales stay the average of up to eight past weekdays: the app calls them "Before", and keeps one person on in every hour that had a visit in either of the two.
--
-- One count. The schedule's numbers (this line, the store's transactions for a labor hour, what came) are checks by hour of sale, which add up to about 2% more than the day's own check count that the forecast is made on.
-- So the forecast is raised by the store's own ratio of the two over the 8 weeks before it was made. Without that the switch itself would look like 2% fewer visits.
create or replace function public.forecast_hours_between(p_store text, p_from date, p_to date) returns table (day date, hour integer, checks double precision)
language sql stable security definer set search_path to 'public' set jit to 'off' as $fn$
  with f as materialized (select f.day, f.made, f.checks, extract(dow from f.day)::integer as dow, extract(dow from f.day) in (0, 6) as wk, case when forecast_event(f.day) then forecast_last_year(f.day) end as ly from forecast_days(p_from, p_to, p_store) f),
  cand as materialized (select h.day, h.hour, h.checks::float8 as c from ct_hours_day h where h.location_code = p_store and h.day >= (select min(f.made) from f) - 91 and h.day < (select max(f.made) from f)),
  cd as materialized (select distinct cand.day from cand),
  cl as materialized (select cd.day, extract(dow from cd.day)::integer as dow, forecast_event(cd.day) as ev from cd),
  dd as materialized (select f.day as t, cl.day, cl.dow = f.dow as same, cl.day >= f.made - 42 and case when f.wk then cl.dow = f.dow else cl.dow not in (0, 6) end as near, row_number() over (partition by f.day, cl.dow = f.dow order by cl.day desc) as rn
      from f join cl on not cl.ev and cl.day < f.made and cl.day >= f.made - 91),
  a as (select dd.t, c.hour, sum(c.c) as c from dd join cand c on c.day = dd.day where dd.same and dd.rn <= 8 group by 1, 2),
  b as (select dd.t, c.hour, sum(c.c) as c from dd join cand c on c.day = dd.day where dd.near group by 1, 2),
  n as (select dd.t, greatest(count(*) filter (where dd.near), 1) as days from dd group by 1),
  s as (select t, hour, coalesce(a.c, 0) + 5 * coalesce(b.c, 0) / n.days as c from a full join b using (t, hour) join n using (t)),
  p as (select t, hour, s.c / nullif(sum(s.c) over (partition by t), 0) as p from s),
  l as materialized (select f.day as t, h.hour, h.checks::float8 / nullif(sum(h.checks) over (partition by f.day), 0) as p from f join ct_hours_day h on h.location_code = p_store and h.day = f.ly)
  select f.day, q.hour, f.checks * case when exists (select 1 from l where l.t = f.day) then 0.5 * coalesce(q.p, 0) + 0.5 * coalesce(q.lp, 0) else q.p end
  from f join (select t, hour, p.p, l.p as lp from p full join l using (t, hour)) q on q.t = f.day order by 1, 2
$fn$;
create or replace function public.forecast_hours(p_store text, p_day date) returns table (hour integer, checks double precision)
language sql stable security definer set search_path to 'public' set jit to 'off' as $fn$
  select b.hour, b.checks from forecast_hours_between(p_store, p_day, p_day) b order by 1
$fn$;

create or replace function public.schedule_forecast(p_store text, p_from date, p_to date) returns table (day date, made date, ahead integer, checks numeric, sales numeric, hours jsonb)
language sql stable security definer set search_path to 'public' set jit to 'off' as $fn$
  with f as materialized (select * from forecast_days(p_from, p_to, p_store) f where f.how = 'live' and f.ahead between 1 and 14 and f.checks > 0 and f.net > 0),
  -- the store's checks by hour against its own daily count, over the 8 weeks before the first of these mornings. Under 7 days on file: left as it is
  r as materialized (select case when count(*) >= 7 then sum(h.c) / sum(s.checks) else 1 end::float8 as r from (select h.day, sum(h.checks)::float8 as c from ct_hours_day h where h.location_code = p_store and h.day >= (select min(f.made) from f) - 56 and h.day < (select min(f.made) from f) group by 1) h
      join ct_sales_day s on s.location_code = p_store and s.day = h.day and s.checks > 0),
  -- dollars for a check, by hour, over the last six weeks: how the day's sales fall over its hours
  tk as materialized (select h.hour, sum(h.amount)::float8 / nullif(sum(h.checks), 0) as v from ct_hours_day h where h.location_code = p_store and h.day >= (select min(f.made) from f) - 42 and h.day < (select min(f.made) from f) group by 1),
  q as (select b.day, b.hour, b.checks * r.r as c, b.checks * greatest(coalesce(tk.v, 0), 0) as w from forecast_hours_between(p_store, p_from, p_to) b join f on f.day = b.day cross join r left join tk on tk.hour = b.hour where b.checks is not null),
  z as (select q.day, q.hour, round(q.c::numeric, 2) as c, round((f.net * q.w / nullif(sum(q.w) over (partition by q.day), 0))::numeric, 2) as a from q join f on f.day = q.day)
  select f.day, f.made, f.ahead, sum(z.c), sum(z.a), jsonb_agg(jsonb_build_object('hour', z.hour, 'checks', z.c, 'sales', coalesce(z.a, 0)) order by z.hour) from z join f on f.day = z.day group by 1, 2, 3
$fn$;
revoke all on function public.forecast_hours_between(text, date, date), public.forecast_hours(text, date), public.schedule_forecast(text, date, date) from public, anon, authenticated;
grant execute on function public.forecast_hours_between(text, date, date), public.forecast_hours(text, date), public.schedule_forecast(text, date, date) to service_role;

create or replace function public.dunkin_schedule_demand(p_store text, p_week date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_today date := (now() at time zone 'America/Chicago')::date;
  v_d date; v_hol text; v_ly date; v_used date[]; v_basis text; v_n int; v_hrs jsonb; v_c numeric; v_s numeric; v_to date;
  v_days jsonb := '[]'::jsonb; v_last jsonb := '[]'::jsonb; v_rate jsonb; v_usual jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_week is not null then
    for i in 0..6 loop
      v_d := p_week + i; v_hol := sched_holiday(v_d); v_used := null; v_basis := null; v_ly := null;
      if v_hol is not null then
        -- the same holiday a year earlier (Thanksgiving moves, so look it up by name)
        select v_d - g into v_ly from generate_series(358, 372) g where sched_holiday(v_d - g) = v_hol limit 1;
        if v_ly is not null and v_ly < v_today and exists (select 1 from ct_hours_day h where h.location_code = p_store and h.day = v_ly) then
          v_used := array[v_ly]; v_basis := 'same_holiday';
        end if;
      end if;
      if v_used is null then
        with same as (select h.day, sched_holiday(h.day) is not null as is_holiday from ct_hours_day h
                      where h.location_code = p_store and h.day < least(p_week, v_today) and extract(dow from h.day) = extract(dow from v_d) group by h.day),
             pool as (select s.day from same s where s.is_holiday = (not exists (select 1 from same o where not o.is_holiday)))
        select array_agg(q.day order by q.day) into v_used
          from (select p.day from pool p where p.day > (select max(x.day) from pool x) - 91 order by p.day desc limit 8) q;
        if v_used is not null then v_basis := case when sched_holiday(v_used[1]) is null then 'weekdays' else 'holidays_only' end; end if;
      end if;
      if v_used is null then
        v_days := v_days || jsonb_build_array(jsonb_build_object('day', v_d, 'weekday', extract(dow from v_d)::int, 'holiday', v_hol, 'n_days', 0,
          'based_on', '[]'::jsonb, 'basis', null, 'hours', '[]'::jsonb, 'checks', null, 'sales', null));
      else
        v_n := cardinality(v_used);
        select coalesce(jsonb_agg(jsonb_build_object('hour', q.hour, 'checks', q.c, 'sales', q.a) order by q.hour), '[]'::jsonb), sum(q.c), sum(q.a) into v_hrs, v_c, v_s
          from (select h.hour, round(sum(coalesce(h.checks, 0))::numeric / v_n, 2) c, round(sum(coalesce(h.amount, 0)) / v_n, 2) a
                from ct_hours_day h where h.location_code = p_store and h.day = any(v_used) group by h.hour) q;
        v_days := v_days || jsonb_build_array(jsonb_build_object('day', v_d, 'weekday', extract(dow from v_d)::int, 'holiday', v_hol, 'n_days', v_n,
          'based_on', to_jsonb(v_used), 'basis', v_basis, 'hours', v_hrs, 'checks', v_c, 'sales', v_s));
      end if;
    end loop;
    for i in 0..6 loop
      v_d := p_week + i - 364;
      if v_d < v_today then
        select sum(coalesce(h.checks, 0)), sum(coalesce(h.amount, 0)), count(*) into v_c, v_s, v_n from ct_hours_day h where h.location_code = p_store and h.day = v_d;
        if v_n = 0 then
          v_c := null; v_s := null;
          select s.net into v_s from ct_sales_day s where s.location_code = p_store and s.day = v_d;
        end if;
        if v_c is not null or v_s is not null then
          v_last := v_last || jsonb_build_array(jsonb_build_object('day', v_d, 'weekday', extract(dow from v_d)::int, 'holiday', sched_holiday(v_d), 'checks', v_c, 'sales', round(v_s, 2)));
        end if;
      end if;
    end loop;
  end if;
  -- the forecast and what came, next to each day
  if p_week is not null then
    select coalesce(jsonb_agg(e.v || case when sf.day is null then '{}'::jsonb else jsonb_build_object('forecast', jsonb_build_object('made', sf.made, 'ahead', sf.ahead, 'checks', sf.checks, 'sales', sf.sales, 'hours', sf.hours)) end
          || case when cm.j is null then '{}'::jsonb else jsonb_build_object('came', cm.j) end order by e.o), '[]'::jsonb) into v_days
      from jsonb_array_elements(v_days) with ordinality e(v, o) left join schedule_forecast(p_store, p_week, p_week + 6) sf on sf.day = (e.v->>'day')::date
      left join (select h.day, jsonb_build_object('checks', sum(coalesce(h.checks, 0)), 'sales', round(sum(coalesce(h.amount, 0)), 2), 'hours', jsonb_agg(jsonb_build_object('hour', h.hour, 'checks', coalesce(h.checks, 0), 'sales', round(coalesce(h.amount, 0), 2)) order by h.hour)) as j
                 from ct_hours_day h where h.location_code = p_store and h.day between p_week and p_week + 6 and h.day < v_today group by h.day) cm on cm.day = (e.v->>'day')::date;
  end if;
  select max(b.day) into v_to from ct_labor_used b
    where b.location_code = p_store and b.day < v_today and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0 and b.cost > 0;
  if v_to is not null then
    select jsonb_build_object('hourly', round(sum(b.cost) / sum(coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0)), 2), 'from', min(b.day), 'to', max(b.day), 'days', count(*)) into v_rate
      from ct_labor_used b
      where b.location_code = p_store and b.day between v_to - 27 and v_to and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0 and b.cost > 0;
    select case when count(*) = 0 then null else jsonb_build_object(
        'checks_per_labor_hour', round(sum(h.c) / sum(b.hrs), 2), 'sales_per_labor_hour', round(sum(h.a) / sum(b.hrs), 2),
        'labor_share', round(100 * sum(b.cost) / nullif(sum(h.a), 0), 1), 'from', min(b.day), 'to', max(b.day), 'days', count(*)) end into v_usual
      from (select l.day, coalesce(l.reg_hours, 0) + coalesce(l.ot_hours, 0) hrs, l.cost from ct_labor_used l
            where l.location_code = p_store and l.day between v_to - 27 and v_to and coalesce(l.reg_hours, 0) + coalesce(l.ot_hours, 0) > 0 and l.cost > 0) b
      join (select x.day, sum(coalesce(x.checks, 0))::numeric c, sum(coalesce(x.amount, 0)) a from ct_hours_day x
            where x.location_code = p_store and x.day between v_to - 27 and v_to group by x.day) h on h.day = b.day;
  end if;
  return jsonb_build_object('allowed', true, 'store', p_store, 'week', p_week, 'days', v_days, 'last_year', v_last, 'rate', v_rate, 'usual', v_usual);
end $function$;
revoke all on function public.dunkin_schedule_demand(text, date) from public, anon;
grant execute on function public.dunkin_schedule_demand(text, date) to authenticated, service_role;
