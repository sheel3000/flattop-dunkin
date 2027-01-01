-- APPLIED Dec 31, 2026 (about 10:50 PM Central) through the owner's approval card. Two functions, no tables, no data touched.
--
-- Why: the app reads dunkin_history() once a visit and adds things up in the browser. As past days load it carries more
-- every hour: on Dec 31 at 10:30 PM it was about 508 KB (sales 14 days, labor 58 days, checks 25 days of store rows) and
-- took about 235 ms on the database. With its 60-day window full it is about 950 KB (about 6,000 store rows in each of the
-- three lists: 62, 53 and 40 bytes a row). It stops there, because the window stops at 60 days. But the same window is why a
-- day further back can't be picked at all: the page never hears that the day exists.
--
-- What changes:
--   1. dunkin_history(): every field it had, under the same name and in the same shape. Two differences:
--        - the store rows (sales, labor, checks) cover the latest 35 days ON FILE, counted back from the latest day with
--          sales, instead of the last 60 days on the calendar (about 565 KB with the window full);
--        - new field "days": every day with sales or labor on file and how many stores have each, as
--          [day, stores with sales, stores with labor]. About 28 bytes a day: 15 KB at 18 months. This is what lets the day
--          picker offer a day far back and say where the gaps are. New field "from": the first day of the store rows.
--   2. dunkin_history_days(p_from, p_to): the same three lists, same shape, for any stretch of up to 62 days. The page
--      asks for it only when a day outside the first window is picked.
--
-- The page that is live today keeps working on the new dunkin_history() as it is (it reads the same fields and ignores
-- the new ones; its day picker reaches back 35 days instead of 60). The next build of the page works on the old function
-- too. So this can be applied before or after the next deploy.
--
-- Checked without applying: both query bodies were run as plain reads and compared with what dunkin_history() returns
-- today for the days they share (same rows, same numbers). See the README note for this file.

create or replace function public.dunkin_history() returns jsonb language sql stable security definer set search_path = public as $function$
  with w as (select coalesce((select max(s.day) from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000'), current_date) - 34 as d0)
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else jsonb_build_object('allowed', true,
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'city', city, 'state', state) order by name), '[]') from ct_locations where active and code <> '000000'),
    'in_crunchtime', (select jsonb_build_object('all', count(*) filter (where code <> '000000'), 'active', count(*) filter (where active and code <> '000000')) from ct_locations),
    'from', (select d0 from w),
    'sales', (select coalesce(jsonb_agg(jsonb_build_array(s.location_code, s.day, round(s.net, 2), round(s.gross, 2), round(s.voids, 2), s.void_count, round(s.comps, 2)) order by s.day, s.location_code), '[]') from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.day >= (select d0 from w)),
    'labor', (select coalesce(jsonb_agg(jsonb_build_array(b.location_code, b.day, round(b.reg_hours + b.ot_hours, 2), round(b.ot_hours, 2), round(b.cost, 2), b.people, b.open_punches) order by b.day, b.location_code), '[]') from ct_labor_day b join ct_locations l on l.code = b.location_code where l.active and l.code <> '000000' and b.day >= (select d0 from w)),
    'checks', (select coalesce(jsonb_agg(jsonb_build_array(location_code, day, c, a) order by day, location_code), '[]') from (select h.location_code, h.day, sum(h.checks) c, round(sum(h.amount), 2) a from ct_hours_day h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day >= (select d0 from w) group by 1, 2) q),
    'days', (select coalesce(jsonb_agg(jsonb_build_array(day, s, b) order by day), '[]') from (
        select day, sum(s)::int s, sum(b)::int b from (
          select s.day, count(*) s, 0 b from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' group by 1
          union all
          select b.day, 0, count(*) from ct_labor_day b join ct_locations l on l.code = b.location_code where l.active and l.code <> '000000' group by 1) u group by 1) q),
    'item_days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'stores', n) order by day), '[]') from (select i.day, count(distinct i.location_code) n from ct_items_day i join ct_locations l on l.code = i.location_code where l.active and l.code <> '000000' group by 1) q),
    'feeds', (select coalesce(jsonb_agg(jsonb_build_object('feed', feed, 'works', works, 'note', note, 'fields', fields) order by works desc, feed), '[]') from ct_feeds),
    'pulled', (select max(ran_at) from ct_pulls)) end $function$;

-- The same store rows for a stretch of days further back. At most 62 days an ask: a longer stretch is cut at 62.
create or replace function public.dunkin_history_days(p_from date, p_to date default null) returns jsonb language sql stable security definer set search_path = public as $function$
  with w as (select p_from as d1, least(coalesce(p_to, p_from), p_from + 61) as d2)
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  when p_from is null then jsonb_build_object('allowed', true, 'error', 'from is needed')
  else jsonb_build_object('allowed', true, 'from', (select d1 from w), 'to', (select d2 from w),
    'sales', (select coalesce(jsonb_agg(jsonb_build_array(s.location_code, s.day, round(s.net, 2), round(s.gross, 2), round(s.voids, 2), s.void_count, round(s.comps, 2)) order by s.day, s.location_code), '[]') from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.day >= (select d1 from w) and s.day <= (select d2 from w)),
    'labor', (select coalesce(jsonb_agg(jsonb_build_array(b.location_code, b.day, round(b.reg_hours + b.ot_hours, 2), round(b.ot_hours, 2), round(b.cost, 2), b.people, b.open_punches) order by b.day, b.location_code), '[]') from ct_labor_day b join ct_locations l on l.code = b.location_code where l.active and l.code <> '000000' and b.day >= (select d1 from w) and b.day <= (select d2 from w)),
    'checks', (select coalesce(jsonb_agg(jsonb_build_array(location_code, day, c, a) order by day, location_code), '[]') from (select h.location_code, h.day, sum(h.checks) c, round(sum(h.amount), 2) a from ct_hours_day h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day >= (select d1 from w) and h.day <= (select d2 from w) group by 1, 2) q)) end $function$;

revoke execute on function public.dunkin_history() from public, anon;
revoke execute on function public.dunkin_history_days(date, date) from public, anon;
grant execute on function public.dunkin_history() to authenticated;
grant execute on function public.dunkin_history_days(date, date) to authenticated;
