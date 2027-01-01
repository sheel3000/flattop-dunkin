-- What the app may show about the morning read of Crunchtime (Jan 1, 2027). Members only; reads only; no gate word, no store names.
-- The Data page had only "pulled" (the latest line in ct_pulls), which does not say whether a read went wrong.
--   allowed      false for anyone who is not a member (then nothing else)
--   switched_on  both timers exist and are active
--   late         switched on, past 6:30 AM Central, and this morning's first read has not even started
--   last         the newest pass of the morning read (null before the first one)
--   passes       the newest 14 passes, newest first, each like "last":
--                  pass 'six' | 'seven', day (the finished day it is about), started_at, finished_at, minutes,
--                  state 'running' | 'good' | 'partly' (something is missing) | 'stopped' (a stop rule), why (only when stopped),
--                  asked, got, nothing_there, tables_ok (false: food and price answers were not worked out again; null: nothing to do),
--                  missing [{what 'sales'|'labor'|'hours'|'bills', for (day or month), stores}]: what this pass could not get
--   yesterday    the last finished day as it stands now, whoever loaded it: day, stores (open stores), and for sales, labor and hours
--                  loaded, nothing_there, missing (no answer yet)
create or replace function public.dunkin_ct_status()
returns jsonb
language sql
stable security definer
set search_path to ''
as $function$
  select case when auth.uid() is null or not exists (select 1 from public.members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (
    with sw as (select count(*) = 2 as on_now from cron.job j where j.jobname in ('ct-night-six', 'ct-night-seven') and j.active),
    t as (select now() at time zone 'America/Chicago' as c),
    p as (
      select r.started_at, jsonb_build_object('pass', r.pass, 'day', r.day, 'started_at', r.started_at, 'finished_at', r.finished_at, 'minutes', r.summary->'minutes',
          'state', case when r.stopped is not null then 'stopped' when r.finished_at is null then 'running'
                        when (r.summary->>'left')::integer > 0 or (r.summary->>'calls_failed')::integer > 0 or r.summary->>'refreshed' = 'false' then 'partly' else 'good' end,
          'why', r.stopped, 'asked', r.summary->'asked', 'got', r.summary->'got', 'nothing_there', r.summary->'empty', 'tables_ok', r.summary->'refreshed',
          'missing', (select coalesce(jsonb_agg(jsonb_build_object('what', z.what, 'for', z.d, 'stores', z.n) order by z.d desc, z.what), '[]'::jsonb) from (
              select case q.body->>'what' when 'items' then 'hours' when 'orders' then 'bills' else q.body->>'what' end as what, coalesce(q.body->>'day', q.body->>'month') as d,
                     sum(coalesce(q.left_open, jsonb_array_length(q.body->'stores'))) as n
              from public.ct_night_queue q where q.run = r.run and q.status in ('failed', 'stopped') group by 1, 2) z where z.n > 0)) as j
      from public.ct_night_runs r where r.pass in ('six', 'seven') order by r.started_at desc limit 14),
    st as (select l.code from public.ct_locations l where l.active and l.code <> '000000')
    select jsonb_build_object('allowed', true, 'switched_on', (select on_now from sw),
      'late', (select on_now from sw) and (select c::time >= time '06:30' from t)
              and not exists (select 1 from public.ct_night_runs r, t where r.pass = 'six' and r.day = t.c::date - 1),
      'last', (select j from p order by started_at desc limit 1),
      'passes', (select coalesce(jsonb_agg(j order by started_at desc), '[]'::jsonb) from p),
      'yesterday', jsonb_build_object('day', (select c::date - 1 from t), 'stores', (select count(*) from st),
        'feeds', (select jsonb_agg(jsonb_build_object('what', f.what, 'loaded', f.ok, 'nothing_there', f.none, 'missing', f.n - f.ok - f.none) order by f.o) from (
            select w.what, w.o, count(*) as n, count(*) filter (where a.s = 200) as ok, count(*) filter (where a.s = 404) as none
            from (values ('sales', array['sales'], 1), ('labor', array['labor'], 2), ('hours', array['hours', 'items'], 3)) w(what, feeds, o) cross join st
            left join lateral (select min(l.status) as s from public.ct_history_log l, t where l.day = t.c::date - 1 and l.location_code = st.code and l.what = any (w.feeds) and l.status in (200, 404)) a on true
            group by w.what, w.o) f))))
  end
$function$;
revoke all on function public.dunkin_ct_status() from public, anon;
grant execute on function public.dunkin_ct_status() to authenticated;
comment on function public.dunkin_ct_status() is 'Members only: how the morning read of Crunchtime went (last passes, what is missing, whether it is on) and how yesterday stands by feed.';
