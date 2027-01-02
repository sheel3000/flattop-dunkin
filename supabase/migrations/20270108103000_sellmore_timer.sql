-- Selling more, each morning at 8:22 Central: after the items are added up (7:45 and every ten minutes), Profit > By menu item (8:17) and Add-ons (8:18), before What we'd do here (8:23) and To do (8:25). About 8 seconds.
-- Set for both UTC hours that can be 8 AM Central; runs only in the one that is. Reads our own tables, sends nothing.
select cron.schedule('kept-sellmore', '22 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_sellmore() end $$);
