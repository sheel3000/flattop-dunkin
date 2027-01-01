-- NOT APPLIED. The timer for the Supplyit morning read. Only after one full hand run has gone well (see docs/what_runs_by_itself.md, "Supplyit").
-- When it goes live, move it to supabase/migrations/20270102151000_sup_daily_timer.sql.
-- Every minute of the two UTC hours that can be 5 AM in Chicago, summer and winter; sup_daily() itself works only from 5:08 to 5:59 AM Central,
-- opens one run a day, sends nothing after 5:48, and gives up on its last request after 170 seconds, so before Crunchtime and Oracle start at 6:00.
-- Off: select cron.alter_job((select jobid from cron.job where jobname = 'supplyit-daily'), active := false);
select cron.schedule('supplyit-daily', '* 10,11 * * *', 'select public.sup_daily()');
