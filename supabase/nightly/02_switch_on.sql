-- THE SWITCH.  NOT RUN.  Run it only after 01_night_read.sql is in, the three functions ask night_gate_ok, and one pass was run by hand
-- and looked at:   select public.ct_nightly('six', true);   then   select public.ct_night_status();   a few times.
--
-- pg_cron counts in UTC. Six in the morning in Chicago is 12:00 UTC in winter and 11:00 UTC in summer, so each pass is asked for at
-- both hours, and again ten and twenty minutes later in case the database was busy or an earlier pass was still at work.
-- ct_nightly itself looks at the Chicago clock and does nothing unless it is that hour there, and nothing twice for one day.
select cron.schedule('ct-night-six',   '0,10,20 11,12 * * *', $$select public.ct_nightly('six')$$);     -- 6:00, 6:10, 6:20 Central
select cron.schedule('ct-night-seven', '0,10,20 12,13 * * *', $$select public.ct_nightly('seven')$$);   -- 7:00, 7:10, 7:20 Central

-- To switch off again (nothing is lost; rows already queued are still worked off by the tick, or stop them by hand):
--   select cron.unschedule('ct-night-six'); select cron.unschedule('ct-night-seven');
