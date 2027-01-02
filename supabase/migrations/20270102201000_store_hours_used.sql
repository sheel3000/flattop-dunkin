-- The one source of store hours (store_hours) put to use. Each function below is the one that was live, with only the lines about hours changed:
-- dunkin_schedule_demand   each day also says when the store is open, so the planner keeps people on in every open hour
-- dunkin_roster_save       two more settings a manager can keep: the fewest people on at once, and overnight
-- insight_hour             the last and first hour came from one day of Oracle's quarter-hours. Now from 8 weeks of sales, and Oracle only trims a part hour once it has 14 days.
--                          Each store is judged on the weekdays that hour is its last, and the year counts only those
-- insight_rows_of          a store open 24 hours says so in its labor line
-- dunkin_labor_signs       hours open, from the same source
-- moneyback_make           last hour and open all night, from the same source
-- Put in place as line changes on the live functions, each checked before and after against its text here.

CREATE OR REPLACE FUNCTION public.dunkin_schedule_demand(p_store text, p_week date)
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
          || case when cm.j is null then '{}'::jsonb else jsonb_build_object('came', cm.j) end
          || jsonb_strip_nulls(jsonb_build_object('open', store_hours_on(p_store, (e.v->>'day')::date))) order by e.o), '[]'::jsonb) into v_days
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

