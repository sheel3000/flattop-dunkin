-- Google reviews, part 3: the timer, written and left OFF. Additive: one function, one name added to night_call's fixed list, one timer switched off.
-- To switch it on, once MONID_API_KEY is in the project's function secrets and reviews-pull is deployed:
--     select cron.alter_job((select jobid from cron.job where jobname = 'reviews-read'), active := true);
-- To read every store once, now (about $0.02):   select public.gr_read_now(true);
do $do$
declare v_def text := pg_get_functiondef('public.night_call(text, jsonb, integer)'::regprocedure);
begin
  -- only the list changes, whatever else the function says by now
  if v_def not like '%''reviews-pull''%' then
    if v_def !~ 'p_function not in \((''[a-z-]+'',? ?)+\)' then raise exception 'night_call no longer has the list this expects: add reviews-pull by hand'; end if;
    execute regexp_replace(v_def, '(p_function not in \((''[a-z-]+'',? ?)+)\)', '\1, ''reviews-pull'')');
  end if;
end
$do$;

-- Ask for a reading. p_all false: the third of the stores whose turn it is. Sends nothing when no store is due or a reading is under way.
create or replace function public.gr_read_now(p_all boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare n integer; v_id bigint;
begin
  perform pg_advisory_xact_lock(74260190);
  if exists (select 1 from public.gr_runs r where r.status = 'running' and r.started_at > now() - interval '15 minutes') then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'a reading is under way'); end if;
  select count(*) into n from public.gr_due(p_all);
  if n = 0 then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'no store is due'); end if;
  v_id := public.night_call('reviews-pull', jsonb_build_object('all', p_all), 300000);
  return jsonb_build_object('ok', true, 'stores', n, 'request', v_id);
end
$function$;

-- What the timer runs, at ten and eleven UTC: one of them is 5 AM in Chicago, summer and winter. Once a day, clear of the 6 and 7 AM Crunchtime reads.
create or replace function public.gr_nightly()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_day timestamptz := date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago';
begin
  if extract(hour from now() at time zone 'America/Chicago')::integer <> 5 then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'it is not that hour in Chicago'); end if;
  if exists (select 1 from public.gr_runs r where r.started_at >= v_day and r.status <> 'failed') then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'already read today'); end if;
  return public.gr_read_now(false);
end
$function$;
revoke all on function public.gr_read_now(boolean), public.gr_nightly() from public, anon, authenticated;
grant execute on function public.gr_read_now(boolean), public.gr_nightly() to service_role;

-- made and switched off in the same step, so it never runs before the key is there
do $do$
begin
  if not exists (select 1 from cron.job j where j.jobname = 'reviews-read') then
    perform cron.alter_job(cron.schedule('reviews-read', '5 10,11 * * *', 'select public.gr_nightly()'), active := false);
  end if;
end
$do$;
