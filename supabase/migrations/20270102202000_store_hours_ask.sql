-- Every morning at 7:35, 7:38 on a slow one: after the sales hours are in and before the findings (7:40), the forecast (7:48) and Money back (7:50) read it.
-- Two times in UTC, one for each half of the year; the function looks at the clock in Chicago and does nothing at the wrong one or when the morning is kept.
select cron.schedule('store-hours', '35,38 12,13,14 * * *', $$select public.store_hours_morning()$$);

-- What only the owner and the person who schedules can say. The stores come from the hours on file, so this runs after the first morning is kept. The list to check is on Stores > Hours
insert into public.store_questions (seed, kind, stores, question, why, who)
select v.seed, v.kind, v.stores, v.question, v.why, 'Bud and Tarek' from (
  select 'hours-night' as seed, 'hour' as kind, a.c as stores, 'Are these stores open 24 hours every day? At night, is it the drive-thru only, and how many people must be on?' as question,
    'They ring up in all 24 hours on most days. The schedule keeps one person on in every open hour. If the rule is two overnight, it needs to know.' as why
    from (select array_agg(q.code order by q.code) as c from (select code from public.store_hours group by 1 having bool_and(all_day)) q) a where cardinality(a.c) > 1
  union all select 'hours-posted', 'hour', '{}'::text[], 'Do the hours on Stores > Hours match the hours on each door?',
    'They are worked out from when each store rings up. Nobody has given us the posted hours, so a store that opens well before its first sale looks later than it is.'
  union all select 'hours-early-' || c.code, 'other', array[c.code], 'Is this store meant to close in the afternoon now?',
    'It rang up until about ' || insight_clock(c.was::int) || ' before ' || to_char(c.day, 'FMMonth FMDD') || ', and until about ' || insight_clock(c.became::int) || ' since.'
    from public.store_hours_changes c where c.what = 'closes' and c.became between 12 and 17 and c.was - c.became >= 2) v
where not exists (select 1 from public.store_questions q where q.seed = v.seed);
