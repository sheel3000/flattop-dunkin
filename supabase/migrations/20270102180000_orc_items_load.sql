-- Adds only; deletes nothing. NOTHING STARTS HERE: no timer is set and no look is added until a person runs orc_items_start().
-- Donuts, Munchkins, fancies and the flavor lines by store and day from Oracle's "Menu Item Quantity Sold by Weekday" (report 315), for two
-- stretches: Feb 15 to Mar 28 and Jul 5 to Aug 15, 2026. One answer = one store, the seven days ending on the date asked. One look = one
-- store, one stretch (six answers). Every look goes through orc_night_add and orc_night_tick, so the same lock, sign-in limits, quiet minutes
-- and stop switch hold as for the night read. Nothing of the night read is changed here.

create table if not exists public.orc_items_day (
  location_code text not null, day date not null, family text not null, item text not null, qty numeric not null, raw_id bigint not null, read_at timestamptz not null,
  primary key (location_code, day, family, item));
alter table public.orc_items_day enable row level security;
comment on table public.orc_items_day is 'Pieces rung up by store, day and item, from Oracle report 315: bakery families only, Oracle''s own item names (Crunchtime spells the flavors otherwise). Days with none of an item have no row; whether the week was read is in orc_items_week.';

create table if not exists public.orc_items_week (
  location_code text not null, week_end date not null, pieces numeric[] not null, items int not null, raw_id bigint not null, read_at timestamptz not null,
  primary key (location_code, week_end));
alter table public.orc_items_week enable row level security;
comment on table public.orc_items_week is 'One row per answer filed. pieces = every item of the store added up, for each of the seven days ending week_end: for spotting a doubled day.';

create table if not exists public.orc_items_plan (
  id int generated always as identity primary key, location_code text not null, location_id text not null, week_ends date[] not null,
  state text not null default 'waiting' check (state in ('waiting', 'queued', 'done', 'failed')),
  step_day date, step_seq int, note text, done_at timestamptz, unique (location_code, week_ends));
alter table public.orc_items_plan enable row level security;

create table if not exists public.orc_items_load (
  id int primary key default 1 check (id = 1), is_on boolean not null default false, until timestamptz, last_raw bigint not null default 0,
  why text, refused boolean not null default false, started_at timestamptz, ended_at timestamptz);
insert into public.orc_items_load (id) values (1) on conflict (id) do nothing;
alter table public.orc_items_load enable row level security;
revoke all on public.orc_items_day, public.orc_items_week, public.orc_items_plan, public.orc_items_load from public, anon, authenticated;

