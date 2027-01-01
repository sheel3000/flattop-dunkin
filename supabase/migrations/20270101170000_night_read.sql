-- THE NIGHTLY READ OF CRUNCHTIME.  Written and, after a second review, applied Jan 1, 2027. The timers are a file of their own.
-- Nothing here deletes or drops anything. It needs the night gate (migration 20270101130000_night_gate.sql), which is already in.
--
-- WHAT IT DOES EVERY MORNING (Central time)
--   6:00  "six":   yesterday's sales, labor and hours for every open store; the bills with their lines for the month of yesterday
--                  (and the month before, during a month's first seven days).
--   7:00  "seven": yesterday again for every store that has no loaded answer yet (nothing there, failed, or never asked because the
--                  six o'clock pass was stopped); then SALES and LABOR of the two days before yesterday once more, whole, because
--                  sales and punches are still corrected after the day. HOURS is asked for yesterday only: it is most of the
--                  requests and does not change afterwards.
--   The weekly stock counts are NOT read: they are Crunchtime's own book quantities, not shelf counts (found Jan 1, 2027), so
--   asking for them every week buys nothing. A count can still be loaded by hand: select public.ct_load('counts', '2026-12-26');
--   Every request is the same kind the history load sends (a chosen day or month, one store after another, a pause before each), so
--   every store and day is noted in ct_history_log and rows are upserted as always. A night that fails changes nothing on file.
--   When a pass is over, one line goes into ct_pulls (what = 'night:six' or 'night:seven'), and ct_food_month / ct_count_totals and
--   the kept dunkin_prices answers are worked out again if bills or counts came in.
--
-- HOW IT WORKS
--   ct_nightly(pass) only writes rows into ct_night_queue: one row is one call of an edge function for half of the stores.
--   ct_night_tick() sends them: AT MOST TWO IN FLIGHT at any moment (each call itself asks Crunchtime one request at a time), reads
--   the answers that came back, sends a call again while it says store-days are left, and stops everything on a stop rule.
--   The tick is a pg_cron job every ten seconds that exists only while the queue has work (ct_night_wake starts it, the tick removes
--   it when the queue is empty), so nothing runs and nothing is logged the rest of the day.
--   night_call() is the only thing that touches the gate word: it reads it from the vault inside the database and sends it as the
--   header x-night-gate to one of a short fixed list of this project's own functions. Nobody selects the word and nothing prints it.
--
-- STOP RULES (never a loop on failures)
--   * any 429, or the function's own "four errors in a row": every waiting call is stopped, the run is marked stopped. After a
--     429 nothing new can be queued for six hours, by the timer or by hand.
--   * Crunchtime's "Not accepting requests until further notice": a hard stop at the THIRD one in a run (c_trip = 3 in the tick).
--     During the history load that answer came about once in 1,500 to 2,000 requests and the next request was fine, so one or two
--     in a pass are strays: the call is sent once more for just that store, and if it fails again the store's day stays open
--     for the seven o'clock pass. A real refusal answers every request that way and stops at once through "four errors in a
--     row". Every run's summary says how many there were ("strays"), so a rising number is seen.
--   * the function refuses the gate (401): everything stops.
--   * a call that settles nothing twice in a row, or has been sent max_tries times, is given up; the rest goes on.
--   * a nightly pass still open after three hours is given up, so it never holds back the next morning's.
--   * a call that cannot be sent, or whose answer cannot be read, fails by itself and never breaks the tick.
--   * a call with no answer is sent again at most twice, and its place stays taken for four minutes first, so a call that is still
--     at work on the far side is never joined by a third.
--
-- LOADS BY HAND after the switch: select public.ct_load('sales', '2026-07-31', '2026-07-01');  It only adds rows to the same queue
--   (behind the nightly's), so nobody needs the gate word and the two-in-flight cap holds for everything together.
--   select public.ct_night_status();  says where the queue stands.
--
-- SIZE: each tick writes one row to cron.job_run_details (pg_cron's own log, which is never cleaned by itself). With the tick alive
--   only while a read runs (about half an hour a day) that is 150 to 250 rows a day, 15 to 25 MB a year. Cleaning that log is a
--   delete, so it is left to the owner.
-- THE WORD ON ITS WAY: pg_net keeps a call in net.http_request_queue, header included, until its worker has sent it (normally well
--   under a second). Every database role may read that table, but the API does not expose the schema net (checked Jan 1, 2027),
--   so no app user can. Do not add net to the exposed schemas.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
-- This line changes nothing on Supabase (checked after applying): the two tables belong to supabase_admin and stay readable to every
-- database role. What keeps a waiting call's gate word private is that the API does not expose the schema net. Never expose it.
revoke all on all tables in schema net from public, anon, authenticated;

create table if not exists public.ct_night_runs (
  run text primary key,                   -- '2027-01-02 six', '2027-01-02 seven', or 'hand 2027-01-02 14:03:11.123456'
  pass text not null check (pass in ('six', 'seven', 'hand')),
  day date,                               -- the finished day a nightly pass is about
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  stopped text,                           -- why it was stopped, when it was
  trips integer not null default 0,       -- "Not accepting requests" answers seen in this run
  summary jsonb
);
alter table public.ct_night_runs enable row level security;
revoke all on table public.ct_night_runs from public, anon, authenticated;
comment on table public.ct_night_runs is 'One row a pass of the nightly read of Crunchtime (six, seven) or a load by hand. Service only.';

create table if not exists public.ct_night_queue (
  id bigint generated always as identity primary key,
  run text not null references public.ct_night_runs (run),
  priority integer not null default 5,    -- 1 the nightly read, 5 a load by hand
  fn text not null,                       -- the edge function to call
  body jsonb not null,                    -- what to send it
  status text not null default 'waiting' check (status in ('waiting', 'sent', 'done', 'failed', 'stopped')),
  tries integer not null default 0,       -- times sent
  max_tries integer not null default 20,
  idle integer not null default 0,        -- answers in a row that settled nothing
  request_id bigint,                      -- pg_net's number for the call in flight
  first_sent_at timestamptz,
  sent_at timestamptz,
  done_at timestamptz,
  asked integer not null default 0,       -- store-days asked of Crunchtime, added up over the sends
  got integer not null default 0,
  empty integer not null default 0,
  failed integer not null default 0,
  left_open integer,                      -- store-days still open after the last answer
  http_status integer,
  last_answer jsonb,                      -- the function's last answer
  note text,
  created_at timestamptz not null default now()
);
create index if not exists ct_night_queue_open on public.ct_night_queue (priority, id) where status in ('waiting', 'sent');
create index if not exists ct_night_queue_run on public.ct_night_queue (run);
alter table public.ct_night_queue enable row level security;
revoke all on table public.ct_night_queue from public, anon, authenticated;
comment on table public.ct_night_queue is 'Calls of the Crunchtime edge functions waiting to be sent, in flight, or done. Filled by ct_nightly and ct_load, worked by ct_night_tick. Service only.';

-- Sends one call to one of this project's own edge functions with the gate word, and returns pg_net's request number.
-- The answer lands in net._http_response under that number. Service only. The word is read here and nowhere else.
create or replace function public.night_call(p_function text, p_body jsonb, p_timeout_ms integer default 150000)
returns bigint
language plpgsql
security definer
set search_path to ''
as $function$
declare v_word text; v_id bigint;
begin
  -- a short fixed list: a new function never becomes callable by the timer by accident
  if p_function is null or p_function not in ('crunchtime-pull', 'crunchtime-more', 'site-look', 'oracle-night') then
    raise exception 'night_call does not call %', coalesce(p_function, '(nothing)');
  end if;
  select s.decrypted_secret into v_word from vault.decrypted_secrets s where s.name = 'night_gate';
  if v_word is null then raise exception 'the night gate is not set up'; end if;
  select net.http_post(
    url := 'https://aivtwfnbawtiprbtsgma.supabase.co/functions/v1/' || p_function,
    body := coalesce(p_body, '{}'::jsonb),
    headers := jsonb_build_object('content-type', 'application/json', 'x-night-gate', v_word),
    timeout_milliseconds := least(greatest(coalesce(p_timeout_ms, 150000), 1000), 300000)) into v_id;
  return v_id;
end
$function$;
revoke all on function public.night_call(text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.night_call(text, jsonb, integer) to service_role;

-- Starts the ten-second tick if it is not there. The tick removes itself when the queue is empty.
create or replace function public.ct_night_wake()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not exists (select 1 from cron.job j where j.jobname = 'ct-night-tick') then
    perform cron.schedule('ct-night-tick', '10 seconds', 'select public.ct_night_tick()');
  end if;
end
$function$;
revoke all on function public.ct_night_wake() from public, anon, authenticated;

-- One step of the queue: read the answers that came back, apply the stop rules, send what fits (two in flight at most), close
-- runs that are over. Safe to call by hand at any time: select public.ct_night_tick();
create or replace function public.ct_night_tick()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  c_flight constant integer := 2;   -- never more than two calls, so never more than two requests to Crunchtime, at the same moment
  c_trip constant integer := 3;     -- "Not accepting requests" answers in one run that stop everything (see the note at the top)
  q record; r record; a jsonb; v_rest jsonb; v_stop text; v_said text; v_left integer; v_settled integer; v_trips integer;
  v_next text; v_note text; n_flight integer; n_read integer := 0; n_sent integer := 0; n_closed integer := 0; m date;
begin
  if not pg_try_advisory_xact_lock(74260110) then
    return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'another tick is at work');
  end if;

  -- 1. the answers that have come back
  for q in select x.id, x.run, x.body, x.tries, x.max_tries, x.idle, x.sent_at, x.first_sent_at,
                  h.id hid, h.status_code, h.content, h.timed_out, h.error_msg
           from public.ct_night_queue x left join net._http_response h on h.id = x.request_id
           where x.status = 'sent' order by x.id loop
    if q.hid is null then
      if q.sent_at < now() - interval '6 minutes' then   -- no answer will come any more
        update public.ct_night_queue set status = case when tries < least(max_tries, 3) then 'waiting' else 'failed' end,
               note = 'no answer came back', done_at = now() where id = q.id;
      end if;
      continue;
    end if;
    begin   -- an answer that cannot be read fails its own call, never the tick
    a := null;
    if q.status_code = 200 then
      begin a := q.content::jsonb; exception when others then a := null; end;
    end if;

    if q.status_code = 401 then
      update public.ct_night_queue set status = 'failed', http_status = 401, note = 'the function refused the gate', done_at = now() where id = q.id;
      v_stop := 'the function refused the gate'; n_read := n_read + 1;
    elsif a is null or jsonb_typeof(a) <> 'object' then
      -- not a proper answer: the call timed out or died. One that timed out may still be at work on the far side, so its place
      -- stays taken until four minutes after it was sent. Either way it is sent again at most twice.
      if (coalesce(q.timed_out, false) or q.status_code is null) and q.sent_at > now() - interval '4 minutes' then continue; end if;
      update public.ct_night_queue set status = case when tries < least(max_tries, 3) then 'waiting' else 'failed' end, http_status = q.status_code,
             note = left(coalesce(q.error_msg, 'answered ' || coalesce(q.status_code::text, 'nothing')), 200), done_at = now() where id = q.id;
      n_read := n_read + 1;
    elsif (a->>'ok') is distinct from 'true' then   -- the function said no (a wrong body, a day that is not over): not tried again
      update public.ct_night_queue set status = 'failed', http_status = 200, last_answer = a, note = left(coalesce(a->>'why', 'the function said no'), 200), done_at = now() where id = q.id;
      n_read := n_read + 1;
    else
      n_read := n_read + 1;
      v_left := coalesce((a->>'left')::integer, 0);
      v_settled := coalesce((a->>'got')::integer, 0) + coalesce((a->>'empty')::integer, 0);
      v_said := coalesce(a->>'said', '');
      -- the stop rules
      if coalesce((a->>'limited')::integer, 0) > 0 or coalesce(a->'statuses', '{}'::jsonb) ? '429' then
        v_stop := 'Crunchtime said 429';
      elsif a->>'stopped' = 'four errors in a row' then
        v_stop := 'four errors in a row';
      elsif v_said ilike '%not accepting requests%' then
        update public.ct_night_runs set trips = trips + 1 where run = q.run returning trips into v_trips;
        if v_trips >= c_trip then v_stop := 'Crunchtime said it is not accepting requests'; end if;
      end if;
      -- a call that asks stores again is sent again only for the stores this run has not settled yet
      v_next := null; v_rest := null;
      if v_left > 0 and (q.body->>'again') = 'true' and jsonb_typeof(q.body->'stores') = 'array' and a ? 'noted_as' and a ? 'day' then
        select coalesce(jsonb_agg(s.code order by s.code), '[]'::jsonb) into v_rest
        from jsonb_array_elements_text(q.body->'stores') s(code)
        where not exists (select 1 from public.ct_history_log l where l.what = a->>'noted_as' and l.day = (a->>'day')::date and l.location_code = s.code
                            and l.status in (200, 404) and l.asked_at >= q.first_sent_at - interval '1 minute');
        v_left := jsonb_array_length(v_rest);
      end if;
      if v_left = 0 then v_next := 'done'; v_note := null;
      elsif q.tries >= q.max_tries then v_next := 'failed'; v_note := v_left || ' store-days still open after ' || q.tries || ' sends';
      elsif (q.body->>'again') = 'true' and v_rest is null and q.tries >= 2 then   -- it would start over from the first store every time
        v_next := 'failed'; v_note := v_left || ' store-days still open: a call that asks again needs its list of stores to be sent on';
      elsif v_settled = 0 and q.tries >= 2 and v_said ilike '%not accepting requests%' then   -- sent once more already: one store must not use up the run's three
        v_next := 'failed'; v_note := v_left || ' store-days still open: not accepting requests, twice';
      elsif v_settled = 0 and q.idle >= 1 then v_next := 'failed'; v_note := v_left || ' store-days still open: two calls in a row settled nothing';
      else v_next := 'waiting'; v_note := null;
      end if;
      update public.ct_night_queue set status = v_next, http_status = 200, left_open = v_left, note = v_note,
             asked = asked + coalesce((a->>'asked')::integer, 0), got = got + coalesce((a->>'got')::integer, 0),
             empty = empty + coalesce((a->>'empty')::integer, 0), failed = failed + coalesce((a->>'failed')::integer, 0),
             idle = case when v_settled = 0 then idle + 1 else 0 end,
             body = case when v_next = 'waiting' and v_rest is not null then jsonb_set(body, '{stores}', v_rest) else body end,
             last_answer = (a - 'said') || jsonb_build_object('said', left(v_said, 160)),
             done_at = case when v_next = 'waiting' then null else now() end
      where id = q.id;
    end if;
    exception when others then
      update public.ct_night_queue set status = 'failed', http_status = q.status_code, note = left('the answer could not be read: ' || sqlerrm, 200), done_at = now() where id = q.id;
    end;
    exit when v_stop is not null;
  end loop;

  -- a nightly pass that is still open after three hours is given up, so that it can never hold back the next morning's
  update public.ct_night_runs set stopped = 'still open after three hours' where pass in ('six', 'seven') and finished_at is null and stopped is null and started_at < now() - interval '3 hours';

  -- 2. a stop rule: every run that is open now is stopped for good, the nightly's and any by hand. A call of a stopped run that
  --    comes back later is never sent again.
  if v_stop is not null then
    update public.ct_night_runs set stopped = v_stop where finished_at is null and stopped is null;
  end if;
  update public.ct_night_queue y set status = 'stopped', note = x.stopped, done_at = now()
  from public.ct_night_runs x where x.run = y.run and x.stopped is not null and y.status = 'waiting';

  -- 3. send what fits
  select count(*) into n_flight from public.ct_night_queue where status = 'sent';
  if v_stop is null and n_flight < c_flight then
    for q in select x.id, x.fn, x.body from public.ct_night_queue x join public.ct_night_runs y on y.run = x.run and y.stopped is null
             where x.status = 'waiting' order by x.priority, x.id limit (c_flight - n_flight) loop
      begin
        update public.ct_night_queue set status = 'sent', tries = tries + 1, sent_at = now(), first_sent_at = coalesce(first_sent_at, now()),
               request_id = public.night_call(q.fn, q.body, 150000) where id = q.id;
        n_sent := n_sent + 1;
      exception when others then   -- it could not even be sent (no gate word, a function not on the list): given up, or the tick would fail every ten seconds
        update public.ct_night_queue set status = 'failed', note = left('could not be sent: ' || sqlerrm, 200), done_at = now() where id = q.id;
      end;
    end loop;
  end if;

  -- 4. close the runs that are over: one line in ct_pulls, and the small tables that hang on bills and counts
  for r in select x.run, x.pass, x.day, x.stopped, x.started_at from public.ct_night_runs x
           where x.finished_at is null and not exists (select 1 from public.ct_night_queue y where y.run = x.run and y.status in ('waiting', 'sent')) loop
    select jsonb_build_object('calls', count(*), 'sends', coalesce(sum(y.tries), 0), 'asked', coalesce(sum(y.asked), 0), 'got', coalesce(sum(y.got), 0),
             'empty', coalesce(sum(y.empty), 0), 'failed', coalesce(sum(y.failed), 0), 'left', coalesce(sum(coalesce(y.left_open, case when jsonb_typeof(y.body->'stores') = 'array' then jsonb_array_length(y.body->'stores') end)) filter (where y.status <> 'done'), 0),
             'calls_done', count(*) filter (where y.status = 'done'), 'calls_failed', count(*) filter (where y.status = 'failed'),
             'calls_stopped', count(*) filter (where y.status = 'stopped'), 'minutes', round(extract(epoch from (now() - r.started_at)) / 60.0, 1))
    into a from public.ct_night_queue y where y.run = r.run;
    a := a || jsonb_build_object('strays', (select x.trips from public.ct_night_runs x where x.run = r.run));   -- "Not accepting requests" answers in this run
    begin
      if exists (select 1 from public.ct_night_queue y where y.run = r.run and y.fn = 'crunchtime-more' and y.got > 0) then
        for m in select distinct date_trunc('month', coalesce((y.body->>'month') || '-01', y.body->>'day')::date)::date
                 from public.ct_night_queue y where y.run = r.run and y.fn = 'crunchtime-more' and y.got > 0 and (y.body->>'what') in ('orders', 'counts') loop
          perform public.food_month_refresh(m);
        end loop;
        if exists (select 1 from public.ct_night_queue y where y.run = r.run and y.fn = 'crunchtime-more' and y.got > 0 and (y.body->>'what') = 'orders' and (y.body->>'lines') = 'true') then
          perform public.prices_refresh();
        end if;
        a := a || jsonb_build_object('refreshed', true);
      end if;
    exception when query_canceled or others then   -- "others" leaves out a statement that ran out of time (two minutes), which would undo the whole tick, every tick
      a := a || jsonb_build_object('refreshed', false, 'refresh_error', left(sqlerrm, 200));
    end;
    update public.ct_night_runs set finished_at = now(), summary = a where run = r.run;
    if r.pass in ('six', 'seven') then   -- a load by hand leaves its lines in ct_pulls call by call, as always
      insert into public.ct_pulls (what, day, asked, got, empty, failed, note)
      values ('night:' || r.pass, r.day, (a->>'asked')::integer, (a->>'got')::integer, (a->>'empty')::integer, (a->>'failed')::integer,
              left(r.run || ': ' || (a->>'calls_done') || ' of ' || (a->>'calls') || ' calls done in ' || (a->>'minutes') || ' min, ' || (a->>'left') || ' store-days left, '
                   || (a->>'strays') || ' stray not-accepting answers' || case when a->>'refreshed' = 'false' then '; food and price tables NOT worked out again' else '' end || case when r.stopped is not null then '; STOPPED: ' || r.stopped else '' end, 300));
    end if;
    n_closed := n_closed + 1;
  end loop;

  -- 5. nothing left to do: the tick goes away until the next pass or load
  if not exists (select 1 from public.ct_night_queue where status in ('waiting', 'sent')) then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'ct-night-tick';
  end if;
  return jsonb_build_object('ok', true, 'read', n_read, 'sent', n_sent, 'closed', n_closed, 'stopped', v_stop);
end
$function$;
revoke all on function public.ct_night_tick() from public, anon, authenticated;

-- Queues one pass of the nightly read. The timer calls it at both UTC hours that can be 6 (or 7) in Chicago, and again ten and
-- twenty minutes later; it does nothing unless it is that hour in Chicago, and nothing a second time for the same day and pass.
--   select public.ct_nightly('six', true);                       -- by hand, now, for yesterday
--   select public.ct_nightly('seven', true, date '2027-01-01');  -- by hand, for a chosen finished day
create or replace function public.ct_nightly(p_pass text, p_force boolean default false, p_day date default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_now timestamp := now() at time zone 'America/Chicago';
  v_day date := coalesce(p_day, (now() at time zone 'America/Chicago')::date - 1);
  v_run text; v_stores text[]; v_half text[]; v_miss text[]; n integer; i integer; k integer := 0; d date; m date; f text;
  v_since timestamptz := date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago';   -- midnight in Chicago today
begin
  if p_pass is null or p_pass not in ('six', 'seven') then return jsonb_build_object('ok', false, 'why', 'pass must be six or seven'); end if;
  if not coalesce(p_force, false) and extract(hour from v_now)::integer <> (case p_pass when 'six' then 6 else 7 end) then
    return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'it is not that hour in Chicago');
  end if;
  if v_day >= v_now::date then return jsonb_build_object('ok', false, 'why', 'the day must be over in Chicago'); end if;
  -- wait for a tick that is at work: one that is just finding the queue empty would otherwise remove itself while these rows are
  -- being added, and they would wait for ever
  perform pg_advisory_xact_lock(74260110);
  if exists (select 1 from public.ct_night_queue where status in ('waiting', 'sent')) then perform public.ct_night_wake(); end if;   -- work but no tick: put it back
  v_run := v_day::text || ' ' || p_pass;
  if exists (select 1 from public.ct_night_runs x where x.run = v_run) then
    return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'this pass was already queued', 'run', v_run);
  end if;
  -- after a 429 nothing new is queued for six hours: someone looks first
  if exists (select 1 from public.ct_night_runs x where x.stopped like '%429%' and coalesce(x.finished_at, now()) > now() - interval '6 hours') then
    return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'a 429 stopped a run in the last six hours');
  end if;
  -- one nightly pass at a time: while an earlier one still has calls waiting or in flight, this one waits for the timer's next try
  if exists (select 1 from public.ct_night_queue y join public.ct_night_runs x on x.run = y.run where x.pass in ('six', 'seven') and y.status in ('waiting', 'sent')) then
    return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'an earlier pass is still at work');
  end if;
  select array_agg(l.code order by l.code) into v_stores from public.ct_locations l where l.active and l.code <> '000000';
  n := coalesce(cardinality(v_stores), 0);
  if n = 0 then return jsonb_build_object('ok', false, 'why', 'no open stores in ct_locations'); end if;
  insert into public.ct_night_runs (run, pass, day) values (v_run, p_pass, v_day);

  if p_pass = 'six' then
    -- yesterday, every open store, asked again whatever was asked before; each feed in two halves so that two can be in flight
    foreach f in array array['sales', 'labor', 'hours'] loop
      for i in 0..1 loop
        v_half := case i when 0 then v_stores[1:(n + 1) / 2] else v_stores[(n + 1) / 2 + 1:n] end;
        continue when coalesce(cardinality(v_half), 0) = 0;
        insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-pull',
          case f when 'hours' then jsonb_build_object('what', 'items', 'only', 'hours', 'seconds', 45) else jsonb_build_object('what', f, 'seconds', 80) end
          || jsonb_build_object('day', v_day, 'stores', to_jsonb(v_half), 'again', true));
        k := k + 1;
      end loop;
    end loop;
    -- the bills with their lines: the month of yesterday, and the month before while bills for it still come in
    for m in select x.mm from (values (date_trunc('month', v_day)::date), ((date_trunc('month', v_day) - interval '1 month')::date)) x(mm)
             where x.mm = date_trunc('month', v_day)::date or extract(day from v_day) <= 7 order by 1 desc loop
      for i in 0..1 loop
        v_half := case i when 0 then v_stores[1:(n + 1) / 2] else v_stores[(n + 1) / 2 + 1:n] end;
        continue when coalesce(cardinality(v_half), 0) = 0;
        insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-more',
          jsonb_build_object('what', 'orders', 'month', to_char(m, 'YYYY-MM'), 'lines', true, 'seconds', 45, 'stores', to_jsonb(v_half), 'again', true));
        k := k + 1;
      end loop;
    end loop;

  else
    -- 1. what yesterday still lacks: stores with no loaded answer for a feed (this also covers a six o'clock pass that was stopped)
    foreach f in array array['sales', 'labor', 'hours'] loop
      select array_agg(s.code order by s.code) into v_miss from unnest(v_stores) s(code)
      where not exists (select 1 from public.ct_history_log l where l.day = v_day and l.location_code = s.code and l.status = 200
                          and l.what = any (case f when 'hours' then array['hours', 'items'] else array[f] end));
      if v_miss is not null then
        insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-pull',
          case f when 'hours' then jsonb_build_object('what', 'items', 'only', 'hours', 'seconds', 45) else jsonb_build_object('what', f, 'seconds', 80) end
          || jsonb_build_object('day', v_day, 'stores', to_jsonb(v_miss), 'again', true));
        k := k + 1;
      end if;
    end loop;
    -- the bills of yesterday's month for stores that were not answered since midnight
    m := date_trunc('month', v_day)::date;
    select array_agg(s.code order by s.code) into v_miss from unnest(v_stores) s(code)
    where not exists (select 1 from public.ct_history_log l where l.what = 'order_lines' and l.day = m and l.location_code = s.code
                        and l.status in (200, 404) and l.asked_at >= v_since);
    if v_miss is not null then
      insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-more',
        jsonb_build_object('what', 'orders', 'month', to_char(m, 'YYYY-MM'), 'lines', true, 'seconds', 45, 'stores', to_jsonb(v_miss), 'again', true));
      k := k + 1;
    end if;
    -- 2. sales and labor of the two days before yesterday, whole, once more (hours is asked for yesterday only)
    foreach d in array array[v_day - 1, v_day - 2] loop
      foreach f in array array['sales', 'labor'] loop
        for i in 0..1 loop
          v_half := case i when 0 then v_stores[1:(n + 1) / 2] else v_stores[(n + 1) / 2 + 1:n] end;
          continue when coalesce(cardinality(v_half), 0) = 0;
          insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-pull',
            jsonb_build_object('what', f, 'seconds', 80, 'day', d, 'stores', to_jsonb(v_half), 'again', true));
          k := k + 1;
        end loop;
      end loop;
    end loop;
  end if;

  perform public.ct_night_wake();
  return jsonb_build_object('ok', true, 'run', v_run, 'day', v_day, 'stores', n, 'calls_queued', k);
