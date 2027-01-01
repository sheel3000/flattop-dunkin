-- DONUTS, FANCIES AND MUNCHKINS BY HOUR (Jan 1, 2027): when a kind stops selling. Additive.
-- Filled by crunchtime-pull (addons.ts, donutHours) whenever an items call says addons: true, from the pages it already has: no request more.
-- The same register lines donut_register_refresh takes from a day's items, so a day's pieces come out the same. Nothing about one check.
-- One row a store-day, written whole each time: { "1 Donut": { "6": [rung, dollars], .. }, "D-Variety, Glazed": { .. } }. Hour "x": no time on the line.
create table if not exists public.ct_donut_hours (
  location_code text not null,
  day date not null,
  lines jsonb not null,
  primary key (location_code, day)
);
create index if not exists ct_donut_hours_day on public.ct_donut_hours (day);
alter table public.ct_donut_hours enable row level security;
revoke all on table public.ct_donut_hours from public, anon, authenticated;
comment on table public.ct_donut_hours is 'Donut, fancy and Munchkin register lines by hour, one row a store-day. Read it with donut_hours(). Service only.';

-- One line a store, day, hour and register button. pieces: what the button holds (a dozen is 12), null for a line that only names the flavor of a
-- piece already counted on another button. flavor: the donut order sheet's name, where the line says it. Never add pieces and flavor lines together.
create or replace function public.donut_hours(p_from date, p_to date, p_store text default null)
returns table(location_code text, day date, hour integer, item text, grp text, fancy boolean, flavor text, rung numeric, pieces numeric)
language sql
stable security definer
set search_path to ''
as $function$
  select h.location_code, h.day, case when e.key <> 'x' then e.key::integer end, l.key, coalesce(p.grp, case when l.key ~* 'munchkin' then 'Munchkins' else 'Donuts' end), l.key ~* '^"?x?F[- ]', public.donut_flavor(l.key), (e.value->>0)::numeric, (e.value->>0)::numeric * p.pieces
  from public.ct_donut_hours h
  cross join lateral jsonb_each(h.lines) l
  cross join lateral (select sum((z.value->>1)::numeric) as a from jsonb_each(l.value) z) s
  left join lateral public.register_pieces(l.key, sign(s.a)) p on true
  cross join lateral jsonb_each(l.value) e
  where h.day between p_from and p_to and (p_store is null or h.location_code = p_store)
$function$;
revoke all on function public.donut_hours(date, date, text) from public, anon, authenticated;
comment on function public.donut_hours(date, date, text) is 'Donut, fancy and Munchkin buttons and flavors rung up by store, day and hour. Service only.';
