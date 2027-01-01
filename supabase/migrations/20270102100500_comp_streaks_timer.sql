-- Keeps Comp streaks fresh: after each of the two morning reads of Crunchtime, next to the other kept answers (12:40, 12:45 and 12:50 UTC).
select cron.schedule('kept-streaks', '55 12,13 * * *', $$select public.keep_streaks();$$);
