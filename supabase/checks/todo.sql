-- To do, checked on a local Postgres with made-up stores (never the real project): what makes a task, what ends one, the limits, and the saves. Ends in a rollback.
-- Load first: stand-ins for the tables it reads, then 20270101220000, 20270103000000 to 004000 and 20270103030000 to 034000, but not the timer.
begin;
create function pg_temp.ok(b boolean, t text) returns void language plpgsql as $$ begin if b is not true then raise exception 'NOT OK: %', t; end if; raise notice 'ok: %', t; end $$;
insert into members (user_id, role) values ('00000000-0000-4000-8000-000000000001', 'owner'), ('00000000-0000-4000-8000-000000000002', 'member');
insert into ct_locations select 'S' || g, 'S' || g || ' - ' || g || ' Main St', 'Town', 'IL', true from generate_series(1, 90) g;
-- ninety stores, 28 days: food at 24% everywhere, 31% at S1 both halves, S2 over only because of one delivery
insert into ct_sales_day (location_code, day, net, checks) select 'S' || g, date '2031-03-01' + d, 1000, 100 from generate_series(1, 90) g, generate_series(0, 27) d;
insert into ct_food_day (location_code, day, lines, food, paper) select 'S' || g, date '2031-03-01' + d, 1, case when g = 1 then 310 when g = 2 and d = 20 then 2500 else 240 end, 30 from generate_series(1, 90) g, generate_series(0, 27) d;
-- the finder looks at the last 21 days from today: move the made-up days next to now
update ct_sales_day set day = day + ((now() at time zone 'America/Chicago')::date - date '2031-03-29'); update ct_food_day set day = day + ((now() at time zone 'America/Chicago')::date - date '2031-03-29');
select pg_temp.ok(array(select codes[1] from todo_found('food', current_date)) = '{S1}', 'food: one store over in both halves, one big delivery is not enough');
select pg_temp.ok((select usd from todo_found('food', current_date)) = round(0.03 * 28000 / 28 * 365), 'food: dollars are what is over 28% for a year');
-- a clock that never stops
insert into labor_clock_days (location_code, day, cost) select 'S3', (now() at time zone 'America/Chicago')::date - g, 500 from generate_series(1, 30) g; insert into ct_labor_used (location_code, day, reg_hours, ot_hours, cost) select 'S3', (now() at time zone 'America/Chicago')::date - g, 50, 0, 700 from generate_series(1, 30) g;
insert into store_questions (seed, kind, question) values ('payroll-24', 'labor', 'Is the clock paid?');
select pg_temp.ok((select usd from todo_found('clock', current_date)) = 15000, 'clock: the pay on file');
-- Munchkins: ten start stores with one pack off, so the limits have something to hold back
insert into kept_answers values ('donut_start', jsonb_build_object('stores', (select jsonb_agg('S' || g) from generate_series(10, 19) g)), 0, now()),
  ('donut_standing', jsonb_build_object('rows', (select jsonb_agg(jsonb_build_array('S' || g, w, 'Munchkins', 4, 300, 480, 120, 120, 0, 'room', '[["2031-03-03", 480, 240, false]]'::jsonb, jsonb_build_array(jsonb_build_array('Glazed Munchkin', 120, 240, 120, 120, 0.05 + g * 0.001)))) from generate_series(10, 19) g, unnest(array[1, 2, 3, 5]) w)), 0, now());
