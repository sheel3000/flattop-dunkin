-- SUPERSTAR STORES, part 2: the words of each thing to do. Kept in the database so a page, a text or an email says the same, and so "why?" and "how?" are answered from what is stored and never made up.
-- The moves that dunkin_store_read() finds (order, ask, trim, spread) say exactly what app/src/dunkin/storeread.ts says: app/test/superstar.test.ts holds the two against each other for every store.
create or replace function public.star_r(v float8) returns float8 language sql immutable set search_path to 'public' as $$ select floor(v + 0.5) $$;
create or replace function public.star_n0(v float8) returns text language sql immutable set search_path to 'public' as $$ select to_char(star_r(v)::numeric, 'FM999,999,990') $$;
create or replace function public.star_n1(v float8) returns text language sql immutable set search_path to 'public' as $$ select regexp_replace(to_char((star_r(v * 10) / 10)::numeric, 'FM999990.0'), '\.0$', '') $$;
-- "$40", "$880", "$4,700", "$12K"
create or replace function public.star_usd(v float8) returns text language sql immutable set search_path to 'public' as $$ select '$' || case when v >= 9950 then star_r(v / 1000)::int || 'K' else star_n0(case when v >= 1000 then star_r(v / 100) * 100 else greatest(10, star_r(v / 10) * 10) end) end $$;
-- "7 to 10 AM", "11 AM to 2 PM"
create or replace function public.star_hours(a int, z int) returns text language sql immutable set search_path to 'public' as $$ select case when right(insight_clock(a), 2) = right(insight_clock(z), 2) then left(insight_clock(a), -3) else insight_clock(a) end || ' to ' || insight_clock(z) $$;
create or replace function public.star_low(t text) returns text language sql immutable set search_path to 'public' as $$ select case when t ~ '^(2%|French|American)' then t else lower(left(t, 1)) || substr(t, 2) end $$;
create or replace function public.star_md(d date) returns text language sql immutable set search_path to 'public' as $$ select to_char(d, 'FMMon FMDD') $$;

-- What it buys now and what to try, in the shortest stretch that is a whole case less
create or replace function public.star_amounts(a jsonb) returns jsonb language plpgsql immutable set search_path to 'public' as $$
declare v_now float8 := coalesce((a->>'now')::float8, 0); t float8 := coalesce((a->>'target')::float8, 0); u float8 := coalesce((a->>'used')::float8, 0); v_unit text := a->>'unit'; v_mix boolean := coalesce((a->>'mix')::boolean, false); w int; s float8; p text; x float8; y float8; r record;
begin
  if a ? 'now_usd' then return jsonb_build_object('now', '$' || star_n0((a->>'now_usd')::float8), 'next', '$' || star_n0(coalesce((a->>'target_usd')::float8, 0)), 'per', 'a week'); end if;
  for r in select * from (values (1, 1, case when v_unit is not null then 1 else 0.1 end::float8, 'a week', true), (1, 4, 1, 'in 4 weeks', false), (2, 13, 1, 'in 13 weeks', null)) q(o, w, s, p, big) where big is null or big = (v_now >= 2) order by o loop
    w := r.w; s := r.s; p := r.p; x := star_r(v_now * w / s) * s; y := greatest(star_r(t * w / s) * s, ceil(u * w / s - 1e-6) * s);
    exit when case when v_mix then x >= 1 or w = 13 else y < x - 1e-9 and (y >= 1 or w = 13 or (s < 1 and y > 0)) end;
  end loop;
  return jsonb_build_object('now', star_n1(x) || case when x = 1 and v_unit is null then ' case' else coalesce(' ' || v_unit, ' cases') end, 'next', case when not v_mix then star_n1(y) end, 'per', p);
end $$;

