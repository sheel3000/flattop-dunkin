-- Guests > Reviews > By store, the stores with no reviews: say what our own sales show, not only what Google says. "Permanently closed" on Google was an old number for a store
-- that is open under a new one. Read only; no table is touched.
create or replace function public.review_left_why(p_code text) returns text language sql stable security definer set search_path to '' as $fn$
  with a as (select l.code, regexp_replace(regexp_replace(lower(regexp_replace(l.name, '^\s*\d+\s*-\s*', '')), '\m(road|rd|street|st|avenue|ave|drive|dr|highway|hwy|boulevard|blvd|suite|ste)\M', '', 'g'), '[^a-z0-9]', '', 'g') || '|' || lower(coalesce(l.city, '')) k from public.ct_locations l where l.code <> '000000'),
  s as (select min(x.day) a, max(x.day) z from public.ct_sales_day x where x.location_code = p_code and x.net >= 100),
  top as (select max(x.day) z, min(x.day) a from public.ct_sales_day x where x.net >= 100),
  twin as (select b.code from a me join a b on b.k = me.k and b.code <> me.code where me.code = p_code and exists (select 1 from public.ct_sales_day x, top where x.location_code = b.code and x.net >= 100 and x.day > top.z - 14) limit 1),
  p as (select g.closed, g.proof from public.gr_places g where g.code = p_code)
  select case
    when s.z is null and twin.code is not null then 'An old number for this address. The store is open as #' || twin.code || '.'
    when s.z is null and p.closed then 'Closed. Google says so, and it has no sales since at least ' || to_char(top.a, 'FMMonth YYYY') || '.'
    when s.z is null then 'Not open yet, as far as we can see. No sales on file and no Google listing.'
    when s.z > top.z - 14 and s.a > top.z - 60 then 'Open. First sales on ' || to_char(s.a, 'FMMonth FMDD, YYYY') || '. Google has no listing for it yet.'
    when s.z > top.z - 14 then 'Open, going by its sales. ' || case when p.closed then 'Google says it is permanently closed, so the listing needs fixing.' else 'Google has no listing at this address.' end
    else 'Closed, going by its sales. The last were on ' || to_char(s.z, 'FMMonth FMDD, YYYY') || '.' end
  from s cross join top left join twin on true left join p on true
$fn$;
revoke all on function public.review_left_why(text) from public, anon, authenticated;
do $do$
declare d text := pg_get_functiondef('public.dunkin_reviews(text,text)'::regprocedure); a text := $a$case when p.closed then 'Google says this store is permanently closed.' else p.proof end$a$; b text := 'public.review_left_why(p.code)';
begin
  if position(b in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'the line to change was not found once'; end if;
  execute replace(d, a, b);
end $do$;
