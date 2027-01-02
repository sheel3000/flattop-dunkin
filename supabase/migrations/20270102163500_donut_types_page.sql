-- Donuts > Orders > Suggested: the day's flavors over all stores, for the "By type" card. One key added to dunkin_donut_suggest(): kinds, a row a flavor:
-- [flavor, takes now, likely to sell, suggested, left now, short now, stores taking fewer, stores taking more, stores where the register can be read for it]. Donuts only. The same lines each store's sheet shows, added up.
do $do$
declare f text := pg_get_functiondef('public.dunkin_donut_suggest(date,numeric)'::regprocedure); a text; b text;
begin
  if position('''kinds''' in f) > 0 then return; end if;
  a := $a$    'names', (select jsonb_object_agg(s.code$a$;
  b := $b$    'kinds', (select coalesce(jsonb_agg(jsonb_build_array(p, q, w, o, lf, sh, fewer, more, seen) order by q - w desc), '[]') from (select x->>'product' p, sum((x->>'now')::numeric) q, round(sum((x->>'want')::numeric)) w, sum((x->>'suggested')::numeric) o, round(sum((x->>'left_now')::numeric)) lf, round(sum((x->>'short_now')::numeric)) sh,
        count(*) filter (where (x->>'suggested')::numeric < (x->>'now')::numeric) fewer, count(*) filter (where (x->>'suggested')::numeric > (x->>'now')::numeric) more, count(*) filter (where x->>'share' <> 'today') seen
      from (select distinct on (location_code) lines from donut_suggestions where day = d and times = p_times and grp = 'Donuts' order by location_code, lead) s cross join lateral jsonb_array_elements(s.lines) x where x ? 'want' and not x ? 'new' group by 1) k where q > 0),
$b$ || a;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'dunkin_donut_suggest is not the one this file was written for'; end if;
  execute replace(f, a, b);
end $do$;
