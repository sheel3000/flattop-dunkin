-- What happened after stores changed something: one row a lever, worked out on January 2, 2027 from changes stores really made, each held against stores like it.
-- How, and every test that said nothing: docs/levers.md. Worked out once by hand, not by a timer. A later reading is a new made_on, old rows stay.
-- Two new tables and one read. Nothing else is touched. Members only through dunkin_levers(); which stores have room is data and is filled in apart from this file.
create table if not exists public.lever_results (
  made_on date not null, k text not null, ord smallint not null,
  lever text not null,            -- what the store did
  word text not null check (word in ('holds', 'does not pay', 'likely does not pay', 'did not last', 'no sign', 'can''t tell')),
  followed text not null,         -- what came after, in plain words
  what text not null, unit text not null, effect numeric, lo numeric, hi numeric,   -- the measured number and its 95% range
  changes integer not null, stores integer, both_halves boolean not null,           -- both_halves: seen in each half of the stores on its own
  low_usd numeric, mid_usd numeric, usd_note text,                                  -- dollars a year it would be worth here, lost sales taken off
  primary key (made_on, k));
comment on table public.lever_results is 'What followed when stores changed something, against stores like them (docs/levers.md). low_usd and mid_usd are estimates: would, never did.';
create table if not exists public.lever_room (
  made_on date not null, k text not null, code text not null, hours_week numeric, labor_year numeric, low_usd numeric, mid_usd numeric, note text, primary key (made_on, k, code));
comment on table public.lever_room is 'Stores with room to use a lever that held: hours over stores like it, and the low and middle estimate of what would be kept in a year after lost sales.';
alter table public.lever_results enable row level security; alter table public.lever_room enable row level security;
revoke all on public.lever_results, public.lever_room from public, anon, authenticated;

insert into public.lever_results (made_on, k, ord, lever, word, followed, what, unit, effect, lo, hi, changes, stores, both_halves, low_usd, mid_usd, usd_note) values
('2027-01-02', 'hours_cut', 1, 'Cut staff hours by 8% or more', 'holds', 'Labor fell $77 a day and sales $81 a day. Visits fell 2.3%, part of it the season.', 'Kept after labor and lost sales', '$ a day a store', 33, 13, 54, 101, 64, true, 79000, 199000, '17 stores over stores like them, two quarters running. Lost sales at 55 cents a dollar are taken off.'),
('2027-01-02', 'hours_added', 2, 'Added staff hours by 8% or more', 'does not pay', 'Labor rose $81 a day and sales $65 a day. Sales needed to rise $147.', 'Kept after labor and added sales', '$ a day a store', -45, -68, -20, 122, 73, true, null, null, 'About $3,800 a time over 12 weeks ($1,700 to $5,700). Some were needed, so no yearly figure.'),
('2027-01-02', 'overtime_cut', 3, 'Cut overtime by 40% or more (Illinois)', 'holds', 'Overtime fell 3.1 hours a day and the labor bill 7.1%. Where total hours stayed the same, 2.1%.', 'Labor bill', '%', -7.1, -11.3, -3.2, 12, 11, true, 10000, 70000, '11 Illinois stores with 4 or more overtime hours a day. Hiring and training not taken off: not on file.'),
('2027-01-02', 'short_and_overtime', 4, 'Added hours where the store was short and overtime was high (Illinois)', 'likely does not pay', 'Overtime fell under an hour a day, labor rose 11%, visits did not move. It lost money.', 'Kept after labor and added sales', '$ a day a store', -44, -93, -7, 14, null, false, null, null, null),
('2027-01-02', 'buying_bacon', 5, 'Bought 15% less bacon for each visit', 'did not last', 'Twelve weeks later the store was back where it began.', 'Bacon a visit, against the start', '%', -0.5, -3.6, 2.8, 46, 46, true, null, null, 'Nothing to count until a drop lasts.'),
('2027-01-02', 'buying_coffee', 6, 'Bought 15% less coffee for each visit', 'did not last', 'Twelve weeks later the store was back, or a little over.', 'Beans a visit, against the start', '%', 3.7, 0.2, 7.3, 67, 67, true, null, null, 'Nothing to count until a drop lasts.'),
('2027-01-02', 'hours_by_day', 7, 'Moved hours to the busier weekdays', 'no sign', 'Visits and money stayed the same.', 'Visits', '%', -0.7, -1.7, 0.3, 61, 47, true, null, null, null),
('2027-01-02', 'donuts_up', 8, 'Ordered 10% more donuts', 'can''t tell', 'Sales rose the same week, by more than donuts could bring. Orders follow visits.', 'Sales', '%', 4.9, 1.4, 9.4, 21, 16, false, null, null, 'The live donut test, to February 5, is the better answer.'),
('2027-01-02', 'donuts_down', 9, 'Ordered 10% fewer donuts', 'can''t tell', 'Of 63 fewer donuts sent a day, 22 fewer were rung up.', 'Sales', '%', -2.5, -5.2, 0.3, 12, 11, false, null, null, 'The live donut test, to February 5, is the better answer.'),
('2027-01-02', 'stars', 10, 'Google stars moved 0.3 or more', 'can''t tell', 'Visits went the same way, within luck.', 'Visits', '%', 1.5, -0.2, 3.6, 59, 34, false, null, null, null),
('2027-01-02', 'screen', 11, 'Kitchen screen 30% faster', 'can''t tell', 'The screen times when an order is cleared, not how fast it is made.', 'Visits', '%', 0.6, -0.3, 1.4, 110, null, false, null, null, null),
('2027-01-02', 'open_hours', 12, 'Opened or closed an hour earlier or later', 'can''t tell', 'The hours that did not change moved just as much.', 'Visits past the hours that did not change, stores open longer', '%', -0.6, -3.8, 3.0, 4, 4, false, null, null, null),
('2027-01-02', 'prices', 13, 'Menu prices', 'can''t tell', 'No store moved its prices on its own, so there is nothing to hold it against.', 'Visits', '%', null, null, null, 0, 0, false, null, null, null)
on conflict do nothing;

create or replace function public.dunkin_levers() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare d date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(made_on) into d from lever_results;
  return jsonb_build_object('allowed', true, 'made_on', d,
    'levers', (select coalesce(jsonb_agg(to_jsonb(r) - 'made_on' order by r.ord), '[]') from lever_results r where r.made_on = d),
    'room', (select coalesce(jsonb_agg(to_jsonb(r) - 'made_on' order by r.k, r.mid_usd desc nulls last), '[]') from lever_room r where r.made_on = d));
end $$;
revoke all on function public.dunkin_levers() from public, anon; grant execute on function public.dunkin_levers() to authenticated, service_role;