select pg_temp.ok((select title from todo_found('munchkins', current_date) limit 1) = 'Take one pack of Glazed Munchkins off Monday to Wednesday and Friday', 'munchkins: one plain sentence');
select pg_temp.ok((select why from todo_found('munchkins', current_date) limit 1) like '%50% were rung up%', 'munchkins: the share rung up');
-- reviews
insert into gr_places select 'S' || g from generate_series(1, 20) g; insert into gr_reviews select 'r' || g, 'S' || g, 1, null, now() - interval '2 days' from generate_series(1, 14) g;
select pg_temp.ok((select title from todo_found('reviews', current_date)) = 'Answer 10 unhappy Google reviews', 'reviews: ten at a time');
-- National DCP: two old bills, a credit nobody used, and one only a day late
insert into dcp_invoices (location_code, kind, amount, due, paid) values ('S4', 'Invoice', 3000, current_date - 400, false), ('S5', 'Invoice', 1000, current_date - 400, false), ('S6', 'Invoice', 9000, current_date - 1, false), ('S7', 'Credit Memo', 250, current_date - 200, false);
select pg_temp.ok((select title || usd from todo_found('dcp', current_date)) = 'Ask National DCP about 2 bills still marked unpaid4000', 'dcp: a bill a day late is left alone');
-- a labor finding, and the same one at a 24-hour store
insert into insight_answers values ('visits', jsonb_build_object('to', '2031-03-28', 'block', jsonb_build_object('by_store', (select jsonb_agg(jsonb_build_object('code', 'S' || g, 'visits', case g when 30 then 70 when 31 then 72 else 92 end, 'visits0', 100)) from generate_series(30, 60) g))), now(), 0); insert into insight_rows values ('visits', 'S30', 'sales', 100000, null, 1, 'Visits down 30% on weekdays, 9 AM to 2 PM', '{}'), ('visits', 'S31', 'sales', 90000, null, 1, 'Visits down 28% on weekdays, 9 AM to 2 PM', '{}'), ('visits', 'S32', 'sales', 20000, null, 1, 'Visits down 8% on weekdays, 9 AM to 2 PM', '{}'), ('opened', 'S30', 'ask', 1, null, 1, 'Sales fell', '{}');
select pg_temp.ok(array(select code from todo_visits()) = '{S31}', 'visits: worse than the middle store, and not because a sister store opened');
insert into insight_answers values ('labor', '{"lines":[],"to":"2031-03-28"}', now(), 0); insert into insight_rows values ('labor', 'S8', 'cost', 40000, null, 1, 'Labor runs $110 a day over stores with the same visits', '{}'), ('labor', 'S9', 'cost', 90000, null, 1, 'Labor runs $240 a day over stores with the same visits', '{}'); insert into store_hours values ('S9', 1, true);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001"}', true);
select todo_morning(); select pg_temp.ok((select errors from todo_runs) = '{}', 'the morning ran with no error');
select pg_temp.ok((select count(*) from todo_tasks where state = 'new') + (select count(*) from finding_marks where state = 'open') <= 10, 'ten at the most while everything comes to the owner');
select pg_temp.ok((select count(*) from todo_tasks where rule = 'munchkins') = 3 and (select jsonb_array_length(waiting) from todo_runs) >= 7, 'three Munchkin tasks, seven wait');
select pg_temp.ok((select array_agg(code order by code) from finding_marks) = '{S31,S8}', 'labor and visits are kept in the table To do shares with Results, and a 24-hour store is left out');
select pg_temp.ok(jsonb_array_length(dunkin_todo()->'tasks') = (select count(*) from todo_tasks) + 2, 'one list for both');
select todo_morning(); select pg_temp.ok((select made from todo_runs) = (select count(*) from todo_tasks) + 2, 'a second run the same day makes nothing twice');
-- saves
create temp table x as select 't' || id id from todo_tasks where rule = 'food';
select pg_temp.ok((dunkin_todo_save('{"state":"cant"}', (select id from x)))->>'why' = 'reason', 'can''t needs a reason');
select pg_temp.ok((dunkin_todo_save('{"state":"cant","reason":"The truck was short"}', (select id from x)))->>'saved' = 'true', 'can''t with one is saved');
select todo_morning(); select pg_temp.ok((select count(*) from todo_tasks where rule = 'food') = 1, 'and it stays away after that');
select pg_temp.ok((select count(*) from todo_tasks where rule = 'munchkins') = 3, 'still three Munchkin tasks at once');
update todo_tasks set ended_at = now() - interval '40 days' where rule = 'food'; select todo_morning(); select pg_temp.ok((select count(*) from todo_tasks where rule = 'food') = 2, 'until its time is up');
select pg_temp.ok((dunkin_todo_save(jsonb_build_object('state', 'later', 'until', (now() at time zone 'America/Chicago')::date + 3), (select 't' || id from todo_tasks where rule = 'clock')))->>'saved' = 'true', 'not now, with a date');
update todo_tasks set until = current_date - 1 where rule = 'clock'; select todo_morning(); select pg_temp.ok((select state from todo_tasks where rule = 'clock') = 'new', 'comes back on its day');
-- a finding, done and undone, lands in the shared table
select pg_temp.ok((dunkin_todo_save('{"state":"doing"}', (select 'f' || id from finding_marks where kind = 'labor')))->>'saved' = 'true', 'on it, for a finding');
select pg_temp.ok((select state from finding_marks where kind = 'labor') = 'on', 'is "We''re on it" in the shared table');
-- the number comes right
update kept_answers set answer = jsonb_build_object('rows', (select jsonb_agg(e) from jsonb_array_elements(answer->'rows') e where e->>0 <> (select codes[1] from todo_tasks where rule = 'munchkins' order by id limit 1)) || jsonb_build_array(jsonb_build_array((select codes[1] from todo_tasks where rule = 'munchkins' order by id limit 1), 1, 'Munchkins', 4, 300, 480, 0, 0, 0, 'sells', '[]'::jsonb, '[]'::jsonb))), made_at = now() + interval '1 day' where k = 'donut_standing';
update store_questions set state = 'answered', answer = 'x' where seed = 'payroll-24';
select todo_morning(); select pg_temp.ok((select count(*) from todo_tasks where state = 'closed' and proof->>'how' = 'came_right') = 2 and (select count(*) from todo_tasks where rule = 'munchkins' and state = 'new') = 3, 'two fixed themselves, and the next store takes the free place');
-- a store manager sees their own stores and nobody else's
insert into todo_people (user_id, job, stores) values ('00000000-0000-4000-8000-000000000002', 'manager', '{S1}'); select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002"}', true);
select pg_temp.ok((select count(*) from jsonb_array_elements(dunkin_todo()->'tasks') t where not t->'codes' ? 'S1') = 0 and jsonb_array_length(dunkin_todo()->'tasks') = 1, 'a manager sees only their stores');
select pg_temp.ok((dunkin_todo_save('{"state":"done"}', (select 't' || id from todo_tasks where rule = 'dcp')))->>'saved' = 'false', 'and can''t change another''s');
select pg_temp.ok((dunkin_todo_week_save('{"days":[3]}', 'schedule'))->>'saved' = 'false', 'nor the routine');
-- the routine
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001"}', true);
select pg_temp.ok((dunkin_todo_week_save('{"days":[3],"time":"15:00"}', 'schedule'))->>'saved' = 'true', 'a day is typed in');
select pg_temp.ok((select state || ' ' || answer from store_questions where seed = 'week-schedule') = 'answered Wednesday, typed on The week', 'a day typed in answers the question');
select pg_temp.ok((dunkin_todo_save('{"title":"Call the plumber","role":"owner","codes":["S2"]}'))->>'saved' = 'true', 'an owner adds one');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000009"}', true); select pg_temp.ok(dunkin_todo() = '{"allowed":false}' and dunkin_todo_save('{}') = '{"allowed":false}', 'nobody else gets in');
rollback;
