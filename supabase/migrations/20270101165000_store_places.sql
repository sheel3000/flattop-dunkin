-- Where each store is, so distances between sister stores can be worked out. Applied Jan 1, 2027.
-- Filled once by hand from public address lookups (US Census geocoder, then OpenStreetMap contributors, ODbL).
-- Only a store's street address was ever sent. `source` = 'approximate' where the spot was set from nearby points on the same road.
-- The rows themselves are not in the repo. Two stores had no honest match and are left out: 346333 and 363848.
create table if not exists public.store_places (
  code text primary key,
  lat numeric not null,
  lng numeric not null,
  source text not null,
  matched text,
  request_id bigint,
  placed_at timestamptz not null default now()
);
alter table public.store_places enable row level security;
revoke all on public.store_places from public, anon, authenticated;

create table if not exists public.store_places_ask (
  code text primary key,
  address text not null,
  request_id bigint,
  asked_at timestamptz not null default now()
);
alter table public.store_places_ask enable row level security;
revoke all on public.store_places_ask from public, anon, authenticated;

-- straight-line miles between two points
create or replace function public.store_miles(a_lat numeric, a_lng numeric, b_lat numeric, b_lng numeric)
returns numeric language sql immutable set search_path to '' as $$
  select round((3958.8 * 2 * asin(sqrt(power(sin(radians((b_lat - a_lat)::float8) / 2), 2)
    + cos(radians(a_lat::float8)) * cos(radians(b_lat::float8)) * power(sin(radians((b_lng - a_lng)::float8) / 2), 2))))::numeric, 2)
$$;
