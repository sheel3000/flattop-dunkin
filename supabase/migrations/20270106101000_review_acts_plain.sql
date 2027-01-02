-- What to fix, from reviews, as plain fields: one row for each store and topic, for the store plans and whatever reads them later. Counts, a trend and fixed steps. No words of a review, no review ids, no guest and no employee.
-- The steps are written in app/src/dunkin/reviews/acts.ts and copied here by tools/review_steps_sql.ts: change them there. app/test/reviewacts.test.ts checks the two agree.
create or replace function public.review_steps() returns table (topic text, name text, title text, steps text[]) language sql immutable set search_path to '' as $$ values
  ('people', 'Rude or poor service', 'Talk to the crew about how guests are treated', array['Read the reviews first. Then ask the shift what happened, before you say what you think.',
    'Agree on three things with everyone: look up and say hello, say how long it will take, say thank you.',
    'Work the counter or the window yourself for 15 minutes at the time of day these were written. Tell people what they did well, too.']),
  ('wait', 'Slow service', 'Cut the wait in the busiest hour', array['In the busiest hour, time ten guests from order to hand-off. Write it down.',
    'See where they stand still: the speaker, the drinks or the oven. For that hour, move one person there from a quieter job. Same total hours.',
    'Before the rush, fill cups, lids, ice and bagels. If it will be long, say so right away.']),
  ('order', 'Wrong or missing items', 'Check every order before it goes out', array['Read every order back, with size, milk and sugar.',
    'Before the bag is handed over, one person looks inside and counts it against the ticket.',
    'For a week, write down each order that comes back and what was wrong. Start with what comes up most.']),
  ('food', 'Stale, cold or burnt food', 'Stop stale, cold or burnt food', array['At open, mid-morning and 2 PM, check the times in the case and the warmer. Take out what is past its time.',
    'Run one sandwich through the oven and check the middle is hot. If it burns, clean the oven and check its setting.',
    'In slow hours, toast and heat to order, not ahead.']),
  ('drink', 'Drink not right', 'Taste and measure the drinks', array['Taste one hot and one iced coffee at open and at 2 PM.',
    'Watch five drinks being made against the recipe card: ice, sugar, swirls and shots.',
    'Put out fresh coffee on time, and clean the brewers and the ice bin every night.']),
  ('out', 'Out of stock', 'Find out what runs out, and when', array['For a week, write down what runs out and at what time.',
    'For each one, ask: was too little ordered, or was it baked or thawed too late?',
    'Change the order or the bake time for that item only, not the whole order.']),
  ('money', 'Charges, prices or refunds', 'Go over charges and refunds', array['Check that the menu boards match the register, extras too.',
    'Where a guest gives the day, look the sale up at the register and see what was charged.',
    'Make sure someone on every shift can fix a charge on the spot, and that guests are offered a receipt.']),
  ('app', 'App, coupons or mobile orders', 'Get app orders right and on time', array['Place a mobile order yourself. Time it, and see what goes wrong.',
    'At the start of each shift, check that app orders come through and someone is watching for them.',
    'Keep one place for app orders, names facing out. Turn off an item in the app when it runs out.']),
  ('clean', 'Not clean', 'Walk the store the way a guest does', array['Walk in like a guest: lot, door, tables, floor, restroom, counter. Write down what you see.',
    'On every shift, have someone check the restroom and the lobby every two hours.',
    'Look again at the time of day these were written.']),
  ('hours', 'Closed or turned away', 'Be open when Google says the store is open', array['Check that the hours on Google, in the app and on the door say the same.',
    'Look at the first and last sale on those days: did it open late or close early?',
    'If only the drive-thru is open, or you have to close, put it on the door and on Google that day.']) $$;
revoke all on function public.review_steps() from public, anon, authenticated; grant execute on function public.review_steps() to service_role;

-- From this morning's answer. rank 1 is the first thing to fix. complaints of reviews in 30 days, before: in the 90 days before those. trend: new, worse, same, better, and null where clear is false (one complaint, no pattern).
-- talk_to_crew: complaints about people pile up here. Our own functions read it; nobody signed in and nobody outside can call it
create or replace function public.review_acts_plain(p_store text default null) returns table (day date, code text, rank int, topic text, name text, complaints int, reviews int, before int, trend text, clear boolean, talk_to_crew boolean, title text, steps text[]) language sql stable security definer set search_path to 'public' as $$
  select (k.answer->>'day')::date, s.key, a.n::int, a.v->>'k', t.name, (a.v->>'c')::int, (s.value->>'n30')::int, (a.v->>'p')::int, a.v->>'st', coalesce((a.v->>'clear')::boolean, false), a.v->>'k' = 'people' and s.value ? 'talk', t.title, t.steps
  from kept_answers k cross join lateral jsonb_each(k.answer->'stores') s cross join lateral jsonb_array_elements(s.value->'acts') with ordinality a(v, n) join review_steps() t on t.topic = a.v->>'k' where k.k = 'review_acts' and (p_store is null or s.key = p_store) order by s.key, a.n $$;
revoke all on function public.review_acts_plain(text) from public, anon, authenticated; grant execute on function public.review_acts_plain(text) to service_role;

-- The page's read again, as in 20270106100000, now with "of": how many stores a store is held against
create or replace function public.dunkin_review_acts(p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare j jsonb; v_at timestamptz; w jsonb; n int;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer, made_at into j, v_at from kept_answers where k = 'review_acts';
  if j is null then return '{"allowed":true,"none":true}'::jsonb; end if;
  select count(*) into n from jsonb_object_keys(j->'stores');
  if p_store is not null then
    select coalesce(jsonb_agg(s.week_start order by s.week_start desc), '[]') into w from schedules s where s.location_code = p_store and s.week_start > (j->>'day')::date - 37 and jsonb_array_length(s.rows) > 0
      and exists (select 1 from jsonb_array_elements(coalesce(j->'stores'->p_store->'talk'->'rows', '[]')) e where left(e->>'at', 10)::date between s.week_start and s.week_start + 6);
    j := (j - 'stores' - 'left_out') || jsonb_build_object('stores', case when j->'stores' ? p_store then jsonb_build_object(p_store, j->'stores'->p_store) else '{}'::jsonb end, 'sched', w);
  end if;
  return j || jsonb_build_object('made_at', v_at, 'of', n);
end $$;
