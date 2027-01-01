-- Adds only; deletes nothing. Oracle's Speed of Service answer doubles a few stores a day (net and checks both about twice the truth).
-- orc_store_day keeps Oracle's numbers as given; here the app's function marks such a store-day and shows it halved.
-- A store-day is taken as doubled when its Oracle net is between 1.9 and 2.1 times Crunchtime's net for the same store and day.

create or replace function public.orc_store_day_checked(p_from date, p_to date, p_code text default null)
returns table(location_code text, day date, net numeric, checks numeric, speed_hours numeric, prep_hours numeric, parked_cars numeric, mark text)
language sql stable security definer set search_path to 'public' as $$
  select s.location_code, s.day,
         case when d.dbl then round(s.net / 2, 2) else s.net end, case when d.dbl then round(s.checks / 2) else s.checks end,
         s.speed_hours, s.prep_hours, s.parked_cars,
         case when d.dbl then 'halved' when c.location_code is null then 'unchecked' end
  from orc_store_day s left join ct_sales_day c on c.location_code = s.location_code and c.day = s.day,
       lateral (select coalesce(c.net > 0 and s.net between 1.9 * c.net and 2.1 * c.net, false) as dbl) d
  where s.day between p_from and p_to and (p_code is null or s.location_code = p_code) $$;
revoke all on function public.orc_store_day_checked(date, date, text) from public, anon, authenticated;

-- What the app reads (signed-in members only). Sales and transactions by store and day from Oracle.
--   p_code null: every store for each day from p_from to p_to (at most 35 days). rows: [store, day, net, checks, net a year ago, checks a year ago, mark]
--   p_code given: that store from p_from to p_to (at most 800 days).         rows: [day, net, checks, net a year ago, checks a year ago, speed_hours, prep_hours, parked_cars, mark]
-- mark: 'halved' = Oracle gave this store and day doubled and it is shown halved; 'unchecked' = no Crunchtime net to compare with; null = checked.
-- "A year ago" is the same weekday 364 days earlier, where on file (halved the same way). speed_hours and prep_hours are the time an
-- order stays on the kitchen screen until cleared (expediter, prep), in hours; they are left out (null) before 2026.
create or replace function public.dunkin_orc_days(p_from date, p_to date default null, p_code text default null) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with lim as (select p_from f, least(coalesce(p_to, p_from), p_from + case when p_code is null then 34 else 799 end) t),
             s as (select x.* from lim, orc_store_day_checked(lim.f, lim.t, p_code) x),
             y as (select x.* from lim, orc_store_day_checked(lim.f - 364, lim.t - 364, p_code) x)
        select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Speed of Service report, one business day at a time',
          'from', (select f from lim), 'to', (select t from lim), 'code', p_code,
          'on_file', (select jsonb_build_object('first', min(day), 'last', max(day), 'days', count(distinct day), 'read_at', max(read_at)) from orc_store_day),
          'year_ago', 'the same weekday 364 days earlier, where on file',
          'marks', jsonb_build_object('halved', 'Oracle''s report gave this store and day at about twice Crunchtime''s net (it doubles a few stores a day); net and checks are shown halved', 'unchecked', 'no Crunchtime net for this store and day to compare with'),
          'counts', (select jsonb_build_object('rows', count(*), 'halved', count(*) filter (where mark = 'halved'), 'unchecked', count(*) filter (where mark = 'unchecked')) from s),
          'speed_note', 'speed_hours and prep_hours are the time an order stays on the kitchen screen until it is cleared (expediter screen, prep screen), in hours as Oracle gives them (x 3600 = seconds). They show when the crew clears the screen, not a timer at the window. Left out before 2026.',
          'columns', case when p_code is null then '["store","day","net","checks","net_year_ago","checks_year_ago","mark"]'::jsonb else '["day","net","checks","net_year_ago","checks_year_ago","speed_hours","prep_hours","parked_cars","mark"]'::jsonb end,
          'rows', case when p_code is null then
            (select coalesce(jsonb_agg(jsonb_build_array(s.location_code, s.day, round(s.net, 2), s.checks, round(y.net, 2), y.checks, s.mark) order by s.day, s.location_code), '[]')
             from s join ct_locations l on l.code = s.location_code left join y on y.location_code = s.location_code and y.day = s.day - 364
             where l.active and l.code <> '000000')
          else
            (select coalesce(jsonb_agg(jsonb_build_array(s.day, round(s.net, 2), s.checks, round(y.net, 2), y.checks,
                      case when s.day >= date '2026-01-01' then round(s.speed_hours, 5) end, case when s.day >= date '2026-01-01' then round(s.prep_hours, 5) end, s.parked_cars, s.mark) order by s.day), '[]')
             from s left join y on y.location_code = s.location_code and y.day = s.day - 364) end)) end $$;
revoke all on function public.dunkin_orc_days(date, date, text) from public, anon;
grant execute on function public.dunkin_orc_days(date, date, text) to authenticated;
