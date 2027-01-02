-- Profit by menu item, kept each morning at 8:17 Central, a minute after the offers sums and before the add-ons.
-- Two hours are listed because the clock here is UTC; the check lets only the 8 AM Central one through.
select cron.schedule('kept-itemprofit', '17 13,14 * * *', $$
  select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_item_profit() end
$$);
