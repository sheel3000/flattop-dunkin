-- Adds one function and a timer that takes itself away; deletes nothing. Order types by store for older months (November and December 2025),
-- four stores a look, through the night read's own door (orc_night_add, orc_night_tick): same lock, sign-in limits, quiet minutes, stop switch.
-- Never between 3:00 and 8:15 AM Central. Ends by itself: all read, Oracle stopped, eight failed looks, or the time. Start again with
--   select cron.schedule('orc-month-back', '20 seconds', $$select public.orc_month_back()$$);
create or replace function public.orc_month_back(p_periods text[] default array['2025-12', '2025-11']) returns jsonb language plpgsql security definer set search_path to 'public' set statement_timeout to '60s' as $$
declare s orc_night_state; c timestamp := now() at time zone 'America/Chicago'; p text; locs text[]; names int; why text; r text;
begin
  if not pg_try_advisory_xact_lock(hashtext('orc_month_back')) then return jsonb_build_object('did', 'nothing'); end if;
  select * into s from orc_night_state where id = 1;
  if s.stopped then why := 'Oracle is stopped'; elsif c::time between time '03:00' and time '08:15' then why := 'not between 3:00 and 8:15 AM';
  elsif (select count(*) from orc_night_step where name like 'back %' and state = 'failed' and started_at > now() - interval '12 hours') >= 8 then why := 'eight looks failed'; end if;
  if why is null then
    -- a look cut short still brought some stores: file them
    if exists (select 1 from orc_night_step where name like 'back %' and state = 'failed' and finished_at > now() - interval '45 seconds') then perform orc_store_month_refresh(); end if;
    if not exists (select 1 from orc_night_step where name like 'back %' and state in ('todo', 'doing')) then
      foreach p in array p_periods loop
        select (array_agg(l.location_id::text order by l.location_code))[1:4], count(*) into locs, names from orc_locations l join ct_locations k on k.code = l.location_code and k.active and k.code <> '000000'
          where exists (select 1 from orc_store_month_sales m where m.location_code = l.location_code and m.period = p and m.net > 0) and not exists (select 1 from orc_store_month o where o.location_code = l.location_code and o.period = p and o.kind = 'order_type');
        exit when names > 0;
      end loop;
      if coalesce(names, 0) = 0 then why := 'all read';
      else
        r := p || '-01..' || ((p || '-01')::date + interval '1 month' - interval '1 day')::date;
        perform orc_night_add('back ' || p || ': order types, ' || cardinality(locs) || ' stores', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_parts_' || replace(p, '-', '_'), 'urls', jsonb_build_array('https://simphony-home.dunk.oraclerestaurants.com/portal/?root=reports&reports=myReports&myReports=reportGroup&reportGroup=2'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
          'ask_again', jsonb_build_object('dates', jsonb_build_array(r), 'only', jsonb_build_array('DailyOperations_OrderType'), 'type', 2, 'system', '', 'span', 'star', 'locations', to_jsonb(locs), 'each_location', true, 'partial', true, 'pause', 1500, 'margin', 1.2, 'max', 12)), 'orc_store_month_refresh');
      end if;
    end if;
  end if;
  if why is not null then
    update orc_night_step set state = 'failed', finished_at = now(), note = 'not asked: ' || why where name like 'back %' and state = 'todo';
    perform cron.unschedule(jobid) from cron.job where jobname = 'orc-month-back'; return jsonb_build_object('did', 'ended', 'why', why);
  end if;
  if exists (select 1 from orc_night_step where state = 'doing') or s.busy_until > now() or s.quiet_until > now() or exists (select 1 from sup_reader where busy_until > now()) or exists (select 1 from net.http_request_queue q where q.url like '%/oracle-night' or q.url like '%/site-look') then return jsonb_build_object('did', 'waits'); end if;
  if extract(epoch from now() - s.signed_in_at) between 700 and 960 or exists (select 1 from unnest(s.sign_in_asked) a where a > now() - interval '16 minutes' and (s.signed_in_at is null or s.signed_in_at < a)) then return jsonb_build_object('did', 'waits for the next sign-in'); end if;
  return jsonb_build_object('did', 'asked', 'call', orc_night_tick(true));
end $$;
revoke all on function public.orc_month_back(text[]) from public, anon, authenticated;
-- the six-store looks asked tonight are too long for a whole month: taken out of the line, marked, kept
update public.orc_night_step set state = 'failed', finished_at = now(), note = 'not asked: replaced by looks of four stores' where name like 'month 2025-12: order types%' and state = 'todo';
select cron.schedule('orc-month-back', '20 seconds', $$select public.orc_month_back()$$);
