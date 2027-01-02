-- What we'd do at each store: worked out again each morning at 8:23 Central, after the kept answers it reads (findings 7:40, donuts 7:45) and before To do (8:25).
select cron.schedule('kept-store-read', '23 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_store_read() end $$);
