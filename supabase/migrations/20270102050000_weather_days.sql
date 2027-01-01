-- Weather and holidays next to sales, part 2: what a day was like, what such days move with, and the functions the pages read. Additive.
-- It first had the number 20270102041000 and was sent once on Jan 1, 2027; that confirmation could not be shown and nothing ran. This is the same work with no temporary table, so nothing in it drops anything, and with one more group: lows of 10 to 19.
-- Needs 20270102040000_weather.sql. Nothing here changes a forecast, an insight or sched_holiday(), which 16 functions leave days out by: see "Weather and holidays" in the README for what is proposed.

-- ---- holidays ----
-- Every named day, worked out from the date (Easter and the movable ones too). part: 'day' the holiday, 'near' a day beside it, 'brand' a national day Dunkin' marks each year.
-- sched_holiday() keeps its short list of five; other functions leave days out by it.
create or replace function public.holiday_on(d date) returns table (name text, part text) language sql immutable set search_path to '' as $$
  with y as (select extract(year from d)::integer as y, extract(month from d)::integer as m, extract(day from d)::integer as n, extract(dow from d)::integer as w),
  c as (select y.*, y % 19 as a, y / 100 as b, y % 100 as e from y),
  g as (select c.*, (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30 as h from c),
  l as (select g.*, (32 + 2 * (b % 4) + 2 * (e / 4) - h - e % 4) % 7 as l from g),
  p as (select l.*, h + l - 7 * ((a + 11 * h + 22 * l) / 451) + 114 as q from l),
  x as (select p.*, make_date(y, q / 31, q % 31 + 1) as easter from p)
  select v.name, v.part from x cross join lateral (values
    (m = 1 and n = 1, 'New Year''s Day', 'day'), (m = 1 and n = 2, 'Day after New Year''s', 'near'),
    (m = 1 and w = 1 and n between 15 and 21, 'Martin Luther King Jr. Day', 'day'),
    (m = 2 and w = 0 and n between 8 and 14, 'Super Bowl Sunday', 'day'), (m = 2 and n = 14, 'Valentine''s Day', 'day'),
    (m = 2 and w = 1 and n between 15 and 21, 'Presidents'' Day', 'day'), (m = 3 and n = 17, 'St. Patrick''s Day', 'day'),
    (d = easter - 2, 'Good Friday', 'day'), (d = easter - 1, 'Day before Easter', 'near'), (d = easter, 'Easter', 'day'), (d = easter + 1, 'Day after Easter', 'near'),
    (m = 5 and w = 0 and n between 8 and 14, 'Mother''s Day', 'day'),
    (w = 1 and m = 5 and n >= 25, 'Memorial Day', 'day'), (w = 0 and m = 5 and n between 24 and 30, 'Sunday before Memorial Day', 'near'), (w = 6 and m = 5 and n between 23 and 29, 'Saturday before Memorial Day', 'near'),
    (m = 6 and w = 5 and n <= 7, 'National Donut Day', 'brand'), (m = 6 and w = 0 and n between 15 and 21, 'Father''s Day', 'day'), (m = 6 and n = 19, 'Juneteenth', 'day'),
    (m = 7 and n = 4, 'July 4', 'day'), (m = 7 and n = 3, case when w = 5 then 'July 4, observed' else 'Day before July 4' end, 'near'), (m = 7 and n = 5, case when w = 1 then 'July 4, observed' else 'Day after July 4' end, 'near'),
    (m = 9 and w = 1 and n <= 7, 'Labor Day', 'day'), (w = 0 and ((m = 9 and n <= 6) or (m = 8 and n = 31)), 'Sunday before Labor Day', 'near'), (w = 6 and ((m = 9 and n <= 5) or (m = 8 and n >= 30)), 'Saturday before Labor Day', 'near'),
    (m = 9 and n = 29, 'National Coffee Day', 'brand'), (m = 10 and w = 1 and n between 8 and 14, 'Columbus Day', 'day'), (m = 10 and n = 31, 'Halloween', 'day'), (m = 11 and n = 11, 'Veterans Day', 'day'),
    (m = 11 and w = 3 and n between 21 and 27, 'Day before Thanksgiving', 'near'), (m = 11 and w = 4 and n between 22 and 28, 'Thanksgiving', 'day'), (m = 11 and w = 5 and n between 23 and 29, 'Black Friday', 'near'), (m = 11 and w = 6 and n between 24 and 30, 'Saturday after Thanksgiving', 'near'),
    (m = 12 and n = 23, 'Dec 23', 'near'), (m = 12 and n = 24, 'Christmas Eve', 'day'), (m = 12 and n = 25, 'Christmas Day', 'day'), (m = 12 and n = 26, 'Day after Christmas', 'near'), (m = 12 and n = 31, 'New Year''s Eve', 'day')
  ) v(is_it, name, part) where v.is_it
  order by case v.part when 'day' then 1 when 'brand' then 2 else 3 end, v.name limit 1
$$;

-- Free-item days and menu starts Dunkin' itself announced. Each row has the page it was read from. Add a row when a new one is announced; nothing fills this by itself.
create table if not exists public.brand_days (
  day date primary key,
  until date not null,
  name text not null,
  link text not null,
  read_on date not null
);
alter table public.brand_days enable row level security;
revoke all on public.brand_days from public, anon, authenticated;
insert into public.brand_days (day, until, name, link, read_on) values
  ('2025-11-05', '2025-11-05', 'Holiday menu starts', 'https://www.businesswire.com/news/home/20251029135340/en/', '2027-01-01'),
  ('2025-12-29', '2025-12-29', 'Million free coffees', 'https://news.dunkindonuts.com/blog/produnktivity-at-dunkin-2025', '2027-01-01'),
  ('2026-02-09', '2026-02-11', 'Free iced coffee', 'https://news.dunkindonuts.com/news/good-will-dunkin-big-game-commercial-2026', '2027-01-01'),
  ('2026-06-08', '2026-06-11', 'Million free Refreshers', 'https://news.dunkindonuts.com/blog/dunkin-barbie-one-million-refreshers-2026', '2027-01-01'),
  ('2026-08-25', '2026-08-25', 'Million free espresso drinks', 'https://news.dunkindonuts.com/blog/dunkinR-is-celebrating-pumpkin-season-with-1-million-free-espresso-beverages', '2027-01-01'),
  ('2026-10-21', '2026-10-25', 'Million free iced coffees', 'https://news.dunkindonuts.com/blog/spidey-d-is-giving-away-1-million-free-dunkinR-iced-coffees', '2027-01-01'),
  ('2026-11-04', '2026-11-04', 'Holiday menu starts', 'https://news.dunkindonuts.com/news/dunkin-holiday-menu-november-2026', '2027-01-01'),
  ('2026-11-19', '2026-11-23', 'Million free coffees', 'https://news.dunkindonuts.com/blog/celebrate-avengers-doomsday-with-a-free-dunkin-coffee-2026', '2027-01-01'),
  ('2026-12-01', '2026-12-02', 'Million free coffees', 'https://news.dunkindonuts.com/blog/dunkin-celebrates-giving-tuesday-with-1-million-free-coffees-2026', '2027-01-01'),
  ('2027-01-01', '2027-01-03', 'Million free coffees', 'https://news.dunkindonuts.com/blog/dunkin-kicks-off-2027-with-1M-free-coffees-2027', '2027-01-01')
on conflict (day) do nothing;

-- ---- the weather of a day at a store ----
-- From the nearest station that has the day. kind: 'record', 'report' (the Weather Service's own, until the record has it) or 'ahead' (a forecast: for a day to come, or for a day nothing measured is in for yet).
-- snow is the calendar day's. Where the store's nearest snow reading is taken at 7 AM, it is the 24 hours from 7 AM that day.
create or replace function public.wx_days(p_from date, p_to date, p_store text default null)
returns table (code text, day date, hi numeric, lo numeric, rain numeric, snow numeric, depth numeric, chance integer, sky text, kind text)
language sql stable security definer set search_path to 'public' set jit to 'off' as $$
  with s as (select distinct w.code from wx_store w where p_store is null or w.code = p_store),
  d as (select p_from + g as day from generate_series(0, p_to - p_from) g),
  air as (
    select distinct on (w.code, x.day) w.code, x.day, x.hi, x.lo, x.rain, x.source from wx_store w join wx_day x on x.station = w.station
    where w.part = 'air' and (p_store is null or w.code = p_store) and x.day between p_from and p_to and x.hi is not null and x.lo is not null
    order by w.code, x.day, (x.rain is null), w.rank),
  sno as (
    select distinct on (w.code, x.day) w.code, x.day, x.snow, x.depth from (
      select w.code, w.rank, w.station, t.morning from wx_store w join wx_stations t on t.id = w.station where w.part = 'snow' and (p_store is null or w.code = p_store)) w
    join lateral (select y.day - w.morning::integer as day, y.snow, case when w.morning then (select z.depth from wx_day z where z.station = w.station and z.day = y.day - 1) else y.depth end as depth
      from wx_day y where y.station = w.station and y.day between p_from + w.morning::integer and p_to + w.morning::integer and y.snow is not null) x on true
    order by w.code, x.day, w.rank),
  ahd as (
    select distinct on (w.code, a.day) w.code, a.day, a.hi, a.lo, a.rain, a.snow, a.chance, a.sky from wx_store w join wx_ahead a on a.station = w.station
    where w.part = 'air' and (p_store is null or w.code = p_store) and a.day between p_from and p_to and a.made <= a.day
    order by w.code, a.day, a.made desc, w.rank)
  select s.code, d.day, coalesce(air.hi, ahd.hi), coalesce(air.lo, ahd.lo), coalesce(air.rain, ahd.rain), coalesce(sno.snow, ahd.snow), sno.depth,
    case when air.hi is null then ahd.chance end, case when air.hi is null then ahd.sky end, case when air.hi is not null then air.source when ahd.hi is not null or ahd.lo is not null then 'ahead' end
  from s cross join d left join air on air.code = s.code and air.day = d.day left join sno on sno.code = s.code and sno.day = d.day left join ahd on ahd.code = s.code and ahd.day = d.day
  where air.hi is not null or sno.snow is not null or ahd.hi is not null or ahd.lo is not null
$$;

-- Which kind of weather day it was. One kind a day, the first that fits, so the groups never overlap.
create or replace function public.wx_kind(snow numeric, snow_before numeric, rain numeric, hi numeric, lo numeric) returns text language sql immutable set search_path to '' as $$
  select case when snow >= 3 then 'snow3' when snow >= 1 then 'snow1' when snow_before >= 3 then 'after' when lo < 0 then 'cold0' when lo < 10 then 'cold10' when snow >= 0.1 then 'snow0' when rain >= 0.5 then 'rain' when lo < 20 then 'cold20' when hi >= 90 then 'hot' when hi is not null then 'plain' end
$$;

-- ---- what such days move with ----
create table if not exists public.wx_effects (
  k text primary key,
  ord integer not null,
  name text not null,
  visits numeric, v_lo numeric, v_hi numeric,     -- percent against plain days, with the range 19 times in 20
  sales numeric, s_lo numeric, s_hi numeric,
  store_days integer not null, days integer not null,
  clear boolean not null,                         -- the range for visits does not include zero, and there are at least 10 separate days
  from_day date, to_day date, made_at timestamptz not null default now()
);
-- One holiday in one year, every store against its own usual day
create table if not exists public.holiday_moves (
  day date primary key,
  name text not null,
  part text not null,
  visits numeric, v_lo numeric, v_hi numeric,     -- the middle store, and the middle half of the stores
  sales numeric,
  stores integer not null,                        -- stores that were open and have a usual day to hold it against
  shut integer not null default 0,                -- stores that usually trade and had next to nothing
  made_at timestamptz not null default now()
);
-- The same for one store: this is what a forecast for the next one would use
create table if not exists public.holiday_store_moves (code text not null, day date not null, visits numeric, sales numeric, primary key (code, day));
alter table public.wx_effects enable row level security;
alter table public.holiday_moves enable row level security;
alter table public.holiday_store_moves enable row level security;
revoke all on public.wx_effects, public.holiday_moves, public.holiday_store_moves from public, anon, authenticated;

-- Works all of it out again. A store's usual day: the middle one of the same weekday in the five weeks before and the five after, holidays left out, at least five of them.
-- That takes weekday, season and trend out. Stores share their weather, so the range is worked out over days, not over stores.
create or replace function public.wx_effects_refresh() returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' set work_mem to '64MB' as $$
declare t timestamptz := clock_timestamp(); n1 integer; n2 integer; v_a date; v_z date;
begin
  select min(day), max(day) into v_a, v_z from ct_sales_day where net >= 100;
  -- one statement: the sums below are kept in memory, no scratch table
  with h as (select g::date as day, x.name, x.part, (x.name is null and not exists (select 1 from brand_days b where g::date between b.day and b.until)
        and not (extract(month from g) = 12 and extract(day from g) >= 22) and not (extract(month from g) = 1 and extract(day from g) <= 3)) as plain from generate_series(v_a, v_z, interval '1 day') g left join lateral holiday_on(g::date) x on true),
  s as (select s.location_code as code, s.day, s.net, s.checks, h.name, h.part, h.plain from ct_sales_day s join h on h.day = s.day where s.net >= 100 and s.checks > 0),
  k as (select v.k * 7 as k from generate_series(-5, 5) v(k) where v.k <> 0),
  u as (select a.code, a.day, count(*) as n, percentile_cont(0.5) within group (order by b.checks) as checks, percentile_cont(0.5) within group (order by b.net) as net from s a cross join k join s b on b.code = a.code and b.day = a.day + k.k and b.plain group by 1, 2),
  wxe as materialized (select s.code, s.day, s.name, s.part, s.plain, (s.checks / u.checks)::numeric as v, (s.net / u.net)::numeric as m from s join u using (code, day) where u.n >= case when s.plain then 5 else 3 end and u.checks > 0 and u.net > 0),   -- a holiday near the newest day has fewer weeks around it: three will do until the others are in
  w as (select d.*, lag(d.snow) over (partition by d.code order by d.day) as snow_before from wx_days(v_a, v_z) d where d.kind <> 'ahead'),
  e as (select wxe.day, wxe.v, wxe.m, wx_kind(w.snow, w.snow_before, w.rain, w.hi, w.lo) as k from wxe join w using (code, day) where wxe.plain and wxe.v >= 0.35),
  a as (select k, count(*) as n, count(distinct day) as days, avg(v) as v, avg(m) as m from e where k is not null group by k),
  q as (select a.k, sum(q.dv * q.dv) / (a.n::numeric * a.n) as vv, sum(q.dm * q.dm) / (a.n::numeric * a.n) as vm from a join lateral (select sum(e.v - a.v) as dv, sum(e.m - a.m) as dm from e where e.k = a.k group by e.day) q on true group by a.k, a.n),
  r as (select a.k, a.n, a.days, a.v / p.v - 1 as v, a.m / p.m - 1 as m, 1.96 * sqrt(q.vv + pq.vv) / p.v as ev, 1.96 * sqrt(q.vm + pq.vm) / p.m as em from a join q using (k) cross join (select * from a where k = 'plain') p cross join (select * from q where k = 'plain') pq),
  i1 as (insert into wx_effects as x (k, ord, name, visits, v_lo, v_hi, sales, s_lo, s_hi, store_days, days, clear, from_day, to_day)
  select r.k, z.ord, z.name, round(100 * r.v, 1), round(100 * (r.v - r.ev), 1), round(100 * (r.v + r.ev), 1), round(100 * r.m, 1), round(100 * (r.m - r.em), 1), round(100 * (r.m + r.em), 1), r.n, r.days, r.k <> 'plain' and r.days >= 10 and abs(r.v) > r.ev, v_a, v_z
  from r join (values ('snow3', 1, 'Snow, 3 in. or more'), ('after', 2, 'The day after 3 in. or more'), ('snow1', 3, 'Snow, 1 to 3 in.'), ('snow0', 4, 'Snow under 1 in.'), ('cold0', 5, 'Low below zero'), ('cold10', 6, 'Low of 0 to 9'), ('cold20', 7, 'Low of 10 to 19'), ('rain', 8, 'Rain, half an inch or more'), ('hot', 9, 'High of 90 or more'), ('plain', 10, 'Every other day')) z(k, ord, name) using (k)
  on conflict (k) do update set ord = excluded.ord, name = excluded.name, visits = excluded.visits, v_lo = excluded.v_lo, v_hi = excluded.v_hi, sales = excluded.sales, s_lo = excluded.s_lo, s_hi = excluded.s_hi, store_days = excluded.store_days, days = excluded.days, clear = excluded.clear, from_day = excluded.from_day, to_day = excluded.to_day, made_at = now() returning 1),
  i2 as (insert into holiday_store_moves as x (code, day, visits, sales) select code, day, round(100 * (v - 1), 1), round(100 * (m - 1), 1) from wxe where name is not null and v >= 0.1
    on conflict (code, day) do update set visits = excluded.visits, sales = excluded.sales where (x.visits, x.sales) is distinct from (excluded.visits, excluded.sales) returning 1),
  i3 as (insert into holiday_moves as x (day, name, part, visits, v_lo, v_hi, sales, stores, shut)
  select day, name, part, round((100 * (percentile_cont(0.5) within group (order by v) - 1))::numeric, 1), round((100 * (percentile_cont(0.25) within group (order by v) - 1))::numeric, 1), round((100 * (percentile_cont(0.75) within group (order by v) - 1))::numeric, 1),
    round((100 * (percentile_cont(0.5) within group (order by m) - 1))::numeric, 1), count(*),
    -- usually open (sales on at least three of the same weekdays in the five weeks before) and not that day
    (select count(*) from (select b.location_code from ct_sales_day b where b.day in (q.day - 7, q.day - 14, q.day - 21, q.day - 28, q.day - 35) and b.net >= 100 group by 1 having count(*) >= 3) o where not exists (select 1 from wxe z where z.code = o.location_code and z.day = q.day and z.v >= 0.1))
  from (select * from wxe where name is not null and v >= 0.1) q group by day, name, part having count(*) >= 10
  on conflict (day) do update set name = excluded.name, part = excluded.part, visits = excluded.visits, v_lo = excluded.v_lo, v_hi = excluded.v_hi, sales = excluded.sales, stores = excluded.stores, shut = excluded.shut, made_at = now() returning 1)
  select (select count(*) from i1), (select count(*) from i3) into n1, n2;
  return jsonb_build_object('ok', true, 'weather', n1, 'holidays', n2, 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;

-- ---- what other functions can build on: one row a store and day, any stretch, days to come included ----
-- holiday, brand, the weather, wkind (see wx_kind) and two moves in percent of usual visits. They are never added: a holiday's comes first.
--   holiday_move: the store's own change on the same holiday a year earlier, halfway to the middle store's; null when there is none, or when that holiday moved the middle store by less than 5% (held against 2026, those did better with no change)
--   weather_move: what days of that kind moved with at every store; null on a plain day, when it is not clear, or when a forecast gives no amount yet
create or replace function public.day_contexts(p_from date, p_to date, p_store text default null)
returns table (code text, day date, holiday text, part text, brand text, hi numeric, lo numeric, rain numeric, snow numeric, depth numeric, chance integer, sky text, kind text, wkind text, holiday_move numeric, weather_move numeric)
language sql stable security definer set search_path to 'public' set jit to 'off' as $$
  with w as (select d.*, lag(d.snow) over (partition by d.code order by d.day) as snow_before, lag(d.day) over (partition by d.code order by d.day) as day_before from wx_days(p_from - 1, p_to, p_store) d),
  s as (select distinct x.code from wx_store x where p_store is null or x.code = p_store),
  g as (select p_from + i as day from generate_series(0, p_to - p_from) i),
  h as (select g.day, x.name, x.part, (select b.name from brand_days b where g.day between b.day and b.until order by b.day desc limit 1) as brand,
      (select m.day from holiday_moves m where m.name = x.name and m.day < g.day and m.day >= g.day - 400 order by m.day desc limit 1) as last_day from g left join lateral holiday_on(g.day) x on true),
  j as (select s.code, h.*, w.hi, w.lo, w.rain, w.snow, w.depth, w.chance, w.sky, w.kind, wx_kind(w.snow, case when w.day_before = h.day - 1 then w.snow_before end, w.rain, w.hi, w.lo) as wkind from s cross join h left join w on w.code = s.code and w.day = h.day)
  select j.code, j.day, j.name, j.part, j.brand, j.hi, j.lo, j.rain, j.snow, j.depth, j.chance, j.sky, j.kind, j.wkind,
    case when abs(hm.visits) >= 5 then round(coalesce((hm.visits + sm.visits) / 2, hm.visits), 1) end, case when e.clear then e.visits end
  from j left join holiday_moves hm on hm.day = j.last_day left join holiday_store_moves sm on sm.day = j.last_day and sm.code = j.code left join wx_effects e on e.k = j.wkind
$$;

-- ---- for the pages, members only ----

-- One store, one day.
create or replace function public.day_context(p_store text, p_day date) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare v jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select jsonb_strip_nulls(to_jsonb(c)) || jsonb_build_object('allowed', true, 'last', (select jsonb_build_object('day', m.day, 'visits', m.visits, 'sales', m.sales, 'stores', m.stores) from holiday_moves m where m.name = c.holiday and m.day < p_day order by m.day desc limit 1),
      'station', (select jsonb_build_object('name', t.name, 'miles', x.miles) from wx_store x join wx_stations t on t.id = x.station where x.code = p_store and x.part = 'air' and x.rank = 1))
    into v from day_contexts(p_day, p_day, p_store) c;
  return coalesce(v, jsonb_build_object('allowed', true, 'day', p_day, 'code', p_store));
end $$;

-- A stretch of days for some stores (null: every store that is trading), added up by day: the holiday, and at how many stores it snowed, rained, froze or was hot, with the range. At most 62 days.
-- n: stores with weather on file. A store counts as snow from half an inch, as rain from half an inch, as cold from a low under 10, as hot from 90.
create or replace function public.dunkin_weather(p_from date, p_to date, p_codes text[] default null) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare v jsonb; v_to date := least(p_to, p_from + 61); v_codes text[];
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  -- stores that are trading: a day of $100 or more in the last five weeks on file
  select array_agg(l.code) into v_codes from ct_locations l where l.active and (p_codes is null or l.code = any (p_codes))
    and exists (select 1 from ct_sales_day s where s.location_code = l.code and s.net >= 100 and s.day > (select max(day) from ct_sales_day) - 35);
  select jsonb_agg(x.j order by x.day) into v from (
    select c.day, jsonb_strip_nulls(jsonb_build_object('day', c.day, 'holiday', max(c.holiday), 'part', max(c.part), 'brand', max(c.brand), 'n', nullif(count(c.hi), 0),
      'ahead', nullif(bool_or(c.kind = 'ahead'), false), 'hi', max(c.hi), 'hi0', min(c.hi), 'lo', min(c.lo), 'lo1', max(c.lo),
      'snow', case when count(*) filter (where c.snow >= 0.5) > 0 then jsonb_build_array(count(*) filter (where c.snow >= 0.5), min(c.snow) filter (where c.snow >= 0.5), max(c.snow)) end,
      'rain', case when count(*) filter (where c.rain >= 0.5 and coalesce(c.snow, 0) < 0.5) > 0 then jsonb_build_array(count(*) filter (where c.rain >= 0.5 and coalesce(c.snow, 0) < 0.5), min(c.rain) filter (where c.rain >= 0.5 and coalesce(c.snow, 0) < 0.5), max(c.rain) filter (where coalesce(c.snow, 0) < 0.5)) end,
      'after', nullif(count(*) filter (where c.wkind = 'after'), 0), 'cold', nullif(count(*) filter (where c.lo < 10), 0), 'hot', nullif(count(*) filter (where c.hi >= 90), 0),
      'chance', max(c.chance), 'sky', case when bool_or(c.sky = 'snow') then 'snow' when bool_or(c.sky = 'ice') then 'ice' when bool_or(c.sky = 'storm') then 'storm' when bool_or(c.sky = 'rain') then 'rain' end,
      'sky_n', nullif(count(c.sky), 0))) as j
    from day_contexts(p_from, v_to, case when cardinality(p_codes) = 1 then p_codes[1] end) c
    where c.code = any (v_codes)
    group by c.day) x;
  return jsonb_build_object('allowed', true, 'from', p_from, 'to', v_to, 'days', coalesce(v, '[]'::jsonb), 'today', (now() at time zone 'America/Chicago')::date,
    'station', case when cardinality(p_codes) = 1 then (select jsonb_build_object('name', t.name, 'miles', x.miles) from wx_store x join wx_stations t on t.id = x.station where x.code = p_codes[1] and x.part = 'air' and x.rank = 1) end);
end $$;

-- What weather and holidays moved with, for Stores > Years. Holidays: the latest year of each, with the year before it beside.
create or replace function public.dunkin_weather_effects() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true,
    'weather', (select jsonb_agg(to_jsonb(e) - 'made_at' order by e.ord) from wx_effects e),
    'holidays', (select jsonb_agg(jsonb_build_object('name', m.name, 'part', m.part, 'day', m.day, 'visits', m.visits, 'sales', m.sales, 'v_lo', m.v_lo, 'v_hi', m.v_hi, 'stores', m.stores, 'shut', m.shut, 'before', (select jsonb_build_object('day', p.day, 'visits', p.visits, 'sales', p.sales) from holiday_moves p where p.name = m.name and p.day < m.day order by p.day desc limit 1)) order by m.day)
      from holiday_moves m where not exists (select 1 from holiday_moves z where z.name = m.name and z.day > m.day)),
    'stores', (select count(distinct code) from wx_store x where exists (select 1 from ct_locations l where l.code = x.code and l.active)), 'as_of', (select max(made_at) from wx_effects),
    'last_record', (select max(day) from wx_day where source = 'record'), 'last_day', (select max(day) from wx_day));
end $$;

revoke all on function public.holiday_on(date), public.wx_days(date, date, text), public.wx_kind(numeric, numeric, numeric, numeric, numeric), public.wx_effects_refresh(), public.day_contexts(date, date, text), public.day_context(text, date), public.dunkin_weather(date, date, text[]), public.dunkin_weather_effects() from public, anon, authenticated;
grant execute on function public.holiday_on(date), public.wx_days(date, date, text), public.wx_kind(numeric, numeric, numeric, numeric, numeric), public.wx_effects_refresh(), public.day_contexts(date, date, text) to service_role;
grant execute on function public.day_context(text, date), public.dunkin_weather(date, date, text[]), public.dunkin_weather_effects() to authenticated, service_role;
