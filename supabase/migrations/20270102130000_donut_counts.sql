-- Closing counts: what was really left in the case at the end of the night, typed in by a person. Until now "left" was deliveries minus the register, the most it
-- could be. Additive only: three new tables and new functions; nothing that exists is changed. docs/closing_count.md has the whole story.
--
--   donut_counts              one line a kind (or one line for a whole group). Only ever added to: a correction is a new save, and the earlier lines stay.
--   donut_photo_counts        a count sent by the photo counter, waiting for a person to look it over. Empty while the switch below is off.
--   donut_count_switch        one row. photo_import is off: the import answers "off" and keeps nothing.
--   donut_count_latest(from, to, store)   service: the newest save for each store, day and group
--   donut_left_days(from, to, store)      service: the best answer for what was left, for many days. THE ORDER FORECAST READS THIS
--   donut_left(store, day)                service: the same for one store and day
--
-- The night belongs to the day it started on: until 4 AM in Chicago it is still yesterday's close (donut_night()).

create table if not exists public.donut_counts (
  id bigint generated always as identity primary key,
  save_id uuid not null,                                  -- one tap on "Save count". The phone makes it, so a save sent twice is kept once
  location_code text not null, day date not null,
  grp text not null check (grp in ('Donuts', 'Munchkins')),
  product_code text, product text,                        -- both null: one number for the whole group
  pieces_left integer check (pieces_left between 0 and 5000),
  pieces_out integer check (pieces_out between 0 and 5000), -- thrown out or given away before close, so not in pieces_left. Null: nobody said
  whole boolean not null default true,                    -- every kind was answered. A part count is kept but never used as the day's number
  source text not null check (source in ('hand', 'photo', 'photo_corrected')),
  photo_id bigint, note text check (length(note) <= 300),
  typed_by uuid not null, typed_at timestamptz not null default now(),
  constraint donut_counts_says_something check (pieces_left is not null or pieces_out is not null));
create unique index if not exists donut_counts_once on public.donut_counts (save_id, grp, (coalesce(product_code, '')));
create index if not exists donut_counts_store_day on public.donut_counts (location_code, day, grp, id desc);
create index if not exists donut_counts_day on public.donut_counts (day);
comment on table public.donut_counts is 'What was left at close, typed in by a member. Never updated or deleted: the newest save for a store, day and group counts, the earlier ones are kept. Read it through donut_left_days().';

create table if not exists public.donut_photo_counts (
  id bigint generated always as identity primary key,
  location_code text not null, day date not null, counts jsonb not null, corrected boolean not null default false, taken_at timestamptz,
  sent_by uuid not null, sent_at timestamptz not null default now());
create index if not exists donut_photo_counts_store_day on public.donut_photo_counts (location_code, day, id desc);
create table if not exists public.donut_count_switch (one boolean primary key default true check (one), photo_import boolean not null default false, changed_at timestamptz not null default now());
insert into public.donut_count_switch (one) values (true) on conflict (one) do nothing;

alter table public.donut_counts enable row level security;
alter table public.donut_photo_counts enable row level security;
alter table public.donut_count_switch enable row level security;
revoke all on table public.donut_counts, public.donut_photo_counts, public.donut_count_switch from public, anon, authenticated;

create or replace function public.donut_night() returns date language sql stable set search_path to '' as $fn$ select ((now() at time zone 'America/Chicago') - interval '4 hours')::date $fn$;
revoke all on function public.donut_night() from public, anon, authenticated;
grant execute on function public.donut_night() to service_role;

-- The photo counter's name for each of the kitchen's products. Two products can share one (both long johns are "bar"): then a person has to split them
create or replace function public.donut_photo_kind(p_product text) returns text language sql immutable set search_path to '' as $fn$
  select case
    when p_product ilike '%long john%' then 'bar' when p_product ilike 'unfinished%' then 'other' when p_product = 'Glazed' then 'glazed'
    when p_product in ('Chocolate Frosted', 'Choc Frosted Cake') then 'choc_frosted' when p_product = 'Choc Frosted Sprinkles' then 'choc_sprinkles'
    when p_product = 'Straw Frosted Sprinkles' then 'straw_sprinkles' when p_product = 'Strawberry Frosted' then 'straw' when p_product = 'Van Frosted Sprinkles' then 'vanilla_sprinkles' when p_product = 'Vanilla Frosted' then 'vanilla'
    when p_product = 'Boston Kreme' then 'boston' when p_product = 'Jelly' then 'jelly' when p_product in ('Kreme Delight', 'Bavarian Kreme') then 'creme' when p_product = 'Old Fashioned' then 'old_fashioned'
    when p_product = 'Chocolate Glazed' then 'glazed_choc' when p_product = 'Double Chocolate' then 'double_choc' when p_product ilike 'powdered%' then 'powdered' when p_product ilike '%cinnamon%' then 'cinnamon'
    when p_product = 'French Cruller' then 'cruller' when p_product = 'Blueberry Glazed' then 'blueberry' when p_product = 'Coffee Roll' then 'coffee_roll' when p_product = 'Fritter' then 'fritter'
    when p_product ~* 'butternut|crumb|coconut' then 'crumb' when p_product ilike 'maple%' then 'maple' else 'other' end $fn$;
