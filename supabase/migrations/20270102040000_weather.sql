-- Weather next to sales, part 1: the tables and the reader. Additive. Applied Jan 1, 2027.
-- Two public US government sources, free, no key:
--   the record:   NOAA's National Centers for Environmental Information, daily summaries (GHCN-Daily), www.ncei.noaa.gov. Four or five days behind.
--   the last days and the week ahead: the National Weather Service, api.weather.gov (the daily climate report of an airport, and the forecast grid).
-- Only a weather station's own number or place is ever sent. No store's place, name or number leaves the database.
-- It asks through pg_net, at most four requests a minute, so the queue the other loads use stays free.

-- The weather stations. air: high, low and rain by calendar day. snow: new snow and snow on the ground.
-- morning: read at about 7 AM, so the number filed under a day is the snow of the 24 hours before it. wx_days() moves it back one day.
create table if not exists public.wx_stations (
  id text primary key,            -- NOAA's station number
  name text not null,
  lat numeric not null,
  lng numeric not null,
  tz text not null,
  air boolean not null default false,
  snow boolean not null default false,
  morning boolean not null default false,
  cli text,                       -- the Weather Service's name for its daily climate report, where there is one
  grid text,                      -- the forecast grid, 'LOT/65,72'; asked again once a month
  grid_at timestamptz
);
-- Which stations a store reads, nearest first. The next one fills in when the nearest has nothing for a day.
create table if not exists public.wx_store (
  code text not null,
  part text not null check (part in ('air', 'snow')),
  rank integer not null,
  station text not null references public.wx_stations(id),
  miles numeric not null,
  primary key (code, part, rank)
);
-- One day at one station, as the source files it. source: 'record' (NCEI) or 'report' (the Weather Service's own daily report, until the record has the day).
create table if not exists public.wx_day (
  station text not null references public.wx_stations(id),
  day date not null,
  hi numeric, lo numeric,         -- degrees F
  rain numeric,                   -- inches, melted snow included
  snow numeric,                   -- inches of new snow
  depth numeric,                  -- inches on the ground in the morning
  source text not null check (source in ('record', 'report')),
  got_at timestamptz not null default now(),
  primary key (station, day)
);
create index if not exists wx_day_day on public.wx_day (day);
-- The forecast, one row for each day it was made, so a forecast can later be held against what came.
create table if not exists public.wx_ahead (
  station text not null references public.wx_stations(id),
  day date not null,
  made date not null,
  hi numeric, lo numeric,
  chance integer,                 -- highest chance of rain or snow in the day, percent
  rain numeric, snow numeric,     -- inches; null where the forecast gives no amount yet (past about three days)
  sky text,                       -- snow, ice, storm, rain or null
  got_at timestamptz not null default now(),
  primary key (station, day, made)
);
-- What was asked and what came of it. request null: still to be sent.
create table if not exists public.wx_ask (
  id bigint generated always as identity primary key,
  what text not null check (what in ('record', 'report', 'grid', 'ahead')),
  stations text[] not null,
  from_day date, to_day date,
  request bigint,
  tries integer not null default 0,
  state text not null default 'waiting' check (state in ('waiting', 'sent', 'done', 'failed')),
  rows integer,
  note text,
  made_at timestamptz not null default now(),
  sent_at timestamptz,
  done_at timestamptz
);
create index if not exists wx_ask_open on public.wx_ask (id) where state in ('waiting', 'sent');

alter table public.wx_stations enable row level security;
alter table public.wx_store enable row level security;
alter table public.wx_day enable row level security;
alter table public.wx_ahead enable row level security;
alter table public.wx_ask enable row level security;
revoke all on public.wx_stations, public.wx_store, public.wx_day, public.wx_ahead, public.wx_ask from public, anon, authenticated;

-- Picked Jan 1, 2027 from NOAA's own list: on file for at least 95 days in 100 since Jan 1, 2025.
-- Left out: Joliet (rain on file for six days in ten) and Kalamazoo airport's snow (it has no reading on its biggest snow days).
insert into public.wx_stations (id, name, lat, lng, tz, air, snow, morning, cli) values
  ('USW00094846', 'Chicago O''Hare Airport',       41.9603, -87.9317, 'America/Chicago',              true,  true,  false, 'ORD'),
  ('USW00014819', 'Chicago Midway Airport',        41.7842, -87.7553, 'America/Chicago',              true,  false, false, 'MDW'),
  ('USW00094892', 'DuPage Airport',                41.8964, -88.2511, 'America/Chicago',              true,  false, false, 'DPA'),
  ('USW00004808', 'Aurora Airport',                41.7714, -88.4814, 'America/Chicago',              true,  false, false, 'ARR'),
  ('USW00054811', 'Shabbona',                      41.8431, -88.8514, 'America/Chicago',              true,  false, false, null),
  ('USW00094822', 'Rockford Airport',              42.1933, -89.0933, 'America/Chicago',              true,  true,  false, 'RFD'),
  ('USC00117457', 'Romeoville weather office',     41.6042, -88.0850, 'America/Chicago',              false, true,  false, 'LOT'),
  ('USC00112223', 'DeKalb',                        41.9342, -88.7756, 'America/Chicago',              false, true,  true,  null),
  ('USW00093819', 'Indianapolis Airport',          39.7075, -86.2803, 'America/Indiana/Indianapolis', true,  true,  false, 'IND'),
  ('USW00053842', 'Eagle Creek Airport',           39.8247, -86.2958, 'America/Indiana/Indianapolis', true,  false, false, 'EYE'),
  ('USC00121326', 'Castleton',                     39.8800, -86.0514, 'America/Indiana/Indianapolis', false, true,  false, null),
  ('USW00014835', 'Lafayette Airport',             40.4122, -86.9475, 'America/Indiana/Indianapolis', true,  false, false, 'LAF'),
  ('US1INTP0100', 'West Lafayette',                40.4600, -86.9147, 'America/Indiana/Indianapolis', false, true,  true,  null),
  ('USW00094895', 'Muncie Airport',                40.2344, -85.3936, 'America/Indiana/Indianapolis', true,  false, false, 'MIE'),
  ('USC00126023', 'Muncie',                        40.1825, -85.3497, 'America/Indiana/Indianapolis', false, true,  true,  null),
  ('USC00124662', 'Kokomo',                        40.4583, -86.1758, 'America/Indiana/Indianapolis', false, true,  true,  null),
  ('USC00125337', 'Marion',                        40.5800, -85.6586, 'America/Indiana/Indianapolis', false, true,  true,  null),
  ('USW00014827', 'Fort Wayne Airport',            40.9725, -85.2064, 'America/Indiana/Indianapolis', true,  true,  false, 'FWA'),
  ('USW00014829', 'Goshen Airport',                41.5264, -85.7872, 'America/Indiana/Indianapolis', true,  false, false, null),
  ('USC00126400', 'Northern Indiana weather office', 41.3589, -85.6997, 'America/Indiana/Indianapolis', false, true, false, null),
  ('USW00014848', 'South Bend Airport',            41.7072, -86.3164, 'America/Indiana/Indianapolis', true,  true,  false, 'SBN'),
  ('USW00094815', 'Kalamazoo Airport',             42.2283, -85.5461, 'America/Detroit',              true,  false, false, 'AZO'),
  ('USC00200552', 'Battle Creek',                  42.3678, -85.2633, 'America/Detroit',              false, true,  false, null),
  ('USW00094860', 'Grand Rapids Airport',          42.8939, -85.5450, 'America/Detroit',              false, true,  false, 'GRR')
on conflict (id) do nothing;

-- Which stations each store reads: the four nearest of each kind. A morning station counts as 25 miles farther, since its day is not a calendar day.
-- Run again after a store is added to store_places. Nothing is taken away.
create or replace function public.wx_place_stores() returns integer language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  insert into wx_store (code, part, rank, station, miles)
  select code, part, rank, id, miles from (
    select p.code, k.part, s.id, store_miles(p.lat, p.lng, s.lat, s.lng) as miles,
      row_number() over (partition by p.code, k.part order by store_miles(p.lat, p.lng, s.lat, s.lng) + case when k.part = 'snow' and s.morning then 25 else 0 end, s.id)::integer as rank
    from store_places p cross join (values ('air'), ('snow')) k(part) join wx_stations s on case k.part when 'air' then s.air else s.snow end
  ) x where rank <= 4
  on conflict (code, part, rank) do update set station = excluded.station, miles = excluded.miles where (wx_store.station, wx_store.miles) is distinct from (excluded.station, excluded.miles);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---- reading an answer. Each of these only turns a text into rows, so it can be tried on a saved answer. ----

-- NCEI: [{"DATE":"2026-12-20","STATION":"USW00094846","TMAX":"49",...,"TMAX_ATTRIBUTES":",,1"}]. The second attribute is set when a value failed NOAA's own checks: it is left out.
create or replace function public.wx_read_record(p jsonb) returns table (station text, day date, hi numeric, lo numeric, rain numeric, snow numeric, depth numeric)
language sql immutable set search_path to '' as $$
  select r->>'STATION', (r->>'DATE')::date, v.a[1], v.a[2], v.a[3], v.a[4], v.a[5]
  from jsonb_array_elements(p) r
  cross join lateral (select array_agg(case when coalesce(btrim(split_part(r->>(k || '_ATTRIBUTES'), ',', 2)), '') = '' then nullif(btrim(r->>k), '')::numeric end order by o) as a
    from unnest(array['TMAX', 'TMIN', 'PRCP', 'SNOW', 'SNWD']) with ordinality u(k, o)) v
  where num_nonnulls(v.a[1], v.a[2], v.a[3], v.a[4], v.a[5]) > 0
$$;

-- The Weather Service's daily climate report is plain text. Only a finished day is read ("YESTERDAY"): the afternoon's report says "TODAY" and gives no row. T (a trace) is 0, MM (missing) is null.
create or replace function public.wx_read_report(p text) returns table (day date, hi numeric, lo numeric, rain numeric, snow numeric, depth numeric)
language sql stable set search_path to '' as $$
  with t as (select p as x, substring(p from 'CLIMATE SUMMARY FOR ([A-Z]+ +[0-9]+ +[0-9]{4})') as d,
      substring(p from 'TEMPERATURE \(F\)(.*?)\n *PRECIPITATION \(IN\)') as temp, substring(p from '\n *PRECIPITATION \(IN\)(.*?)\n *(?:SNOWFALL|DEGREE DAYS)') as wet, substring(p from '\n *SNOWFALL \(IN\)(.*?)\n *DEGREE DAYS') as sn),
  v as (select d, substring(temp from 'MAXIMUM +(-?[0-9]+)') as hi, substring(temp from 'MINIMUM +(-?[0-9]+)') as lo,
      substring(wet from 'YESTERDAY +([0-9.]+|T)') as rain, substring(sn from 'YESTERDAY +([0-9.]+|T)') as snow, substring(sn from 'SNOW DEPTH +([0-9.]+|T)') as depth
    from t where d is not null and temp ~ 'YESTERDAY')
  select to_date(d, 'FMMONTH FMDD YYYY'), hi::numeric, lo::numeric, nullif(replace(rain, 'T', '0'), '')::numeric, nullif(replace(snow, 'T', '0'), '')::numeric, nullif(replace(depth, 'T', '0'), '')::numeric from v
  where num_nonnulls(hi, lo, rain, snow) > 0
$$;

-- The forecast grid: degrees C and millimeters by stretch of hours. A high belongs to the day it starts on, a low to the morning it ends on.
-- Rain and snow are added up over the day, and left empty unless the forecast gives amounts for 18 of its hours (the day it was made: for what is left of it).
create or replace function public.wx_read_ahead(p jsonb, p_tz text, p_made date) returns table (day date, hi numeric, lo numeric, chance integer, rain numeric, snow numeric, sky text)
language sql stable set search_path to '' as $$
  with v as (
    select k.name, split_part(e->>'validTime', '/', 1)::timestamptz as a, split_part(e->>'validTime', '/', 1)::timestamptz + split_part(e->>'validTime', '/', 2)::interval as b, e->'value' as val
    from (values ('maxTemperature'), ('minTemperature'), ('quantitativePrecipitation'), ('snowfallAmount'), ('probabilityOfPrecipitation'), ('weather')) k(name)
    cross join lateral jsonb_array_elements(case when jsonb_typeof(p->'properties'->k.name->'values') = 'array' then p->'properties'->k.name->'values' else '[]'::jsonb end) e
  ), days as (select p_made + g as day from generate_series(0, 7) g),
  w as (select d.day, d.day::timestamp at time zone p_tz as t0, (d.day + 1)::timestamp at time zone p_tz as t1 from days d),
  s as (
    select w.day,
      max((val #>> '{}')::numeric) filter (where name = 'maxTemperature' and (a at time zone p_tz)::date = w.day) as hi,
      min((val #>> '{}')::numeric) filter (where name = 'minTemperature' and (b at time zone p_tz)::date = w.day) as lo,
      max((val #>> '{}')::numeric) filter (where name = 'probabilityOfPrecipitation') as chance,
      -- a stretch that runs past midnight is shared out by the hour
      sum((val #>> '{}')::numeric * extract(epoch from least(b, t1) - greatest(a, t0)) / extract(epoch from b - a)) filter (where name = 'quantitativePrecipitation') as rain,
      sum(extract(epoch from least(b, t1) - greatest(a, t0))) filter (where name = 'quantitativePrecipitation') / 3600 as rain_h,
      sum((val #>> '{}')::numeric * extract(epoch from least(b, t1) - greatest(a, t0)) / extract(epoch from b - a)) filter (where name = 'snowfallAmount') as snow,
      sum(extract(epoch from least(b, t1) - greatest(a, t0))) filter (where name = 'snowfallAmount') / 3600 as snow_h,
      string_agg((select string_agg(x->>'weather', ' ') from jsonb_array_elements(case when jsonb_typeof(val) = 'array' then val else '[]'::jsonb end) x where x->>'weather' is not null and coalesce(x->>'coverage', '') not in ('slight_chance', 'isolated')), ' ') filter (where name = 'weather') as words
    from w join v on v.a < w.t1 and v.b > w.t0
    group by w.day
  )
  select day, round(hi * 9 / 5 + 32), round(lo * 9 / 5 + 32), round(chance)::integer,
    case when rain_h >= 18 or day = p_made then round(rain / 25.4, 2) end, case when snow_h >= 18 or day = p_made then round(snow / 25.4, 1) end,
    case when words ~ 'snow|blizzard' then 'snow' when words ~ 'freezing|ice|sleet' then 'ice' when words ~ 'thunder' then 'storm' when words ~ 'rain|drizzle' then 'rain' end
  from s where hi is not null or lo is not null
$$;

-- ---- asking ----

-- The record for a stretch of days, for every station, six stations a request.
create or replace function public.wx_want_record(p_from date, p_to date) returns integer language sql security definer set search_path to 'public' as $$
  with g as (select array_agg(id order by id) as ids from (select id, (row_number() over (order by id) - 1) / 6 as k from wx_stations) s group by k),
  i as (insert into wx_ask (what, stations, from_day, to_day) select 'record', ids, p_from, p_to from g returning 1)
  select count(*)::integer from i
$$;

-- One step: take in what has answered, then send up to four more. Safe to run at any time; does nothing when there is nothing to do.
create or replace function public.wx_step() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; r record; v jsonb; n integer; took integer := 0; sent integer := 0; v_url text; v_tz text; v_made date; v_props jsonb;
begin
  if not pg_try_advisory_xact_lock(74260240) then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'a step is under way'); end if;
  for a in select q.* from wx_ask q where q.state = 'sent' order by q.id loop
    select h.status_code, h.content, h.error_msg, h.timed_out into r from net._http_response h where h.id = a.request;
    if not found then
      -- pg_net keeps answers for some hours; one that never came is asked again, twice at most
      if a.sent_at < now() - interval '5 minutes' then update wx_ask set state = case when tries < 3 then 'waiting' else 'failed' end, note = 'no answer', done_at = now() where id = a.id; end if;
      continue;
    end if;
    begin
      if r.status_code is distinct from 200 then
        update wx_ask set state = case when tries < 3 and r.status_code is distinct from 404 then 'waiting' else 'failed' end, note = left(coalesce('status ' || r.status_code, r.error_msg, 'timed out'), 200), done_at = now() where id = a.id;
        continue;
      end if;
      n := 0;
      if a.what = 'record' then
        insert into wx_day as d (station, day, hi, lo, rain, snow, depth, source)
          select x.station, x.day, x.hi, x.lo, x.rain, x.snow, x.depth, 'record' from wx_read_record(r.content::jsonb) x where x.station = any(a.stations)
          -- the record takes the place of the report, but a number it does not have yet keeps the report's
          on conflict (station, day) do update set hi = coalesce(excluded.hi, d.hi), lo = coalesce(excluded.lo, d.lo), rain = coalesce(excluded.rain, d.rain), snow = coalesce(excluded.snow, d.snow), depth = coalesce(excluded.depth, d.depth), source = 'record', got_at = now();
        get diagnostics n = row_count;
      elsif a.what = 'report' then
        insert into wx_day as d (station, day, hi, lo, rain, snow, depth, source)
          select a.stations[1], x.day, x.hi, x.lo, x.rain, x.snow, x.depth, 'report' from wx_read_report(r.content::jsonb->>'productText') x where x.day between current_date - 10 and current_date
          on conflict (station, day) do update set hi = excluded.hi, lo = excluded.lo, rain = excluded.rain, snow = excluded.snow, depth = excluded.depth, got_at = now() where d.source = 'report';
        get diagnostics n = row_count;
      elsif a.what = 'grid' then
        v_props := r.content::jsonb->'properties';
        update wx_stations set grid = (v_props->>'gridId') || '/' || (v_props->>'gridX') || ',' || (v_props->>'gridY'), grid_at = now() where id = a.stations[1] and v_props->>'gridX' is not null;
        get diagnostics n = row_count;
        insert into wx_ask (what, stations) select 'ahead', a.stations where n = 1;
      else
        select tz into v_tz from wx_stations where id = a.stations[1];
        v_made := (a.sent_at at time zone v_tz)::date;
        insert into wx_ahead (station, day, made, hi, lo, chance, rain, snow, sky)
          select a.stations[1], x.day, v_made, x.hi, x.lo, x.chance, x.rain, x.snow, x.sky from wx_read_ahead(r.content::jsonb, v_tz, v_made) x
          on conflict (station, day, made) do update set hi = excluded.hi, lo = excluded.lo, chance = excluded.chance, rain = excluded.rain, snow = excluded.snow, sky = excluded.sky, got_at = now();
        get diagnostics n = row_count;
      end if;
      update wx_ask set state = 'done', rows = n, note = null, done_at = now() where id = a.id;
      took := took + 1;
    exception when others then
      update wx_ask set state = case when tries < 3 then 'waiting' else 'failed' end, note = left(sqlerrm, 200), done_at = now() where id = a.id;
    end;
  end loop;
  for a in select q.* from wx_ask q where q.state = 'waiting' order by q.id limit greatest(0, 4 - (select count(*) from wx_ask where state = 'sent')) loop
    v_url := case a.what
      when 'record' then 'https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&dataTypes=TMAX,TMIN,PRCP,SNOW,SNWD&units=standard&format=json&includeAttributes=true&stations=' || array_to_string(a.stations, ',') || '&startDate=' || a.from_day || '&endDate=' || a.to_day
      when 'report' then (select 'https://api.weather.gov/products/types/CLI/locations/' || cli || '/latest' from wx_stations where id = a.stations[1])
      when 'grid' then (select 'https://api.weather.gov/points/' || trim_scale(lat) || ',' || trim_scale(lng) from wx_stations where id = a.stations[1])
      else (select 'https://api.weather.gov/gridpoints/' || grid from wx_stations where id = a.stations[1]) end;
    if v_url is null then update wx_ask set state = 'failed', note = 'no address for it', done_at = now() where id = a.id; continue; end if;
    update wx_ask set state = 'sent', tries = tries + 1, sent_at = now(), request = net.http_get(url := v_url, headers := '{"User-Agent": "store-weather-reader", "Accept": "application/json"}'::jsonb, timeout_milliseconds := 60000) where id = a.id;
    sent := sent + 1;
  end loop;
  return jsonb_build_object('ok', true, 'taken', took, 'sent', sent, 'left', (select count(*) from wx_ask where state in ('waiting', 'sent')));
end $$;

-- What the timer runs, once a minute from 4:30 to 4:59 AM in Chicago: the first time it writes the day's list, then it works through it.
-- The list: the last 12 days of the record, yesterday's report for the 13 airports that have one, the forecast for the 14 air stations. About 30 requests, over in ten minutes.
create or replace function public.wx_nightly() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_now timestamp := now() at time zone 'America/Chicago'; v_day date := v_now::date;
begin
  if extract(hour from v_now)::integer <> 4 then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'it is not that hour in Chicago'); end if;
  if not exists (select 1 from wx_ask where what = 'ahead' and (made_at at time zone 'America/Chicago')::date = v_day) and not exists (select 1 from wx_ask where what = 'grid' and (made_at at time zone 'America/Chicago')::date = v_day) then
    perform wx_want_record(v_day - 12, v_day - 1);
    insert into wx_ask (what, stations) select 'report', array[id] from wx_stations where cli is not null order by id;
    -- the Weather Service now and then redraws its grid, so a station's place on it is asked again once a month
    insert into wx_ask (what, stations) select case when grid is null or grid_at < now() - interval '30 days' then 'grid' else 'ahead' end, array[id] from wx_stations where air order by id;
  end if;
  return wx_step();
end $$;

revoke all on function public.wx_place_stores(), public.wx_read_record(jsonb), public.wx_read_report(text), public.wx_read_ahead(jsonb, text, date), public.wx_want_record(date, date), public.wx_step(), public.wx_nightly() from public, anon, authenticated;
grant execute on function public.wx_place_stores(), public.wx_read_record(jsonb), public.wx_read_report(text), public.wx_read_ahead(jsonb, text, date), public.wx_want_record(date, date), public.wx_step(), public.wx_nightly() to service_role;
select public.wx_place_stores();
