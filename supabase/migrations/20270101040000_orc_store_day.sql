-- Adds only; deletes nothing.
-- Oracle MICROS, one row per store and business day, from the Speed of Service report asked for one past business day at a time
-- (one answer holds every store). Kept raw in raw_pulls (site oracle, what orc_storeday); made tidy here.

-- Oracle's own location numbers next to our store codes (from the list Oracle gives its Guest Checks page). No names of people.
create table if not exists public.orc_locations (
  location_id text primary key, name text not null, location_code text not null, read_at timestamptz not null default now());
alter table public.orc_locations enable row level security;
comment on table public.orc_locations is 'Oracle MICROS location number for each store (name is Oracle''s, e.g. DD306321; location_code is our store code). Needed to ask Oracle for one store.';

create table if not exists public.orc_store_day (
  location_code text not null, day date not null,
  net numeric, checks numeric, speed_hours numeric, prep_hours numeric, parked_cars numeric,
  read_at timestamptz not null,
  primary key (location_code, day));
alter table public.orc_store_day enable row level security;
comment on table public.orc_store_day is 'Oracle MICROS by store and business day (Speed of Service report): net sales, check count (transactions), and two kitchen-screen times in HOURS exactly as Oracle gives them (0.1215 = 7 min 18 s; x 3600 = seconds). speed_hours = Average Speed of Service = time an order stays on the expediter screen until it is cleared (sum of expediter station times / service rounds; 0 if no expediter screen). prep_hours = Average Prep Time = time on a prep screen until cleared. They measure when the crew clears the screen, so they are only as good as that habit. parked_cars = Parked Cars Count (null where the answer did not carry it).';
create index if not exists orc_store_day_day on public.orc_store_day (day);

create or replace function public.orc_locations_refresh() returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  insert into orc_locations (location_id, name, location_code, read_at)
  select e.key, e.value, regexp_replace(e.value, '^DD(BR)?', ''), p.pulled_at
  from (select * from raw_pulls where site = 'oracle' and what = 'oracle_locations' order by id desc limit 1) p,
       jsonb_array_elements(p.body->'texts') t, jsonb_each_text(case when left(t->>'text', 1) = '{' then (t->>'text')::jsonb->'locationSelection' else '{}'::jsonb end) e
  where e.key ~ '^\d{1,12}$' and e.value ~ '^DD(BR)?\d{5,7}$' and exists (select 1 from ct_locations l where l.code = regexp_replace(e.value, '^DD(BR)?', ''))
  on conflict (location_id) do update set name = excluded.name, location_code = excluded.location_code, read_at = excluded.read_at;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.orc_locations_refresh() from public, anon, authenticated;

-- Reads the kept answers into orc_store_day. Only answers asked for ONE calendar date (type 1), for all stores, that was already over
-- when read; only rows that are one of our stores. Columns are found by their heading, not their position.
-- p_all = false reads just what was kept since the last refresh.
create or replace function public.orc_store_day_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(read_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_store_day;
  insert into orc_store_day (location_code, day, net, checks, speed_hours, prep_hours, parked_cars, read_at)
  select distinct on (code, d) code, d, net, checks, speed, prep, parked, at
  from (select regexp_replace(r->'attr'->>'col-0', '^DD(BR)?', '') code, x.d, x.at, x.id,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Net Sales' limit 1)) net,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Check Count' limit 1)) checks,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Average Speed of Service' limit 1)) speed,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Average Prep Time' limit 1)) prep,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Parked Cars Count' limit 1)) parked
        from (select p.id, p.pulled_at at, j, j->'topicReport'->0->'data'->'tableHeader' h, substring(t->>'sent' from 'selectionValues":\[\["(\d{4}-\d{2}-\d{2})"\]\]')::date d
              from raw_pulls p, jsonb_array_elements(p.body->'texts') t, lateral (select (t->>'text')::jsonb j) jj
              where p.site = 'oracle' and p.what = 'orc_storeday' and p.pulled_at > since
                and t->>'sent' ~ 'selectionValueTypes":\[1\]' and t->>'sent' ~ 'locationIdList":\[\["All"\]\]'
                and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}') x,
             jsonb_array_elements(case when x.j->>'reportName' = 'SpeedOfService_MainRpt' and jsonb_typeof(x.h) = 'object' then x.j->'topicReport'->0->'data'->'rawData' else '[]'::jsonb end) r
        where x.d is not null and x.d < (x.at at time zone 'America/Chicago')::date and r->'attr'->>'col-0' ~ '^DD(BR)?\d{5,7}$') q
  where exists (select 1 from ct_locations l where l.code = q.code)
  order by code, d, (parked is null), id desc
  on conflict (location_code, day) do update set net = excluded.net, checks = excluded.checks, speed_hours = excluded.speed_hours, prep_hours = excluded.prep_hours,
    parked_cars = coalesce(excluded.parked_cars, orc_store_day.parked_cars), read_at = excluded.read_at
    where excluded.read_at >= orc_store_day.read_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'days', (select count(distinct day) from orc_store_day), 'first', (select min(day) from orc_store_day), 'last', (select max(day) from orc_store_day));
