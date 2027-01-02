-- MORE FOR EVERY STORE (Jan 2, 2027). Additive: three functions and one timer. Nothing is deleted, and nothing is sent when this is applied.
--
-- 1. ct_history_plan_rest(first, last): the items of a run of days for the open stores WITHOUT a donut kitchen, where missing, newest day first.
--    Add-on totals and donut lines by hour come with them, from the same answers.
-- 2. ct_history_plan_week(monday): sales by hour for seven days at every open store, where missing. The same requests as items, about 5 a store a day,
--    but the item lines are not kept (they would be 50 KB a store-day). The add-on and donut totals are, because asking again would cost it all once more.
--    Both only make a load, in the state "ready". ct_history_go starts it, with every rule of the long loads.
-- 3. ct_monday_stock(): every Monday, once both morning passes are over and neither was stopped, last Saturday's book stock at every open store
--    (crunchtime-more, "counts"). It goes through ct_load and so through the morning's own queue and stop rules, and a long load waits for it.
--    It looks at 7:50, 8:05 and 8:25 AM Central, and does nothing when that Saturday has been asked already. About 4 requests a store, 8 minutes,
--    2 to 3 MB a week. These are Crunchtime's book quantities, not shelf counts.
--    Off again: select cron.alter_job((select jobid from cron.job where jobname = 'ct-monday-stock'), active := false);
create or replace function public.ct_history_plan_rest(p_first date, p_last date)
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  with s as (select l.code as c from public.ct_locations l where l.active and l.code <> '000000' and not exists (select 1 from public.donut_register_days d where d.location_code = l.code)),
  m as (select x.d::date as d, jsonb_agg(s.c order by s.c) as stores from generate_series(p_first, p_last, interval '1 day') x(d) cross join s
        where not exists (select 1 from public.ct_items_day i where i.location_code = s.c and i.day = x.d::date)
          and not exists (select 1 from public.ct_history_log l where l.what in ('items', 'hours') and l.day = x.d::date and l.location_code = s.c and l.status = 404)
        group by 1)
  select public.ct_history_add('items other stores ' || p_first || ' to ' || p_last,
    (select jsonb_agg(jsonb_build_object('what', 'items', 'day', m.d, 'stores', m.stores, 'seconds', 45, 'addons', true, 'again', true) order by m.d desc) from m))
$function$;
revoke all on function public.ct_history_plan_rest(date, date) from public, anon, authenticated;

create or replace function public.ct_history_plan_week(p_monday date)
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  with s as (select l.code as c from public.ct_locations l where l.active and l.code <> '000000'),
  m as (select x.d::date as d, jsonb_agg(s.c order by s.c) as stores from generate_series(p_monday, p_monday + 6, interval '1 day') x(d) cross join s
        where not exists (select 1 from public.ct_history_log l where l.what in ('items', 'hours') and l.day = x.d::date and l.location_code = s.c and l.status in (200, 404))
          and not exists (select 1 from public.ct_hours_day h where h.location_code = s.c and h.day = x.d::date)
        group by 1)
  select public.ct_history_add('hours week of ' || p_monday,
    (select jsonb_agg(jsonb_build_object('what', 'items', 'only', 'hours', 'day', m.d, 'stores', m.stores, 'seconds', 45, 'addons', true) order by m.d desc) from m))
$function$;
revoke all on function public.ct_history_plan_week(date) from public, anon, authenticated;

create or replace function public.ct_monday_stock(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v timestamp := p_now at time zone 'America/Chicago'; v_sat date := (p_now at time zone 'America/Chicago')::date - 2; v_wait text;
begin
  if extract(isodow from v) <> 1 or v::time < time '07:45' or v::time >= time '09:00' then return jsonb_build_object('did', 'nothing', 'why', 'not Monday after the morning read'); end if;
  if exists (select 1 from public.ct_night_queue q where q.body->>'what' = 'counts' and q.body->>'day' = v_sat::text) then return jsonb_build_object('did', 'nothing', 'why', 'that Saturday has been asked already'); end if;
  v_wait := public.ct_history_wait(p_now);   -- both passes over and not stopped, the queue empty, no refusal in the last hour
  if v_wait is not null then return jsonb_build_object('did', 'nothing', 'why', v_wait); end if;
  return jsonb_build_object('did', 'queued', 'saturday', v_sat, 'load', public.ct_load('counts', v_sat));
end
$function$;
revoke all on function public.ct_monday_stock(timestamptz) from public, anon, authenticated;

-- 12:xx and 13:xx UTC are 7 AM in Chicago in summer and in winter; 13:xx and 14:xx are 8 AM. The function looks at the clock itself.
select cron.schedule('ct-monday-stock', '5,25,50 12-14 * * 1', 'select public.ct_monday_stock()') where not exists (select 1 from cron.job where jobname = 'ct-monday-stock');