CREATE OR REPLACE FUNCTION public.dunkin_roster_save(p_store text, p_people jsonb, p_settings jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_people jsonb; v_n int; v_bad int; v_ids int; v jsonb; t timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_store is null or not exists (select 1 from ct_locations l where l.code = p_store and l.code <> '000000') then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'store'); end if;

  if p_people is null or jsonb_typeof(p_people) <> 'array' or jsonb_array_length(p_people) > 300 or octet_length(p_people::text) > 1000000 then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'people');
  end if;
  select coalesce(jsonb_agg(q.p order by q.pos), '[]'::jsonb), count(*), count(*) filter (where q.p is null), count(distinct q.p ->> 'id') into v_people, v_n, v_bad, v_ids
    from (select sched_person(e.value) p, e.pos from jsonb_array_elements(p_people) with ordinality e(value, pos)) q;
  if v_bad > 0 or v_ids <> v_n then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'people'); end if;

  if p_settings is null or jsonb_typeof(p_settings) <> 'object' or octet_length(p_settings::text) > 300000 then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings');
  end if;
  if exists (select 1 from jsonb_object_keys(p_settings) k where k not in ('checks_per_person_hour', 'roles', 'usual_week', 'least_on', 'least_night')) then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings');
  end if;
  v := p_settings -> 'checks_per_person_hour';
  if v is not null and jsonb_typeof(v) <> 'null' then
    if jsonb_typeof(v) <> 'number' then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings'); end if;
    if (v #>> '{}')::numeric <= 0 or (v #>> '{}')::numeric > 1000 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings'); end if;
  end if;
  if exists (select 1 from (values (p_settings -> 'least_on'), (p_settings -> 'least_night')) q(x) where x is not null and jsonb_typeof(x) <> 'null'
      and case when jsonb_typeof(x) <> 'number' then true else (x #>> '{}')::numeric not between 1 and 20 or (x #>> '{}')::numeric % 1 <> 0 end) then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings');
  end if;
  v := p_settings -> 'roles';
  if v is not null and jsonb_typeof(v) <> 'null' then
    if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 30 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings'); end if;
    if exists (select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) <> 'string' or length(x #>> '{}') > 40) then
      return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings');
    end if;
  end if;
  v := p_settings -> 'usual_week';
  if v is not null and jsonb_typeof(v) <> 'null' then
    if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 300 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings'); end if;
    -- every row is a name and seven cells of text, the same as a saved schedule
    if exists (select 1 from jsonb_array_elements(v) e where
        case when jsonb_typeof(e) <> 'object' then true
             when jsonb_typeof(e -> 'n') is distinct from 'string' then true
             when jsonb_typeof(e -> 'c') is distinct from 'array' then true
             when jsonb_array_length(e -> 'c') <> 7 then true
             else exists (select 1 from jsonb_array_elements(e -> 'c') x where jsonb_typeof(x) <> 'string') end) then
      return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings');
    end if;
  end if;

  insert into schedule_rosters as r (location_code, people, settings, updated_at, updated_by) values (p_store, v_people, p_settings, now(), auth.uid())
    on conflict (location_code) do update set people = excluded.people, settings = excluded.settings, updated_at = excluded.updated_at, updated_by = excluded.updated_by
    returning r.updated_at into t;
  return jsonb_build_object('allowed', true, 'saved', true, 'people', v_n, 'updated_at', t);
end $function$;

CREATE OR REPLACE FUNCTION public.insight_hour(p_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
 SET jit TO 'off'
AS $function$
declare v_to date; v_q date; v_out jsonb;
begin
  
  select max(h.day) into v_to from ct_hours_day h; v_to := least(coalesce(p_to, v_to), v_to);
  select max(q.day) into v_q from orc_store_quarter q;
  if v_to is null then return jsonb_build_object('allowed', true, 'to', v_to, 'stores', '[]'::jsonb); end if;
  with qd as (select location_code c, day, min(minute) a, max(minute) z from orc_store_quarter where day > v_q - 28 and checks > 0 group by 1, 2),
  -- the first and last full hour: the one most weekdays share, from the store's own hours. Oracle's quarter-hours see a store that shuts at 7:30, so they trim a part hour once 14 days are on file
  oq as (select c, ceil((percentile_cont(0.5) within group (order by a) - 15) / 60.0)::int fh, floor((percentile_cont(0.5) within group (order by z) + 30) / 60.0)::int - 1 lh from qd group by 1 having count(*) >= 14),
  oc as (select s.code c, greatest(mode() within group (order by s.full_from), max(oq.fh))::int fh, least(mode() within group (order by s.full_to), max(oq.lh))::int lh, mode() within group (order by s.full_from) mf, mode() within group (order by s.full_to) ml, sum(s.days) n, bool_and(s.all_day) night
         from store_hours s left join oq on oq.c = s.code where s.full_to < 24 group by 1 having sum(s.days) >= 14),
  -- the weekdays that hour really is the last, or the first: a store that shuts earlier on weekends is judged on the other days only
  sd as materialized (select s.code c, s.dow, w.w from store_hours s join oc on oc.c = s.code cross join lateral (values ('last', s.full_to = oc.ml), ('first', s.full_from = oc.mf)) w(w, yes) where w.yes),
  -- the days that count, and which stretch each belongs to
  dd as (select x::date d, case when x::date > v_to - 46 then 'b' else 'a' end p from generate_series((v_to - 91)::timestamp, v_to::timestamp, interval '1 day') x where sched_holiday(x::date) is null
         union all select x::date, 'y' from generate_series((v_to - 91 - 364)::timestamp, (v_to - 364)::timestamp, interval '1 day') x where sched_holiday(x::date) is null),
  h0 as materialized (select h.location_code c, h.day, dd.p, h.hour, h.checks, h.amount from dd join ct_hours_day h on h.day = dd.d),
  hd as materialized (select h0.c, h0.p, h0.day from h0 join ct_locations l on l.code = h0.c where l.active and l.code <> '000000' group by 1, 2, 3),
  n as materialized (select hd.c, hd.p, sd.w, count(*) n from hd join sd on sd.c = hd.c and sd.dow = extract(dow from hd.day) group by 1, 2, 3),
  h as materialized (select h0.* from h0 left join oc on oc.c = h0.c where h0.hour in (oc.fh, oc.lh) and h0.c in (select c from n)),
  e as (select h.c, h.p, sd.w, h.hour, sum(h.checks) visits, sum(h.amount) sales, count(*) filter (where h.checks > 0) days
        from h join oc on oc.c = h.c join sd on sd.c = h.c and sd.dow = extract(dow from h.day) and h.hour = case sd.w when 'last' then oc.lh else oc.fh end group by 1, 2, 3, 4),
  j as (select e.c, e.w, jsonb_build_object('hour', e.hour, 'week', (select count(*) from sd x where x.c = e.c and x.w = e.w),
               'sales', round(sum(e.sales) filter (where e.p <> 'y') / sum(n.n) filter (where e.p <> 'y'), 2), 'visits', round(sum(e.visits) filter (where e.p <> 'y')::numeric / sum(n.n) filter (where e.p <> 'y'), 2),
               'open', round(sum(e.days) filter (where e.p <> 'y')::numeric / sum(n.n) filter (where e.p <> 'y'), 2),
               'a', round(max(e.sales / n.n) filter (where e.p = 'a' and n.n >= 10), 2), 'b', round(max(e.sales / n.n) filter (where e.p = 'b' and n.n >= 10), 2), 'year', round(max(e.sales / n.n) filter (where e.p = 'y' and n.n >= 10), 2)) j
        from e join n on n.c = e.c and n.p = e.p and n.w = e.w group by 1, 2, e.hour),
  r as (select b.location_code c, sum(b.cost) / nullif(sum(coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0)), 0) rate from ct_labor_used b where b.day between v_to - 91 and v_to group by 1)
  select jsonb_build_object('allowed', true, 'from', v_to - 91, 'to', v_to, 'half', v_to - 45, 'times_day', v_q, 'times_days', (select count(distinct day) from qd), 'hours_from', (select min(from_day) from store_hours), 'hours_to', (select max(to_day) from store_hours),
    'year_days', (select count(distinct day) from hd where p = 'y'), 'year_from', (select min(day) from hd where p = 'y'), 'year_to', (select max(day) from hd where p = 'y'),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', oc.c, 'night', oc.night, 'rate', round(r.rate, 2),
        'first', (select j.j from j where j.c = oc.c and j.w = 'first'), 'last', (select j.j from j where j.c = oc.c and j.w = 'last')) order by oc.c), '[]'::jsonb)
      from oc left join r on r.c = oc.c where exists (select 1 from n where n.c = oc.c)))
  into v_out;
  return v_out;