-- One kept look into the two tables. An answer is filed only if it is the main part, asked for ONE store we know and ONE calendar date, and its
-- seven column headings are the seven weekdays ending on that date.
create or replace function public.orc_items_file(p_raw bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r record; j jsonb; code text; e date; rows jsonb; n int := 0; bad jsonb := '[]'::jsonb; why text;
begin
  for r in select w.pulled_at, t->>'text' as txt, t->>'sent' as sent from raw_pulls w, jsonb_array_elements(w.body->'texts') t where w.id = p_raw and w.site = 'oracle' and t->>'text' like '{"reportId":13150,%' loop
    -- what was sent is kept only up to its first 1,500 characters, so it is not read as JSON: the three parts needed stand near its start
    if r.sent !~ '"selectionSystemTypes":\[""\]' then continue; end if;      -- the page's own run for today, all stores together
    j := r.txt::jsonb; why := null; code := null; e := null;
    select location_code into code from orc_locations where location_id::text = substring(r.sent from '"locationIdList":\[\["([0-9]+)"\]\]');
    e := substring(r.sent from '"selectionValues":\[\["(\d{4}-\d{2}-\d{2})"\]\]')::date;
    rows := j#>'{topicReport,0,data,rawData}';
    if code is null or e is null then why := 'not one known store and one date';
    elsif jsonb_typeof(rows) is distinct from 'array' or jsonb_array_length(rows) = 0 then why := 'no rows';
    elsif exists (select 1 from generate_series(1, 7) k where trim(j#>>array['topicReport', '0', 'data', 'tableHeader', 'col-' || k]) is distinct from trim(to_char(e - 7 + k, 'FMDay'))) then why := 'the headings are not the seven days asked'; end if;
    if why is not null then bad := bad || jsonb_build_array(jsonb_build_array(code, e, why)); continue; end if;
    insert into orc_items_day as o (location_code, day, family, item, qty, raw_id, read_at)
      select code, e - 7 + k, trim(f#>>'{attr,col-0}'), trim(c#>>'{attr,col-0}'), sum((c#>>array['attr', 'col-' || k])::numeric), p_raw, r.pulled_at      -- two items can carry one name: added together
      from jsonb_array_elements(rows) f, jsonb_array_elements(f->'children') c, generate_series(1, 7) k
      where trim(f#>>'{attr,col-0}') in ('Donuts', 'Fancy', 'Bakery Modifier', 'Other Bakery', 'Muffins', 'Bagels') or c#>>'{attr,col-0}' ~* 'donut|munchkin'
      group by 2, 3, 4 having sum((c#>>array['attr', 'col-' || k])::numeric) <> 0
      on conflict (location_code, day, family, item) do update set qty = excluded.qty, raw_id = excluded.raw_id, read_at = excluded.read_at;
    insert into orc_items_week (location_code, week_end, pieces, items, raw_id, read_at)
      select code, e, array_agg(q.p order by q.k), (select count(*) from jsonb_array_elements(rows) f, jsonb_array_elements(f->'children') c), p_raw, r.pulled_at
      from (select k, sum((c#>>array['attr', 'col-' || k])::numeric) p from jsonb_array_elements(rows) f, jsonb_array_elements(f->'children') c, generate_series(1, 7) k group by k) q
      on conflict (location_code, week_end) do update set pieces = excluded.pieces, items = excluded.items, raw_id = excluded.raw_id, read_at = excluded.read_at;
    n := n + 1;
  end loop;
  return jsonb_build_object('weeks', n, 'not_filed', bad);
end $$;
revoke all on function public.orc_items_file(bigint) from public, anon, authenticated;

-- The end, whatever led to it: looks still waiting in the night's line are taken out of it (marked failed, never removed), the timer goes away.
create or replace function public.orc_items_end(p_why text, p_refused boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  update orc_night_step s set state = 'failed', finished_at = now(), note = 'not asked: the item load ended' from orc_items_plan p where p.state = 'queued' and s.day = p.step_day and s.seq = p.step_seq and s.state = 'todo';
  update orc_items_plan p set state = 'waiting', step_day = null, step_seq = null from orc_night_step s where p.state = 'queued' and s.day = p.step_day and s.seq = p.step_seq and s.tries = 0;
  update orc_items_load set is_on = false, why = left(p_why, 300), refused = refused or p_refused, ended_at = now() where id = 1;
  perform cron.unschedule(jobid) from cron.job where jobname = 'orc-items-tick';
  return jsonb_build_object('did', 'ended', 'why', p_why);
end $$;
revoke all on function public.orc_items_end(text, boolean) from public, anon, authenticated;

-- A person starts it, here or again after it ran out of time. It ends by itself at 3:05 AM Central at the latest (the last look is back by 3:10)
-- and cannot be started between 3:05 and 8:15 AM. A failed look is never asked again by itself. After a refusal it does not start again.
create or replace function public.orc_items_start(p_until timestamptz default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c timestamp := now() at time zone 'America/Chicago'; z timestamptz; s orc_night_state; l orc_items_load;
begin
  select * into l from orc_items_load where id = 1 for update; select * into s from orc_night_state where id = 1;
  if l.is_on then return jsonb_build_object('did', 'nothing', 'why', 'it is on already'); end if;
  if l.refused then return jsonb_build_object('did', 'nothing', 'why', 'Oracle refused it before: ' || coalesce(l.why, '')); end if;
  if c::time between time '03:05' and time '08:15' then return jsonb_build_object('did', 'nothing', 'why', 'not between 3:05 and 8:15 AM'); end if;
  if s.stopped then return jsonb_build_object('did', 'nothing', 'why', 'the Oracle read is stopped'); end if;
  if s.busy_until > now() or exists (select 1 from orc_night_step where state in ('todo', 'doing') and day >= c::date - 3) then return jsonb_build_object('did', 'nothing', 'why', 'Oracle is in use'); end if;
  if exists (select 1 from sup_reader where busy_until > now()) then return jsonb_build_object('did', 'nothing', 'why', 'Supplyit is being read'); end if;
  z := ((case when c::time < time '03:05' then c::date else c::date + 1 end) + time '03:05') at time zone 'America/Chicago';
  -- the donut stores Oracle knows; first the stretches whose donut orders are on file, for the newer stretch first
  insert into orc_items_plan (location_code, location_id, week_ends)
    select g.location_code, g.location_id::text, w.ends
    from sup_stores d join orc_locations g on g.location_code = d.code
    cross join (values (1, array['2026-07-11', '2026-07-18', '2026-07-25', '2026-08-01', '2026-08-08', '2026-08-15']::date[]), (2, array['2026-02-21', '2026-02-28', '2026-03-07', '2026-03-14', '2026-03-21', '2026-03-28']::date[])) w(o, ends)
    order by (select count(distinct x.day) from sup_order_lines x where x.location_code = g.location_code and x.day between w.ends[1] - 6 and w.ends[6]) >= 36 desc, w.o, g.location_code
    on conflict (location_code, week_ends) do nothing;
  update orc_items_load set is_on = true, until = least(coalesce(p_until, z), z), why = null, started_at = now(), ended_at = null, last_raw = case when l.last_raw = 0 then (select coalesce(max(id), 0) from raw_pulls) else l.last_raw end where id = 1;
  perform cron.schedule('orc-items-tick', '20 seconds', 'select public.orc_items_tick()');
  return jsonb_build_object('did', 'started', 'looks', (select count(*) from orc_items_plan where state = 'waiting'), 'until', least(coalesce(p_until, z), z) at time zone 'America/Chicago');
end $$;
revoke all on function public.orc_items_start(timestamptz) from public, anon, authenticated;

create or replace function public.orc_items_tick() returns jsonb language plpgsql security definer set search_path to 'public' set statement_timeout to '60s' as $$
declare l orc_items_load; s orc_night_state; p record; w record; f jsonb; n int; ahead int; c timestamp := now() at time zone 'America/Chicago';
begin
  if not pg_try_advisory_xact_lock(hashtext('orc_items')) then return jsonb_build_object('did', 'nothing', 'why', 'another tick is at work'); end if;
  select * into l from orc_items_load where id = 1;
  if not l.is_on then return orc_items_end(coalesce(l.why, 'it was not on')); end if;
  -- 1. what came back: file it, then judge each look by the weeks that are really on file
  for w in select id from raw_pulls where id > l.last_raw and site = 'oracle' and what = 'orc_wkitems' order by id limit 2 loop
    f := orc_items_file(w.id); update orc_items_load set last_raw = w.id where id = 1;
  end loop;
  for p in select q.*, t.state as st, t.note as said, t.started_at as asked from orc_items_plan q join orc_night_step t on t.day = q.step_day and t.seq = q.step_seq where q.state = 'queued' and t.state in ('done', 'failed') order by q.id loop
    select count(*) into n from orc_items_week k where k.location_code = p.location_code and k.week_end = any (p.week_ends) and k.read_at >= p.asked;
    update orc_items_plan set state = case when p.st = 'done' and n = cardinality(p.week_ends) then 'done' else 'failed' end, note = left(n || ' of ' || cardinality(p.week_ends) || ' weeks; ' || coalesce(p.said, ''), 200), done_at = now() where id = p.id;
  end loop;
  -- 2. the stop rules. A refusal, a sign-in page or a captcha has already stopped every Oracle read (orc_night_state): over, no second try
  select * into s from orc_night_state where id = 1;
  if s.stopped then return orc_items_end('Oracle was stopped: ' || coalesce(s.stop_reason, ''), true); end if;
  if (select count(*) from orc_items_plan where state = 'failed' and done_at >= l.started_at) >= 2 then return orc_items_end('two looks did not bring every week'); end if;
  if now() >= l.until or c::time between time '03:05' and time '08:15' then
    if exists (select 1 from orc_items_plan q join orc_night_step t on t.day = q.step_day and t.seq = q.step_seq where q.state = 'queued' and t.state = 'doing') then
      update orc_night_step t set state = 'failed', finished_at = now(), note = 'not asked: out of time' from orc_items_plan q where q.state = 'queued' and t.day = q.step_day and t.seq = q.step_seq and t.state = 'todo';
      update orc_items_plan q set state = 'waiting', step_day = null, step_seq = null from orc_night_step t where q.state = 'queued' and t.day = q.step_day and t.seq = q.step_seq and t.tries = 0;
      return jsonb_build_object('did', 'waits', 'why', 'the last look is still out');
    end if;
    return orc_items_end('out of time; start it again for the rest');
  end if;
  if not exists (select 1 from orc_items_plan where state in ('waiting', 'queued')) then return orc_items_end('all read'); end if;
  if exists (select 1 from sup_reader where busy_until > now()) then return jsonb_build_object('did', 'waits', 'why', 'Supplyit is being read'); end if;
  -- 3. never more than two looks in the line: they follow each other by themselves after one that went well
  select count(*) into ahead from orc_items_plan q join orc_night_step t on t.day = q.step_day and t.seq = q.step_seq where q.state = 'queued' and t.state = 'todo';
  for p in select * from orc_items_plan where state = 'waiting' order by id limit greatest(2 - ahead, 0) loop
    n := orc_night_add('items by weekday ' || p.location_code || ', to ' || p.week_ends[6], jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_wkitems',
      'urls', jsonb_build_array('https://simphony-home.dunk.oraclerestaurants.com/portal/?root=reports&reports=myReports&myReports=reportGroup&reportGroup=315'), 'values', jsonb_build_array('reports/generate'), 'settle', 12000,
      'ask_again', jsonb_build_object('dates', to_jsonb(p.week_ends), 'locations', jsonb_build_array(p.location_id), 'only', jsonb_build_array('MenuItemQtyByWeekday_MainRpt'), 'type', 1, 'system', '', 'partial', true, 'pause', 2500, 'margin', 1.2)), null);
    update orc_items_plan set state = 'queued', step_day = c::date, step_seq = n where id = p.id;
  end loop;
  -- a nudge only when nothing is out and none is on its way; orc_night_next holds the limits
  if exists (select 1 from orc_night_step where state = 'doing') or s.busy_until > now() or s.quiet_until > now() or exists (select 1 from net.http_request_queue q where q.url like '%/oracle-night' or q.url like '%/site-look') then
    return jsonb_build_object('did', 'waits', 'why', 'a look is out, or quiet minutes'); end if;
  if extract(epoch from now() - s.signed_in_at) between 700 and 960 or exists (select 1 from unnest(s.sign_in_asked) a where a > now() - interval '16 minutes' and (s.signed_in_at is null or s.signed_in_at < a)) then
    return jsonb_build_object('did', 'waits', 'why', 'for the next sign-in'); end if;
  return jsonb_build_object('did', 'asked', 'call', orc_night_tick(true));
end $$;
revoke all on function public.orc_items_tick() from public, anon, authenticated;

-- Where it stands, and the days that look doubled or missing: every item of a store-day per check (Oracle's own checks, from the Order Channel
-- report, which is not doubled), against that store's middle day in the same stretch.
create or replace function public.orc_items_status() returns jsonb language sql stable security definer set search_path to 'public' as $$
  with d as (select w.location_code c, w.week_end - 7 + k as day, w.week_end > date '2026-06-01' as late, w.pieces[k] p, o.checks from orc_items_week w cross join generate_series(1, 7) k left join orc_store_day o on o.location_code = w.location_code and o.day = w.week_end - 7 + k),
       m as (select c, late, percentile_cont(0.5) within group (order by p / checks) mid from d where checks > 0 and p > 0 group by 1, 2)
  select jsonb_build_object('load', (select to_jsonb(l) from orc_items_load l where id = 1), 'looks', (select jsonb_object_agg(state, n) from (select state, count(*) n from orc_items_plan group by 1) x),
    'failed', (select jsonb_agg(jsonb_build_array(location_code, week_ends[6], note)) from orc_items_plan where state = 'failed'), 'store_days', (select count(*) from d),
    'odd', (select jsonb_agg(jsonb_build_array(d.c, d.day, d.p, d.checks, round((d.p / nullif(d.checks, 0) / m.mid)::numeric, 2)) order by d.c, d.day) from d left join m using (c, late) where (coalesce(d.checks, 0) > 0) is distinct from (d.p > 0) or (d.checks > 0 and d.p / d.checks / m.mid not between 0.6 and 1.6))) $$;
revoke all on function public.orc_items_status() from public, anon, authenticated;
