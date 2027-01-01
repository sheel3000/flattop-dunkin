-- Adds only; deletes nothing.
-- dunkin_stores_table: the voids columns take the latest month of Oracle's adjustments on file, not the month of the order types.
-- Order types by store are on file for November 2026 and voids for December, so one month for both left the voids blank.
-- New in periods: voids_month, voids_stores. Everything else stays as in 20270101100000_dunkin_stores_table.sql: this changes five
-- places in that function's text and refuses to run if the function in the database is not exactly that one.
do $do$
declare d text; was text; pair text[];
begin
  select md5(prosrc), pg_get_functiondef(oid) into was, d from pg_proc where oid = 'public.dunkin_stores_table(date)'::regprocedure;
  if was <> '5f9c0ecb71861bc48db298f9849c1be5' then raise exception 'dunkin_stores_table is not the version this change was written for'; end if;
  foreach pair slice 1 in array array[
    ['v_om text;', 'v_om text; v_am text;'],
    ['  with v as (select v_d d,', $x$  -- VOIDS MONTH: the same rule for the adjustments, which are read for their own months (December 2026 first)
  select o.period into v_am
    from (select m.period, count(distinct m.location_code) n from orc_store_month m where m.kind = 'adjust' and m.period <= to_char(v_d, 'YYYY-MM') group by 1) o
   where o.n * 2 >= (select max(z.n) from (select count(distinct m.location_code) n from orc_store_month m where m.kind = 'adjust' and m.period <= to_char(v_d, 'YYYY-MM') group by m.period) z)
   order by o.period desc limit 1;
  with v as (select v_d d,$x$],
    ['v_om om)', 'v_om om, v_am am)'],
    [$x$m.name in ('Voids', 'Manager Voids') and m.period = v.om$x$, $x$m.name in ('Voids', 'Manager Voids') and m.period = v.am$x$],
    [$x$'oracle_stores', (select count(*) from oo))$x$, $x$'oracle_stores', (select count(*) from oo), 'voids_month', v.am, 'voids_stores', (select count(*) from oa))$x$]] loop
    if (length(d) - length(replace(d, pair[1], ''))) <> length(pair[1]) then raise exception 'not found exactly once: %', pair[1]; end if;
    d := replace(d, pair[1], pair[2]);
  end loop;
  execute d;
end
$do$;
