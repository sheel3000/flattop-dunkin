-- Each morning at 7:52 Central, after the register days (7:45, kept-donuts): the test for the newest days, suggestions for the next six days, and the score. Set for both UTC hours that can be 7 AM Central, and run only in the one that is.
-- It reads what is on file and writes its own tables. It sends and orders nothing.
select cron.schedule('kept-suggest', '52 12,13 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 7 then public.keep_donut_suggestions() end $$);
