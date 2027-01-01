-- Donuts > Orders > Suggested: what to order from the donut kitchen for each store and day, how good that is, and a score kept from the first day. Additive only.
-- NOTHING HERE PLACES, CHANGES OR SENDS AN ORDER, or writes to anybody. It reads what is on file and writes only its own tables. docs/donut_suggestions.md has the whole story.
--
--   donut_suggest_set       the settings, one row each: what one piece short costs, how far an order may drop at once, and so on
--   donut_group_days        one row a store, day and group (Donuts with fancies, or Munchkins): standing, ordered, delivered, kinds, smallest, dollars. From sup_order_lines
--   donut_expects           what a store was expected to sell, from only what was on file the morning it was worked out. live = false: worked out later for the test, by the same rule
--   donut_tests             the test: for each store, day and group, what each way of ordering would have left and run short
--   donut_suggestions       the suggestions as they stood that morning, with their lines by flavor. Never changed after their day; the score is filled in beside them
--
--   donut_expect(from, to, days ahead)      the demand
--   donut_order_rows(from, to, cost, step)  the order, with the spare, the packs and the plain rules beside it. The test and the live suggestion both come from here
--   donut_test(from)                        THE ONE COMMAND: runs the test again over every day on file
--   keep_donut_suggestions()                the morning job: days on file, test, suggestions for the next six days, score of the days that are in

create table if not exists public.donut_suggest_set (k text primary key, v numeric not null, says text not null, changed_at timestamptz not null default now());
insert into public.donut_suggest_set (k, v, says) values
  ('short_donuts', 1.60, 'Dollars lost for one donut short: the sale at the menu price (what the register rang over the pieces, Sep to Dec 2026). The drink that may go with it is not in'),
  ('short_munchkins', 0.44, 'The same for one Munchkin'),
  ('short_times', 1, 'How many times that price one piece short counts. The page also works out 2 and 3'),
  ('step_down', 0.20, 'The most an order may drop below what the store takes now, until its leftovers have been counted at close'),
  ('counts_needed', 10, 'Closing counts in the last 28 days a store needs before step_down no longer holds it'),
  ('half_life', 28, 'Days after which a day on file counts half'),
  ('own_weekday', 5, 'How many average days a store''s own weekday has to outweigh before it moves away from the weekday of all stores'),
  ('own_spread', 10, 'The same for how much a store swings'),
  ('sold_out', 0.95, 'A day that rang up this share of what came, or more, may have sold out'),
  ('sold_out_often', 0.15, 'A store with this share of such days in the last 28 is never given less than it takes now'),
  ('days_needed', 5, 'Days with the register on file a store needs before anything is suggested'),
  ('round_up', 0.85, 'A pack is added once this much of it is missing'),
  ('plain_needed', 6, 'Test days a store needs before a plain rule can take the place of the forecast there'),
  ('plain_better', 0.05, 'How much cheaper the plain rule has to have been'),
  ('score_from', 20261215, 'The first day the test card counts, as a number: 20261215 is December 15, 2026'),
  ('score_clean', 0, '1 once the settings were picked on days before score_from and not touched after')
on conflict (k) do nothing;
create or replace function public.donut_set(p_k text) returns numeric language sql stable set search_path to 'public' as $fn$ select v from donut_suggest_set where k = p_k $fn$;

create table if not exists public.donut_group_days (
  location_code text not null, day date not null, grp text not null check (grp in ('Donuts', 'Munchkins')),
  standing numeric not null, changed numeric not null, delivered numeric not null, kinds int not null, smallest numeric not null, dollars numeric not null, made_at timestamptz not null default now(),
  primary key (location_code, day, grp));
create table if not exists public.donut_expects (
  location_code text not null, day date not null, grp text not null, lead int not null check (lead between 1 and 6), live boolean not null,
  known_to date not null, days_known int not null, same_days int not null, visits numeric, per100 numeric, expect numeric, move numeric, move_why text,
  last_sold numeric, mid_sold numeric, sold_low numeric, sold_high numeric, lefts jsonb, sold_out_days int not null, sold_out_same int not null, counts int not null,
  usual_day date, usual numeric, standing numeric, kinds int, smallest numeric, price numeric, made_at timestamptz not null default now(),
  primary key (location_code, day, grp, lead, live));
create table if not exists public.donut_tests (
  location_code text not null, day date not null, grp text not null, lead int not null, times numeric not null, step numeric not null,
  why_out text, sold numeric, came numeric, price numeric, expect numeric, low numeric, high numeric, rule text, shown numeric, model numeric, standing numeric, last20 numeric, last40 numeric, mid20 numeric, mid40 numeric, made_at timestamptz not null default now(),
  primary key (location_code, day, grp, lead, times, step));
create table if not exists public.donut_suggestions (
  location_code text not null, day date not null, grp text not null, lead int not null, times numeric not null,
  made_day date not null, known_to date not null, days_known int not null, same_days int not null, expect numeric not null, low numeric, high numeric, visits numeric, per100 numeric, move numeric, move_why text,
  sold_low numeric, sold_high numeric, lefts jsonb, usual numeric not null, standing numeric, kinds int, smallest numeric, price numeric, suggested numeric not null, rule text not null, held text, sure text not null, lines jsonb not null, made_at timestamptz not null default now(),
  -- the score, once the day is in. ordered and rung are what really happened; cost = pieces left at the kitchen's price and pieces short at the cost above
  came numeric, sold numeric, sold_out boolean, left_ours numeric, short_ours numeric, cost_ours numeric, left_theirs numeric, short_theirs numeric, cost_theirs numeric, scored_at timestamptz,
  primary key (location_code, day, grp, lead, times));