end $function$;

CREATE OR REPLACE FUNCTION public.insight_rows_of(p_what text, j jsonb)
 RETURNS SETOF insight_rows
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare z jsonb := insight_assume(); keep float8 := (z->>'keep')::float8; lo float8 := (z->'crew'->>0)::float8; hi float8 := (z->'crew'->>1)::float8;
begin
  if p_what = 'labor' then
    return query with s as (select e->>'code' c, (e->>'least')::numeric g, e from jsonb_array_elements(j->'stores') e where (e->>'least')::numeric >= (z->>'labor_gap')::numeric)
      select 'labor', s.c, 'cost', round(s.g * 365), null::numeric, null::int, case when ad.code is null then 'Labor runs ' else 'Open 24 hours. Labor runs ' end || insight_usd(s.g) || ' a day over stores with the same visits' || case when ad.code is null then '' else ', and most of those close at night' end,
          jsonb_build_object('least', s.g, 'pct', round(100 * (e->>'cost')::numeric / (e->>'net')::numeric, 1)) || case when ad.code is null then '{}'::jsonb else '{"all_day": true}'::jsonb end
        from s left join (select h.code from store_hours h group by 1 having bool_and(h.all_day)) ad on ad.code = s.c
      union all select 'labor', '', 'cost', round(sum(s.g) * 365), null, count(*)::int, count(*) || ' stores spend more on labor than stores with the same visits', jsonb_build_object('clock', j->'clock') from s having count(*) > 0;
  elsif p_what = 'hour' then
    return query with s as (select e->>'code' c, (e->'last'->>'hour')::int h, (e->'last'->>'sales')::float8 v, (e->'last'->>'a')::float8 a, (e->'last'->>'b')::float8 b, (e->'last'->>'year')::float8 y, coalesce((e->'last'->>'week')::float8, 7) * 365 / 7 days, greatest((z->>'wage_floor')::float8, (e->>'rate')::float8) r
          from jsonb_array_elements(j->'stores') e where not (e->>'night')::boolean and e->'last'->>'a' is not null and e->'last'->>'b' is not null and e->>'rate' is not null),
      t as (select s.*, greatest(keep * v, keep * a, keep * b, keep * coalesce(y, 0)) top from s), u as (select t.*, case when top < lo * r then (lo * r - keep * v) * days end u1, case when top < hi * r then (hi * r - keep * v) * days end u2 from t)
      select 'hour', u.c, 'cost', round(u.u1::numeric), round(u.u2::numeric), null::int, 'The last hour, ' || insight_clock(u.h) || ' to ' || insight_clock(u.h + 1) || ', rings ' || insight_usd(u.v::numeric), jsonb_build_object('hour', u.h, 'sales', round(u.v::numeric, 2)) from u where u.u1 is not null
      union all select 'hour', '', 'cost', round(sum(u1)::numeric), round(sum(u2)::numeric), count(u2)::int, 'The last hour open does not pay at ' || count(u2) || ' stores', jsonb_build_object('low', count(u1), 'start', count(*) filter (where u2 is not null and v < (z->>'low_hour')::float8)) from u having count(u2) > 0;
  elsif p_what = 'visits' and j->'block' is not null and (j->'block'->>'usd_year')::numeric < 0 then
    return query with b as (select j->'block' b), w as (select (case b->>'state' when 'IL' then 'Illinois' when 'IN' then 'Indiana' when 'MI' then 'Michigan' else b->>'state' end) st, (case when (b->>'weekend')::boolean then 'weekends' else 'weekdays' end) || ', ' || insight_clock((b->>'lo')::int) || ' to ' || insight_clock((b->>'hi')::int) t from b)
      select 'visits', '', 'sales', -(b->>'usd_year')::numeric, null::numeric, (b->>'stores')::int, w.st || ' loses its visits on ' || w.t, jsonb_build_object('pct', round(100 * ((b->>'visits')::numeric / (b->>'visits0')::numeric - 1), 1)) from b, w
      union all select 'visits', e->>'code', 'sales', -(e->>'usd_year')::numeric, null, null, 'Visits down ' || round(100 * (1 - (e->>'visits')::numeric / nullif((e->>'visits0')::numeric, 0))) || '% on ' || w.t, null
        from b, w, jsonb_array_elements(b->'by_store') e where (e->>'visits')::numeric <= (1 - (z->>'visit_drop')::numeric) * (e->>'visits0')::numeric and -(e->>'usd_year')::numeric >= (z->>'visit_usd')::numeric;
  elsif p_what = 'opened' then
    return query with q as (select n->>'code' o, e->>'code' c, (e->>'miles')::numeric mi, e->>'state' s, -(e->>'usd_step')::numeric a, -(e->>'usd_year')::numeric b, -(e->>'step')::numeric p from jsonb_array_elements(j->'new') n, jsonb_array_elements(n->'near') e where e->>'state' = 'both'),
      o1 as (select distinct on (q.c) q.* from q order by q.c, least(q.a, q.b) desc), m as (select sum(q.a) a, sum(q.b) b, count(distinct q.o) o from q)
      select 'opened', o1.c, 'ask', round(365 * least(o1.a, o1.b)), round(365 * greatest(o1.a, o1.b)), null::int, 'Sales fell ' || round(o1.p) || '% when ' || insight_name(o1.o) || ' opened ' || o1.mi || ' miles away', jsonb_build_object('new', o1.o, 'miles', o1.mi) from o1
      union all select 'opened', q.o, 'ask', round(365 * least(sum(q.a), sum(q.b))), round(365 * greatest(sum(q.a), sum(q.b))), count(*)::int, 'Took sales from ' || case when count(*) = 1 then insight_name(min(q.c)) else count(*) || ' sister stores nearby' end, jsonb_build_object('near', jsonb_agg(q.c)) from q where not exists (select 1 from o1 where o1.c = q.o) group by q.o
      union all select 'opened', '', 'ask', round(365 * least(m.a, m.b)), round(365 * greatest(m.a, m.b)), m.o::int, m.o || case when m.o = 1 then ' new store' else ' new stores' end || ' took sales from sister stores nearby', null from m where m.o > 0;
  elsif p_what = 'broke' then
    return query with s as (select e->>'code' c, -(e->>'usd_year')::numeric u, -(e->>'recent')::numeric p from jsonb_array_elements(j->'stores') e)
      select 'broke', s.c, 'sales', s.u, null::numeric, null::int, 'Sales are ' || round(s.p) || '% below where the middle store''s path would put them', null::jsonb from s
      union all select 'broke', '', 'sales', sum(s.u), null, count(*)::int, count(*) || case when count(*) = 1 then ' store broke' else ' stores broke' end || ' away from all the others', jsonb_build_object('codes', jsonb_agg(s.c order by s.u desc)) from s having count(*) > 0;
  elsif p_what = 'fees' then
    return query with k as (select * from jsonb_array_elements(j->'kinds') e where e->>'kind' in ('temp', 'fuel') and (e->>'week')::numeric > 0)
      select 'fees', '', 'ask', sum((e->>'year')::numeric), null::numeric, max((e->>'stores')::int), case when bool_or(e->>'kind' = 'temp') then 'The donut kitchen''s "temporary" surcharge is ' || greatest(1, round(((j->>'last')::date - min((e->>'first')::date) filter (where e->>'kind' = 'temp')) / 30.44)) || ' months old' else 'The donut kitchen adds a fuel surcharge' end, null::jsonb from k k(e) having count(*) > 0;
  elsif p_what = 'bacon' then
    return query with s as (select e->>'code' c, (e->>'least')::numeric p, (e->>'usd_year')::numeric u from jsonb_array_elements(j->'stores') e where (e->>'least')::numeric >= 100 * (z->>'bacon_over')::numeric)
      select 'bacon', s.c, 'cost', s.u, null::numeric, null::int, 'Buys ' || round(s.p) || '% more bacon than stores that ring up the same', null::jsonb from s
      union all select 'bacon', '', 'cost', sum(s.u), null, count(*)::int, count(*) || ' stores buy more bacon than stores that ring up the same', null from s having count(*) > 0;
  elsif p_what = 'prices' then
    return query with s as (select e->>'code' c, -(e->>'index')::numeric p, -(e->>'usd_year')::numeric u from jsonb_array_elements(j->'stores') e where (e->>'index')::numeric <= -100 * (z->>'price_under')::numeric and (e->>'usd_year')::numeric < 0)
      select 'prices', s.c, 'sales', s.u, null::numeric, null::int, 'Menu prices sit ' || s.p || '% below other stores in the state', null::jsonb from s
      union all select 'prices', '', 'sales', sum(s.u), null, count(*)::int, count(*) || ' stores charge less than others in their state', null from s having count(*) > 0;
  elsif p_what = 'munchkins' and (j->>'usd_low')::numeric > 0 then
    return query select 'munchkins', '', 'cost', (j->>'usd_low')::numeric, (j->>'usd_high')::numeric, (j->>'stores')::int, 'A second limited-time Munchkin costs more than it sells', jsonb_build_object('weeks', j->'weeks_two');
  elsif p_what = 'orders' then
    return query with s as (select e->>'code' c, (e->>'usd_year')::numeric u, e from jsonb_array_elements(j->'stores') e where (e->>'usd_year')::numeric >= (z->>'order_usd')::numeric),
      d as (select distinct on (s.c) s.c, (w->>0)::int dow from s, jsonb_array_elements(s.e->'week') w order by s.c, (w->>5)::numeric desc)
      select 'orders', s.c, 'cost', s.u, null::numeric, null::int, 'Takes more donuts than its busiest days ring up, most on ' || (array['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'])[d.dow], jsonb_build_object('dow', d.dow, 'changed', s.e->'changed') from s join d on d.c = s.c
      union all select 'orders', '', 'cost', sum(s.u), null, count(*)::int, 'Donut orders don''t follow the day at ' || count(*) || ' stores', jsonb_build_object('never', count(*) filter (where (s.e->'changed'->>0)::int = 0)) from s having count(*) > 0;
  elsif p_what = 'cash' then
    return query with q as (select e->>'code' c, r, row_number() over (partition by e->>'code' order by r->>0 desc) k from jsonb_array_elements(j->'stores') e, jsonb_array_elements(e->'quarters') r),
      s as (select q.c, max((r->>1)::numeric) filter (where k = 1) days, max((r->>2)::numeric) filter (where k = 1) keyed, sum((r->>3)::numeric) n, sum((r->>4)::numeric) dep, sum((r->>5)::numeric) ex from q where k <= 4 and r->>0 is not null group by q.c),
      t as (select s.*, days >= 30 and keyed < (z->>'keyed_days')::numeric * days few, n >= 60 and ex > 0 and dep <= (z->>'keyed_share')::numeric * ex under from s)
      select 'cash', t.c, 'ask', null::numeric, null::numeric, null::int, case when under then 'Deposits keyed come to ' || round(100 * dep / ex) || '% of the cash expected' else 'A deposit was keyed on ' || keyed || ' of ' || days || ' days' end, jsonb_build_object('days', days, 'keyed', keyed, 'few', few, 'under', under, 'pct', round(100 * dep / nullif(ex, 0), 1)) from t where few or under
      union all select 'cash', '', 'ask', null, null, count(*) filter (where few)::int, count(*) filter (where few) || ' stores keyed a deposit on fewer than half their days', jsonb_build_object('under', count(*) filter (where under)) from t having count(*) filter (where few) > 0;
  elsif p_what = 'use' then
    return query with s as (select e->>'code' c, (e->>'usd_year')::numeric u, (e->>'usd_top')::numeric h, e from jsonb_array_elements(j->'stores') e where (e->>'usd_year')::numeric >= (z->>'use_usd')::numeric)
      select 'use', s.c, 'cost', s.u, greatest(s.u, s.h), null::int, 'Buys more ' || lower(s.e->'lines'->0->>0) || coalesce(' and ' || lower(s.e->'lines'->1->>0), '') || ' than it rings up', jsonb_build_object('n', s.e->'n') from s
      union all select 'use', '', 'cost', sum(s.u), sum(greatest(s.u, s.h)), count(*)::int, 'Food and drink bought but never rung up at ' || count(*) || ' stores', null from s having count(*) > 0;
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.dunkin_labor_signs()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
 SET jit TO 'off'
