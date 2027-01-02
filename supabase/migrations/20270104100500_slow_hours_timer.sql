-- FIND MONEY > SLOW HOURS: read again each Monday at 8:26 AM Central. One new timer, nothing else. Each run adds a row to slow_hours_kept, about 15 KB, and changes none.
select cron.schedule('kept-slow-hours', '26 13,14 * * 1', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.slow_hours_keep() end $$);
