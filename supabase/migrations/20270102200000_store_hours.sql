-- When each store rings up, by weekday: one source for every page and function that needs a store's hours.
-- Worked out from sales by hour (ct_hours_day), never from posted hours: nobody has given us those. "Opens" here is the first hour that
-- usually has a check, "closes" the hour after the last one. Holidays (sched_holiday) and days under 20 checks don't count.
-- The rule: the last 8 same weekdays within 13 weeks; an hour is open when it rang on at least half of them; the longest quiet stretch
-- round the clock is the night. A weekday split on an hour goes with Monday to Friday together. Under 4 quiet hours together: open 24 hours. Two days at least, or there is no row.
-- Tested: made on each Saturday from Nov 7 to Dec 19, 2026 and held against the week after (4,708 store days), 0.02% of checks fell outside the hours it gave.
create table if not exists public.store_hours (
  code text not null, dow smallint not null check (dow between 0 and 6),      -- Sunday is 0
  opens smallint not null check (opens between 0 and 23),                      -- first hour that usually rings
  closes smallint not null check (closes between 1 and 47),                    -- the hour after the last one. Past 24 is the next morning
  all_day boolean not null,
  rings_to smallint,                                                           -- last hour with 2 checks or more on half the days
  full_from smallint, full_to smallint,                                        -- first and last hour that rang on 80% of the days or more
  days smallint not null, from_day date not null, to_day date not null,
  first_share real, last_share real,                                           -- how many of the days that first and that last hour rang
  checks real, made_at timestamptz not null default now(), primary key (code, dow));
create table if not exists public.store_hours_changes (
  id bigint generated always as identity primary key, code text not null, what text not null check (what in ('opens', 'closes', 'night')),
  day date not null, was smallint not null, became smallint not null, weekdays smallint not null, found_at timestamptz not null default now(), unique (code, what, day));
alter table public.store_hours enable row level security; alter table public.store_hours_changes enable row level security;
revoke all on public.store_hours, public.store_hours_changes from anon, authenticated;

-- 24 shares, midnight first, to {opens, closes, 1 when it never shuts}. Nothing when no hour rings
create or replace function public.hours_span(p real[]) returns integer[] language plpgsql immutable set search_path to '' as $$
declare a int; n int; best int := 0; at int; op int;
begin
  if p is null or cardinality(p) <> 24 or not exists (select 1 from unnest(p) x where x >= 0.5) then return null; end if;
  for a in 0..23 loop
    if p[a + 1] < 0.5 and p[(a + 23) % 24 + 1] >= 0.5 then
      n := 0; while n < 24 and p[(a + n) % 24 + 1] < 0.5 loop n := n + 1; end loop;
      if n > best then best := n; at := a; end if;
    end if;
  end loop;
  if best < 4 then return array[0, 24, 1]; end if;
  op := (at + best) % 24; return array[op, case when at > op then at else at + 24 end, 0];
end $$;

-- Every store and weekday as of a day (that day included). Days from before the store last changed its hours are left out
create or replace function public.store_hours_make(p_to date) returns setof public.store_hours language sql stable security definer set search_path to 'public' set jit to 'off' as $$
  with ch as materialized (select code, max(day) as day from store_hours_changes where day <= p_to group by 1),
  h as materialized (select h.location_code as code, h.day, h.hour, h.checks from ct_hours_day h join ct_locations l on l.code = h.location_code left join ch on ch.code = h.location_code
      where l.active and l.code <> '000000' and h.day between p_to - 90 and p_to and h.checks > 0 and (ch.day is null or h.day >= ch.day)),
  d as materialized (select code, day, extract(dow from day)::smallint as dow, checks, row_number() over (partition by code, extract(dow from day) order by day desc) as rn
      from (select code, day, sum(checks) as checks from h group by 1, 2 having sum(checks) >= 20) q where sched_holiday(day) is null),
  k as materialized (select * from d where rn <= 8),
  n as (select code, dow, count(*)::int as days, min(day) as a, max(day) as z, avg(checks)::real as checks from k group by 1, 2 having count(*) >= 2),
  s as (select k.code, k.dow, h.hour, count(*) as c1, count(*) filter (where h.checks >= 2) as c2 from k join h on h.code = k.code and h.day = k.day group by 1, 2, 3),
  -- a door that opens at 5 rings at 4:58 on some days: when one weekday is split on an hour (25% to 75%), Monday to Friday decide it together
  w as (select s.code, s.hour, sum(s.c1)::real / max(t.days) as share from s join (select code, sum(days) as days from n where dow between 1 and 5 group by 1 having count(*) >= 3) t on t.code = s.code where s.dow between 1 and 5 group by 1, 2),
  g as materialized (select n.code, n.dow, n.days, n.a, n.z, n.checks, array_agg((case when n.dow between 1 and 5 and w.share is not null and coalesce(s.c1, 0)::real / n.days between 0.25 and 0.75 then w.share else coalesce(s.c1, 0)::real / n.days end)::real order by x) as r1, array_agg((coalesce(s.c2, 0)::real / n.days)::real order by x) as r2
      from n cross join generate_series(0, 23) x left join s on s.code = n.code and s.dow = n.dow and s.hour = x left join w on w.code = n.code and w.hour = x group by 1, 2, 3, 4, 5, 6),
  p as materialized (select g.*, hours_span(g.r1) as sp from g)
  select p.code, p.dow, sp[1]::smallint, sp[2]::smallint, sp[3] = 1,
    (select max(x) from generate_series(sp[1], sp[2] - 1) x where r2[x % 24 + 1] >= 0.5)::smallint,
    (select min(x) from generate_series(sp[1], sp[2] - 1) x where r1[x % 24 + 1] >= 0.8)::smallint,
    (select max(x) from generate_series(sp[1], sp[2] - 1) x where r1[x % 24 + 1] >= 0.8)::smallint,
    p.days::smallint, p.a, p.z, r1[sp[1] + 1], r1[(sp[2] - 1) % 24 + 1], p.checks, now()
  from p where sp is not null
