-- SLOW HISTORY LOADS from Crunchtime, apart from the morning read (Jan 1, 2027). Additive: nothing is deleted or dropped.
--
-- Why not ct_load: that one shares the morning's queue and goes on after one or two "Not accepting requests". This one is for long loads:
--   * its own tables, its own timer (ct-history-tick). A fault here cannot touch ct_night_queue, ct_nightly or ct_night_tick;
--   * ONE call at a time, one request at a time inside it, a second between requests;
--   * the FIRST refusal (429, "Not accepting requests", any other answer that is not 200 or 404) ends the load, and no load starts again that
--     day in Chicago. Two calls in a row without an answer from Crunchtime, or three that died, end it too;
--   * it sends nothing between 3:55 and 7:45 AM Central, nothing while the morning's queue has work, and after 7:45 only once both passes of the
--     day are over and neither was stopped. It goes on by itself after that;
--   * what was read is noted in ct_history_log as it goes, so nothing is asked twice.
-- Needs crunchtime-pull version 10 ("strict"). A load is made ("ready") and then started:
--   select public.ct_history_go('items 2026-10-25 to 2026-12-23');
--   select public.ct_history_status();                 -- where it stands
--   select public.ct_history_hold('items 2026-10-25 to 2026-12-23');   -- stop by hand; ct_history_go starts it again where it was

create table if not exists public.ct_history_loads (
  load text primary key,
  state text not null default 'ready' check (state in ('ready', 'on', 'held', 'stopped', 'done')),
  why text,
  silent integer not null default 0,   -- calls in a row in which Crunchtime gave no answer
  dead integer not null default 0,     -- calls in a row that died on our side
  made_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  refused_at timestamptz
);
create table if not exists public.ct_history_calls (
  id bigint generated always as identity primary key,
  load text not null references public.ct_history_loads (load),
  body jsonb not null,
  status text not null default 'waiting' check (status in ('waiting', 'sent', 'done', 'failed')),
  sends integer not null default 0,
  request_id bigint,
  sent_at timestamptz,
  done_at timestamptz,
  requests integer not null default 0,
  got integer not null default 0,
  empty integer not null default 0,
  left_open integer,
  last_answer jsonb,
  note text
);
create index if not exists ct_history_calls_open on public.ct_history_calls (load, id) where status in ('waiting', 'sent');
alter table public.ct_history_loads enable row level security;
alter table public.ct_history_calls enable row level security;
revoke all on table public.ct_history_loads, public.ct_history_calls from public, anon, authenticated;
comment on table public.ct_history_loads is 'Long loads from Crunchtime, apart from the morning read: one row a load. Service only.';
comment on table public.ct_history_calls is 'The calls of a long load, sent one at a time by ct_history_tick. Service only.';

-- May a call be sent now? null = yes, otherwise the reason to wait. A reason that starts with "stop: " ends the load.
create or replace function public.ct_history_wait(p_now timestamptz default now())
returns text
language sql
stable security definer
set search_path to ''
as $function$
  with t as (select (p_now at time zone 'America/Chicago')::time as c, (p_now at time zone 'America/Chicago')::date - 1 as y)
  select case
    when t.c >= time '03:55' and t.c < time '07:45' then 'the morning read has the road until 7:45 AM Central'
    when exists (select 1 from public.ct_night_queue q where q.status in ('waiting', 'sent')) then 'the morning queue has work'
    when t.c >= time '07:45' and exists (select 1 from public.ct_night_runs r where r.pass in ('six', 'seven') and r.day = t.y and r.stopped is not null) then 'stop: this morning''s read was stopped'
    when t.c >= time '07:45' and (select count(*) from public.ct_night_runs r where r.pass in ('six', 'seven') and r.day = t.y and r.finished_at is not null) < 2 then 'this morning''s read is not over'
  end from t
$function$;
revoke all on function public.ct_history_wait(timestamptz) from public, anon, authenticated;

