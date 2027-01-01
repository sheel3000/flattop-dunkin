-- Adds only; deletes nothing. No timer is set here (that is a later file, after one night run by hand).
-- The nightly Oracle read: a plan of steps per business day, the busy lock, the sign-in rule, the stop switch, a status for the app.

create table if not exists public.orc_night_state (
  id int primary key default 1 check (id = 1),                      -- one row
  busy_until timestamptz, busy_by text,                              -- the lock: set by site-look for every Oracle request, frees itself when the time is up
  signed_in_at timestamptz,                                          -- the last REAL sign-in through Kernel
  sign_in_asked timestamptz[] not null default '{}',                 -- every time a sign-in was handed out (success or not), last 30 minutes
  quiet_until timestamptz,                                           -- after a look that failed or was cut: nothing is asked of Oracle before this time
  stopped boolean not null default false, stop_reason text, stopped_at timestamptz,   -- set at the first sign of trouble; only a person clears it
  last_ok_day date, last_ok_at timestamptz, updated_at timestamptz not null default now());
insert into public.orc_night_state (id) values (1) on conflict (id) do nothing;
alter table public.orc_night_state enable row level security;

create table if not exists public.orc_night_step (
  day date not null, seq int not null, name text not null, body jsonb not null, refresh text,
  state text not null default 'todo' check (state in ('todo', 'doing', 'done', 'failed')),
  tries int not null default 0, started_at timestamptz, finished_at timestamptz, note text,
  primary key (day, seq));
alter table public.orc_night_step enable row level security;
comment on table public.orc_night_step is 'The looks of one nightly Oracle read, for the finished business day "day". body = what is sent to site-look. refresh = the tidy step run after it.';

-- The busy lock. site-look calls this before it touches Oracle and the release after. True = you may go.
create or replace function public.orc_lock_take(p_by text, p_seconds int default 200) returns boolean language plpgsql security definer set search_path to 'public' as $$
declare ok boolean;
begin
  update orc_night_state set busy_until = now() + make_interval(secs => least(greatest(p_seconds, 30), 600)), busy_by = left(p_by, 60), updated_at = now()
   where id = 1 and (busy_until is null or busy_until < now()) returning true into ok;
  return coalesce(ok, false);
end $$;
create or replace function public.orc_lock_release(p_by text) returns void language sql security definer set search_path to 'public' as $$
  update orc_night_state set busy_until = null, busy_by = null, updated_at = now() where id = 1 and busy_by = left(p_by, 60) $$;
revoke all on function public.orc_lock_take(text, int) from public, anon, authenticated;
revoke all on function public.orc_lock_release(text) from public, anon, authenticated;

