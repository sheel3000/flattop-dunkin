-- What drives sales: its visits are everybody's visits now (sales_day: Oracle's count without Mobile Guest). It read Oracle's whole count, Mobile Guest in. The card on the count itself now
-- shows what Crunchtime's daily count leaves out of the visits, week by week: nothing before February 22, 2026, 2% to 4% since.
do $do$
declare r record; d text; n integer;
begin
  for r in select * from (values
    (0, 'drivers_months', $t$sum(s.net) net, sum(s.checks) ck from ct_sales_day s$t$, $t$sum(s.net) net, sum(s.checks)::numeric ck, sum(s.checks_ct)::numeric cck from sales_day s$t$, 1),
    (1, 'drivers_months', $t$o.net, o.checks ck,$t$, $t$o.net, c.ck,$t$, 1),
    (2, 'drivers_months', $t$c.net cnet, c.ck cck from$t$, $t$c.net cnet, c.cck from$t$, 1),
    (3, 'drivers_check_make', $t$round(100 * (1 - sum(c.checks) / sum(o.checks)), 2) g$t$, $t$round(100 * (1 - sum(c.checks_ct)::numeric / sum(c.checks)), 2) g$t$, 1),
    (4, 'drivers_check_make', $t$from ct_sales_day c join orc_store_day o on o.location_code = c.location_code and o.day = c.day where c.day >= date '2026-01-01' and c.net >= 100 and c.checks > 0 and o.checks > 0 and abs(o.net - c.net) <= greatest(5, 0.02 * c.net) group by 1$t$, $t$from sales_day c where c.day >= date '2026-01-01' and c.net >= 100 and c.checks > 0 and c.checks_ct > 0 group by 1$t$, 1),
    (5, 'drivers_check_make', $t$join orc_store_day o on o.location_code = x.location_code and o.day = x.day and o.checks > 0 where$t$, $t$join sales_day o on o.location_code = x.location_code and o.day = x.day and o.checks > 0 where$t$, 1)) v(i, fn, a, b, times) order by i loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    n := (length(d) - length(replace(d, r.a, ''))) / length(r.a);
    if n <> r.times then raise exception '% is not the version this file changes: "%" is there % times, not %', r.fn, left(r.a, 80), n, r.times; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $do$;
