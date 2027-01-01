-- Weather, part 3: the timers, and one fix. Applied Jan 1, 2027, before part 2 (20270102041000), which is not applied yet.
-- Until part 2 is in, the Monday timer finds no wx_effects_refresh() and fails with a line in cron.job_run_details. It touches nothing.
-- The fix: pg_net sends in turns, and a turn can take minutes while another load is long. An ask still waiting in its queue is not lost, so wx_step() must not send it again.
do $do$
declare v_def text := pg_get_functiondef('public.wx_step()'::regprocedure); v_old constant text := 'if a.sent_at < now() - interval ''5 minutes'' then'; v_new constant text := 'if a.sent_at < now() - interval ''5 minutes'' and not exists (select 1 from net.http_request_queue q where q.id = a.request) then';
begin
  if position(v_new in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'wx_step no longer has the line this expects: add the queue check by hand'; end if;
  execute replace(v_def, v_old, v_new);
end
$do$;
-- 4:30 to 4:59 AM Central, every day, before the Google and Crunchtime reads (nine and ten UTC: one of them is 4 AM in Chicago, summer and winter). Off: select cron.alter_job((select jobid from cron.job where jobname = 'weather-night'), active := false);
-- Mondays, 9:10 or 8:10 AM Central, after the morning's sales: the effects are worked out again.
do $do$
begin
  if not exists (select 1 from cron.job j where j.jobname = 'weather-night') then perform cron.schedule('weather-night', '30-59 9,10 * * *', 'select public.wx_nightly()'); end if;
  if not exists (select 1 from cron.job j where j.jobname = 'weather-effects') then perform cron.schedule('weather-effects', '10 14 * * 1', 'select public.wx_effects_refresh()'); end if;
end
$do$;
