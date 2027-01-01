-- Adds only; deletes nothing.
-- A third mark for a store-day: 'differs' = Crunchtime has it and Oracle is more than 2% away, and it is not the clean doubling of the
-- slow report. Found on Sep 1 to 3, 2025, which Oracle holds more than twice at every store. A year-ago figure that differs is left
-- empty in dunkin_orc_days, and the row says why (mark_year_ago). Halving now applies only to net that came from the slow report.

create or replace function public.orc_store_day_checked(p_from date, p_to date, p_code text default null)
returns table(location_code text, day date, net numeric, checks numeric, speed_hours numeric, prep_hours numeric, parked_cars numeric, mark text)
language sql stable security definer set search_path to 'public' as $$
  select s.location_code, s.day,
         case when d.dbl then round(s.net / 2, 2) else s.net end, case when d.dbl then round(s.checks / 2) else s.checks end,
         s.speed_hours, s.prep_hours, s.parked_cars,
         case when d.dbl then 'halved' when c.location_code is null then 'unchecked' when c.net is not null and abs(s.net - c.net) > greatest(5, 0.02 * abs(c.net)) then 'differs' end
  from orc_store_day s left join ct_sales_day c on c.location_code = s.location_code and c.day = s.day,
       lateral (select coalesce(s.net16_at is null and c.net > 0 and s.net between 1.9 * c.net and 2.1 * c.net, false) as dbl) d
  where s.day between p_from and p_to and (p_code is null or s.location_code = p_code) $$;
revoke all on function public.orc_store_day_checked(date, date, text) from public, anon, authenticated;

-- What the app reads (signed-in members only). Sales and transactions by store and day from Oracle.
--   p_code null: every store for each day from p_from to p_to (at most 35 days). rows: [store, day, net, checks, net a year ago, checks a year ago, mark, mark_year_ago]
--   p_code given: that store from p_from to p_to (at most 800 days).         rows: [day, net, checks, net a year ago, checks a year ago, speed_hours, prep_hours, parked_cars, mark, mark_year_ago]
-- mark: 'halved' = the slow report gave this store and day doubled and it is shown halved; 'unchecked' = no Crunchtime net to compare with;
--       'differs' = Crunchtime has this store and day and Oracle is more than 2% away from it (not a clean doubling): do not draw it as fact; null = checked.
-- A year-ago figure whose own store-day 'differs' is left EMPTY, and mark_year_ago says so (Sep 1 to 3, 2025 are held more than twice in Oracle).
-- "A year ago" is the same weekday 364 days earlier, where on file (halved the same way). speed_hours and prep_hours are the time an
-- order stays on the kitchen screen until cleared (expediter, prep), in hours; they are left out (null) before 2026.
create or replace function public.dunkin_orc_days(p_from date, p_to date default null, p_code text default null) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with lim as (select p_from f, least(coalesce(p_to, p_from), p_from + case when p_code is null then 34 else 799 end) t),
             s as (select x.* from lim, orc_store_day_checked(lim.f, lim.t, p_code) x),
             y as (select x.* from lim, orc_store_day_checked(lim.f - 364, lim.t - 364, p_code) x)
        select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, one business day at a time: net and checks from the Order Channel report, kitchen-screen times from the Speed of Service report',
          'from', (select f from lim), 'to', (select t from lim), 'code', p_code,
          'on_file', (select jsonb_build_object('first', min(day), 'last', max(day), 'days', count(distinct day), 'read_at', max(read_at)) from orc_store_day),
          'year_ago', 'the same weekday 364 days earlier, where on file',
          'marks', jsonb_build_object('halved', 'Oracle''s report gave this store and day at about twice Crunchtime''s net (it doubles a few stores a day); net and checks are shown halved', 'unchecked', 'no Crunchtime net for this store and day to compare with', 'differs', 'Crunchtime has this store and day and Oracle is more than 2% away from it, and it is not a clean doubling: not to be drawn as fact. A year-ago figure that differs is left empty.'),
          'counts', (select jsonb_build_object('rows', count(*), 'halved', count(*) filter (where mark = 'halved'), 'unchecked', count(*) filter (where mark = 'unchecked'), 'differs', count(*) filter (where mark = 'differs')) from s),
          'speed_note', 'speed_hours and prep_hours are the time an order stays on the kitchen screen until it is cleared (expediter screen, prep screen), in hours as Oracle gives them (x 3600 = seconds). They show when the crew clears the screen, not a timer at the window. Left out before 2026.',
          'columns', case when p_code is null then '["store","day","net","checks","net_year_ago","checks_year_ago","mark","mark_year_ago"]'::jsonb else '["day","net","checks","net_year_ago","checks_year_ago","speed_hours","prep_hours","parked_cars","mark","mark_year_ago"]'::jsonb end,
          'rows', case when p_code is null then
            (select coalesce(jsonb_agg(jsonb_build_array(s.location_code, s.day, round(s.net, 2), s.checks, case when y.mark is distinct from 'differs' then round(y.net, 2) end, case when y.mark is distinct from 'differs' then y.checks end, s.mark, y.mark) order by s.day, s.location_code), '[]')
             from s join ct_locations l on l.code = s.location_code left join y on y.location_code = s.location_code and y.day = s.day - 364
             where l.active and l.code <> '000000')
          else
            (select coalesce(jsonb_agg(jsonb_build_array(s.day, round(s.net, 2), s.checks, case when y.mark is distinct from 'differs' then round(y.net, 2) end, case when y.mark is distinct from 'differs' then y.checks end,
                      case when s.day >= date '2026-01-01' then round(s.speed_hours, 5) end, case when s.day >= date '2026-01-01' then round(s.prep_hours, 5) end, s.parked_cars, s.mark, y.mark) order by s.day), '[]')
             from s left join y on y.location_code = s.location_code and y.day = s.day - 364) end)) end $$;
revoke all on function public.dunkin_orc_days(date, date, text) from public, anon;
grant execute on function public.dunkin_orc_days(date, date, text) to authenticated;
