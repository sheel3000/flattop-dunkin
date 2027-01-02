-- dunkin_profit_months in dollars and cents, so a hundred stores rounded one by one don't come to a few dollars more or less than the same month on Every store.
-- Every month on file since both the bills and the labor are, store by store, in the same order of columns. p_store: one store only. Members only.
create or replace function public.dunkin_profit_months(p_store text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare m0 date; m1 date; r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select (date_trunc('month', greatest((select min(day) from ct_food_day where bills > 0), (select min(day) from ct_labor_day where cost > 0)) + interval '1 month' - interval '1 day'))::date into m0;
  select date_trunc('month', max(day))::date into m1 from ct_sales_day where net > 0;
  with st as materialized (select code from ct_locations where active and code <> '000000' and (p_store is null or code = p_store)),
  s as materialized (select location_code c, date_trunc('month', day)::date m, sum(net) net, count(*) filter (where net >= 100) days from ct_sales_day where day >= m0 and (p_store is null or location_code = p_store) group by 1, 2),
  l as materialized (select location_code c, date_trunc('month', day)::date m, sum(cost) cost, count(*) filter (where cost > 0) days from ct_labor_used where day >= m0 and (p_store is null or location_code = p_store) group by 1, 2),
  f as materialized (select location_code c, date_trunc('month', day)::date m, sum(food) food, sum(paper) paper, sum(purchases) bills, count(*) filter (where distributor > 0) drops from ct_food_day where day >= m0 and bills > 0 and (p_store is null or location_code = p_store) group by 1, 2),
  d as materialized (select location_code c, date_trunc('month', paid_on)::date m, sum(commission + other_fees + ads) usd from delivery_statements where p_store is null or location_code = p_store group by 1, 2)
  select coalesce(jsonb_agg(x.j order by x.m), '[]'::jsonb) into r from (
    select s.m, jsonb_build_array(to_char(s.m, 'YYYY-MM'), jsonb_agg(jsonb_build_array(s.c, round(s.net, 2), s.days, round(f.food, 2), round(f.paper, 2), round(f.bills, 2), round(l.cost, 2), coalesce(l.days, 0), coalesce(f.drops, 0), round(d.usd, 2)) order by s.c)) j
    from s join st on st.code = s.c left join l on l.c = s.c and l.m = s.m left join f on f.c = s.c and f.m = s.m left join d on d.c = s.c and d.m = s.m where s.net > 0 group by s.m) x;
  return jsonb_build_object('allowed', true, 'first', m0, 'last_day', (select max(day) from ct_sales_day where net > 0), 'months', r);
end $fn$;
