-- every minute from 3:00 to 6:59 AM Central in winter; the function itself only opens a run between 4:00 and 4:15. Done before the weather read at 4:30. Sheel said yes Jan 2, 2027.
-- Off: select cron.alter_job((select jobid from cron.job where jobname = 'dcp-daily'), active := false);
select cron.schedule('dcp-daily', '* 9-12 * * *', $$ select public.dcp_daily() $$);