create or replace function public.ct_history_tick()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  q record; a jsonb; v_wait text; v_stop text; v_refused boolean := false; v_left integer; v_failed integer; v_load text; v_silent integer; v_dead integer; v_id bigint; v_body jsonb;
begin
  if not pg_try_advisory_xact_lock(74260111) then return jsonb_build_object('did', 'nothing', 'why', 'another tick is at work'); end if;

  -- 1. the answer that has come back (there is never more than one call out)
  for q in select c.id, c.load, c.body, c.sends, c.sent_at, h.id as hid, h.status_code, h.content, h.timed_out, h.error_msg
           from public.ct_history_calls c left join net._http_response h on h.id = c.request_id where c.status = 'sent' order by c.id loop
    if q.hid is null and q.sent_at > now() - interval '6 minutes' then return jsonb_build_object('did', 'waits', 'why', 'a call is out'); end if;
    a := null;
    if q.status_code = 200 then begin a := q.content::jsonb; exception when others then a := null; end; end if;
    if q.status_code = 401 then
      v_stop := 'the function refused the gate'; update public.ct_history_calls set status = 'waiting', note = v_stop where id = q.id;
    elsif a is null or jsonb_typeof(a) <> 'object' then   -- it died or timed out on our side; one that timed out may still be at work, so its place stays taken for four minutes
      if q.hid is not null and (coalesce(q.timed_out, false) or q.status_code is null) and q.sent_at > now() - interval '4 minutes' then return jsonb_build_object('did', 'waits', 'why', 'a call timed out and may still be at work'); end if;
      update public.ct_history_calls set status = 'waiting', note = left(coalesce(q.error_msg, 'answered ' || coalesce(q.status_code::text, 'nothing')), 200) where id = q.id;
      update public.ct_history_loads set dead = dead + 1 where load = q.load returning dead into v_dead;
      if v_dead >= 3 then v_stop := 'three calls in a row died'; end if;
    elsif (a->>'ok') is distinct from 'true' then
      update public.ct_history_calls set status = 'failed', last_answer = a, note = left(coalesce(a->>'why', 'the function said no'), 200), done_at = now() where id = q.id;
      v_stop := 'the function said no: ' || left(coalesce(a->>'why', ''), 120);
    else
      v_left := coalesce((a->>'left')::integer, 0); v_failed := coalesce((a->>'failed')::integer, 0);
      if coalesce((a->>'limited')::integer, 0) > 0 or coalesce(a->>'said', '') ilike '%not accepting%'
         or exists (select 1 from jsonb_object_keys(coalesce(a->'statuses', '{}'::jsonb)) s(k) where s.k not in ('200', '404', '0')) then
        v_refused := true; v_stop := 'Crunchtime refused: ' || (coalesce(a->'statuses', '{}'::jsonb))::text || ' ' || left(coalesce(a->>'said', ''), 160);
      elsif coalesce(a->'statuses', '{}'::jsonb) ? '0' then
        update public.ct_history_loads set silent = silent + 1, dead = 0 where load = q.load returning silent into v_silent;
        if v_silent >= 2 then v_stop := 'no answer from Crunchtime, twice'; end if;
      else
        update public.ct_history_loads set silent = 0, dead = 0 where load = q.load;
        if (v_left > 0 and coalesce((a->>'got')::integer, 0) + coalesce((a->>'empty')::integer, 0) = 0) or v_failed > 0 then v_stop := 'a call settled nothing'; end if;
      end if;
      -- a call is done when nothing is left of it and nothing in it failed. A list of pages that broke off goes on from its next page
      update public.ct_history_calls set requests = requests + coalesce((a->>'calls')::integer, 0), got = got + coalesce((a->>'got')::integer, 0), empty = empty + coalesce((a->>'empty')::integer, 0), left_open = v_left,
             status = case when v_left = 0 and v_failed = 0 then 'done' else 'waiting' end, done_at = case when v_left = 0 and v_failed = 0 then now() end,
             body = case when body->>'what' = 'recipes' and v_failed > 0 and (a->>'last_page')::integer >= (a->>'first_page')::integer then jsonb_set(body, '{page}', to_jsonb((a->>'last_page')::integer + 1)) else body end,
             last_answer = a where id = q.id;
      if q.body->>'what' = 'recipes' and v_failed = 0 and (a->>'more') = 'true' and v_stop is null then   -- it ran out of its seconds with pages to come
        insert into public.ct_history_calls (load, body) values (q.load, jsonb_set(q.body, '{page}', to_jsonb((a->>'last_page')::integer + 1)));
      end if;
    end if;
    if v_stop is not null then
      update public.ct_history_loads set state = 'stopped', why = v_stop, ended_at = now(), refused_at = case when v_refused then now() else refused_at end where load = q.load;
      if v_refused then update public.ct_history_loads set state = 'stopped', why = 'another load was refused', ended_at = now() where state = 'on'; end if;
    end if;
  end loop;

  -- 2. loads with nothing left are done
  update public.ct_history_loads l set state = 'done', why = null, ended_at = now() where l.state = 'on' and not exists (select 1 from public.ct_history_calls c where c.load = l.load and c.status in ('waiting', 'sent'));
  select l.load into v_load from public.ct_history_loads l where l.state = 'on' order by l.started_at, l.load limit 1;
  if v_load is null then   -- nothing to do: the timer goes away until the next start
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'ct-history-tick';
    return jsonb_build_object('did', 'ended', 'stopped', v_stop);
  end if;

  -- 3. send the next one, if the road is free
  v_wait := public.ct_history_wait();
  if v_wait like 'stop: %' then
    update public.ct_history_loads set state = 'stopped', why = substr(v_wait, 7), ended_at = now() where state = 'on';
    return jsonb_build_object('did', 'stopped', 'why', v_wait);
  end if;
  if v_wait is not null then return jsonb_build_object('did', 'waits', 'why', v_wait); end if;
  select c.id, c.body into v_id, v_body from public.ct_history_calls c where c.load = v_load and c.status = 'waiting' order by c.id limit 1;
  update public.ct_history_calls set status = 'sent', sends = sends + 1, sent_at = now(), request_id = public.night_call('crunchtime-pull', v_body, 150000) where id = v_id;
  return jsonb_build_object('did', 'sent', 'id', v_id);
