-- Keeps What they bring and Add-ons fresh: 8:16 and 8:18 AM Central, after both morning reads and the forecast. Set for both UTC hours that can be 8 AM Central and run only in
-- the one that is. About a second and half a second.
select cron.schedule('kept-offers-bring', '16 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_offers_bring() end $$);
select cron.schedule('kept-addons', '18 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_addons() end $$);
