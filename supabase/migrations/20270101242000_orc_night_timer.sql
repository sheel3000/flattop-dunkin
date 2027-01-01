-- Adds only; deletes nothing. The timer of the nightly Oracle read, switched on Jan 1, 2027 after a clean run by hand for Dec 31, 2026.
-- The owner approved an automatic daily read at 6:00 AM Central with a 7:00 second pass, signing in by itself through Kernel.
-- orc-night-plan makes the plan for the finished day before at 6:00 and puts a once-failed step back at 7:00. orc-night-tick, every
-- minute, sends the next step; it only acts when the Central clock says 6 or 7 and only when there is something to read (the three UTC
-- hours hold those two Central hours in winter and in summer time).
-- Beside it: reviews 5:05, Crunchtime 6:00 and 7:00, kept answers 7:40 to 7:50. Nothing is shared but the database's outgoing calls, and
-- oracle-night answers those at once, so it holds nobody up.
-- To switch it off: select cron.alter_job((select jobid from cron.job where jobname = 'orc-night-tick'), active := false);  and the same for 'orc-night-plan'.
select cron.schedule('orc-night-plan', '0 11-13 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') in (6, 7) then public.orc_night_plan() end $$);
select cron.schedule('orc-night-tick', '1-59 11-13 * * *', $$ select public.orc_night_tick() $$);
