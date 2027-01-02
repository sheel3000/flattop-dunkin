-- Sales and visits for the days ahead: how much each store will sell and how many checks it will ring. Additive. Members only.
--
-- How a day is worked out, in words an owner can check (each part was kept only because it made the misses smaller on past weeks):
--   Three parts of four, from the store's own recent weeks:
--     its level now: the last weeks, the newest counting most (half as much every 6 days back)
--     its own weekday shape: the last 13 weeks (half as much every 5 weeks back)
--     the season: how the middle store moved over the same weeks a year before, 70% of it, with the weekday's own part
--     a holiday: what the same holiday did a year before, 40% the store's own move and 60% the middle store's, 85% of it
--     snow of 1 in. or more, the day after 3 in., and lows under 10: half of what such days did before. Such days are also taken out of the recent weeks
--   One part of four, from last year: the same weekday a year before, moved by how the store has run against last year over the last 28 days
--     (Dec 24, 25, 31 and Jan 1: the same date, and half the answer. This one rule was set after looking at the last week of 2026; the rest was set on Feb to Aug 2026)
--   A store that was shut on a holiday last year is expected to be shut on it. A store needs 10 ordinary days on file before it gets a number.
-- Every morning's numbers are kept with the date they were made and never changed, so each one can be held against what came.
--
--   forecast_kept                         what was said on a morning: one row a store, one for 'all'. how 'live', or 'test': worked out later from only the days before that morning
--   forecast_days(from, to, store, made)  one row a store and day: checks, sales and their range. For other functions. Service only
--   forecast_run(made, days)              the work itself. Service only
--   forecast_keep(made, how), forecast_morning()   keep one morning; the timer's own
create table if not exists public.forecast_fit (
  m date not null,                       -- worked out from the days before this first of the month
  w text not null check (w in ('c', 'n')), -- c checks, n net sales
  s real[] not null,                     -- what weather days moved (log): 1 snow of 1 to 3 in., 2 the day after 3 in., 3 snow of 3 in. or more, 4 low under 0, 5 low under 10
  days integer[] not null,
  made_at timestamptz not null default now(),
  primary key (m, w));
create table if not exists public.forecast_season (m date not null, day date not null, c real, n real, primary key (m, day));
create table if not exists public.forecast_moves (m date not null, code text not null, day date not null, c real, n real, shut boolean not null default false, primary key (m, code, day));
comment on table public.forecast_moves is 'What a holiday did a year before (log, snow taken out). code ''middle'' is the middle store';
create table if not exists public.forecast_kept (
  made date not null,                    -- the morning: every day before it was on file
  code text not null,                    -- a store, or 'all'
  how text not null default 'live' check (how in ('live', 'test')),
  net real[] not null, checks real[] not null,      -- the 1st number is for the day it was made, the 2nd for the day after, and so on. Empty: no number for that store and day. 0: expected to be shut
  net_w real[], checks_w real[],         -- the range, as a log: from net * exp(-net_w) to net * exp(net_w) holds about 8 days in 10
  more jsonb,                            -- 'all' only: why (what moves each day), net_sum and checks_sum (the range of the first n days added up)
  made_at timestamptz not null default now(),
  primary key (made, code));
alter table public.forecast_fit enable row level security;
alter table public.forecast_season enable row level security;
alter table public.forecast_moves enable row level security;
alter table public.forecast_kept enable row level security;
revoke all on public.forecast_fit, public.forecast_season, public.forecast_moves, public.forecast_kept from public, anon, authenticated;

-- A day that goes by its name or date and not by its weekday: every day holiday_on() names, and Dec 20 to Jan 3.
create or replace function public.forecast_event(d date) returns boolean language sql immutable set search_path to 'public' as $$
  select extract(month from d) * 100 + extract(day from d) >= 1220 or extract(month from d) * 100 + extract(day from d) <= 103 or exists (select 1 from holiday_on(d) h where h.name is not null)
$$;
-- The day a year before that such a day is held against: the same date around Christmas and July 4, otherwise the same holiday. Null when there is none.
create or replace function public.forecast_last_year(d date) returns date language sql immutable set search_path to 'public' as $$
  select case when extract(month from d) * 100 + extract(day from d) >= 1220 or extract(month from d) * 100 + extract(day from d) <= 103 or (extract(month from d) = 7 and extract(day from d) between 3 and 5) then (d - interval '1 year')::date
    else (select d - g from generate_series(350, 380) g where (select h.name from holiday_on(d - g) h) = (select h.name from holiday_on(d) h) order by g limit 1) end
