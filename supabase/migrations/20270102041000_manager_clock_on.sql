-- Turns the manager clock adjustment on for two stores. Run once, right after the site that shows the "Adjusted" tag is deployed: until this runs every labor number is as Crunchtime sent it.
-- It adds two rows, rewords two open seeded questions nobody has touched, and works the three labor findings out again. ct_labor_day is not touched.
-- To undo: answer the payroll question "Paid" for a store, or take its row out of labor_clock_stores and run insights_refresh for labor, hour and broke.
insert into public.labor_clock_stores (code, job, note) values
 ('345176', 'DD MANAGER S', 'The store was shut on Thanksgiving and one clock still ran 24 hours. On 19 days when this clock was plainly off, the crew worked about 20 hours a day. With the clock taken out, the other days come to about 22.'),
 ('343414', 'DD MANAGER S or DD FRANCHISEE', 'From Jun 14 to Jul 25, 2026 this clock was off and labor ran $712 a day. With the clock taken out, the days it was on come to about $692.')
on conflict (code) do nothing;
update public.store_questions set question = 'Apart from the manager clock, are trainers or shared crew from other stores clocked in here?', why = 'The manager clock has its own question. Anyone else who works for other stores would still be on this store''s labor.', updated_at = clock_timestamp()
 where seed = 'labor-343414' and state = 'open' and added_by is null and asked_by is null and answer is null;
update public.store_questions set question = 'How many hours a week does a manager really work the floor here?', why = 'The manager clock is left out of labor, so hours a manager really works on the floor are not counted.', live = null, updated_at = clock_timestamp()
 where seed = 'labor-345176' and state = 'open' and added_by is null and asked_by is null and answer is null;
select public.insights_refresh('labor'), public.insights_refresh('hour'), public.insights_refresh('broke');