end $$;
revoke all on function public.orc_store_day_refresh(boolean) from public, anon, authenticated;

-- What the app reads (signed-in members only). Sales and transactions by store and day from Oracle.
--   p_code null: every store for each day from p_from to p_to (at most 35 days). rows: [store, day, net, checks, net a year ago, checks a year ago]
--   p_code given: that store from p_from to p_to (at most 800 days).         rows: [day, net, checks, net a year ago, checks a year ago, speed_hours, prep_hours, parked_cars]
-- "A year ago" is the same weekday 364 days earlier, where on file. speed_hours and prep_hours are the time an order stays on the
-- kitchen screen until cleared (expediter, prep), in hours; they are left out (null) before 2026.
create or replace function public.dunkin_orc_days(p_from date, p_to date default null, p_code text default null) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Speed of Service report, one business day at a time',
    'from', p_from, 'to', least(coalesce(p_to, p_from), p_from + case when p_code is null then 34 else 799 end), 'code', p_code,
    'on_file', (select jsonb_build_object('first', min(day), 'last', max(day), 'days', count(distinct day), 'read_at', max(read_at)) from orc_store_day),
    'year_ago', 'the same weekday 364 days earlier, where on file',
    'speed_note', 'speed_hours and prep_hours are the time an order stays on the kitchen screen until it is cleared (expediter screen, prep screen), in hours as Oracle gives them (x 3600 = seconds). They show when the crew clears the screen, not a timer at the window. Left out before 2026.',
    'columns', case when p_code is null then '["store","day","net","checks","net_year_ago","checks_year_ago"]'::jsonb else '["day","net","checks","net_year_ago","checks_year_ago","speed_hours","prep_hours","parked_cars"]'::jsonb end,
    'rows', case when p_code is null then
      (select coalesce(jsonb_agg(jsonb_build_array(s.location_code, s.day, round(s.net, 2), s.checks, round(y.net, 2), y.checks) order by s.day, s.location_code), '[]')
       from orc_store_day s join ct_locations l on l.code = s.location_code left join orc_store_day y on y.location_code = s.location_code and y.day = s.day - 364
       where l.active and l.code <> '000000' and s.day >= p_from and s.day <= least(coalesce(p_to, p_from), p_from + 34))
    else
      (select coalesce(jsonb_agg(jsonb_build_array(s.day, round(s.net, 2), s.checks, round(y.net, 2), y.checks,
                case when s.day >= date '2026-01-01' then round(s.speed_hours, 5) end, case when s.day >= date '2026-01-01' then round(s.prep_hours, 5) end, s.parked_cars) order by s.day), '[]')
       from orc_store_day s left join orc_store_day y on y.location_code = s.location_code and y.day = s.day - 364
       where s.location_code = p_code and s.day >= p_from and s.day <= least(coalesce(p_to, p_from), p_from + 799)) end) end $$;
revoke all on function public.dunkin_orc_days(date, date, text) from public, anon;
grant execute on function public.dunkin_orc_days(date, date, text) to authenticated;

select public.orc_locations_refresh() as locations, public.orc_store_day_refresh(true) as store_days;