-- a: one thing to do, with its numbers. g: what every store shares { past, asks }. Gives it back with title, line (its numbers on one line), steps, dont (what nobody can see from here), dollars, sure_why and who
create or replace function public.star_words(a jsonb, g jsonb) returns jsonb language plpgsql stable set search_path to 'public' as $fn$
declare k text := a->>'kind'; m jsonb; nm text := a->>'name'; it text; s_ text; hr text; w text; c jsonb; v_line text; t text; st text[]; dn text; dl text; su text; who text := 'manager'; n int; f boolean := a->>'what' = 'food'; ot float8 := (a->>'ot')::float8; v_hours float8 := (a->>'hours')::float8;
begin
  if k = 'order' then
    m := star_amounts(a); it := star_low(nm); s_ := case when nm ~ 's$' then 'are' else 'is' end;
    if coalesce((a->>'mix')::boolean, false) then
      t := 'Find out how ' || it || ' ' || s_ || ' rung up'; v_line := 'Buys about ' || (m->>'now') || ' ' || (m->>'per') || ', rings up ' || case when coalesce((a->>'used')::float8, 0) < coalesce((a->>'now')::float8, 0) / 10 then 'almost none' else 'under a third' end;
      st := array['Ask how ' || it || ' ' || s_ || ' rung up. Ring one, and see which button it lands on.', 'If it is the right button, count what is thrown out or given away for a week.', 'Leave the order alone until you know.'];
      dn := 'Nobody can see the shelf from here. It could be sold under another button, given away or thrown out.'; dl := 'What it pays a year for what is never rung up, past the middle store. It is only money back if it isn''t being sold.';
      su := 'What was bought is on the bills. The register shows so little of it that the register is the likelier reason.';
    else
      t := 'Order ' || case when nm ~ 's$' then 'fewer ' else 'less ' end || it; v_line := 'About ' || (m->>'now') || ' ' || (m->>'per') || ' now, try ' || (m->>'next');
      st := array['For a week, check portions against the recipe and write down what is thrown out.', case when a ? 'now_usd' then 'Then cut the next order: about ' || (m->>'next') || ' a week, down from ' || (m->>'now') || '.' else 'Then cut the next order: about ' || (m->>'next') || ' ' || (m->>'per') || ', down from ' || (m->>'now') || '.' end,
        'Stores that bought less before were back to the old order 12 weeks later. Look again then.'];
      dn := 'Nobody can see the shelf from here. Stock lent to another store, or sold under another button, looks the same as waste.';
      dl := case when a ? 'now_usd' then 'From the bacon finding: what it pays a year past the middle store of its state.' else 'What it pays a year past the middle store, from the smaller of two stretches.' end;
      su := case when a ? 'now_usd' then 'This store''s stock isn''t on file. We held its bacon bills against two weeks of what it rang up.'
        else case when a->>'sure' = 'check' then case when (a->>'mid')::float8 >= 40 then 'Most stores buy far more of this than they ring up, so the register may be missing some. ' else 'It is over in two stretches, but luck or an odd week could explain it. ' end else 'Over in two separate stretches. ' end
          || 'The register says it used about ' || star_n0((a->>'used')::float8 * 13) || ' ' || coalesce(a->>'unit', 'cases') || ' in 13 weeks and it bought ' || star_n0((a->>'now')::float8 * 13) || '. The middle store buys ' || star_n0((a->>'mid')::float8) || '% more than it uses, and we left it that much.' end;
    end if;
  elsif k = 'ask' then
    w := case when f then 'food' else 'a donut' end; hr := star_hours((a->>'from')::int, (a->>'to')::int);
    t := case when a->>'sure' = 'check' then 'Find out why so ' || case when f then 'little food sells' else 'few donuts sell' end else 'Ask for ' || w || ' with each drink' end;
    v_line := hr || ': ' || star_n0((a->>'rate')::float8) || ' of 100 drinks go with ' || w || '. Stores like it: ' || star_n0((a->>'like')::float8);
    st := array[case when a->>'sure' = 'check' then 'Check first: is the oven working, is the whole menu on, and is food rung up at the register?' else 'Listen at the window for ten minutes, ' || hr || '. Does anyone ask?' end,
      'Ask one thing with every drink: ' || case when f then '"Hash browns or a sandwich with that?"' else '"Want a donut with that?"' end, 'Look again in four weeks: ' || star_n0((a->>'like')::float8) || ' of 100 is what stores like it sell.'];
    dn := 'We can''t tell whether anyone asks now, or whether its guests want less. Nobody has tried this as a test here yet.';
    dl := 'Kept after food cost. ' || case when coalesce((a->>'usd_high')::float8, 0) > 0 then 'The low end is those three hours coming up to stores like it, about ' || star_n1((a->>'more')::float8) || ' more a day. The high end is the whole day.' else 'If it came up to stores like it.' end;
    su := 'The register''s count, ' || star_md((g->'asks'->>'from')::date) || ' to ' || star_md((g->'asks'->>'to')::date) || ', next to the 12 stores nearest in visits. That it would rise by asking is our guess.';
  elsif k = 'trim' then
    who := 'scheduler'; c := g->'past'->'hours_cut'; t := 'Trim the schedule'; v_line := 'About ' || star_n0((a->>'hours_week')::float8) || ' hours a week less. It uses ' || star_n0(v_hours) || ' now';
    st := array['Ask first: does anyone clocked in here train, bake or cover for another store?', case when coalesce(ot, 0) > 0 then 'Start with the overtime, ' || star_n0(ot) || ' hours a week. ' else '' end || 'Take half of it out of the next schedule, about ' || star_n0((a->>'hours_week')::float8 / 2) || ' hours, and the rest four weeks later.', 'Stop if visits run 6% down for three weeks.'];
    dn := 'We can''t see who the extra hours belong to. Training, baking or shared crew would look the same.'; dl := 'After the sales you''d likely lose. Stores kept between 17 and 42 cents of each labor dollar they cut.';
    su := 'Over stores like it for two quarters running. ' || case when c is not null then 'Stores cut hours ' || (c->>'n') || ' times and kept about $' || star_n0((c->>'usd')::float8) || ' a day ($' || star_n0((c->>'lo')::float8) || ' to $' || star_n0((c->>'hi')::float8) || '). ' else '' end || 'Past 13 weeks we can''t tell.';
  elsif k = 'spread' then
    who := 'scheduler'; c := g->'past'->'hours_added'; t := 'Spread the overtime'; v_line := star_n0(ot) || ' hours a week. Move it to people under 40, same total';
    st := array['See who works past 40 hours, and who has room under 40.', 'On the next schedule, offer those shifts to the people with room. Same total hours, about ' || star_n0(v_hours) || ' a week.', 'Look again in eight weeks: overtime down, total hours no higher.'];
    dn := 'We can''t see who wants more hours. If nobody has room, leave it: hiring and training aren''t in the dollars.'; dl := 'Each hour moved saves the extra half, about $' || star_n1((a->>'half')::float8) || '. Where stores did this and kept total hours level, the labor bill fell about 2%, and 0.3% at the least.';
    su := 'Labor is at or under stores like it, with overtime in ' || star_n0((a->>'weeks')::float8) || ' of the last 14 weeks. Only 7 stores have done it, but they agree.' || case when c is not null then ' Adding hours isn''t the answer: it was done ' || (c->>'n') || ' times here and lost about $' || star_n0(-(c->>'usd')::float8) || ' a day.' else '' end;
  -- ---- what the store read doesn't cover
  elsif k = 'hire' then
    who := 'scheduler'; n := (a->>'people')::int; t := 'Hire ' || case when n = 1 then 'a part-timer' else todo_count(n) || ' part-timers' end || ' to take the overtime'; v_line := star_n0(ot) || ' hours of overtime a week, 20 or more for six weeks running. Same total hours';
    st := array['See first if anyone under 40 hours wants those shifts. Then nobody has to be hired.', 'If not, hire ' || case when n = 1 then 'one person' else todo_count(n) || ' people' end || ' for about 25 hours a week each, on the shifts that run past 40 now.', 'Take the same hours off the overtime. The total stays about ' || star_n0(v_hours) || ' a week: adding hours has lost money here.'];
    dn := 'We can''t see who works past 40, whether they want to, or what it costs to find and train someone.'; dl := 'The extra half on the hours that move, about $' || star_n1((a->>'half')::float8) || ' each, for a year. It is the most it could be, before the cost of hiring.';
    su := 'The hours are on file. After six weeks like this, overtime went on for the next 12 weeks 91% of the time.';
  elsif k = 'past40' then
    who := 'scheduler'; t := 'Ask who works past 40 hours, and why'; v_line := 'Overtime runs ' || star_n0(ot) || ' hours a week';
    st := array['List who went past 40 in the last two weeks, and on which shifts.', 'Move those shifts to people with room under 40. Same total hours.', 'Look again in four weeks.'];
    dn := 'Overtime runs high, and labor is over stores like it, but not for long enough to say trim.'; su := 'Ten hours or more in most of the last 13 weeks, and over 5% of its hours.';
  elsif k = 'visits' then
    t := 'Win back visits' || case when a ? 'from' then ', ' || star_hours((a->>'from')::int, (a->>'to')::int) || ' first' else '' end;
    v_line := 'Visits ' || star_n1(-(a->>'pct')::float8) || '% down on a year ago' || case when a ? 'from' then '. ' || star_n0((a->>'lost')::float8) || ' fewer a day in those hours' else '' end;
    st := array[case when a ? 'from' then 'Stand where guests order for 30 minutes, ' || star_hours((a->>'from')::int, (a->>'to')::int) || ', on two days. Count cars that leave the line.' else 'Stand where guests order for 30 minutes in the busiest hour, on two days. Count cars that leave the line.' end,
      'Check the basics: doors open on time, whole menu on, screens and speaker working, map hours right.', case when coalesce((a->>'near')::boolean, false) then 'A sister store opened close by. Some guests moved there, and those won''t all come back.' else 'Write down what changed since last year: road work, a new competitor, shorter hours.' end];
    dn := 'We can''t see why they stopped coming.'; dl := 'Sales it is short of a year ago, if the last four weeks went on for a year. Sales, not profit, and not all of it can come back.'; su := 'The registers'' count, ' || star_md((a->>'a')::date) || ' to ' || star_md((a->>'z')::date) || ', against the same weeks a year ago.';
  elsif k = 'check' then
    t := 'Bring the average check back up'; v_line := 'Each visit spends ' || star_n1(-(a->>'pct')::float8) || '% less than a year ago';
    st := array['Listen at the window for ten minutes at the busiest hour. Is anything asked after the drink?', 'Ask one thing with every drink: "Hash browns or a donut with that?"', 'Look at the discounts given that week. Is one being used more than it should?'];
    dn := 'We can''t see whether guests trade down or the crew stopped asking.'; dl := 'Sales it is short of a year ago, if the last four weeks went on for a year. Sales, not profit.'; su := 'Sales over visits, ' || star_md((a->>'a')::date) || ' to ' || star_md((a->>'z')::date) || ', against the same weeks a year ago.';
  elsif k = 'stars' then
    t := 'Bring the stars up: start with the unhappy ones'; v_line := star_n1((a->>'stars')::float8) || ' stars from ' || (a->>'n') || ' reviews in six months. Half the stores reach ' || star_n1((a->>'mark')::float8);
    st := array[case when (a->>'bad')::int = 0 then 'None of the last 90 days has 1 or 2 stars: keep doing what you do, and let the old ones age out.' else 'Read the ' || case when (a->>'bad')::int = 1 then 'one review' else (a->>'bad') || ' reviews' end || ' with 1 or 2 stars from the last 90 days, and pick the one thing that comes up most.' end, 'Fix that one thing first, and tell the crew why.', 'Answer each one, so the next guest sees somebody cares.'];
    dn := 'A few reviews are not every guest. We can''t see which shift a review is about unless the guest says so.'; su := 'Every review Google shows from the last six months, counted once.';
  elsif k = 'topic' then
    n := (a->>'n')::int; w := a->>'topic';
    t := case w when 'people' then 'Talk with the crew about how guests are treated' when 'order' then 'Read every order back before it leaves' when 'wait' then 'Find what slows the line' when 'food' then 'Stop stale or cold food at the window' when 'drink' then 'Make drinks to the recipe card' when 'out' then 'Stop running out'
      when 'money' then 'Check charges and refunds at the register' when 'app' then 'Fix how mobile orders are picked up' when 'clean' then 'Clean the lobby and restrooms on a clock' when 'hours' then 'Open and close at the hours Google shows' else 'Look into what guests complain about' end;
    v_line := n || case when n = 1 then ' complaint' else ' complaints' end || ' in 30 days about ' || case w when 'people' then 'rude or poor service' when 'order' then 'wrong or missing items' when 'wait' then 'slow service' when 'food' then 'stale, cold or burnt food' when 'drink' then 'drinks not right' when 'out' then 'things being out of stock' when 'money' then 'charges, prices or refunds' when 'app' then 'the app or mobile orders' when 'clean' then 'the store not being clean' when 'hours' then 'being closed or turned away' else 'the same thing' end;
    st := case w when 'people' then array['Read them, and see which days they are about.', 'Ask whoever ran those shifts what happened. Ask, don''t blame: a review is one side of it.', 'Stand on that shift once this week, and look again in 30 days.']
      when 'order' then array['Have whoever hands over the bag read the order back, every time, for two weeks.', 'Put sauces, straws and the second item on the same spot by the window.', 'Count the remakes each day and write the number down.']
      when 'wait' then array['Time ten cars from speaker to window in the busiest hour.', 'See where they stop: ordering, drinks, food or paying. Move one person there.', 'Time ten more a week later.']
      when 'food' then array['Throw out what is past its time at every shift change, and write down how much.', 'Cook sandwiches to order in the slow hours.', 'Check the oven and the warmer once a day.']
      when 'drink' then array['Put the recipe cards where drinks are made.', 'Make five drinks with whoever makes them most, and taste them.', 'Check the syrup pumps give a full push.']
      when 'out' then array['Write down what ran out and at what hour, for a week.', 'Raise only those items on the next order.', 'Count them the night before the truck comes.']
      when 'money' then array['Look up each charge the guest writes about, and refund it if it was wrong.', 'Check that prices on the board and at the register match.', 'Show the crew how to undo a double charge.']
      when 'app' then array['Keep one place for mobile orders, with a sign guests can see.', 'Check the tablet every 10 minutes in the busy hours.', 'Show the crew how to take a coupon from the app.']
      when 'clean' then array['Put a check on the wall: lobby and restroom every hour, with initials.', 'Walk the lot and the trash cans at open and at close.', 'Look at it as a guest would, once a day.']
      when 'hours' then array['Check that the hours on Google are the hours you keep.', 'See who opened and closed on the days guests write about.', 'If you close early, call it in, so the hours get changed that day.']
      else array['Read them.', 'Pick the one thing that comes up most.', 'Look again in 30 days.'] end;
    dn := 'Words in a review put it in a group, and that can be wrong. Read them before you act.'; su := case when (a->>'less')::int > 0 then (a->>'less') || ' stores have fewer complaints about this in the same 30 days.' else 'Counted from Google reviews with 1 or 2 stars.' end;
  elsif k = 'food' then
    t := a->>'title'; v_line := a->>'line'; st := array['Count the shelf before the next order.', 'Order only what is short. Leave out what has more than a week on the shelf.', 'Look again in two weeks: 28% or less of sales.'];
    dn := 'It is what was bought, not what was used: nobody counts the shelf.'; dl := 'If buying came down to 28% of the same sales for a year.'; su := 'Over 28% for four weeks, and in both halves of them, so one big delivery isn''t the reason.';
  elsif k = 'donuts' then
    t := 'Count what''s left in the donut case at close'; v_line := 'About ' || star_n0((a->>'pct')::float8) || ' of 100 donuts that came were rung up. Half the stores reach ' || star_n0((a->>'mark')::float8);
    st := array['For seven nights, count what is left by kind before it is thrown out. Count the case, under Donuts, has the sheet.', 'See which kinds are left most nights.', 'Keep the order as it is until February 5, while the order test runs. Then take a dozen off the kind that is left most.'];
    dn := 'Nobody counts waste. What wasn''t rung up may have been given away or rung under another button, so this is the most it could be.'; dl := 'At the kitchen''s price, for a year, if it came up to the mark. The most it could be.'; su := 'What came and what was rung up are both on file for these 28 days.';
  elsif k = 'munchkins' then
    if a ? 'title' then t := a->>'title'; st := array['Take it off the standing order in Supplyit, or ask whoever keeps it to.', 'Watch the case on those days for two weeks. If it is empty before noon, put the pack back.', 'Look again in four weeks.'];
    else t := 'Count the Munchkins left at close'; st := array['For seven nights, count what is left before it is thrown out.', 'See which days most is left.', 'Keep the order as it is until February 5, while the order test runs. Then take one pack off those days.']; end if;
    v_line := 'About ' || star_n0((a->>'pct')::float8) || ' of 100 Munchkins that came were rung up. Half the stores reach ' || star_n0((a->>'mark')::float8);
    dn := 'Nobody counts waste. What wasn''t rung up may have been given away or rung under another button, so this is the most it could be.'; dl := case when a ? 'title' then 'What those packs cost at the kitchen, for a year. Whether it holds on new days is being tested until February.' else 'At the kitchen''s price, for a year, if it came up to the mark. The most it could be.' end;
    su := 'What came and what was rung up are both on file for these 28 days.';
  end if;
  if k = 'broke' then
    who := 'owner'; t := 'Find out why sales broke away'; v_line := 'Sales fell away from every other store and stayed down'; st := array['Drive by at the busiest hour. Look at the road, the signs and the lane.', 'Ask the manager what changed, and when.', 'Write the answer under Find money, Questions.'];
    dn := 'We can''t see the reason from the numbers.'; su := 'It is on Find money with the stores that left the group.';
  end if;
  return a || jsonb_strip_nulls(jsonb_build_object('title', t, 'line', v_line, 'steps', to_jsonb(st), 'dont', dn, 'dollars', dl, 'sure_why', su, 'who', who));
end $fn$;
do $$ declare f text; begin foreach f in array array['star_r(float8)', 'star_n0(float8)', 'star_n1(float8)', 'star_usd(float8)', 'star_hours(int, int)', 'star_low(text)', 'star_md(date)', 'star_amounts(jsonb)', 'star_words(jsonb, jsonb)'] loop execute format('revoke all on function public.%s from public, anon, authenticated; grant execute on function public.%s to service_role', f, f); end loop; end $$;