AS $function$
declare r constant jsonb := '{"pay_high":1,"pay_some":0.5,"few_hours":0.1,"even":0.75,"full_days":5,"shut_days":2,"all_night":20,"near":8}'; v_a date; v_z date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select (a.answer->>'from')::date, (a.answer->>'to')::date into v_a, v_z from insight_answers a where a.what = 'labor';
  if v_z is null then return jsonb_build_object('allowed', true, 'stores', '[]'::jsonb); end if;
  with q as materialized (select b.location_code c, case when l.state = 'IL' then 'IL' else 'Other' end g, extract(isodow from b.day)::int w, (b.reg_hours + b.ot_hours)::float8 h, b.ot_hours::float8 o, b.cost::float8 cost, b.people::float8 p, s.checks::float8 v
      from ct_labor_used b join ct_sales_day s on s.location_code = b.location_code and s.day = b.day join ct_locations l on l.code = b.location_code
      where b.day between v_a and v_z and s.net >= 100 and b.cost > 0 and l.active and l.code <> '000000'),
  t as materialized (select c, g, count(*) n, avg(h) h, avg(p) p, avg(v) v, sum(cost) / nullif(sum(h) + 0.5 * sum(o), 0) pay, 100 * sum(o) / nullif(sum(h), 0) ot, count(*) filter (where o between 23.9 and 24.02) fl from q group by 1, 2 having count(*) >= 30),
  u as (select z.* from (select array_agg(c order by c) c, peer_usual(array_agg(v order by c), array_agg(h order by c), array_agg(g order by c)) h, peer_usual(array_agg(v order by c), array_agg(p order by c), array_agg(g order by c)) p from t) a, unnest(a.c, a.h, a.p) z(c, uh, up)),
  d as materialized (select c, g || w k, w, avg(h) h, avg(v) v from q where c in (select c from t) group by 1, 2, 3 having count(*) >= 6),
  x as (select z.c, jsonb_agg(round((z.h - z.uh)::numeric, 1) order by z.w) by_day, min(z.h - z.uh) lo, avg(z.h - z.uh) av from (select array_agg(c order by c, w) c, array_agg(w order by c, w) w, array_agg(h order by c, w) h, peer_usual(array_agg(v order by c, w), array_agg(h order by c, w), array_agg(k order by c, w)) uh from d) a, unnest(a.c, a.w, a.h, a.uh) z(c, w, h, uh) group by z.c),
  op as (select h.code c, avg(h.closes - h.opens) n from store_hours h group by 1),
  mid as (select t.g, percentile_cont(0.5) within group (order by t.pay) pay, percentile_cont(0.5) within group (order by t.ot) ot, percentile_cont(0.5) within group (order by op.n) op from t left join op using (c) group by 1),
  li as (select i.code c from insight_rows i where i.kind = 'labor' and i.code <> ''),
  sh as (select b.location_code c, count(*) n, max(b.day) last from ct_labor_used b left join ct_sales_day s on s.location_code = b.location_code and s.day = b.day where b.day between v_z - 364 and v_z and b.location_code in (select c from li) and coalesce(s.net, 0) < 100 and b.reg_hours + b.ot_hours >= 20 group by 1),
  ne as (select e->>'code' c, count(*) n, sum((o->>'over')::numeric) v from insight_answers a, jsonb_array_elements(a.answer->'stores') e, jsonb_array_elements(e->'near') f, insight_answers b, jsonb_array_elements(b.answer->'stores') o
      where a.what = 'places' and b.what = 'labor' and (f->>1)::numeric <= (r->>'near')::numeric and o->>'code' = f->>0 and e->>'code' in (select c from li) group by 1),
  f as (select t.*, u.uh, u.up, x.by_day, x.lo, x.av, op.n op, mid.pay mpay, mid.ot mot, mid.op mop, coalesce(sh.n, 0) shut, sh.last, ne.n near, ne.v near_over from li join t using (c) join u using (c) left join x using (c) left join op using (c) join mid on mid.g = t.g left join sh using (c) left join ne using (c))
  select jsonb_build_object('allowed', true, 'from', v_a, 'to', v_z, 'rules', r, 'stores', coalesce(jsonb_agg(jsonb_build_object('code', c, 'group', g, 'days', n, 'hours', round(h::numeric, 1), 'usual_hours', round(uh::numeric, 1), 'by_day', by_day, 'people', round(p::numeric, 1), 'usual_people', round(up::numeric, 1),
      'pay', round(pay::numeric, 2), 'pay_mid', round(mpay::numeric, 2), 'ot', round(ot::numeric, 1), 'ot_mid', round(mot::numeric, 1), 'open', round(op, 1), 'open_mid', round(mop::numeric, 1), 'shut', shut, 'shut_last', last, 'full', fl, 'near', coalesce(near, 0), 'near_over', round(near_over),
      'looks', case when shut >= (r->>'shut_days')::int or fl >= (r->>'full_days')::int then 'clock' when op >= (r->>'all_night')::int and mop < (r->>'all_night')::int then 'night'
                    when h - uh < (r->>'few_hours')::float8 * uh and pay - mpay >= (r->>'pay_high')::float8 then 'pay' when pay - mpay >= (r->>'pay_high')::float8 then 'mixed'
                    when pay - mpay >= (r->>'pay_some')::float8 and lo >= (r->>'even')::float8 * av then 'block' else 'crew' end) order by h - uh desc), '[]'::jsonb)) into v_out from f;
  return v_out;
