-- The seven reads of this morning (dunkin_peer_labor and so on) become the workings behind kept answers: renamed insight_*, the member check taken out
-- and nobody but the refresh allowed to run them. Nothing used them yet. The page reads the kept answers through dunkin_insights (next file).
-- Run on a fresh database this does the same thing in the same order.
do $do$
declare r record; d text; n text; gate constant text := 'if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object(''allowed'', false); end if;';
begin
  for r in select * from (values ('dunkin_peer_labor(date)', 'insight_labor'), ('dunkin_last_hour(date)', 'insight_hour'), ('dunkin_hours_year(date, int)', 'insight_visits'), ('dunkin_new_store_effect(jsonb)', 'insight_opened'),
      ('dunkin_broke_away(text[], numeric)', 'insight_broke'), ('dunkin_kitchen_fees()', 'insight_fees'), ('dunkin_cash_days()', 'insight_cash')) v(was, now) loop
    n := split_part(r.was, '(', 1);
    execute 'alter function public.' || r.was || ' rename to ' || r.now;
    execute 'revoke all on function public.' || r.now || substr(r.was, length(n) + 1) || ' from public, anon, authenticated';
    d := pg_get_functiondef(('public.' || r.now || substr(r.was, length(n) + 1))::regprocedure);
    if position(gate in d) = 0 then raise exception 'no member check found in %', r.now; end if;
    execute replace(d, gate, '');
  end loop;
end $do$;

-- Every assumption behind the findings, in this one place. The page shows them behind its "i".
--   keep          cents of a sales dollar left after food, paper, royalty, ad fund and card fees. ASSUMED: the rates are not on file.
--   crew          people who would go home when an hour is cut: the low and the high end
--   wage_floor    dollars an hour, where labor dollars over hours come out lower (people clocked at no cost)
--   labor_gap     dollars a day over stores with the same visits, in all four tests, before a store is listed
--   low_hour      a last hour that rings less than this is where to start
--   visit_drop, visit_usd   a store is named when its visits in the worst part of the day are down this share and its sales this much a year
--   near_miles    a sister this close to a new store is held to be near it, in straight-line miles. far_miles: how far out the dots go
--   broke         this far below the middle store's path, in both of the last two stretches of 91 days
--   bacon_over    this much more than the middle store in the state, in both of the last two quarters
--   price_under   this far below the other stores in the state over the top items. odd_price: an item further off than this is another kind of button and is left out
--   keyed_days, keyed_share   cash: a deposit on fewer than this share of days; keyed deposits under this share of the cash expected
create or replace function public.insight_assume() returns jsonb language sql immutable set search_path = public as $$
  select '{"keep":0.55,"crew":[1.5,2],"wage_floor":12,"labor_gap":100,"low_hour":20,"visit_drop":0.10,"visit_usd":20000,"near_miles":5,"far_miles":15,"broke":0.15,"bacon_over":0.10,"price_under":0.02,"odd_price":0.25,"keyed_days":0.5,"keyed_share":0.9}'::jsonb $$;

-- Straight-line miles between two places
create or replace function public.miles(a_lat float8, a_lng float8, b_lat float8, b_lng float8) returns float8 language sql immutable as $$
  select 3958.8 * 2 * asin(least(1, sqrt(sin(radians(b_lat - a_lat) / 2) ^ 2 + cos(radians(a_lat)) * cos(radians(b_lat)) * sin(radians(b_lng - a_lng) / 2) ^ 2))) $$;
revoke all on function public.miles(float8, float8, float8, float8) from public, anon, authenticated;
revoke all on function public.insight_assume() from public, anon, authenticated;
