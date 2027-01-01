-- Adds only; deletes nothing. Switched on Jan 1, 2027 after one look by hand came back clean.
-- At 6:00 AM Central, from the 2nd to the 12th, orc_month_fill() adds up to four looks for the month just over behind the night's own steps;
-- orc-night-tick sends them. When every store that traded is on file it adds nothing. About 110 requests a month, five mornings.
-- To switch it off: select cron.alter_job((select jobid from cron.job where jobname = 'orc-month-fill'), active := false);
select cron.schedule('orc-month-fill', '0 11-13 2-12 * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 6 then public.orc_month_fill() end $$);
