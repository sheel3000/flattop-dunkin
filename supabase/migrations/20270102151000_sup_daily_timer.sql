-- The timer for the Supplyit morning read. First morning: Sunday, January 3, 2027 (January 2 is left to the first automatic Crunchtime and Oracle reads).
-- Every minute of the two UTC hours that can be 5 AM in Chicago, summer and winter; sup_daily() itself works only from 5:08 to 5:59 AM Central, opens one run a day and sends nothing after 5:48.
-- Off: select cron.alter_job((select jobid from cron.job where jobname = 'supplyit-daily'), active := false);
select cron.schedule('supplyit-daily', '* 10,11 * * *', $$ select case when (now() at time zone 'America/Chicago')::date >= date '2027-01-03' then public.sup_daily() end $$);
-- "late" on Settings > Data: not before the timer's first morning
do $do$
declare v text := pg_get_functiondef('public.dunkin_supplyit_status()'::regprocedure); a constant text := '(select min(started_at) from sup_daily_runs) < now() - interval ''1 day'''; b constant text := 't::date >= date ''2027-01-03''';
begin
  if position(b in v) > 0 then return; end if;
  if position(a in v) = 0 then raise exception 'dunkin_supplyit_status is not as this expects'; end if;
  execute replace(v, a, b);
end $do$;
