-- The test card also says how it comes out with the days that rang up as much as came. They are left out of the main score because a sold-out shelf hides what people wanted, but where sales by hour
-- are on file (42 such store-days by Jan 1, 2027) donuts sold to the end on every one, so leaving them out flatters a smaller order. 'big' in donut_test_make(): the same score with them in. One line added in place.
do $do$
declare f text := pg_get_functiondef('public.donut_test_make()'::regprocedure);
  a constant text := $a$  select jsonb_build_object('from', (select min(day) from ok),$a$;
  b constant text := $b$  select jsonb_build_object('big', (select jsonb_agg(jsonb_build_object('g', g, 'times', times, 'n', n, 'shown', round(su / n, 2), 'standing', round(au / n, 2), 'short_days', round(100 * sd / n, 1), 'short_days_standing', round(100 * ad / n, 1), 'stores', stores, 'better', better) order by g, times)
      from (select g, times, sum(n) n, sum(su) su, sum(au) au, sum(sd) sd, sum(ad) ad, count(*) stores, count(*) filter (where su < au - 0.005) better
        from (select grp g, times, location_code, count(*)::numeric n, sum(greatest(shown - sold, 0) * price + greatest(sold - shown, 0) * cs) su, sum(greatest(standing - sold, 0) * price + greatest(sold - standing, 0) * cs) au, count(*) filter (where sold > shown)::numeric sd, count(*) filter (where sold > standing)::numeric ad
          from t where lead = 1 and (why_out is null or why_out = 'may have sold out') group by 1, 2, 3) s1 group by 1, 2) s2), 'from', (select min(day) from ok),$b$;
begin
  if position('''big''' in f) > 0 then return; end if;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_test_make is not the one this file was written for'; end if;
  execute replace(f, a, b);
end $do$;