create index if not exists donut_suggestions_day on public.donut_suggestions (day, lead, times);
comment on table public.donut_suggestions is 'Donut orders Flattop would have suggested, as they stood the morning they were made. Suggestions only: nothing is ordered from here. The score columns are filled in once the delivery and the register are on file.';
alter table public.donut_suggest_set enable row level security; alter table public.donut_group_days enable row level security; alter table public.donut_expects enable row level security;
alter table public.donut_tests enable row level security; alter table public.donut_suggestions enable row level security;
revoke all on table public.donut_suggest_set, public.donut_group_days, public.donut_expects, public.donut_tests, public.donut_suggestions from public, anon, authenticated;

-- Days that are like no other: they never count as a usual day, and a suggestion for one is marked. Small ones (Halloween, Columbus Day and so on) moved visits by under 5% and stay in.
create or replace function public.donut_special(d date) returns text language sql stable set search_path to 'public' as $fn$
  select h.name from holiday_on(d) h where h.name not in ('St. Patrick''s Day', 'Juneteenth', 'Columbus Day', 'Halloween', 'Veterans Day', 'Father''s Day', 'Presidents'' Day', 'Super Bowl Sunday') $fn$;

create or replace function public.donut_group_refresh(p_from date default null) returns integer language plpgsql security definer set search_path to 'public' set jit to off as $$
declare n integer; pk jsonb := coalesce((select answer from kept_answers where k = 'donut_packs'), '{}'); a date := coalesce(p_from, (select max(day) - 35 from sup_order_lines));
begin
  insert into donut_group_days (location_code, day, grp, standing, changed, delivered, kinds, smallest, dollars, made_at)
  select o.location_code, o.day, donut_group(o.category), sum(o.starting), sum(o.cust_adj), sum(o.invoiced), count(distinct o.product_code) filter (where o.invoiced > 0),
    coalesce(sum(coalesce((pk->o.product_code->>'pack')::numeric, case o.category when 'Fancies' then 6 when 'Munchkins' then 120 else 12 end)) filter (where o.invoiced > 0), 0), coalesce(sum(o.invoiced * o.unit_price), 0), now()
  from sup_order_lines o where o.day >= a and donut_group(o.category) is not null group by 1, 2, 3
  on conflict (location_code, day, grp) do update set standing = excluded.standing, changed = excluded.changed, delivered = excluded.delivered, kinds = excluded.kinds, smallest = excluded.smallest, dollars = excluded.dollars, made_at = excluded.made_at
    where (donut_group_days.standing, donut_group_days.changed, donut_group_days.delivered, donut_group_days.kinds, donut_group_days.smallest, donut_group_days.dollars) is distinct from (excluded.standing, excluded.changed, excluded.delivered, excluded.kinds, excluded.smallest, excluded.dollars);
  get diagnostics n = row_count; return n;
end $$;

-- Closing counts, when there are any (branch counts makes donut_left_days). A count beats "delivered minus rung up"
create or replace function public.donut_counted(p_from date, p_to date) returns table (c text, day date, grp text, pieces numeric, pieces_out numeric) language plpgsql stable security definer set search_path to 'public' as $$
begin
  if to_regprocedure('public.donut_left_days(date,date,text)') is null then return; end if;
  return query execute 'select d.location_code, d.day, d.grp, d.pieces, coalesce(d.pieces_out, 0) from donut_left_days($1, $2, null) d where d.basis = ''counted''' using p_from, p_to;
end $$;

-- When the donuts stopped selling, where sales by hour are on file (ct_addons_hour): the share of a usual day's donut checks that comes after the last one, while the store still had other checks.
-- Near 0: they sold until the end, so what was rung up is what people wanted, even on a day that rang up as many as came
create or replace function public.donut_stopped(p_from date, p_to date) returns table (c text, day date, missed numeric) language sql stable security definer set search_path to 'public' as $fn$
  with h as materialized (select a.location_code c, a.day, a.hour, sum(a.donut) dn, sum(a.checks) ck from ct_addons_hour a where a.day between p_from and p_to and a.location_code in (select code from sup_stores) group by 1, 2, 3),
  p as (select hour, sum(dn)::numeric / nullif(sum(sum(dn)) over (), 0) s from h group by 1),
  t as (select h.c, h.day, max(hour) filter (where dn > 0) a, max(hour) filter (where ck >= 3) z from h group by 1, 2)
  select t.c, t.day, coalesce((select sum(p.s) from p where p.hour > t.a and p.hour <= t.z), 0) from t where t.a is not null $fn$;

revoke all on function public.donut_set(text), public.donut_special(date), public.donut_group_refresh(date), public.donut_counted(date, date), public.donut_stopped(date, date) from public, anon, authenticated;
grant execute on function public.donut_set(text), public.donut_special(date), public.donut_group_refresh(date), public.donut_counted(date, date), public.donut_stopped(date, date) to service_role;
