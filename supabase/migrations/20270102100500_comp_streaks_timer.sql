-- Keeps Comp streaks fresh: about 7:45 AM Central, after both morning reads of Crunchtime (the last one starts at 7:20). Set for both UTC hours that can be 7 AM Central
-- and run only in the one that is, so it stays right when the clocks change. A few minutes after the other kept answers (:40, :45, :50), which take seconds.
select cron.schedule('kept-streaks', '47 12,13 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 7 then public.keep_streaks() end $$);