end $function$;

CREATE OR REPLACE FUNCTION public.moneyback_make()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
 SET jit TO 'off'
AS $function$
declare r jsonb;
begin
  with sl as materialized (
    select location_code c, day, category, product, invoiced, unit_price from sup_order_lines
    where category in ('Donuts', 'Donuts: Custom', 'Fancies', 'Munchkins') and day >= (select max(day) - 200 from sup_order_lines)),
  sd as materialized (
    select c, day, coalesce(sum(invoiced) filter (where category <> 'Munchkins'), 0) dd, coalesce(sum(invoiced * unit_price) filter (where category <> 'Munchkins'), 0) dc,
      coalesce(sum(invoiced) filter (where category = 'Munchkins'), 0) md, coalesce(sum(invoiced * unit_price) filter (where category = 'Munchkins'), 0) mc from sl group by 1, 2),
  raw as materialized (
    select i.location_code c, i.day, i.item, sign(i.amount) sg, i.qty from ct_items_day i
    where i.location_code in (select code from sup_stores) and i.day >= (select min(day) from sd) and i.day <= (select max(day) from sd)),
  nm as materialized (select q.item, q.sg, p.grp, p.pieces from (select distinct item, sg from raw where item ~* 'donut|munchkin' or item ~* '^"?x?[DF][- ]') q cross join lateral register_pieces(q.item, q.sg) p),
  reg as materialized (select distinct c, day from raw),
  rung as materialized (select raw.c, raw.day, coalesce(sum(raw.qty * nm.pieces) filter (where nm.grp = 'Donuts'), 0) dr, coalesce(sum(raw.qty * nm.pieces) filter (where nm.grp = 'Munchkins'), 0) mr
    from raw join nm on nm.item = raw.item and nm.sg = raw.sg group by 1, 2),
  both_ as materialized (select sd.* from sd join reg on reg.c = sd.c and reg.day = sd.day where sd.dd + sd.md > 0),
  days as materialized (select day from (select distinct day from both_) q order by day desc limit 28),
  pk as (select case when category = 'Munchkins' then 'm' when category = 'Fancies' then 'f' else 'd' end g, min(invoiced) pack from sl where invoiced > 0 and day in (select day from days) and (c, day) in (select c, day from both_) group by 1),
  fl as (select sl.c, sl.day, coalesce(sum(pk.pack) filter (where pk.g <> 'm'), 0) dfl, coalesce(sum(pk.pack) filter (where pk.g = 'm'), 0) mfl
    from sl join pk on pk.g = case when sl.category = 'Munchkins' then 'm' when sl.category = 'Fancies' then 'f' else 'd' end where sl.invoiced > 0 and sl.day in (select day from days) group by 1, 2),
  j as materialized (
    select b.c, b.day, extract(isodow from b.day)::int dow, sched_holiday(b.day) is not null hol, b.dd, b.md, b.dc, b.mc, coalesce(r.dr, 0) dr, coalesce(r.mr, 0) mr,
      least(b.dd, greatest(coalesce(r.dr, 0), coalesce(fl.dfl, 0))) dn, least(b.md, greatest(coalesce(r.mr, 0), coalesce(fl.mfl, 0))) mn
    from both_ b join days on days.day = b.day left join rung r on r.c = b.c and r.day = b.day left join fl on fl.c = b.c and fl.day = b.day),
  -- one row a store and weekday: the middle day, never below zero
  w as (
    select c, dow, count(*) filter (where not hol) n,
      percentile_disc(0.5) within group (order by greatest(dd - dr, 0)) filter (where not hol) d, percentile_disc(0.5) within group (order by greatest(md - mr, 0)) filter (where not hol) m,
      percentile_disc(0.5) within group (order by greatest(dn - dr, 0)) filter (where not hol) d2, percentile_disc(0.5) within group (order by greatest(mn - mr, 0)) filter (where not hol) m2
    from j group by 1, 2),
  hs as materialized (select h.location_code c, h.day, h.hour, h.checks, h.amount from ct_hours_day h where h.location_code in (select c from j) and h.day > (select max(day) - 28 from ct_hours_day) and sched_holiday(h.day) is null),
  hd as (select c, day, coalesce(sum(checks) filter (where hour >= 17), 0) ev, coalesce(sum(amount) filter (where hour >= 17), 0) evd from hs group by 1, 2),
  hw as (select h.code c, case when h.dow = 0 then 7 else h.dow end::int dow, h.rings_to lh from store_hours h where h.rings_to is not null),
  hc as (select c, coalesce((select bool_and(h.all_day) from store_hours h where h.code = hd.c), false) night, round(avg(ev)) ev, round(sum(evd) / nullif(sum(ev), 0), 2) evc from hd group by 1),
  st as (select c, count(*) n, sum(dd) dd, sum(dr) dr, sum(md) md, sum(mr) mr, sum(dd - dr) dl, sum(md - mr) ml, sum(dn - least(dr, dn)) dl2, sum(mn - least(mr, mn)) ml2,
      sum((dd - dn) * dc / nullif(dd, 0)) da, sum((md - mn) * mc / nullif(md, 0)) ma from j group by 1)
  select jsonb_build_object(
    'from', (select min(day) from j), 'to', (select max(day) from j), 'days', (select jsonb_agg(day order by day) from days),
    'hours_from', (select min(day) from hs), 'hours_to', (select max(day) from hs),
    'packs', (select jsonb_object_agg(g, pack) from pk),
    -- what the register got for a box, discounts aside: the value of a bag comes from here
    'price', (select jsonb_object_agg(item, p) from (select i.item, round(sum(i.amount) / nullif(sum(i.qty), 0), 2) p from ct_items_day i where i.item in ('6 Donuts', '12 Donuts', '10 Munchkins', '25 Munchkins', '50 Munchkins') and i.location_code in (select c from j) and i.day in (select day from days) group by 1) q),
    'total', (select jsonb_build_object('stores', count(*), 'store_days', sum(n), 'donuts_delivered', round(sum(dd)), 'donuts_rung', round(sum(dr)), 'donuts_left', round(sum(dl)), 'munchkins_delivered', round(sum(md)), 'munchkins_rung', round(sum(mr)), 'munchkins_left', round(sum(ml)),
        'donuts_left_packs', round(sum(dl2)), 'munchkins_left_packs', round(sum(ml2)), 'over_cost', round(sum(coalesce(da, 0) + coalesce(ma, 0)))) from st),
    'evening_check', (select round(sum(evd) / nullif(sum(ev), 0), 2) from hd),
    'stores', (select jsonb_agg(jsonb_build_object('code', st.c, 'n', st.n, 'dl', round(st.dl), 'ml', round(st.ml), 'over_cost', round(coalesce(st.da, 0) + coalesce(st.ma, 0)), 'night', coalesce(hc.night, false), 'ev', hc.ev, 'evc', hc.evc,
        -- by weekday, Monday first: donuts left, Munchkins left, the same two after the smallest packs, days behind it, last hour with checks
        'w', (select jsonb_agg(jsonb_build_array(round(w.d), round(w.m), round(w.d2), round(w.m2), coalesce(w.n, 0), hw.lh) order by g.dow) from generate_series(1, 7) g(dow) left join w on w.c = st.c and w.dow = g.dow left join hw on hw.c = st.c and hw.dow = g.dow)) order by st.c)
      from st left join hc on hc.c = st.c)) into r;
  return r;
end $function$;
