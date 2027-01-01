-- Adds only; deletes nothing.
-- dunkin_stores_table: voids_count and voids_amount now come from Crunchtime's store days, for the same 28 days as the sales columns, so
-- they move with the day picked instead of standing on the one month read from Oracle. Dollars agree with Oracle's (December 2026: within
-- 1% for the group). THE COUNT DOES NOT: Crunchtime counts about a quarter as many voids as Oracle for the same dollars, so a count from
-- one is never set beside a count from the other. In periods: "voids" (from, to) is new; voids_month is now empty.
do $do$
declare d text; was text; pair text[];
begin
  select md5(prosrc), pg_get_functiondef(oid) into was, d from pg_proc where oid = 'public.dunkin_stores_table(date)'::regprocedure;
  if was <> 'e18415f24f81b232fc94ad402ec95c30' then raise exception 'dunkin_stores_table is not the version this change was written for'; end if;
  foreach pair slice 1 in array array[
    ['v_om text; v_am text;', 'v_om text;'],
    [$x$  -- VOIDS MONTH: the same rule for the adjustments, which are read for their own months (December 2026 first)
  select o.period into v_am
    from (select m.period, count(distinct m.location_code) n from orc_store_month m where m.kind = 'adjust' and m.period <= to_char(v_d, 'YYYY-MM') group by 1) o
   where o.n * 2 >= (select max(z.n) from (select count(distinct m.location_code) n from orc_store_month m where m.kind = 'adjust' and m.period <= to_char(v_d, 'YYYY-MM') group by m.period) z)
   order by o.period desc limit 1;
$x$, ''],
    ['v_om om, v_am am)', 'v_om om)'],
    [$x$  oa as (select m.location_code c, sum(m.n1) vn, sum(m.n2) va from orc_store_month m cross join v where m.kind = 'adjust' and m.name in ('Voids', 'Manager Voids') and m.period = v.am group by 1),$x$,
     $x$  oa as (select s.location_code c, sum(s.void_count) vn, sum(s.voids) va from ct_sales_day s cross join v where s.net >= 100 and s.day between v.m0 and v.d group by 1),$x$],
    [$x$'voids_month', v.am, 'voids_stores', (select count(*) from oa)$x$, $x$'voids_month', null, 'voids_stores', (select count(*) from oa join st on st.c = oa.c where oa.vn is not null), 'voids', jsonb_build_object('from', v.m0, 'to', v.d)$x$]] loop
    if (length(d) - length(replace(d, pair[1], ''))) <> length(pair[1]) then raise exception 'not found exactly once: %', left(pair[1], 80); end if;
    d := replace(d, pair[1], pair[2]);
  end loop;
  execute d;
end
$do$;
