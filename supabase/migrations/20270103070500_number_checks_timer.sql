-- The morning check at 8:27 AM Central, after the last kept answer (8:22) and before people look. Each job is set for both UTC hours that can be the right one.
-- It asks again at 9:27, 10:27 and 11:27 only while something is off or not in yet, so a late read turns a red line green by itself. About a tenth of a second.
-- Off: select cron.alter_job((select jobid from cron.job where jobname = 'number-checks'), active := false);
select cron.schedule('number-checks', '27 13-17 * * *', $$ select public.number_checks_keep() $$);