end
$function$;
revoke all on function public.ct_history_tick() from public, anon, authenticated;

-- Makes a load. Only reads that crunchtime-pull knows; nothing is sent until ct_history_go.
create or replace function public.ct_history_add(p_load text, p_bodies jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare n integer;
begin
  if p_load is null or length(p_load) not between 3 and 80 or jsonb_typeof(p_bodies) is distinct from 'array' then return jsonb_build_object('ok', false, 'why', 'a name and a list of calls are needed'); end if;
  if jsonb_array_length(p_bodies) not between 1 and 2000 then return jsonb_build_object('ok', false, 'why', '1 to 2000 calls'); end if;
  if exists (select 1 from jsonb_array_elements(p_bodies) b where coalesce(b->>'what', '') not in ('items', 'recipes', 'check_fields', 'stores')) then return jsonb_build_object('ok', false, 'why', 'only items, recipes, check_fields and stores'); end if;
  if exists (select 1 from public.ct_history_loads l where l.load = p_load) then return jsonb_build_object('ok', false, 'why', 'there is a load with that name'); end if;
  insert into public.ct_history_loads (load) values (p_load);
  insert into public.ct_history_calls (load, body) select p_load, b.v || '{"strict": true}'::jsonb from jsonb_array_elements(p_bodies) with ordinality b(v, o) order by b.o;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'load', p_load, 'calls', n, 'state', 'ready');
end
$function$;
revoke all on function public.ct_history_add(text, jsonb) from public, anon, authenticated;