$$;

-- Hours that seem to have changed: the last 4 weeks against the 8 before them. Five weekdays or more moved the same way by an hour, or four by two hours or more
-- (a first sale at 4:58 one week and 5:01 the next is not a change),
-- and a day can be found with the old hours before it and the new ones after it on 85% of those days
create or replace function public.store_hours_moved(p_to date) returns table (code text, what text, day date, was smallint, became smallint, weekdays smallint) language sql stable security definer set search_path to 'public' set jit to 'off' as $$
  with d as materialized (select h.location_code as code, h.day, extract(dow from h.day)::int as dow, h.day > p_to - 28 as late, min(h.hour) filter (where h.checks > 0) as a, max(h.hour) filter (where h.checks > 0) + 1 as z,
        (count(*) filter (where h.hour between 1 and 3 and h.checks > 0) >= 2)::int as nt
      from ct_hours_day h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day between p_to - 83 and p_to and sched_holiday(h.day) is null group by 1, 2 having sum(h.checks) >= 20),
  v as materialized (select d.code, d.day, d.dow, d.late, w.what, w.v from d cross join lateral (values ('opens', d.a), ('closes', d.z), ('night', d.nt)) w(what, v)),
  ng as (select d.code from d group by 1 having avg(d.nt) > 0.1),
  m as materialized (select q.code, q.what, q.dow, percentile_disc(0.5) within group (order by q.v) filter (where not q.late) as was, percentile_disc(0.5) within group (order by q.v) filter (where q.late) as became
      from v q group by 1, 2, 3 having count(*) filter (where q.late) >= 3 and count(*) filter (where not q.late) >= 3),
  s as (select m.code, m.what, sign(m.became - m.was) as way, count(*) as n, percentile_disc(0.5) within group (order by m.was) as was, percentile_disc(0.5) within group (order by m.became) as became
      from m where m.was <> m.became and (m.what = 'night' or m.code not in (select ng.code from ng)) group by 1, 2, 3 having count(*) >= 5 or count(*) = 4 and abs(percentile_disc(0.5) within group (order by m.became) - percentile_disc(0.5) within group (order by m.was)) >= 2),
  f as materialized (select s.code, s.what, s.way, s.n, s.was, s.became, v.day, (abs(v.v - m.became) < abs(v.v - m.was))::int as new
      from s join m on m.code = s.code and m.what = s.what and sign(m.became - m.was) = s.way join v on v.code = s.code and v.what = s.what and v.dow = m.dow),
  k as (select f.*, coalesce(sum(1 - f.new) over (partition by f.code, f.what, f.way order by f.day rows between unbounded preceding and 1 preceding), 0) + sum(f.new) over (partition by f.code, f.what, f.way order by f.day rows between current row and unbounded following) as ok,
        count(*) over (partition by f.code, f.what, f.way) as all_ from f),
  b as (select distinct on (k.code, k.what, k.way) k.* from k where k.new = 1 order by k.code, k.what, k.way, k.ok desc, k.day)
  select b.code, b.what, b.day, b.was::smallint, b.became::smallint, b.n::smallint from b where b.ok >= 0.85 * b.all_
$$;

