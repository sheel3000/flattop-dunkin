-- THE HISTORY LOAD MAY GO ON THE SAME DAY (Jan 1, 2027, asked for by the owner: "pull it all today"). Additive: nothing is deleted or dropped.
--
-- 1. ct_history_go counts refusals the way the load itself does: it says no after the third "Not accepting requests" of a day (Chicago), or after one
--    429 or any other error that day. Until now it said no after the first. A refusal from before the count began is written into the count.
--    The full hour after a refusal, the pace, and the pause from 3:55 to 7:45 AM Central stay as they are.
-- 2. The load ends by itself when the database reaches 1,450 MB, and at the first add-on or donut-hour write that fails.
-- 3. ct_history_plan_hours(first, last) makes a list for days whose items are on file without donut hours: the same checks asked once more, only for
--    those stores. A call that runs out of time goes on with the stores it has not settled yet (the tick takes the settled ones off).
insert into public.ct_history_refusals (at, load, said)
select l.refused_at, l.load, left(l.why, 240) from public.ct_history_loads l
where l.refused_at is not null and l.why ilike 'Crunchtime refused%' and not exists (select 1 from public.ct_history_refusals r where r.load = l.load and r.at = l.refused_at);

create or replace function public.ct_history_go(p_load text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_state text; n integer; n_other integer;
begin
  perform pg_advisory_xact_lock(74260111);   -- a tick that is just ending could otherwise take the timer away
  select l.state into v_state from public.ct_history_loads l where l.load = p_load;
  if v_state is null then return jsonb_build_object('ok', false, 'why', 'no load with that name'); end if;
  if v_state in ('on', 'done') then return jsonb_build_object('ok', true, 'did', 'nothing', 'state', v_state); end if;
  select count(*), count(*) filter (where r.said not ilike '%not accepting%' or r.said like '%"429"%') into n, n_other
  from public.ct_history_refusals r where (r.at at time zone 'America/Chicago')::date = (now() at time zone 'America/Chicago')::date;
  if n_other > 0 then return jsonb_build_object('ok', false, 'why', 'Crunchtime answered with an error today that ends it: no second try before tomorrow'); end if;
  if n >= 3 then return jsonb_build_object('ok', false, 'why', 'Crunchtime refused three times today: no more before tomorrow'); end if;
  update public.ct_history_loads set state = 'on', why = null, silent = 0, dead = 0, started_at = coalesce(started_at, now()), ended_at = null where load = p_load;
  if not exists (select 1 from cron.job j where j.jobname = 'ct-history-tick') then perform cron.schedule('ct-history-tick', '10 seconds', 'select public.ct_history_tick()'); end if;
  return jsonb_build_object('ok', true, 'load', p_load, 'state', 'on', 'refusals_today', n, 'waits', public.ct_history_wait());
end
$function$;
revoke all on function public.ct_history_go(text) from public, anon, authenticated;

create or replace function public.ct_history_wait(p_now timestamptz default now())
returns text
language sql
stable security definer
set search_path to ''
as $function$
  with t as (select (p_now at time zone 'America/Chicago')::time as c, (p_now at time zone 'America/Chicago')::date - 1 as y),
  f as (select max(r.at) as at from public.ct_history_refusals r where r.at <= p_now)
  select case
    when t.c >= time '03:55' and t.c < time '07:45' then 'the morning read has the road until 7:45 AM Central'
    when pg_database_size(current_database()) >= 1450::bigint * 1024 * 1024 then 'stop: the database has reached 1,450 MB'
    when f.at > p_now - interval '1 hour' then 'Crunchtime refused at ' || to_char(f.at at time zone 'America/Chicago', 'FMHH12:MI AM') || ': waits a full hour'
    when exists (select 1 from public.ct_night_queue q where q.status in ('waiting', 'sent')) then 'the morning queue has work'
    when t.c >= time '07:45' and exists (select 1 from public.ct_night_runs r where r.pass in ('six', 'seven') and r.day = t.y and r.stopped is not null) then 'stop: this morning''s read was stopped'
    when t.c >= time '07:45' and (select count(*) from public.ct_night_runs r where r.pass in ('six', 'seven') and r.day = t.y and r.finished_at is not null) < 2 then 'this morning''s read is not over'
  end from t, f
$function$;
revoke all on function public.ct_history_wait(timestamptz) from public, anon, authenticated;

-- ct_history_tick: changed in place, only where the text is exactly the one expected
do $do$
declare d text := pg_get_functiondef('public.ct_history_tick()'::regprocedure);
  was1 text := $$or v_failed > 0 then v_stop := 'a call settled nothing'; end if;$$;
  becomes1 text := $$or v_failed > 0 then v_stop := 'a call settled nothing'; end if;
        if coalesce(a->'addons'->>'fault', a->'donuts'->>'fault') is not null then v_stop := 'a write failed: ' || left(coalesce(a->'addons'->>'fault', a->'donuts'->>'fault'), 120); end if;$$;
  was2 text := $$      -- a call is done when nothing is left of it$$;
  becomes2 text := $$      if (q.body->>'again') = 'true' and jsonb_typeof(q.body->'stores') = 'array' then   -- a call that asks again: the stores it has settled are taken off, or it would start over every time
        select coalesce(jsonb_agg(s.code order by s.code), '[]'::jsonb) into v_body from jsonb_array_elements_text(q.body->'stores') s(code)
        where not exists (select 1 from public.ct_history_log l where l.what = 'items' and l.day = (q.body->>'day')::date and l.location_code = s.code and l.status in (200, 404) and l.asked_at >= q.sent_at - interval '1 minute');
        v_left := jsonb_array_length(v_body);
        if v_left > 0 then update public.ct_history_calls set body = jsonb_set(body, '{stores}', v_body) where id = q.id; end if;
      end if;
      -- a call is done when nothing is left of it$$;
begin
  if position('a write failed' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, was1, ''))) <> length(was1) or (length(d) - length(replace(d, was2, ''))) <> length(was2) then raise exception 'ct_history_tick is not the version expected'; end if;
  execute replace(replace(d, was1, becomes1), was2, becomes2);
end $do$;

-- Days whose checks were read before donut hours were kept, or not read at all: the donut-kitchen stores that lack them, newest day first
create or replace function public.ct_history_plan_hours(p_first date, p_last date)
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  with s as (select distinct d.location_code as c from public.donut_register_days d join public.ct_locations l on l.code = d.location_code and l.active),
  m as (select x.d::date as d, jsonb_agg(s.c order by s.c) as stores from generate_series(p_first, p_last, interval '1 day') x(d) cross join s
        where not exists (select 1 from public.ct_donut_hours h where h.day = x.d::date and h.location_code = s.c)
          and not exists (select 1 from public.ct_history_log l where l.what in ('items', 'hours') and l.day = x.d::date and l.location_code = s.c and l.status = 404)
        group by 1)
  select public.ct_history_add('donut hours ' || p_first || ' to ' || p_last, (select jsonb_agg(jsonb_build_object('what', 'items', 'day', m.d, 'stores', m.stores, 'seconds', 45, 'addons', true, 'again', true) order by m.d desc) from m))
$function$;
revoke all on function public.ct_history_plan_hours(date, date) from public, anon, authenticated;
