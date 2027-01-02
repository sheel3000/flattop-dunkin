-- Changes one function of the Oracle item load; deletes nothing. Everything else in it is as it was in 20270102180000.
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
  -- 1b. a slow answer is not a refusal: when a look of six ran out of time after at least one week came in, the weeks that came are kept and the
  -- missing ones are asked once more, as a look of their own at the end of the line. A short look that runs short again stays failed.
  for p in select q.*, (select array_agg(e order by e) from unnest(q.week_ends) e where not exists (select 1 from orc_items_week k where k.location_code = q.location_code and k.week_end = e)) as missing
           from orc_items_plan q where q.state = 'failed' and q.note like '%out of time before%' and cardinality(q.week_ends) = 6 and q.done_at >= l.started_at loop
    if cardinality(p.missing) between 1 and 5 then
      insert into orc_items_plan (location_code, location_id, week_ends) values (p.location_code, p.location_id, p.missing) on conflict (location_code, week_ends) do nothing;
      update orc_items_plan set state = 'done', note = left('slow: ' || cardinality(p.missing) || ' week(s) asked again on their own; ' || coalesce(note, ''), 200) where id = p.id;
    end if;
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
    n := orc_night_add('items by weekday ' || p.location_code || ', to ' || p.week_ends[cardinality(p.week_ends)], jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_wkitems',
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
