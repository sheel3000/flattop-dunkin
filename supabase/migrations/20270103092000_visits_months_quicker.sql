-- The months in insight_visits() took over a minute, read store by store. The same sums, from one read of the state's days (20270103090000 put them in)
do $do$
declare f text := pg_get_functiondef('public.insight_visits(date, integer)'::regprocedure); a int; z int; w text := $t$  w as (select * from bl order by usd limit 1)
$t$;
begin
  a := position($t$(select jsonb_agg(jsonb_build_array(q.m, q.d, q.s, q.v) order by q.m) from (select to_char(x.day$t$ in f); z := position($t$group by 1) q),
        'by_store'$t$ in f);
  if a = 0 or z < a or (length(f) - length(replace(f, w, ''))) <> length(w) then raise exception 'insight_visits is not as expected: % % ', a, z; end if;
  f := left(f, a - 1) || '(select jsonb_agg(jsonb_build_array(ym.m, ym.d, ym.s, ym.v) order by ym.m) from ym)' || substr(f, z + length('group by 1) q)'));
  execute replace(f, w, $t$  w as materialized (select * from bl order by usd limit 1),
  yd as materialized (select g::date d from generate_series((v_to - 363)::timestamp, v_to::timestamp, interval '1 day') g where (extract(isodow from g) >= 6) = (select w.we from w) and sched_holiday(g::date) is null and sched_holiday(g::date - 364) is null),
  ys as materialized (select s.location_code c, s.day, s.net, s.checks v from sales_day s where s.day between v_to - 727 and v_to and s.net >= 100 and s.location_code = any (array(select l.code from ct_locations l where l.active and l.code <> '000000' and l.state = (select w.st from w)))),
  ym as (select to_char(x.day, 'YYYY-MM') m, count(distinct x.day) d, round(100 * (sum(x.net) / sum(y.net) - 1), 1) s, round(100 * (sum(x.v)::numeric / nullif(sum(y.v), 0) - 1), 1) v
         from ys x join yd on yd.d = x.day join ys y on y.c = x.c and y.day = x.day - 364 join same_store_from() sf on sf.code = x.c and x.day >= sf.from_day group by 1)
$t$);
end $do$;
