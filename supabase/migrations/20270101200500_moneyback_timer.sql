-- Works Money back out again each morning, ten minutes after the other kept answers (see 20270101184000_kept_sellthrough.sql).
-- 12:50 and 13:50 UTC, so it is 7:50 AM Central summer and winter; running twice changes nothing. Apply after 20270101200000_dunkin_moneyback.sql.
select cron.schedule('kept-moneyback', '50 12,13 * * *', $$select public.keep_moneyback();$$);
