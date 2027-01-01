-- ADD-ON RATES: what was bought together, by store, day, hour and way of ordering (Jan 1, 2027). Additive.
-- Filled by crunchtime-pull (addons.ts) from the pages of checks the items read already has in hand: no request more, and only when the call says
-- addons: true. Totals only: nothing about one check, one guest or one person is kept.
-- way is the register's own revenue center code. Which code is the counter, the drive-thru or the app is not known yet.
-- Size: about 60 rows a store a day, so near 1 MB a day for every store.
create table if not exists public.ct_addons_hour (
  location_code text not null,
  day date not null,
  hour smallint not null check (hour between 0 and 23),
  way text not null,
  checks integer not null,         -- checks with something bought on them
  drink integer not null,          -- with a drink
  food integer not null,           -- with food that is not a donut
  donut integer not null,          -- with a donut or Munchkins
  drink_food integer not null,
  drink_donut integer not null,
  drink_any integer not null,      -- a drink and food or a donut
  other integer not null,          -- with something else: beans, mugs, ice cream, names not known yet
  items integer not null,          -- pieces bought
  one integer not null, two integer not null, three integer not null,                             -- checks with one piece, two, three or more
  cup_s integer not null, cup_m integer not null, cup_l integer not null, cup_xl integer not null, -- drinks by cup
  amount numeric not null, amount_drink_only numeric not null, amount_drink_any numeric not null,
  primary key (location_code, day, hour, way)
);
create index if not exists ct_addons_hour_day on public.ct_addons_hour (day);
alter table public.ct_addons_hour enable row level security;
revoke all on table public.ct_addons_hour from public, anon, authenticated;
comment on table public.ct_addons_hour is 'What was bought together, totals by store, day, hour and revenue center code. Service only.';
