-- Adds only; deletes nothing.
-- Oracle MICROS by store, business day and quarter-hour, from the Service Performance report (quick service) asked for one store and
-- one past business day at a time. Kept raw in raw_pulls (site oracle, what orc_quarters); made tidy here. Store totals only.

create table if not exists public.orc_store_quarter (
  location_code text not null, day date not null, minute smallint not null,
  net numeric, checks numeric, labor_cost numeric, parked_cars numeric,
  read_at timestamptz not null,
  primary key (location_code, day, minute));
alter table public.orc_store_quarter enable row level security;
comment on table public.orc_store_quarter is 'Oracle MICROS by store, business day and quarter-hour (Service Performance report, hour part). minute = minutes after midnight at the start of the quarter-hour (0, 15, ... 1425). net = net sales, checks = check count (transactions), labor_cost = the store''s labor cost in that quarter-hour (a store total, never by person), parked_cars = Parked Cars Count. Quarter-hours with nothing in them are not kept.';
create index if not exists orc_store_quarter_day on public.orc_store_quarter (day);

-- Reads the kept answers into orc_store_quarter: only answers asked for ONE calendar date (type 1) and ONE store, for a day that was
-- already over when read. Columns are found by their heading. p_all = false reads just what was kept since the last refresh.
create or replace function public.orc_store_quarter_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(read_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_store_quarter;
  insert into orc_store_quarter (location_code, day, minute, net, checks, labor_cost, parked_cars, read_at)
  select distinct on (code, d, minute) code, d, minute, net, checks, labor, parked, at
  from (select x.code, x.d, x.at, x.id, ((k->'attr'->>'col-0')::int - 1) * 15 as minute,
               orc_num(k->'attr'->>(select c from jsonb_each_text(x.h) e(c, v) where v = 'Net Sales' limit 1)) net,
               orc_num(k->'attr'->>(select c from jsonb_each_text(x.h) e(c, v) where v = 'Check Count' limit 1)) checks,
               orc_num(k->'attr'->>(select c from jsonb_each_text(x.h) e(c, v) where v = 'Labor Cost' limit 1)) labor,
               orc_num(k->'attr'->>(select c from jsonb_each_text(x.h) e(c, v) where v = 'Parked Cars Count' limit 1)) parked
        from (select p.id, p.pulled_at at, j, j->'topicReport'->0->'data'->'tableHeader' h, l.location_code code,
                     substring(t->>'sent' from 'selectionValues":\[\["(\d{4}-\d{2}-\d{2})"\]\]')::date d
              from raw_pulls p, jsonb_array_elements(p.body->'texts') t, lateral (select (t->>'text')::jsonb j) jj,
                   orc_locations l
              where p.site = 'oracle' and p.what = 'orc_quarters' and p.pulled_at > since
                and t->>'sent' ~ 'selectionValueTypes":\[1\]' and l.location_id = substring(t->>'sent' from 'locationIdList":\[\["(\d+)"\]\]')
                and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}') x,
             jsonb_array_elements(case when x.j->>'reportName' = 'ServicePerformance_HourRpt' and jsonb_typeof(x.h) = 'object' then coalesce(x.j->'topicReport'->0->'data'->'rawData'->0->'children', '[]'::jsonb) else '[]'::jsonb end) hr,
             jsonb_array_elements(coalesce(hr->'children', '[]'::jsonb)) k
        where x.d is not null and x.d < (x.at at time zone 'America/Chicago')::date and k->'attr'->>'col-0' ~ '^\d{1,2}$' and (k->'attr'->>'col-0')::int between 1 and 96) q
  where coalesce(net, 0) <> 0 or coalesce(checks, 0) <> 0 or coalesce(labor, 0) <> 0 or coalesce(parked, 0) <> 0
  order by code, d, minute, id desc
  on conflict (location_code, day, minute) do update set net = excluded.net, checks = excluded.checks, labor_cost = excluded.labor_cost, parked_cars = excluded.parked_cars, read_at = excluded.read_at
    where excluded.read_at >= orc_store_quarter.read_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'store_days', (select count(*) from (select distinct location_code, day from orc_store_quarter) z), 'days', (select count(distinct day) from orc_store_quarter));
end $$;
revoke all on function public.orc_store_quarter_refresh(boolean) from public, anon, authenticated;