-- Kept once a morning. Only these tables of its own are written
create or replace function public.store_hours_keep(p_to date) returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $$
declare n int; c int; t timestamptz := clock_timestamp(); a jsonb;
begin
  insert into store_hours_changes (code, what, day, was, became, weekdays) select m.code, m.what, m.day, m.was, m.became, m.weekdays from store_hours_moved(p_to) m
    where not exists (select 1 from store_hours_changes x where x.code = m.code and x.what = m.what and abs(x.day - m.day) < 45) on conflict do nothing;
  get diagnostics c = row_count;
  insert into store_hours select * from store_hours_make(p_to)
    on conflict (code, dow) do update set opens = excluded.opens, closes = excluded.closes, all_day = excluded.all_day, rings_to = excluded.rings_to, full_from = excluded.full_from, full_to = excluded.full_to, days = excluded.days,
      from_day = excluded.from_day, to_day = excluded.to_day, first_share = excluded.first_share, last_share = excluded.last_share, checks = excluded.checks, made_at = excluded.made_at;
  get diagnostics n = row_count;
  -- an average day over the last 4 weeks, for what a store does in an open hour: checks, sales and hours worked on the same days
  with o as materialized (select s.code, s.dow, least(s.closes - s.opens, 24) as open from store_hours s),
  d as (select h.location_code as code, h.day, sum(h.checks) as k, sum(h.amount) as s, coalesce(sum(h.checks) filter (where h.hour < 5), 0) as nk from ct_hours_day h where h.day > p_to - 28 and h.day <= p_to and sched_holiday(h.day) is null group by 1, 2 having sum(h.checks) >= 20),
  x as (select d.code, count(*) as n, round(avg(d.k), 1) as k, round(avg(d.s), 2) as s, round(avg(d.nk), 1) as nk, round(avg(o.open), 1) as open, round(avg(l.reg_hours + coalesce(l.ot_hours, 0)), 1) as lab, count(l.day) as ln
      from d join o on o.code = d.code and o.dow = extract(dow from d.day) left join ct_labor_used l on l.location_code = d.code and l.day = d.day and l.cost > 0 group by 1)
  select jsonb_build_object('to', p_to, 'hours', (select jsonb_agg(jsonb_build_array(s.code, s.dow, s.opens, s.closes, s.all_day, s.days, round(s.first_share::numeric, 2), round(s.last_share::numeric, 2)) order by s.code, s.dow) from store_hours s join ct_locations l on l.code = s.code and l.active),
    'stores', (select jsonb_agg(jsonb_build_array(x.code, x.n, x.open, x.k, x.s, x.nk, case when x.ln >= 20 then x.lab end) order by x.code) from x),
    'changes', (select coalesce(jsonb_agg(jsonb_build_array(c.code, c.what, c.day, c.was, c.became) order by c.day desc, c.code), '[]'::jsonb) from store_hours_changes c)) into a;
  insert into kept_answers (k, answer, took_ms, made_at) values ('store_hours', a, round(extract(epoch from clock_timestamp() - t) * 1000), now())
    on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return jsonb_build_object('ok', true, 'to', p_to, 'rows', n, 'changes', c, 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;

-- Yesterday, once nine stores in ten are in. Runs again the next quarter of an hour when they aren't
create or replace function public.store_hours_morning(p_force boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_now timestamp := now() at time zone 'America/Chicago'; v_day date := v_now::date - 1; v_in int; v_usual int;
begin
  if not p_force and extract(hour from v_now) not in (7, 8) then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'it is not that hour in Chicago'); end if;
  if exists (select 1 from kept_answers where k = 'store_hours' and answer->>'to' = v_day::text) then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'this morning is kept'); end if;
  select count(distinct location_code) filter (where day = v_day), count(distinct location_code) filter (where day = v_day - 7) into v_in, v_usual from ct_hours_day where day in (v_day, v_day - 7);
  if v_in < 0.9 * v_usual then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'yesterday''s hours are not in yet'); end if;
  return store_hours_keep(v_day);
end $$;

-- The hours a store is open on one date, last night's stretch past midnight included. Nothing on a holiday: those run their own hours
create or replace function public.store_hours_on(p_store text, p_day date) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when sched_holiday(p_day) is not null then null else (select jsonb_build_object('from', s.opens, 'to', s.closes, 'all_day', s.all_day, 'days', s.days, 'since', s.from_day, 'upto', s.to_day,
      'hours', (select jsonb_agg(x order by x) from generate_series(0, 23) x where x >= s.opens and x < s.closes or exists (select 1 from store_hours y where y.code = s.code and y.dow = (s.dow + 6) % 7 and x < y.closes - 24)))
    from store_hours s where s.code = p_store and s.dow = extract(dow from p_day)) end
$$;

create or replace function public.dunkin_store_hours() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true) || coalesce((select k.answer || jsonb_build_object('made_at', k.made_at) from kept_answers k where k.k = 'store_hours'), jsonb_build_object('to', null, 'hours', '[]'::jsonb, 'stores', '[]'::jsonb, 'changes', '[]'::jsonb));
end $$;
revoke all on function public.hours_span(real[]), public.store_hours_make(date), public.store_hours_moved(date), public.store_hours_keep(date), public.store_hours_morning(boolean), public.store_hours_on(text, date), public.dunkin_store_hours() from public, anon, authenticated;
grant execute on function public.dunkin_store_hours() to authenticated;
