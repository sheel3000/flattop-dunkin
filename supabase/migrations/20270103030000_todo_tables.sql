-- To do, part 1: the tables. Additive. Nothing here is ever taken away: a task ends in a state, and every step is kept in todo_log.
--   todo_rules   what makes a task by itself: on or off, how many at once, how long it has, how long it stays away after "can't" and after "done", and in words what it looks for and when it ends by itself
--   todo_tasks   one row a task. A task about a finding (Find money) is NOT here: it is a row in finding_marks, shared with Results. dunkin_todo() reads both as one list
--   todo_log     who did what when, notes included
--   todo_runs    each morning: what was made, what ended by itself, what waits its turn, what could not be read
--   todo_people  what somebody does and at which stores. Separate from members, which decides who gets in. Empty today: only owners are in the app
--   todo_week    the routine: what is done on which day. how: data = the days are in our records, typed = somebody said so, unknown = an empty slot with a question
--   todo_ticks   a routine ticked off for a day
create table if not exists public.todo_rules (rule text primary key, sort int not null, active boolean not null, cap int not null check (cap between 0 and 10), due_days int not null, cool_days int not null, again_days int not null, looks text not null, ends text not null, finding text);
create table if not exists public.todo_tasks (
  id bigint generated always as identity primary key, rule text references public.todo_rules (rule), key text, codes text[] not null default '{}', role text not null check (role in ('owner', 'scheduler', 'manager', 'office')), member uuid,
  title text not null check (length(title) between 3 and 160), why text check (length(why) <= 600), usd numeric, per text check (per in ('year', 'week', 'once')), usd_kind text check (usd_kind in ('cost', 'sales', 'ask')), sure text check (sure in ('measured', 'worked out', 'estimated')), sure_why text,
  link text, proof jsonb not null default '{}', size numeric not null default 0, state text not null default 'new' check (state in ('new', 'doing', 'done', 'cant', 'later', 'closed')), until date, reason text check (length(reason) <= 300), due date not null,
  made_by uuid, made_name text not null default 'Flattop', made_at timestamptz not null default now(), updated_at timestamptz not null default now(), ended_at timestamptz, ended_why text, owner_seen_at timestamptz,
  check (state <> 'cant' or reason is not null), check (state <> 'later' or until is not null));
create unique index if not exists todo_tasks_open on public.todo_tasks (key) where key is not null and state in ('new', 'doing', 'later');
create index if not exists todo_tasks_key on public.todo_tasks (key, ended_at);
create table if not exists public.todo_log (id bigint generated always as identity primary key, task_id bigint not null references public.todo_tasks (id), at timestamptz not null default clock_timestamp(), by uuid, by_name text, what text not null, note text check (length(note) <= 600), was jsonb, became jsonb);
create index if not exists todo_log_task on public.todo_log (task_id, id);
create table if not exists public.todo_runs (day date primary key, at timestamptz not null default now(), made int not null, ended int not null, back int not null, waiting jsonb not null default '[]', errors jsonb not null default '{}', ms int);
create table if not exists public.todo_people (user_id uuid primary key references public.members (user_id), job text not null check (job in ('owner', 'scheduler', 'manager', 'office')), stores text[], digest boolean not null default false, added_at timestamptz not null default now(), added_by uuid);
comment on column public.todo_people.digest is 'The morning message. Off for everybody, and nothing in this database or the app can send one yet.';
create table if not exists public.todo_week (key text primary key, sort int not null, label text not null check (length(label) between 3 and 80), role text not null check (role in ('owner', 'scheduler', 'manager', 'office')), days smallint[] not null default '{}', by_time text check (by_time ~ '^\d{2}:\d{2}$'), how text not null check (how in ('data', 'typed', 'unknown')),
  basis text check (length(basis) <= 300), ask text, link text, per_store boolean not null default false, off boolean not null default false, updated_at timestamptz not null default now(), check (how <> 'unknown' or cardinality(days) = 0));
create table if not exists public.todo_week_log (id bigint generated always as identity primary key, key text not null references public.todo_week (key), at timestamptz not null default now(), by uuid, by_name text, was jsonb, became jsonb);
create table if not exists public.todo_ticks (id bigint generated always as identity primary key, key text not null references public.todo_week (key), day date not null, code text not null default '', at timestamptz not null default now(), by uuid, by_name text, undone_at timestamptz);
create unique index if not exists todo_ticks_one on public.todo_ticks (key, day, code) where undone_at is null;
do $$ declare t text; begin foreach t in array array['todo_rules', 'todo_tasks', 'todo_log', 'todo_runs', 'todo_people', 'todo_week', 'todo_week_log', 'todo_ticks'] loop execute format('alter table public.%I enable row level security; revoke all on public.%I from public, anon, authenticated', t, t); end loop; end $$;

