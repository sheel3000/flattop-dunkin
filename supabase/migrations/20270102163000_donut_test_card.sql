-- The "How good is it" card: donuts are scored with flavors counted (donut_type_tests), Munchkins on the total as before. The answer keeps its shape, so a page written before this shows the corrected numbers too.
-- New beside it: types (each flavor: likely to sell, came, ours), first (what the first version would have cost), range (from day to day), mix (how near the split comes to the picks) .
-- donut_type_test() can now take a first day, so the morning only adds the newest days: the whole of it takes over a minute.
do $do$
declare f text; a text; b text;
begin
  if to_regprocedure('public.donut_type_test(date,numeric)') is null then
    f := pg_get_functiondef('public.donut_type_test()'::regprocedure);
    a := 'FUNCTION public.donut_type_test()'; b := 'FUNCTION public.donut_type_test(p_from date, p_times numeric DEFAULT NULL::numeric)';
    if position(a in f) = 0 then raise exception 'donut_type_test is not the one this file was written for (1)'; end if; f := replace(f, a, b);
    a := 'foreach tm in array array[1, 2, 3]::numeric[] loop'; b := 'foreach tm in array case when p_times is null then array[1, 2, 3]::numeric[] else array[p_times] end loop';
    if position(a in f) = 0 then raise exception 'donut_type_test is not the one this file was written for (2)'; end if; f := replace(f, a, b);
    a := 'x.step = st and x.day >= a and'; b := 'x.step = st and x.day >= greatest(a, p_from) and';
    if position(a in f) = 0 then raise exception 'donut_type_test is not the one this file was written for (3)'; end if; f := replace(f, a, b);
    execute f;
    revoke all on function public.donut_type_test(date, numeric) from public, anon, authenticated;
    grant execute on function public.donut_type_test(date, numeric) to service_role;
  end if;
  f := pg_get_functiondef('public.keep_donut_suggestions()'::regprocedure);
  if position('donut_type_test' in f) = 0 then
    a := $a$  r := r || jsonb_build_object('made', donut_suggest_make(),$a$; b := $b$  -- an older load: run donut_type_test(date, times) by hand, one cost at a time
  if a is null then r := r || jsonb_build_object('types', donut_type_test((select max(day) - 1 from donut_register_days))); end if;
$b$ || a;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'keep_donut_suggestions is not the one this file was written for'; end if;
    execute replace(f, a, b);
  end if;
end $do$;

-- How near a split comes to the flavors picked on the scored days: the share of donuts put on the wrong flavor over the whole stretch, and what small counts alone would give
create or replace function public.donut_mix_score() returns jsonb language sql stable security definer set search_path to 'public' set jit to off set enable_nestloop to off as $fn$
  with a as materialized (select to_date(donut_set('score_from')::int::text, 'YYYYMMDD') d),
  rd as materialized (select r.location_code c, r.day, r.picks from donut_register_days r join (select g::date d from a cross join lateral generate_series(a.d, current_date, interval '1 day') g where donut_special(g::date) is null) z on z.d = r.day),
  y as materialized (select r.c, x.key p, sum(x.value::numeric)::float8 n from rd r cross join lateral jsonb_each_text(r.picks) x where x.key not in ('Chocolate Frosted', 'Strawberry Frosted', 'Coffee Roll', 'Fritter') group by 1, 2),
  q as materialized (select o.location_code c, o.product p, sum(o.invoiced)::float8 q, count(distinct o.day) days from sup_order_lines o join rd on rd.c = o.location_code and rd.day = o.day where donut_group(o.category) = 'Donuts' and o.invoiced > 0 group by 1, 2),
  m as materialized (select * from donut_mix((select d - 1 from a))),
  j as materialized (select q.c, q.p, coalesce(y.n, 0) n, q.q, (m.own + donut_set('lean') * m.pop / sum(m.pop) over (partition by q.c)) * q.days w from q join m on m.c = q.c and m.p = q.p left join y on y.c = q.c and y.p = q.p where q.p not in ('Coffee Roll', 'Fritter') and m.seen >= 200),
  s as materialized (select j.*, sum(n) over (partition by c) nn, sum(q) over (partition by c) qq, sum(w) over (partition by c) ww from j),
  t as (select c, max(nn) nn, sum(abs(n - nn * q / qq)) / 2 today, sum(abs(n - nn * w / ww)) / 2 ours, sum(sqrt(2 / pi() * nn * w / ww * (1 - w / ww))) / 2 chance from s where nn >= 100 group by 1)
  select jsonb_build_object('stores', count(*), 'picks', sum(nn), 'today', round((100 * sum(today) / sum(nn))::numeric, 1), 'ours', round((100 * sum(ours) / sum(nn))::numeric, 1), 'chance', round((100 * sum(chance) / sum(nn))::numeric, 1), 'better', count(*) filter (where ours < today)) from t $fn$;

do $do$
declare f text := pg_get_functiondef('public.donut_test_make()'::regprocedure); a text; b text;
begin
  if position('donut_type_tests' in f) > 0 then return; end if;
  f := replace(f, 'FUNCTION public.donut_test_make()', 'FUNCTION public.donut_total_make()');
  execute f;
  revoke all on function public.donut_total_make() from public, anon, authenticated;
  grant execute on function public.donut_total_make() to service_role;
end $do$;
create or replace function public.donut_test_make() returns jsonb language sql stable security definer set search_path to 'public' set jit to off as $fn$
  with o as materialized (select donut_total_make() j), a as (select to_date(donut_set('score_from')::int::text, 'YYYYMMDD') d),
  t as materialized (select x.* from donut_type_tests x cross join a where x.day >= a.d),
  l as materialized (select t.location_code c, t.day, t.times, v.* from t cross join lateral (values ('shown', new_order, new_left, new_short, new_cost), ('standing', own_order, own_left, own_short, own_cost), ('mid20', plain_order, plain_left, plain_short, plain_cost), ('first', first_order, first_left, first_short, first_cost)) v(r, o, lf, sh, u)),
  b as materialized (select times, c, r, count(*) n, sum(o) o, sum(lf) lf, sum(sh) sh, sum(u) u, count(*) filter (where sh >= 24) sd from l group by 1, 2, 3),
  rl as (select b.times, b.r, sum(b.n) n, sum(b.o) / sum(b.n) o, sum(b.lf) / sum(b.n) lf, sum(b.sh) / sum(b.n) sh, sum(b.sd)::numeric / sum(b.n) sd, sum(b.u) / sum(b.n) u, count(*) stores, count(*) filter (where s.u < b.u - 0.005) better, count(*) filter (where s.u > b.u + 0.005) worse from b join b s on s.times = b.times and s.c = b.c and s.r = 'shown' group by 1, 2),
  dy as (select times, avg(v) m, 1.96 * stddev(v) / sqrt(count(*)) e from (select times, day, avg(own_cost - new_cost) v from t group by 1, 2) q group by 1)
  select case when not exists (select 1 from t) then (select j from o) else (select j - 'big' from o) || jsonb_build_object('by_type', true, 'type_days', (select count(distinct day) from t), 'type_from', (select min(day) from t), 'type_to', (select max(day) from t), 'another', donut_set('score_another'),
    'big', (select jsonb_agg(x) from jsonb_array_elements((select j->'big' from o)) x where x->>'g' = 'Munchkins'),
    'rules', (select jsonb_agg(x) from jsonb_array_elements((select j->'rules' from o)) x where x->>'g' = 'Munchkins') || (select jsonb_agg(jsonb_build_object('g', 'Donuts', 'lead', 1, 'times', times, 'rule', r, 'n', n, 'order', round(o), 'left', round(lf), 'short', round(sh, 1), 'short_days', round(100 * sd), 'cost', round(u, 2), 'stores', stores, 'better', better, 'worse', worse) order by times, r) from rl where r <> 'first'),
    'first', (select jsonb_object_agg(times, round(u, 2)) from rl where r = 'first'), 'range', (select jsonb_object_agg(times, jsonb_build_array(round(m::numeric, 2), round(e::numeric, 2))) from dy),
    'stores', (select jsonb_agg(x) from jsonb_array_elements((select j->'stores' from o)) x where x->>0 = 'Munchkins') || (select jsonb_agg(jsonb_build_array('Donuts', s.c, s.n, round(s.u / s.n, 2), round(st.u / st.n, 2), round(m.u / m.n, 2), round(s.sh / s.n, 1), s.sd) order by (st.u - s.u) / s.n desc) from b s join b st using (times, c) join b m using (times, c) where s.times = 1 and s.r = 'shown' and st.r = 'standing' and m.r = 'mid20'),
    'types', (select jsonb_agg(jsonb_build_array(k, n, w, q, o) order by q - w desc) from (select x.key k, count(*) n, round(avg((x.value->>0)::numeric), 1) w, round(avg((x.value->>1)::numeric), 1) q, round(avg((x.value->>2)::numeric), 1) o from t cross join lateral jsonb_each(t.kinds) x where t.times = 1 group by 1) z where n >= 30), 'mix', donut_mix_score()) end $fn$;
revoke all on function public.donut_mix_score(), public.donut_test_make() from public, anon, authenticated;
grant execute on function public.donut_mix_score(), public.donut_test_make() to service_role;
