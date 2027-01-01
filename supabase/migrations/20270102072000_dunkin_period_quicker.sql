-- dunkin_period, the same answer in half the time or less: bills are picked by day before they are added up, and sales and labor days can be found by day.
-- Two indexes and one of this branch's own functions; no data changes. Checked: a week, a month and three months give the same answer, letter for letter, before and after.
create index if not exists ct_sales_day_day on public.ct_sales_day (day);
create index if not exists ct_labor_day_day on public.ct_labor_day (day);
do $do$
declare f text := pg_get_functiondef('public.dunkin_period(date,date,date,date,date,date,text[])'::regprocedure);
  o constant text := 'f as (select w.k, x.location_code c, sum(x.food) food, sum(x.paper) paper, sum(x.purchases) bought, sum(x.bills) bills from w join ct_food_day x on x.day between w.a and w.z join st on st.c = x.location_code group by 1, 2),';
begin
  if position(o in f) = 0 then raise exception 'dunkin_period is not the one this file was written for'; end if;
  execute replace(f, o, 'fd as materialized (select x.location_code c, x.day, x.food, x.paper, x.purchases, x.bills from ct_food_day x join st on st.c = x.location_code where x.day between p_from and p_to or x.day between v_yf and v_yt or x.day between v_pf and v_pt),
  f as (select w.k, x.c, sum(x.food) food, sum(x.paper) paper, sum(x.purchases) bought, sum(x.bills) bills from w join fd x on x.day between w.a and w.z group by 1, 2),');
end $do$;