revoke all on function public.donut_photo_kind(text) from public, anon, authenticated;

-- The newest save for each store, day and group. A group counted by kind is added up; one counted as a single number is that number
create or replace function public.donut_count_latest(p_from date, p_to date, p_store text default null)
returns table (location_code text, day date, grp text, pieces_left numeric, pieces_out numeric, whole boolean, kinds jsonb, source text, saves integer, typed_at timestamptz, typed_by uuid, save_id uuid, note text)
language sql stable security definer set search_path to 'public' as $fn$
  with c as materialized (select * from donut_counts where day between p_from and p_to and (p_store is null or location_code = p_store)),
  last as (select distinct on (c.location_code, c.day, c.grp) c.location_code, c.day, c.grp, c.save_id from c order by c.location_code, c.day, c.grp, c.id desc),
  n as (select c.location_code, c.day, c.grp, count(distinct c.save_id)::int n from c group by 1, 2, 3)
  select l.location_code, l.day, l.grp, sum(c.pieces_left)::numeric, sum(c.pieces_out)::numeric, bool_and(c.whole), jsonb_object_agg(c.product_code, c.pieces_left) filter (where c.product_code is not null and c.pieces_left is not null),
    max(c.source), max(n.n), max(c.typed_at), (array_agg(c.typed_by))[1], l.save_id, max(c.note)
  from last l join c on c.save_id = l.save_id and c.location_code = l.location_code and c.day = l.day and c.grp = l.grp join n on n.location_code = l.location_code and n.day = l.day and n.grp = l.grp
  group by l.location_code, l.day, l.grp, l.save_id $fn$;
revoke all on function public.donut_count_latest(date, date, text) from public, anon, authenticated;
grant execute on function public.donut_count_latest(date, date, text) to service_role;

-- The best answer for what was left, one row a store, day and group (Donuts holds coffee rolls and fritters, as everywhere else).
--   basis 'counted'  pieces is what a person counted at close. pieces_out is what was thrown out or given away before close, null when nobody said
--   basis 'most'     nobody counted: pieces is delivered minus rung up, never below zero. It is THE MOST it could be, not what was left
--   basis 'none'     nobody counted and the delivery or the register isn't on file: pieces is null
-- gap is always delivered minus rung up as it is (below zero when more was rung up than came), so the two can be held against each other.
-- To compare with the gap, use pieces + coalesce(pieces_out, 0): the gap holds both. A part count (whole = false) is never used as the number
create or replace function public.donut_left_days(p_from date, p_to date, p_store text default null)
returns table (location_code text, day date, grp text, pieces numeric, basis text, pieces_out numeric, delivered numeric, rung numeric, gap numeric, kinds jsonb, source text, counted_at timestamptz)
language sql stable security definer set search_path to 'public' set jit to off as $fn$
  with came as materialized (select o.location_code c, o.day d, donut_group(o.category) g, sum(o.invoiced) q from sup_order_lines o where o.day between p_from and p_to and (p_store is null or o.location_code = p_store) and donut_group(o.category) is not null group by 1, 2, 3),
  reg as materialized (select r.location_code c, r.day d, r.donuts, r.munchkins from donut_register_days r where r.day between p_from and p_to and (p_store is null or r.location_code = p_store)),
  cnt as materialized (select * from donut_count_latest(p_from, p_to, p_store)),
  k as (select c, d, g from came union select cnt.location_code, cnt.day, cnt.grp from cnt),
  j as (select k.c, k.d, k.g, came.q, case k.g when 'Donuts' then reg.donuts else reg.munchkins end r, n.pieces_left l, n.pieces_out o, coalesce(n.whole and n.pieces_left is not null, false) ok, n.kinds, n.source, n.typed_at
    from k left join came on came.c = k.c and came.d = k.d and came.g = k.g left join reg on reg.c = k.c and reg.d = k.d left join cnt n on n.location_code = k.c and n.day = k.d and n.grp = k.g)
  select c, d, g, case when ok then l when q is not null and r is not null then greatest(q - r, 0) end, case when ok then 'counted' when q is not null and r is not null then 'most' else 'none' end,
    case when ok then o end, q, r, q - r, case when ok then j.kinds end, case when ok then j.source end, case when ok then j.typed_at end from j $fn$;
revoke all on function public.donut_left_days(date, date, text) from public, anon, authenticated;
grant execute on function public.donut_left_days(date, date, text) to service_role;
create or replace function public.donut_left(p_store text, p_day date)
returns table (grp text, pieces numeric, basis text, pieces_out numeric, delivered numeric, rung numeric, gap numeric, kinds jsonb, source text, counted_at timestamptz)
language sql stable security definer set search_path to 'public' as $fn$
  select d.grp, d.pieces, d.basis, d.pieces_out, d.delivered, d.rung, d.gap, d.kinds, d.source, d.counted_at from donut_left_days(p_day, p_day, p_store) d where p_store is not null order by d.grp $fn$;
revoke all on function public.donut_left(text, date) from public, anon, authenticated;
grant execute on function public.donut_left(text, date) to service_role;
comment on function public.donut_left(text, date) is 'The best answer for what was left at a store: a closing count when there is one (basis counted), otherwise deliveries minus the register, the most it could be (basis most).';