-- What the app reads (signed-in members only): sales, transactions and store labor cost by time of day from Oracle, for a chosen day.
--   p_code null:  every store, by HOUR.        rows: [store, hour (0-23), net, checks, labor_cost]
--   p_code given: that store, by QUARTER-HOUR. rows: [minute after midnight, net, checks, labor_cost]
-- days: the days on file with how many stores each holds, so a page can offer only days that are there.
create or replace function public.dunkin_orc_quarters(p_day date, p_code text default null) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Service Performance report, one store and business day at a time', 'day', p_day, 'code', p_code,
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'stores', n) order by day desc), '[]') from (select day, count(distinct location_code) n from orc_store_quarter group by day) z),
    'columns', case when p_code is null then '["store","hour","net","checks","labor_cost"]'::jsonb else '["minute","net","checks","labor_cost"]'::jsonb end,
    'rows', case when p_code is null then
      (select coalesce(jsonb_agg(jsonb_build_array(location_code, hour, round(net, 2), checks, round(labor, 2)) order by location_code, hour), '[]')
       from (select q.location_code, q.minute / 60 as hour, sum(q.net) net, sum(q.checks) checks, sum(q.labor_cost) labor
             from orc_store_quarter q join ct_locations l on l.code = q.location_code where l.active and l.code <> '000000' and q.day = p_day group by 1, 2) z)
    else
      (select coalesce(jsonb_agg(jsonb_build_array(q.minute, round(q.net, 2), q.checks, round(q.labor_cost, 2)) order by q.minute), '[]')
       from orc_store_quarter q where q.day = p_day and q.location_code = p_code) end) end $$;
revoke all on function public.dunkin_orc_quarters(date, text) from public, anon;
grant execute on function public.dunkin_orc_quarters(date, text) to authenticated;

-- What the app reads (signed-in members only): which stores clear the kitchen screen at handoff, from the days on file (2026 on).
-- For each store: days with sales, days with an expediter reading, the middle (median) expediter and prep time in seconds, and the
-- share of days whose daily average expediter time was under p_under seconds (300 = five minutes).
--   reading 'believable'      : under p_under on at least 7 days in 10
--   reading 'cleared late'    : has readings, but under p_under on fewer than 7 days in 10
--   reading 'no expediter time': no expediter reading on at least 9 days in 10 (the report gives 0 when no expediter screen is set up)
create or replace function public.dunkin_orc_kitchen(p_from date default null, p_to date default null, p_under int default 300) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with d as (select s.location_code, s.day, s.checks, s.speed_hours * 3600 speed, s.prep_hours * 3600 prep
                   from orc_store_day s join ct_locations l on l.code = s.location_code
                   where l.active and l.code <> '000000' and coalesce(s.checks, 0) > 0 and s.day >= greatest(coalesce(p_from, date '2026-01-01'), date '2026-01-01') and s.day <= coalesce(p_to, date '2100-01-01')),
             st as (select location_code, count(*) days, count(*) filter (where speed > 0) with_speed, count(*) filter (where speed > 0 and speed < p_under) under,
                           percentile_cont(0.5) within group (order by speed) filter (where speed > 0) med_speed, percentile_cont(0.5) within group (order by prep) filter (where prep > 0) med_prep
                    from d group by location_code)
        select jsonb_build_object('allowed', true, 'from', (select min(day) from d), 'to', (select max(day) from d), 'under_seconds', p_under,
          'what', 'Average Speed of Service = time an order stays on the expediter screen until cleared; Average Prep Time = time on a prep screen until cleared. Daily averages per store from Oracle; only as good as the crew''s habit of clearing the screen at handoff.',
          'columns', '["store","days","days_with_expediter_time","median_expediter_seconds","share_of_days_under","median_prep_seconds","reading"]'::jsonb,
          'counts', (select jsonb_object_agg(r, n) from (select case when with_speed < 0.1 * days then 'no expediter time' when under >= 0.7 * with_speed then 'believable' else 'cleared late' end r, count(*) n from st group by 1) z),
          'rows', (select coalesce(jsonb_agg(jsonb_build_array(location_code, days, with_speed, round(med_speed::numeric), round(under::numeric / nullif(with_speed, 0), 2), round(med_prep::numeric),
                     case when with_speed < 0.1 * days then 'no expediter time' when under >= 0.7 * with_speed then 'believable' else 'cleared late' end) order by location_code), '[]') from st))) end $$;
revoke all on function public.dunkin_orc_kitchen(date, date, int) from public, anon;
grant execute on function public.dunkin_orc_kitchen(date, date, int) to authenticated;

select public.orc_store_quarter_refresh(true) as quarters;
