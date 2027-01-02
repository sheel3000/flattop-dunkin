-- Profit > By store: sales, less the food and paper that were billed, less labor, store by store. What is left is not profit: royalty, ad fund, rent, utilities, insurance and payroll taxes are not on file.
-- Nothing is worked out here beyond sums; what is left, the shares and who counts are in app/src/dunkin/profit.ts, so the page, the store's card and the checks use one rule.
--   sales   ct_sales_day, net                       labor   ct_labor_used (a manager's clock that never stops is left out), days counts the days with a labor cost
--   food    ct_food_day: food, paper, and bills = every line on the same vendors' bills, tax and fees included, by the date of the bill. drops: days with a distributor bill
--   apps    what the delivery apps kept (commission, other fees, ads) by the day they paid, only where a payout file was added. null: none on file
create or replace function public.profit_sums(p_from date, p_to date, p_codes text[] default null)
returns table (c text, net numeric, days int, food numeric, paper numeric, bills numeric, labor numeric, labor_days int, drops int, apps numeric)
language sql stable set search_path = public as $fn$
  with st as materialized (select code from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))),
  s as materialized (select s.location_code c, sum(s.net) net, count(*) filter (where s.net >= 100)::int days from ct_sales_day s where s.day between p_from and p_to group by 1),
  l as materialized (select b.location_code c, sum(b.cost) cost, count(*) filter (where b.cost > 0)::int days from ct_labor_used b where b.day between p_from and p_to group by 1),
  f as materialized (select f.location_code c, sum(f.food) food, sum(f.paper) paper, sum(f.purchases) bills, count(*) filter (where f.distributor > 0)::int drops from ct_food_day f where f.day between p_from and p_to and f.bills > 0 group by 1),
  d as materialized (select d.location_code c, sum(d.commission + d.other_fees + d.ads) usd from delivery_statements d where d.paid_on between p_from and p_to group by 1)
  select st.code, round(s.net, 2), s.days, round(f.food, 2), round(f.paper, 2), round(f.bills, 2), round(l.cost, 2), coalesce(l.days, 0), coalesce(f.drops, 0), round(d.usd, 2)
  from st join s on s.c = st.code left join l on l.c = st.code left join f on f.c = st.code left join d on d.c = st.code where s.net > 0
$fn$;
revoke all on function public.profit_sums(date, date, text[]) from public, anon, authenticated;

-- One stretch, the one before and the one a year before. A store is [code, sales, days, food, paper, bills, labor, labor days, distributor days, app fees]. Members only.
create or replace function public.dunkin_profit(p_from date, p_to date, p_prev_from date, p_prev_to date, p_year_from date, p_year_to date, p_codes text[] default null) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare r jsonb := '{}'; k text; a date; z date; f0 date; l0 date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then return jsonb_build_object('allowed', true, 'error', 'a first and a last day are needed'); end if;
  select min(day) into f0 from ct_food_day where bills > 0; select min(day) into l0 from ct_labor_day where cost > 0;
  for k, a, z in values ('cur', p_from, p_to), ('prev', p_prev_from, p_prev_to), ('year', p_year_from, p_year_to) loop
    -- a stretch that starts before the bills or the clock-ins do would read as all profit
    r := r || jsonb_build_object(k, case when a < greatest(f0, l0) then null else (select coalesce(jsonb_agg(jsonb_build_array(c, net, days, food, paper, bills, labor, labor_days, drops, apps) order by c), '[]'::jsonb) from profit_sums(a, z, p_codes)) end);
  end loop;
  return jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'first', greatest(f0, l0), 'last_bill', (select max(day) from ct_food_day where bills > 0),
    'apps', (select coalesce(jsonb_agg(jsonb_build_array(app, a, z) order by app), '[]'::jsonb) from (select app, min(paid_on) a, max(paid_on) z from delivery_statements group by 1) x)) || r;
end $fn$;
revoke all on function public.dunkin_profit(date, date, date, date, date, date, text[]) from public, anon;
grant execute on function public.dunkin_profit(date, date, date, date, date, date, text[]) to authenticated, service_role;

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
    select s.m, jsonb_build_array(to_char(s.m, 'YYYY-MM'), jsonb_agg(jsonb_build_array(s.c, round(s.net), s.days, round(f.food), round(f.paper), round(f.bills), round(l.cost), coalesce(l.days, 0), coalesce(f.drops, 0), round(d.usd)) order by s.c)) j
    from s join st on st.code = s.c left join l on l.c = s.c and l.m = s.m left join f on f.c = s.c and f.m = s.m left join d on d.c = s.c and d.m = s.m where s.net > 0 group by s.m) x;
  return jsonb_build_object('allowed', true, 'first', m0, 'last_day', (select max(day) from ct_sales_day where net > 0), 'months', r);
end $fn$;
revoke all on function public.dunkin_profit_months(text) from public, anon;
grant execute on function public.dunkin_profit_months(text) to authenticated, service_role;

insert into public.store_questions (seed, kind, stores, question, why, live) values
  ('profit-labor', 'labor', '{}', 'Does labor in Crunchtime include payroll taxes, or managers on a salary?', 'In December 2026 an hour came to $15.40 in Illinois and $11.94 in Indiana, which reads like wages alone. If the taxes aren''t in it, every store keeps less than Profit by store shows.', null),
  ('profit-rent', 'other', '{}', 'What rent does each store pay a month, and do taxes or shared costs come on top?', 'It isn''t on file, so Profit by store stops before it. An owner can type it in on that page.', null)
on conflict (seed) do nothing;
