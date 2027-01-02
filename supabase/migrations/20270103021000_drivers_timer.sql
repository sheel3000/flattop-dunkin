-- What drives sales is worked out once a morning, 8:19 AM Central, after the findings (7:40) it reads. By hand: select public.keep_drivers();
select cron.schedule('kept-drivers', '19 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_drivers() end $$);

-- What only Bud, or Crunchtime, can say
insert into public.store_questions (seed, kind, stores, question, why) values
  ('drive-timer', 'visits', '{}', 'Do the stores have a drive-thru timer, and can we get its report?', 'No drive-thru time is on file. Oracle only knows how long an order stays on the kitchen screen, and at nearly every store that is how late someone clears it. A timer would show if slow lanes lose visits.'),
  ('menu-price-dates', 'prices', '{}', 'When did menu prices last go up, by how much, and who sets them?', 'The same items cost the same from September 14 to December 31, 2026 at the 46 stores with items on file, and prices before that are not on file. With the dates we could see what guests did after each rise.'),
  ('check-count', 'data', '{}', 'Can Crunchtime say what changed in its daily count of checks around February 23, 2026?', 'From that week it leaves out more checks than before, most of all on free coffee and free donut days. Against a year ago it makes visits look about 3 points worse than Oracle does.'),
  ('night-work', 'hour', array['306321', '344422', '350816', '355183', '356841', '358568'], 'What work gets done between midnight and 4 AM here, such as prep, cleaning or deliveries?', 'Sales in those hours pay for one person, not for two at most of these stores. Work that has to be done anyway changes that.')
on conflict (seed) do nothing;
select public.keep_drivers();