-- The items of a run of days for the stores with a donut kitchen, where missing: one call a day, newest day first, only the stores that lack it.
create or replace function public.ct_history_plan_items(p_first date, p_last date, p_extra jsonb default '{}'::jsonb)
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  with s as (select distinct d.location_code as c from public.donut_register_days d join public.ct_locations l on l.code = d.location_code and l.active),
  m as (select x.d::date as d, jsonb_agg(s.c order by s.c) as stores from generate_series(p_first, p_last, interval '1 day') x(d) cross join s
        where not exists (select 1 from public.ct_history_log l where l.what = 'items' and l.day = x.d::date and l.location_code = s.c and l.status in (200, 404))
          and not exists (select 1 from public.ct_items_day i where i.location_code = s.c and i.day = x.d::date)
        group by 1)
  select public.ct_history_add('items ' || p_first || ' to ' || p_last, (select jsonb_agg(jsonb_build_object('what', 'items', 'day', m.d, 'stores', m.stores, 'seconds', 45) || coalesce(p_extra, '{}'::jsonb) order by m.d desc) from m))
$function$;
revoke all on function public.ct_history_plan_items(date, date, jsonb) from public, anon, authenticated;

create or replace function public.ct_history_go(p_load text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_state text;
begin
  perform pg_advisory_xact_lock(74260111);   -- a tick that is just ending could otherwise take the timer away
  select l.state into v_state from public.ct_history_loads l where l.load = p_load;
  if v_state is null then return jsonb_build_object('ok', false, 'why', 'no load with that name'); end if;
  if v_state in ('on', 'done') then return jsonb_build_object('ok', true, 'did', 'nothing', 'state', v_state); end if;
  if exists (select 1 from public.ct_history_loads l where (l.refused_at at time zone 'America/Chicago')::date = (now() at time zone 'America/Chicago')::date) then return jsonb_build_object('ok', false, 'why', 'Crunchtime refused a load today: no second try before tomorrow'); end if;
  update public.ct_history_loads set state = 'on', why = null, silent = 0, dead = 0, started_at = coalesce(started_at, now()), ended_at = null where load = p_load;
  if not exists (select 1 from cron.job j where j.jobname = 'ct-history-tick') then perform cron.schedule('ct-history-tick', '10 seconds', 'select public.ct_history_tick()'); end if;
  return jsonb_build_object('ok', true, 'load', p_load, 'state', 'on', 'waits', public.ct_history_wait());
end
$function$;
revoke all on function public.ct_history_go(text) from public, anon, authenticated;

create or replace function public.ct_history_hold(p_load text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform pg_advisory_xact_lock(74260111);
  update public.ct_history_loads set state = 'held', why = 'by hand', ended_at = now() where load = p_load and state = 'on';
  return jsonb_build_object('ok', found, 'note', 'a call that is out is still read when it comes back; nothing new is sent');
end
$function$;
revoke all on function public.ct_history_hold(text) from public, anon, authenticated;

create or replace function public.ct_history_status()
returns jsonb
language sql
stable security definer
set search_path to ''
as $function$
  select jsonb_build_object('now', now() at time zone 'America/Chicago', 'timer', exists (select 1 from cron.job j where j.jobname = 'ct-history-tick'), 'waits', public.ct_history_wait(),
    'loads', (select coalesce(jsonb_agg(x.j order by x.made_at), '[]'::jsonb) from (select l.made_at, jsonb_build_object('load', l.load, 'state', l.state, 'why', l.why, 'started_at', l.started_at, 'ended_at', l.ended_at,
        'calls', count(*), 'done', count(*) filter (where c.status = 'done'), 'sends', sum(c.sends), 'requests', sum(c.requests), 'got', sum(c.got), 'empty', sum(c.empty), 'next', min(c.body->>'day') filter (where c.id = (select min(w.id) from public.ct_history_calls w where w.load = l.load and w.status in ('waiting', 'sent')))) as j
      from public.ct_history_loads l join public.ct_history_calls c on c.load = l.load group by l.load) x))
$function$;
revoke all on function public.ct_history_status() from public, anon, authenticated;