end
$function$;
revoke all on function public.ct_nightly(text, boolean, date) from public, anon, authenticated;

-- A load by hand, through the same queue: it only adds rows, so nobody needs the gate word and the two-in-flight cap holds.
--   what: sales | labor | hours | items | detail | orders | lines | counts.  The last day may be earlier than the first.
--   sales, labor, hours, items: one call a day.  detail: one call for up to 31 days.  orders, lines: one call a month.
--   counts: one call every seventh day from the first (counts are taken on Saturdays).
--   p_extra: more body fields, for example '{"again":true,"stores":["123456"]}'.
create or replace function public.ct_load(p_what text, p_first date, p_last date default null, p_extra jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_last date := coalesce(p_last, p_first); v_step integer := case when coalesce(p_last, p_first) >= p_first then 1 else -1 end;
  v_run text := 'hand ' || to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS.US');
  d date; e date; k integer := 0; v_fn text; v_body jsonb; v_today date := (now() at time zone 'America/Chicago')::date; v_extra jsonb := coalesce(p_extra, '{}'::jsonb);
begin
  if p_what is null or p_what not in ('sales', 'labor', 'hours', 'items', 'detail', 'orders', 'lines', 'counts') then
    return jsonb_build_object('ok', false, 'why', 'what must be sales, labor, hours, items, detail, orders, lines or counts');
  end if;
  if p_first is null or p_first >= v_today or v_last >= v_today or least(p_first, v_last) < date '2015-01-01' then
    return jsonb_build_object('ok', false, 'why', 'days must be over, and not before 2015');
  end if;
  if jsonb_typeof(coalesce(p_extra, '{}'::jsonb)) <> 'object' then return jsonb_build_object('ok', false, 'why', 'p_extra must be an object'); end if;
  if exists (select 1 from public.ct_night_runs x where x.stopped like '%429%' and coalesce(x.finished_at, now()) > now() - interval '6 hours') then
    return jsonb_build_object('ok', false, 'why', 'a 429 stopped a run in the last six hours: wait, and tell the coordinator');
  end if;
  -- asking again needs the list of stores written out, so that a call that runs out of time goes on where it stopped
  if (v_extra->>'again') = 'true' and jsonb_typeof(v_extra->'stores') is distinct from 'array' then
    v_extra := v_extra || jsonb_build_object('stores', (select coalesce(jsonb_agg(l.code order by l.code), '[]'::jsonb) from public.ct_locations l
                                                         where l.code <> '000000' and (l.active or (v_extra->>'closed') = 'true')));
  end if;
  -- wait for a tick that is at work: one that is just finding the queue empty would otherwise remove itself while these rows are
  -- being added, and they would wait for ever
  perform pg_advisory_xact_lock(74260110);
  while exists (select 1 from public.ct_night_runs x where x.run = v_run) loop v_run := v_run || '+'; end loop;   -- two loads in the same instant
  insert into public.ct_night_runs (run, pass, day) values (v_run, 'hand', p_first);
  d := case when p_what in ('orders', 'lines') then date_trunc('month', p_first)::date else p_first end;
  if p_what in ('orders', 'lines') then v_last := date_trunc('month', v_last)::date; end if;
  while (v_step = 1 and d <= v_last) or (v_step = -1 and d >= v_last) loop
    exit when k >= 600;   -- a guard: at most 600 calls a load
    v_fn := case when p_what in ('detail', 'orders', 'lines', 'counts') then 'crunchtime-more' else 'crunchtime-pull' end;
    if p_what = 'detail' then   -- up to 31 days in one call, walked the same way
      e := case when v_step = 1 then least(d + 30, v_last) else greatest(d - 30, v_last) end;
      v_body := jsonb_build_object('what', 'detail', 'day', d, 'to', e);
    elsif p_what in ('orders', 'lines') then
      v_body := jsonb_build_object('what', 'orders', 'month', to_char(d, 'YYYY-MM')) || case when p_what = 'lines' then jsonb_build_object('lines', true) else '{}'::jsonb end;
    elsif p_what = 'hours' then v_body := jsonb_build_object('what', 'items', 'only', 'hours', 'day', d);
    else v_body := jsonb_build_object('what', p_what, 'day', d);
    end if;
    insert into public.ct_night_queue (run, priority, fn, body, max_tries) values (v_run, 5, v_fn, v_body || v_extra, 40);
    k := k + 1;
    d := case when p_what = 'detail' then e + v_step
              when p_what in ('orders', 'lines') then (d + v_step * interval '1 month')::date
              when p_what = 'counts' then d + 7 * v_step
              else d + v_step end;
  end loop;
  perform public.ct_night_wake();
  return jsonb_build_object('ok', true, 'run', v_run, 'calls_queued', k, 'cut_at_600_calls', (v_step = 1 and d <= v_last) or (v_step = -1 and d >= v_last));
end
$function$;
revoke all on function public.ct_load(text, date, date, jsonb) from public, anon, authenticated;

-- Where the queue stands. Service only.
create or replace function public.ct_night_status()
returns jsonb
language sql
stable security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'now', now(),
    'tick_scheduled', exists (select 1 from cron.job j where j.jobname = 'ct-night-tick'),
    'timers', (select coalesce(jsonb_agg(jsonb_build_object('name', j.jobname, 'schedule', j.schedule, 'active', j.active) order by j.jobname), '[]'::jsonb) from cron.job j where j.jobname like 'ct-night%'),
    'waiting', (select count(*) from public.ct_night_queue where status = 'waiting'),
    'in_flight', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'run', x.run, 'fn', x.fn, 'what', x.body->>'what', 'day', coalesce(x.body->>'day', x.body->>'month'), 'tries', x.tries, 'sent_at', x.sent_at) order by x.id), '[]'::jsonb)
                  from public.ct_night_queue x where x.status = 'sent'),
    'runs', (select coalesce(jsonb_agg(z.j order by z.started_at desc), '[]'::jsonb) from (
               select r.started_at, jsonb_build_object('run', r.run, 'started_at', r.started_at, 'finished_at', r.finished_at, 'stopped', r.stopped, 'trips', r.trips, 'summary', r.summary,
                        'open', (select count(*) from public.ct_night_queue y where y.run = r.run and y.status in ('waiting', 'sent'))) j
               from public.ct_night_runs r order by r.started_at desc limit 6) z),
    'last_calls', (select coalesce(jsonb_agg(z.j order by z.id desc), '[]'::jsonb) from (
               select x.id, jsonb_build_object('id', x.id, 'run', x.run, 'what', x.body->>'what', 'only', x.body->>'only', 'day', coalesce(x.body->>'day', x.body->>'month'), 'status', x.status, 'tries', x.tries,
                        'asked', x.asked, 'got', x.got, 'empty', x.empty, 'failed', x.failed, 'left', x.left_open, 'note', x.note, 'done_at', x.done_at) j
               from public.ct_night_queue x where x.status in ('done', 'failed', 'stopped') order by x.id desc limit 12) z))
$function$;
revoke all on function public.ct_night_status() from public, anon, authenticated;