$$;
-- Weather days that move sales. Only days that are one of the five come back.
create or replace function public.forecast_weather(p_from date, p_to date, p_store text default null) returns table (code text, day date, k integer)
language sql stable security definer set search_path to 'public' set jit to 'off' as $$
  select q.code, q.day, q.k from (
    select w.code, w.day, case when w.snow >= 3 then 3 when w.snow >= 1 then 1 when lag(w.snow) over s >= 3 and lag(w.day) over s = w.day - 1 then 2 when w.lo < 0 then 4 when w.lo < 10 then 5 end as k
    from wx_days(p_from - 1, p_to, p_store) w window s as (partition by w.code order by w.day)) q
  where q.k is not null and q.day >= p_from
$$;

-- Once a month: what snow, cold and holidays did, and the shape of the year, from the days before p_m only.
create or replace function public.forecast_fit_make(p_m date) returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '24MB' as $fn$
declare v_first date; t timestamptz := clock_timestamp(); r record;
begin
  if p_m <> date_trunc('month', p_m)::date then raise exception 'the first of a month'; end if;
  if exists (select 1 from forecast_fit where m = p_m) then return jsonb_build_object('ok', true, 'did', 'nothing'); end if;
  select greatest(min(day), p_m - 760) into v_first from ct_sales_day where net >= 100;
  with cal as materialized (select d::date as day, extract(dow from d)::integer as dow, forecast_event(d::date) as ev, exists (select 1 from brand_days b where d::date between b.day and b.until) as br from generate_series(v_first::timestamp, (p_m - 1)::timestamp, interval '1 day') d),
  wx as materialized (select * from forecast_weather(v_first, p_m - 1)),
  s as materialized (select x.location_code as code, x.day, ln(x.checks::float8) as c, ln(x.net::float8) as n, cal.dow, cal.ev, cal.br, coalesce(wx.k, 0) as k from ct_sales_day x join cal on cal.day = x.day left join wx on wx.code = x.location_code and wx.day = x.day where x.net >= 100 and x.checks > 0 and x.location_code <> '000000'),
  av as (select code, avg(c) as c from s group by 1),
  -- a day under 35% of the store's usual (shut early, or a storm) is not a day to learn from
  pa as materialized (select a.code, a.day from (select s.* from s join av on av.code = s.code and s.c < av.c + ln(0.5)) a join s b on b.code = a.code and b.dow = a.dow and b.day < a.day and b.day >= a.day - 56
      group by a.code, a.day, a.c having count(*) >= 3 and a.c < ln(0.35) + percentile_cont(0.5) within group (order by b.c)),
  q as materialized (select s.* from s where not exists (select 1 from pa where pa.code = s.code and pa.day = s.day)),
  odd as materialized (select * from q where ev or k > 0),
  us as materialized (select o.code, o.day, count(*) as cnt, percentile_cont(0.5) within group (order by b.c) as c, percentile_cont(0.5) within group (order by b.n) as n
      from odd o join q b on b.code = o.code and b.dow = o.dow and b.day between o.day - 35 and o.day + 35 and b.day <> o.day and not b.ev and not b.br and b.k = 0 group by 1, 2 having count(*) >= 4),
  mv as materialized (select o.code, o.day, o.k, o.ev, o.c - us.c as c, o.n - us.n as n from odd o join us using (code, day)),
  sh as (select g.k, coalesce(avg(mv.c) * count(distinct mv.day) / (count(distinct mv.day) + 3.0), 0) as c, coalesce(avg(mv.n) * count(distinct mv.day) / (count(distinct mv.day) + 3.0), 0) as n, count(distinct mv.day)::integer as d
      from generate_series(1, 5) g(k) left join mv on mv.k = g.k and not mv.ev group by 1),
  f as (insert into forecast_fit (m, w, s, days) select p_m, v.w, array_agg((case v.w when 'c' then sh.c else sh.n end)::real order by sh.k), array_agg(sh.d order by sh.k) from sh cross join (values ('c'), ('n')) v(w) group by v.w returning 1),
  -- holidays: the days that the coming two months will be held against. A holiday under snow says nothing about the holiday
  need as materialized (select distinct forecast_last_year(d::date) as day from generate_series(p_m::timestamp, (p_m + 66)::timestamp, interval '1 day') d where forecast_event(d::date)),
  e as materialized (select mv.code, mv.day, mv.c - coalesce(sh.c, 0) as c, mv.n - coalesce(sh.n, 0) as n from mv join need using (day) left join sh on sh.k = mv.k where mv.ev and mv.k not in (1, 3)),
  ins as (insert into forecast_moves (m, code, day, c, n, shut)
      select p_m, e.code, e.day, e.c, e.n, false from e
      union all select p_m, 'middle', e.day, percentile_cont(0.5) within group (order by e.c), percentile_cont(0.5) within group (order by e.n), false from e group by e.day having count(*) >= 20
      union all select p_m, a.code, need.day, null, null, true from need join s a on a.day between need.day - 14 and need.day + 14 where (select h.part from holiday_on(need.day) h) = 'day'
        group by a.code, need.day having count(*) >= 20 and not bool_or(a.day = need.day)
      returning 1),
  -- the year's shape: the middle store of those that were open all along, its own average, the weekday, snow, holidays and offers taken out
  fl as (select code from s group by 1 having count(*) >= 0.95 * (select count(*) from cal)),
  a as materialized (select q.code, q.day, q.dow, q.c - coalesce(sh.c, 0) as c, q.n - coalesce(sh.n, 0) as n from q join fl using (code) left join sh on sh.k = q.k where not q.ev and not q.br),
  am as (select code, avg(c) as c, avg(n) as n from a group by 1),
  g0 as materialized (select a.day, a.dow, percentile_cont(0.5) within group (order by a.c - am.c) as c, percentile_cont(0.5) within group (order by a.n - am.n) as n from a join am using (code) group by 1, 2),
  g1 as materialized (select day, dow, c - avg(c) over (partition by dow) as c, n - avg(n) over (partition by dow) as n from g0),
  g2 as materialized (select cal.day, cal.dow, case when count(g1.day) over z >= 3 then avg(g1.c) over z end as c, case when count(g1.day) over z >= 3 then avg(g1.n) over z end as n, g1.c as c1, g1.n as n1 from cal left join g1 using (day) window z as (order by cal.day rows between 10 preceding and 10 following)),
  g3 as (select day, c, n, c + coalesce(sum(c1 - c) over y, 0) / (count(c1 - c) over y + 1) as cc, n + coalesce(sum(n1 - n) over y, 0) / (count(n1 - n) over y + 1) as nn from g2 window y as (partition by dow order by day rows between 2 preceding and 2 following)),
  se as (insert into forecast_season (m, day, c, n) select p_m, day, cc, nn from g3 where day >= p_m - 500 returning 1)
  select (select count(*) from f) as fits, (select count(*) from ins) as moves, (select count(*) from se) as season into r;
  return jsonb_build_object('ok', true, 'moves', r.moves, 'season', r.season, 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $fn$;

-- The numbers made on the morning of p_made, for that day and the days after it. Reads nothing from that day on but weather.
create or replace function public.forecast_run(p_made date, p_days integer default 35) returns table (code text, i integer, day date, checks double precision, net double precision)
language sql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '16MB' as $fn$
  with p as (select p_made as o, date_trunc('month', p_made)::date as m),

  tg as materialized (select g + 1 as i, p_made + g as day, extract(dow from p_made + g)::integer as dow, forecast_event(p_made + g) as ev, case when forecast_event(p_made + g) then forecast_last_year(p_made + g) end as ly,
      forecast_event(p_made + g - 364) as ev0, extract(month from p_made + g) * 100 + extract(day from p_made + g) as md from generate_series(0, p_days - 1) g),
  wx as materialized (select * from forecast_weather(p_made - 91, p_made + 13) union all select * from forecast_weather(p_made - 392, p_made + p_days - 365)),
  se as materialized (select s.day, x.w, case x.w when 'c' then s.c else s.n end::float8 as v from forecast_season s, p, (values ('c'), ('n')) x(w) where s.m = p.m and s.day between p_made - 91 - 364 and p_made + p_days - 365),
  s0 as materialized (select x.location_code as code, x.day, extract(dow from x.day)::integer as dow, x.checks::float8 as c, x.net::float8 as n from ct_sales_day x where (x.day between p_made - 147 and p_made - 1 or x.day between p_made - 448 and p_made + p_days - 365) and x.day < p_made and x.net >= 100 and x.checks > 0 and x.location_code <> '000000'),
  av as (select s0.code, avg(s0.c) as c from s0 group by 1),
  pa as materialized (select a.code, a.day from (select s0.* from s0 join av on av.code = s0.code and s0.c < 0.5 * av.c) a join s0 b on b.code = a.code and b.dow = a.dow and b.day < a.day and b.day >= a.day - 56
      group by a.code, a.day, a.c having count(*) >= 3 and a.c < 0.35 * percentile_cont(0.5) within group (order by b.c)),
  ev as materialized (select d.day, forecast_event(d.day) as ev from (select distinct s0.day from s0) d),
  -- log sales with weather out, one row a store, day and measure
  y as materialized (select a.code, a.day, a.dow, f.w, ln(case f.w when 'c' then a.c else a.n end) - coalesce(f.s[wx.k], 0) as v, coalesce(wx.k, 0) as k, ev.ev
      from (select * from s0 where s0.day >= p_made - 91 or s0.day between p_made - 392 and p_made + p_days - 365) a join ev on ev.day = a.day join p on true join forecast_fit f on f.m = p.m left join wx on wx.code = a.code and wx.day = a.day
      where not exists (select 1 from pa where pa.code = a.code and pa.day = a.day)),
  sm as (select w, avg(v) as v from se where se.day between p_made - 455 and p_made - 365 group by 1),
  b as materialized (select y.code, y.w, y.dow, y.v - 0.7 * coalesce(se.v, sm.v, 0) as x, power(0.5, (p_made - 1 - y.day) / 35.0) as wd, power(0.5, (p_made - 1 - y.day) / 6.0) as wl
      from y left join se on se.w = y.w and se.day = y.day - 364 left join sm on sm.w = y.w where y.day >= p_made - 91 and y.day < p_made and not y.ev),
  l0 as (select b.code, b.w, sum(b.wd * b.x) / sum(b.wd) as l from b group by 1, 2 having count(*) >= 10),
  d0 as (select b.code, b.w, b.dow, sum(b.wd * (b.x - l0.l)) / (sum(b.wd) + 0.3) as d from b join l0 on l0.code = b.code and l0.w = b.w group by 1, 2, 3),
  d1 as materialized (select d0.code, d0.w, d0.dow, d0.d - sum(d0.d) over (partition by d0.code, d0.w) / 7 as d, - sum(d0.d) over (partition by d0.code, d0.w) / 7 as d_none from d0),
  lv as materialized (select b.code, b.w, sum(b.wl * (b.x - d1.d)) / sum(b.wl) as l, max(d1.d_none) as d_none from b join d1 on d1.code = b.code and d1.w = b.w and d1.dow = b.dow group by 1, 2),
  rc as materialized (select a.code, a.w, avg(a.v - z.v) as r from y a join y z on z.code = a.code and z.w = a.w and z.day = a.day - 364 where a.day >= p_made - 28 and a.day < p_made and not a.ev and not z.ev group by 1, 2 having count(*) >= 14),
  mo as materialized (select v.code, v.day, v.shut, x.w, case x.w when 'c' then v.c else v.n end::float8 as v from forecast_moves v, p, (values ('c'), ('n')) x(w) where v.m = p.m and v.day in (select tg.ly from tg)),
  f1 as (select lv.code, lv.w, tg.i, tg.day, tg.ev, tg.ev0, tg.ly, tg.md, coalesce(mine.shut, false) as shut, coalesce(0.5 * f.s[wx.k], 0) as snow,
      lv.l + coalesce(d1.d, lv.d_none) + 0.7 * coalesce(se.v, sm.v, 0) + case when mid.v is null then 0 else 0.85 * (0.6 * mid.v + 0.4 * case when mine.v is null then mid.v else least(greatest(mine.v, mid.v - 0.5), mid.v + 0.5) end) end as v
      from lv cross join tg join p on true join forecast_fit f on f.m = p.m and f.w = lv.w left join d1 on d1.code = lv.code and d1.w = lv.w and d1.dow = tg.dow left join se on se.w = lv.w and se.day = tg.day - 364 left join sm on sm.w = lv.w
        left join mo mid on mid.code = 'middle' and mid.w = lv.w and mid.day = tg.ly left join mo mine on mine.code = lv.code and mine.w = lv.w and mine.day = tg.ly left join wx on wx.code = lv.code and wx.day = tg.day),
  -- last year's part. Nobody's weekday counts on Dec 24, 25, 31 and Jan 1, so there it is the same date and half the answer
  f2 as (select f1.code, f1.w, f1.i, z.v + rc.r as v, case when f1.md in (1224, 1225, 1231, 101) then 0.5 else 0.25 end as part from f1 join rc on rc.code = f1.code and rc.w = f1.w
        join y z on z.code = f1.code and z.w = f1.w and z.day = case when f1.md in (1224, 1225, 1231, 101) then f1.ly else f1.day - 364 end
      where (not f1.ev and not f1.ev0) or (z.k not in (1, 3) and ((f1.ly = f1.day - 364 and f1.md between 104 and 1219) or f1.md in (1224, 1225, 1231, 101)))),
  f as (select f1.code, f1.i, f1.day, f1.w, case when f1.shut then 0 else exp(f1.snow + coalesce((1 - f2.part) * f1.v + f2.part * f2.v, f1.v)) end as v from f1 left join f2 on f2.code = f1.code and f2.w = f1.w and f2.i = f1.i)
  select f.code, f.i, f.day, max(f.v) filter (where f.w = 'c'), max(f.v) filter (where f.w = 'n') from f group by 1, 2, 3
$fn$;
revoke all on function public.forecast_event(date), public.forecast_last_year(date), public.forecast_weather(date, date, text), public.forecast_fit_make(date), public.forecast_run(date, integer) from public, anon, authenticated;
grant execute on function public.forecast_event(date), public.forecast_last_year(date), public.forecast_weather(date, date, text), public.forecast_fit_make(date), public.forecast_run(date, integer) to service_role;