insert into public.todo_rules (rule, sort, active, cap, due_days, cool_days, again_days, looks, ends, finding) values
  ('clock', 1, true, 1, 3, 30, 30, 'A manager clock that has run around the clock at a store', 'The clock stops, or the payroll question is answered', null),
  ('labor', 2, true, 1, 7, 90, 90, 'A store that spends more on labor than stores with the same visits. Stores open 24 hours and the two with the manager clock are left out', 'The store drops off that finding', 'labor'),
  ('food', 3, true, 3, 7, 28, 28, 'Food bought over 28% of sales for 4 weeks, and over in both halves of them. One big delivery is not enough', 'The last 4 weeks come in at 28% or less', null),
  ('dcp', 4, true, 1, 5, 30, 30, 'National DCP bills still unpaid after their due date, and credits nobody used', 'The next look at National DCP shows them paid', null),
  ('questions', 5, true, 1, 3, 14, 7, 'The three open questions that decide the most', 'All three are answered or passed on', null),
  ('overtime', 6, true, 3, 2, 7, 1, 'By Tuesday to Thursday, 10 hours of overtime or more and already past the store''s usual whole week. Illinois only: no other state sends overtime', 'The pay week ends on Saturday', null),
  ('munchkins', 7, true, 3, 7, 28, 28, 'A pack of Munchkins that doesn''t sell on the same weekday, at the 18 stores to start with', 'The standing order comes down, or the pack starts to sell', null),
  ('reviews', 8, true, 1, 3, 14, 7, 'Google reviews with 1 or 2 stars from the last 14 days and no reply. At most 10 at a time', 'Every one of them has a reply, or is marked as needing none', null),
  ('schedule', 9, true, 1, 2, 7, 1, 'From Wednesday: a store that makes its schedule here and has none for next week', 'Next week''s schedule is saved', null),
  ('visits', 10, false, 2, 10, 60, 60, 'A store losing visits faster than stores like it. Off until the year-ago count is put right', 'The store is back in line with stores like it', 'visits')
on conflict (rule) do nothing;

insert into public.todo_week (key, sort, label, role, days, by_time, how, basis, ask, link, per_store) values
  ('truck', 1, 'National DCP truck comes in', 'manager', '{}', null, 'data', 'The days a truck came in at least 6 of 10 weeks', null, '#/orders', true),
  ('dcp-order', 2, 'Place the National DCP order', 'manager', '{}', null, 'unknown', 'We can see the truck days, not when the order goes in', 'week-dcp', '#/orders', false),
  ('donut-order', 3, 'Go over next week''s donut order', 'manager', '{}', null, 'unknown', 'Donuts come every day of the week. We can''t see when an order is changed', 'order-cutoff', '#/donuts/suggest', false),
  ('schedule', 4, 'Make next week''s schedule', 'scheduler', '{}', null, 'unknown', 'It is made on a sheet outside Flattop, so we can''t see which day', 'week-schedule', '#/schedule', false),
  ('count', 5, 'Count the shelf', 'manager', '{}', null, 'unknown', 'Crunchtime has a figure each Saturday. It is worked out by the books, not counted', 'shelf-counts', '#/stock', false),
  ('clocks', 6, 'Check clocks and overtime', 'manager', '{6}', null, 'data', 'Overtime starts again every Sunday, so the week ends Saturday night', 'week-payroll', '#/labor/overtime', false)
on conflict (key) do nothing;

-- What we would be guessing about how they work: asked, not assumed. The same table and page as every other question
insert into public.store_questions (seed, kind, stores, question, why, state, away)
select v.* from (values
  ('week-schedule', 'labor', '{}'::text[], 'Which day is next week''s schedule made, and by when do people need to have it?', 'So the reminder comes the day before, not after.', 'open', false),
  ('week-dcp', 'other', '{}', 'When does a National DCP order have to be in before the truck, and who places it?', 'The truck days are on file. The cut-off isn''t.', 'open', false),
  ('week-payroll', 'labor', '{}', 'Which day does payroll close, and who checks the clocks before it?', 'A clock left running has to be fixed before then.', 'open', false),
  ('todo-who', 'other', '{}', 'Who should get a store''s to-dos: its manager, a district manager or the office?', 'Today every one of them comes to the owner.', 'open', false),
  ('food-chase', 'food', '{}', 'When a store goes over 28%, how long do you wait before you call, and what do you tell them to do first?', 'We wait for four weeks over and say count before you order. Both are our guess.', 'open', false)) v(seed, kind, stores, question, why, state, away)
where not exists (select 1 from public.store_questions q where q.seed = v.seed);