-- The plan for one finished business day (empty = yesterday in Central time). Safe to call again: steps already there are kept;
-- a step that failed once is put back to be tried once more (the 7:00 pass).
create or replace function public.orc_night_plan(p_day date default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare d date := coalesce(p_day, (now() at time zone 'America/Chicago')::date - 1); ds text; u text := 'https://simphony-home.dunk.oraclerestaurants.com/portal/?root=reports&reports=myReports&myReports=reportGroup&reportGroup=';
begin
  if d >= (now() at time zone 'America/Chicago')::date then raise exception 'only a finished day can be closed'; end if;
  ds := to_char(d, 'YYYY-MM-DD');
  insert into orc_night_step (day, seq, name, body, refresh) values
   (d, 1, 'net and checks by store', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_days16', 'urls', jsonb_build_array(u || '16'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(ds || '..' || ds), 'only', jsonb_build_array('OrderChannelDailyOps_MainRpt'), 'type', 2, 'system', '', 'span', 'star', 'partial', true, 'pause', 2500, 'margin', 1.2)), 'orc_store_day16_refresh'),
   (d, 2, 'kitchen times by store', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_storeday', 'urls', jsonb_build_array(u || '506'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(ds), 'only', jsonb_build_array('MainRpt'), 'type', 1, 'system', '', 'pause', 2500, 'margin', 1.2)), 'orc_store_day_refresh'),
   (d, 3, 'group cards', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_close', 'urls', jsonb_build_array(u || '1'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(ds), 'only', jsonb_build_array('DailyOperations_HrsPayJob', 'DailyOperations_OrderType', 'DailyOperations_DayPart', 'DailyOperations_Tenders', 'DailyOperations_Adjustments', 'DailyOperations_SalesMetrics'), 'type', 1, 'system', '', 'partial', true, 'pause', 2500, 'margin', 1.2, 'max', 6)), 'orc_close_refresh'),
   (d, 4, 'what sold', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_close', 'urls', jsonb_build_array(u || '20'), 'values', jsonb_build_array('reports/generate'), 'settle', 8000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(ds), 'only', jsonb_build_array('SalesMixReport_MainRpt'), 'type', 1, 'system', '', 'partial', true, 'pause', 2500, 'margin', 1.2, 'max', 6)), 'orc_close_refresh'),
   (d, 5, 'offers', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_offers', 'urls', jsonb_build_array(u || '30'), 'values', jsonb_build_array('reports/generate'), 'settle', 20000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(ds), 'only', jsonb_build_array('DiscountsReport_MainRpt'), 'type', 1, 'system', '', 'pause', 2500, 'margin', 1.2)), 'orc_offer_day_refresh'),
   (d, 6, 'discounts by store', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_opsdays', 'urls', jsonb_build_array(u || '11951'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(ds || '..' || ds), 'type', 2, 'system', '', 'span', 'star', 'partial', true, 'pause', 2500, 'margin', 1.2)), 'orc_store_day_ops_refresh')
  on conflict (day, seq) do nothing;
  update orc_night_step set state = 'todo', note = coalesce(note, '') || ' | second try' where day = d and seq < 100 and state = 'failed' and tries < 2;
  return jsonb_build_object('day', d, 'steps', (select jsonb_agg(jsonb_build_array(seq, name, state, tries) order by seq) from orc_night_step where day = d and seq < 100));
end $$;
revoke all on function public.orc_night_plan(date) from public, anon, authenticated;

-- A look by hand, through the same door: it is only added here, and orc_night_tick(true) sends it with the same lock, sign-in limits and
-- stop switch as the night. So nobody needs the gate word. Only looks that read Oracle's reports, and only the tidy steps known below.
create or replace function public.orc_night_add(p_name text, p_body jsonb, p_refresh text default null) returns int language plpgsql security definer set search_path to 'public' as $$
declare d date := (now() at time zone 'America/Chicago')::date; n int;
begin
  if p_body->>'mode' is distinct from 'explore' or p_body->>'site' is distinct from 'oracle' or coalesce(p_body->>'keep', '') !~ '^orc_[a-z_0-9]{2,26}$' or jsonb_typeof(p_body->'ask_again'->'dates') is distinct from 'array' then
    raise exception 'only a kept Oracle look that names its dates can be added'; end if;
  select greatest(coalesce(max(seq), 99), 99) + 1 into n from orc_night_step where day = d;
  insert into orc_night_step (day, seq, name, body, refresh) values (d, n, left(p_name, 120), p_body, p_refresh);
  return n;
end $$;
revoke all on function public.orc_night_add(text, jsonb, text) from public, anon, authenticated;

-- What to do now. {do: 'nothing', why} | {do: 'wait', seconds} | {do: 'sign_in'} | {do: 'look', day, seq, name, body}
-- p_force = a person runs it by hand outside the morning hours.
create or replace function public.orc_night_next(p_force boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare s orc_night_state; st orc_night_step; age numeric; h int := extract(hour from now() at time zone 'America/Chicago'); recent timestamptz[];
begin
  select * into s from orc_night_state where id = 1 for update;
  if s.stopped then return jsonb_build_object('do', 'nothing', 'why', 'stopped: ' || coalesce(s.stop_reason, '')); end if;
  if not p_force and h not in (6, 7) then return jsonb_build_object('do', 'nothing', 'why', 'not the hour'); end if;
  if s.busy_until is not null and s.busy_until > now() then return jsonb_build_object('do', 'nothing', 'why', 'Oracle is busy: ' || coalesce(s.busy_by, '')); end if;
  if s.quiet_until is not null and s.quiet_until > now() then return jsonb_build_object('do', 'nothing', 'why', 'quiet for five minutes after a look that was cut'); end if;
  update orc_night_step set state = 'failed', finished_at = now(), note = coalesce(note, '') || ' | no answer came back' where state = 'doing' and started_at < now() - interval '6 minutes';
  -- one step at a time: while a look handed out has not come back, nothing else is handed out (the timer ticks every minute)
  if exists (select 1 from orc_night_step where state = 'doing') then return jsonb_build_object('do', 'nothing', 'why', 'a look is under way'); end if;
  select * into st from orc_night_step where state = 'todo' and day >= (now() at time zone 'America/Chicago')::date - 3 order by (seq >= 100), day, seq limit 1;      -- steps added by hand (100 and up) wait behind the night's own
  if not found then
    if exists (select 1 from orc_night_step where seq < 100 and state = 'failed' and tries >= 2 and day >= (now() at time zone 'America/Chicago')::date - 1) then
      update orc_night_state set stopped = true, stop_reason = 'a step failed twice', stopped_at = now(), updated_at = now() where id = 1;
      return jsonb_build_object('do', 'nothing', 'why', 'stopped: a step failed twice');
    end if;
    return jsonb_build_object('do', 'nothing', 'why', 'nothing left to read');
  end if;
  age := extract(epoch from now() - s.signed_in_at);
  if s.signed_in_at is null or age >= 960 then
    -- The two sign-in limits, whatever led here (a failed look never leads here: it does not touch signed_in_at):
    -- never inside 16 minutes of the last sign-in asked, and never a third within 30 minutes. The second one stops the night.
    recent := array(select t from unnest(s.sign_in_asked) t where t > now() - interval '30 minutes');
    if exists (select 1 from unnest(recent) t where t > now() - interval '16 minutes') then
      return jsonb_build_object('do', 'wait', 'seconds', 60, 'why', 'a sign-in was asked less than 16 minutes ago');
    end if;
    if coalesce(array_length(recent, 1), 0) >= 2 then
      update orc_night_state set stopped = true, stop_reason = 'a third sign-in within 30 minutes was wanted', stopped_at = now(), updated_at = now() where id = 1;
      return jsonb_build_object('do', 'nothing', 'why', 'stopped: a third sign-in within 30 minutes was wanted');
    end if;
    update orc_night_state set sign_in_asked = recent || now(), updated_at = now() where id = 1;
    return jsonb_build_object('do', 'sign_in');
  end if;
  if age > 700 then return jsonb_build_object('do', 'wait', 'seconds', ceil(960 - age)); end if;      -- the old session is about to end: no look now, no sign-in yet
  update orc_night_step set state = 'doing', tries = tries + 1, started_at = now() where day = st.day and seq = st.seq;
  return jsonb_build_object('do', 'look', 'day', st.day, 'seq', st.seq, 'name', st.name, 'body', st.body);
end $$;
revoke all on function public.orc_night_next(boolean) from public, anon, authenticated;

-- The sign-in came back. Not ok = stop: it is never tried again by itself.
create or replace function public.orc_night_signed_in(p_ok boolean, p_note text default null) returns void language sql security definer set search_path to 'public' as $$
  update orc_night_state set signed_in_at = case when p_ok then now() else signed_in_at end,
    stopped = stopped or not p_ok, stop_reason = case when p_ok then stop_reason else 'could not sign in: ' || left(coalesce(p_note, ''), 200) end,
    stopped_at = case when p_ok then stopped_at else now() end, updated_at = now() where id = 1 $$;
revoke all on function public.orc_night_signed_in(boolean, text) from public, anon, authenticated;

-- A look came back. p_trouble: null = fine or a plain failure; 'password', 'lockout', 'captcha', 'unusual' = stop now, never retried.
create or replace function public.orc_night_done(p_day date, p_seq int, p_ok boolean, p_note text default null, p_trouble text default null) returns jsonb language plpgsql security definer set search_path to 'public' set statement_timeout to '60s' as $$   -- the tidy step may need more than the API's 8 seconds when several days wait
declare st orc_night_step; out jsonb := null;
begin
  select * into st from orc_night_step where day = p_day and seq = p_seq;
  if not found then return jsonb_build_object('error', 'no such step'); end if;
  if p_trouble is not null then
    update orc_night_step set state = 'failed', finished_at = now(), note = left(coalesce(p_note, ''), 300) where day = p_day and seq = p_seq;
    update orc_night_state set stopped = true, stop_reason = left(p_trouble || ': ' || coalesce(p_note, ''), 300), stopped_at = now(), updated_at = now() where id = 1;
    return jsonb_build_object('stopped', p_trouble);
  end if;
  if not p_ok then
    update orc_night_step set state = 'failed', finished_at = now(), note = left(coalesce(p_note, ''), 300) where day = p_day and seq = p_seq;
    -- Oracle may still be working on the question of the look that was cut: nothing at all is asked for five minutes. (On Jan 1, 2027 a
    -- question asked again 90 seconds after a cut look came back about 1.8 times too high.) The failed step itself waits for the 7:00 pass.
    update orc_night_state set quiet_until = now() + interval '5 minutes', updated_at = now() where id = 1;
    return jsonb_build_object('failed', st.name, 'tries', st.tries);
  end if;
  update orc_night_step set state = 'done', finished_at = now(), note = left(coalesce(p_note, ''), 300) where day = p_day and seq = p_seq;
  -- the tidy step, one at a time, only the functions named here
  if st.refresh = 'orc_store_day16_refresh' then out := orc_store_day16_refresh();
  elsif st.refresh = 'orc_store_day_refresh' then out := orc_store_day_refresh();
  elsif st.refresh = 'orc_close_refresh' then out := orc_close_refresh();
  elsif st.refresh = 'orc_offer_day_refresh' then out := orc_offer_day_refresh();
  elsif st.refresh = 'orc_store_day_ops_refresh' then out := orc_store_day_ops_refresh();
  elsif st.refresh = 'orc_store_month_refresh' then out := orc_store_month_refresh();
  elsif st.refresh = 'orc_waste_refresh' then out := orc_waste_refresh();      -- pending/orc_waste.sql; no step names it before that is in
  end if;
  if p_seq < 100 and not exists (select 1 from orc_night_step where day = p_day and seq < 100 and state <> 'done') then
    update orc_night_state set last_ok_day = p_day, last_ok_at = now(), updated_at = now() where id = 1;
  end if;
  return jsonb_build_object('done', st.name, 'tidy', out);
end $$;
revoke all on function public.orc_night_done(date, int, boolean, text, text) from public, anon, authenticated;

-- A person, after signing in on Kernel by hand and seeing that Oracle is fine.
create or replace function public.orc_night_clear() returns void language sql security definer set search_path to 'public' as $$
  update orc_night_state set stopped = false, stop_reason = null, stopped_at = null, signed_in_at = null, updated_at = now() where id = 1 $$;
revoke all on function public.orc_night_clear() from public, anon, authenticated;

-- The timer's tick, every minute in the morning. It calls the one-step function only when there is something to do, so an idle morning
-- costs one small query a minute and no function call. p_force = a person runs the night by hand, whatever the hour.
create or replace function public.orc_night_tick(p_force boolean default false) returns bigint language plpgsql security definer set search_path to 'public' as $$
begin
  if not p_force and extract(hour from now() at time zone 'America/Chicago') not in (6, 7) then return null; end if;
  if exists (select 1 from orc_night_state s where s.id = 1 and (s.stopped or s.busy_until > now() or s.quiet_until > now())) then return null; end if;
  if not exists (select 1 from orc_night_step where (state in ('todo', 'doing') and day >= (now() at time zone 'America/Chicago')::date - 3) or (seq < 100 and state = 'failed' and tries >= 2 and day >= (now() at time zone 'America/Chicago')::date - 1)) then return null; end if;
  return public.night_call('oracle-night', jsonb_build_object('force', p_force), 170000);
end $$;
revoke all on function public.orc_night_tick(boolean) from public, anon, authenticated;

-- What the app reads (signed-in members only): is the nightly read healthy, and what did it do last.
create or replace function public.dunkin_orc_status() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (select jsonb_build_object('allowed', true, 'stopped', s.stopped, 'stop_reason', s.stop_reason, 'stopped_at', s.stopped_at, 'last_ok_day', s.last_ok_day, 'last_ok_at', s.last_ok_at,
          'busy', s.busy_until is not null and s.busy_until > now(),
          'last_day', (select max(day) from orc_night_step where seq < 100),
          'steps', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'state', state, 'tries', tries, 'finished_at', finished_at, 'note', note) order by seq), '[]') from orc_night_step where seq < 100 and day = (select max(day) from orc_night_step where seq < 100)))
        from orc_night_state s where s.id = 1) end $$;
revoke all on function public.dunkin_orc_status() from public, anon;
grant execute on function public.dunkin_orc_status() to authenticated;
