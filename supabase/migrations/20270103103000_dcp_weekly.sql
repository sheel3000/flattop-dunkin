-- National DCP's bill list once a week, Mondays at 4:00 AM Central, instead of every day (Sheel, Jan 2, 2027): its sign-in doesn't last, and
-- Crunchtime already brings the orders every morning. A read started by hand can be any day: its own timer moves it on and goes away when it ends.
do $do$ declare s text; a text; begin
  s := pg_get_functiondef('public.dcp_daily()'::regprocedure); a := 'if t < time ''04:00'''; if position(a in s) = 0 then raise exception 'dcp_daily has changed'; end if;
  execute replace(s, a, 'if extract(isodow from d) <> 1 or t < time ''04:00''');
  s := pg_get_functiondef('public.dcp_daily_start(text)'::regprocedure); a := 'return jsonb_build_object(''ok'', true, ''run'', rid);'; if position(a in s) = 0 then raise exception 'dcp_daily_start has changed'; end if;
  execute replace(s, a, 'if p_how = ''hand'' then perform cron.schedule(''dcp-hand'', ''* * * * *'', ''select public.dcp_daily_tick()''); end if; ' || a);
  s := pg_get_functiondef('public.dcp_daily_end(bigint, text, boolean)'::regprocedure); a := 'return jsonb_build_object(''say'', ''done'''; if position(a in s) = 0 then raise exception 'dcp_daily_end has changed'; end if;
  execute replace(s, a, 'if exists (select 1 from cron.job where jobname = ''dcp-hand'') then perform cron.unschedule(''dcp-hand''); end if; ' || a);
  s := pg_get_functiondef('public.dunkin_dcp_status()'::regprocedure); a := '''late'', on_ and t::time > time ''05:05'' and t::date >= date ''2027-01-03'''; if position(a in s) = 0 then raise exception 'dunkin_dcp_status has changed'; end if;
  execute replace(s, a, '''old'', (select t::date - (max(loaded_at) at time zone ''America/Chicago'')::date > 7 from dcp_invoices), ''late'', on_ and extract(isodow from t) = 1 and t::time > time ''05:05''');
end $do$;
select cron.alter_job((select jobid from cron.job where jobname = 'dcp-daily'), schedule := '* 9-12 * * 1');
