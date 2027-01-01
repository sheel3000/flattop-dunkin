-- The weekly weather and holiday sums, quicker: the stores that are usually open are found in one join, not once a holiday (48 seconds before). The same numbers come out. Additive: two lines of one function.
do $do$
declare v_def text := pg_get_functiondef('public.wx_effects_refresh()'::regprocedure);
  v_old1 constant text := '  i1 as (insert into wx_effects';
  v_new1 constant text := '  o as materialized (select g.day, b.code from (select distinct day from wxe where name is not null) g cross join generate_series(7, 35, 7) b7(k) join s b on b.day = g.day - b7.k group by 1, 2 having count(*) >= 3),' || chr(10) || '  i1 as (insert into wx_effects';
  v_old2 constant text := '(select count(*) from (select b.location_code from ct_sales_day b where b.day in (q.day - 7, q.day - 14, q.day - 21, q.day - 28, q.day - 35) and b.net >= 100 group by 1 having count(*) >= 3) o where not exists (select 1 from wxe z where z.code = o.location_code and z.day = q.day and z.v >= 0.1))';
  v_new2 constant text := '(select count(*) from o where o.day = q.day and o.code <> all (array_agg(q.code)))';
begin
  if position(v_new2 in v_def) > 0 then return; end if;
  if position(v_old1 in v_def) = 0 or position(v_old2 in v_def) = 0 then raise exception 'wx_effects_refresh no longer has the lines this expects'; end if;
  execute replace(replace(v_def, v_old1, v_new1), v_old2, v_new2);
end
$do$;
