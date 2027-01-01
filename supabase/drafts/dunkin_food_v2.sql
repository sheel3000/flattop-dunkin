-- DRAFT, NOT APPLIED (Jan 1, 2027). Waiting for a go from the coordinator and then the owner's approval card.
-- dunkin_food, second version, and the two small tables it now reads. Additive: two new tables, one new function, one function replaced.
-- Why: the first version read every bill line (1.8 million rows) on each call. It ran past the app's 8 second limit once all
-- 18 months were loaded, and spilled to scratch files. Now the lines are added up once, a month at a time, by food_month_refresh(),
-- and dunkin_food reads about two thousand rows. Its answer keeps its shape; each month row gains "days" (the most days of sales
-- any store has on file that month) and "days_in" (days in the month), so a page can say why a month is empty.
--
-- ct_food_month: one row a store and month: bills, purchases by vendor, and the bill lines by group (food, paper, premium, other, unknown).
-- ct_count_totals: one row a store and count day: counted stock by group. Lines under no storage place (UNASGN) are left out.
-- food_month_refresh(p_month): fills both. With a day it redoes that month only (and the counts around it); with no argument, every
--   month on file. It works one month at a time so no step is heavy. Run it after loading bills or counts. Nothing is deleted:
--   a store and month whose bills went away is set to zero.

create table if not exists public.ct_food_month (
  location_code text not null,
  month date not null,
  bills integer not null default 0,
  purchases numeric not null default 0,
  distributor numeric not null default 0,
  kitchen numeric not null default 0,
  others numeric not null default 0,
  lines integer not null default 0,
  food numeric, paper numeric, premium numeric, other numeric, unknown numeric,
  refreshed_at timestamptz not null default now(),
  primary key (location_code, month)
);
alter table public.ct_food_month enable row level security;
comment on table public.ct_food_month is 'Vendor bills by store and month, added up from ct_orders and ct_order_lines by food_month_refresh(). Read by dunkin_food.';

create table if not exists public.ct_count_totals (
  location_code text not null,
  day date not null,
  food numeric not null default 0,
  paper numeric not null default 0,
  other numeric not null default 0,
  lines integer not null default 0,
  refreshed_at timestamptz not null default now(),
  primary key (location_code, day)
);
alter table public.ct_count_totals enable row level security;
comment on table public.ct_count_totals is 'Counted stock by store and count day (storage UNASGN left out), added up from ct_counts by food_month_refresh(). Read by dunkin_food.';

create or replace function public.food_month_refresh(p_month date default null)
returns integer
language plpgsql
security definer
set search_path to 'public'
set enable_nestloop to off
as $function$
declare v_m date; v_a date; v_b date; n int := 0; k int;
begin
  if p_month is null then
    select date_trunc('month', min(invoice_date))::date, date_trunc('month', max(invoice_date))::date into v_a, v_b
    from ct_orders where invoice_date >= date '2025-01-01' and invoice_date <= (now() at time zone 'America/Chicago')::date;
  else v_a := date_trunc('month', p_month)::date; v_b := v_a; end if;
  if v_a is null then return 0; end if;
  for v_m in select g::date from generate_series(v_a::timestamp, v_b::timestamp, interval '1 month') g loop
    with st as (select code from ct_locations where code <> '000000'),
    grp as (select product_number, case when max(category) ilike '%food cogs%' then 'food' when max(category) ilike '%paper cogs%' then 'paper'
                   when max(category) ilike '%premium cogs%' then 'premium' else 'other' end g from ct_stock group by 1),
    b as (select o.location_code c, count(*) bills, sum(o.total) purchases,
                 coalesce(sum(o.total) filter (where o.vendor_code = 'NDCP'), 0) distributor, coalesce(sum(o.total) filter (where o.vendor_code = 'SUP'), 0) kitchen,
                 coalesce(sum(o.total) filter (where o.vendor_code is null or o.vendor_code not in ('NDCP', 'SUP')), 0) others
          from ct_orders o join st on st.code = o.location_code
          where o.invoice_date >= v_m and o.invoice_date < (v_m + interval '1 month')::date and coalesce(o.status, 0) <> 4 group by 1),
    l as (select x.location_code c, count(*) lines,
                 coalesce(sum(x.amount) filter (where g.g = 'food'), 0) food, coalesce(sum(x.amount) filter (where g.g = 'paper'), 0) paper,
                 coalesce(sum(x.amount) filter (where g.g = 'premium'), 0) premium, coalesce(sum(x.amount) filter (where g.g = 'other'), 0) other,
                 coalesce(sum(x.amount) filter (where g.g is null), 0) unknown
          from ct_order_lines x join st on st.code = x.location_code left join grp g on g.product_number = x.product_number
          where x.invoice_date >= v_m and x.invoice_date < (v_m + interval '1 month')::date
            and x.order_id not in (select o.id from ct_orders o where o.status = 4 and o.invoice_date >= v_m and o.invoice_date < (v_m + interval '1 month')::date)
          group by 1)
    insert into ct_food_month (location_code, month, bills, purchases, distributor, kitchen, others, lines, food, paper, premium, other, unknown, refreshed_at)
    select b.c, v_m, b.bills, b.purchases, b.distributor, b.kitchen, b.others, coalesce(l.lines, 0), l.food, l.paper, l.premium, l.other, l.unknown, now()
    from b left join l on l.c = b.c
    on conflict (location_code, month) do update set bills = excluded.bills, purchases = excluded.purchases, distributor = excluded.distributor, kitchen = excluded.kitchen,
      others = excluded.others, lines = excluded.lines, food = excluded.food, paper = excluded.paper, premium = excluded.premium, other = excluded.other,
      unknown = excluded.unknown, refreshed_at = excluded.refreshed_at;
    get diagnostics k = row_count; n := n + k;
    -- a store whose bills for the month are gone keeps its row, at zero
    update ct_food_month f set bills = 0, purchases = 0, distributor = 0, kitchen = 0, others = 0, lines = 0, food = null, paper = null, premium = null, other = null, unknown = null, refreshed_at = now()
    where f.month = v_m and f.bills > 0 and not exists (select 1 from ct_orders o where o.location_code = f.location_code and o.invoice_date >= v_m and o.invoice_date < (v_m + interval '1 month')::date and coalesce(o.status, 0) <> 4);
  end loop;
  insert into ct_count_totals (location_code, day, food, paper, other, lines, refreshed_at)
  select c.location_code, c.day, coalesce(sum(c.value) filter (where g.g = 'food'), 0), coalesce(sum(c.value) filter (where g.g = 'paper'), 0),
         coalesce(sum(c.value) filter (where g.g is distinct from 'food' and g.g is distinct from 'paper'), 0), count(*), now()
  from ct_counts c join ct_locations s on s.code = c.location_code and s.code <> '000000'
       left join (select product_number, case when max(category) ilike '%food cogs%' then 'food' when max(category) ilike '%paper cogs%' then 'paper' else 'other' end g from ct_stock group by 1) g on g.product_number = c.product_number
  where c.storage <> 'UNASGN' and (p_month is null or (c.day > (v_a - interval '10 days')::date and c.day < (v_a + interval '1 month')::date))
  group by 1, 2
  on conflict (location_code, day) do update set food = excluded.food, paper = excluded.paper, other = excluded.other, lines = excluded.lines, refreshed_at = excluded.refreshed_at;
  return n;
end
$function$;
revoke all on function public.food_month_refresh(date) from public, anon, authenticated;

create or replace function public.dunkin_food(p_what text default 'all', p_store text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
set enable_nestloop to off
as $function$
declare
  v_m0 date; v_m1 date; j_months jsonb; j_stores jsonb; j_list jsonb; v_out jsonb; v_cd int; v_c0 date; v_c1 date;
  v_target constant numeric := 28;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then
    return jsonb_build_object('allowed', false);
  end if;
  if p_what is null or p_what not in ('all', 'months', 'stores') then
    return jsonb_build_object('allowed', true, 'what', p_what, 'error', 'what must be all, months or stores');
  end if;
  select min(f.month), max(f.month) into v_m0, v_m1 from ct_food_month f join ct_locations l on l.code = f.location_code
  where l.code <> '000000' and f.purchases > 0 and f.month >= date '2025-07-01' and (p_store is null or f.location_code = p_store);
  select count(distinct t.day), min(t.day), max(t.day) into v_cd, v_c0, v_c1 from ct_count_totals t where (p_store is null or t.location_code = p_store);
  v_out := jsonb_build_object('allowed', true, 'what', p_what, 'store', p_store, 'target', v_target,
           'loaded', jsonb_build_object('first_month', to_char(v_m0, 'YYYY-MM'), 'last_month', to_char(v_m1, 'YYYY-MM'), 'count_days', v_cd, 'first_count', v_c0, 'last_count', v_c1));
  if v_m1 is null then
    return v_out || jsonb_build_object('months', '[]'::jsonb, 'stores', '[]'::jsonb, 'store_months', '[]'::jsonb);
  end if;

  with st as (select code, name, city, state, active from ct_locations where code <> '000000' and (p_store is null or code = p_store)),
  ms as (select generate_series(v_m0::timestamp, v_m1::timestamp, interval '1 month')::date m),
  ms0 as (select generate_series((v_m0 - interval '1 month')::timestamp, v_m1::timestamp, interval '1 month')::date m),
  sal as (select s.location_code c, date_trunc('month', s.day)::date m, sum(s.net) net, count(*) filter (where s.net >= 100) days
          from ct_sales_day s join st on st.code = s.location_code
          where s.day >= v_m0 and s.day < (v_m1 + interval '1 month')::date group by 1, 2),
  fm as (select f.location_code c, f.month m, f.bills, f.purchases, f.distributor, f.kitchen, f.others, f.food, f.paper, f.premium, f.other, f.unknown
         from ct_food_month f join st on st.code = f.location_code where f.month between v_m0 and v_m1),   -- filled by food_month_refresh()
  cday as (select t.location_code c, t.day, t.food, t.paper from ct_count_totals t join st on st.code = t.location_code where t.day > (v_m0 - interval '40 days')::date),
  -- the count that closes a month: the store's last count in the seven days up to the month's last day
  clo as (select distinct on (ms0.m, cd.c) ms0.m, cd.c, cd.day, cd.food, cd.paper
          from ms0 join cday cd on cd.day <= (ms0.m + interval '1 month' - interval '1 day')::date and cd.day > (ms0.m + interval '1 month' - interval '8 days')::date
          order by ms0.m, cd.c, cd.day desc),
  sm as (select st.code c, ms.m, s.net, coalesce(s.days, 0) days, b.bills, b.purchases, b.distributor, b.kitchen, b.others, b.food, b.paper, b.premium, b.other, b.unknown,
                o.day open_day, k.day close_day, k.food - o.food food_up, k.paper - o.paper paper_up,
                (coalesce(s.days, 0) >= extract(day from (ms.m + interval '1 month' - interval '1 day'))::int - 2 and coalesce(b.purchases, 0) > 0) q
         from st cross join ms
         left join sal s on s.c = st.code and s.m = ms.m left join fm b on b.c = st.code and b.m = ms.m
         left join clo k on k.c = st.code and k.m = ms.m left join clo o on o.c = st.code and o.m = (ms.m - interval '1 month')::date),
  mo as (select m, max(days) days, count(*) filter (where q) stores, count(*) filter (where purchases > 0) stores_with_bills, count(*) filter (where net > 0) stores_with_sales,
                sum(net) filter (where q) net, sum(bills) filter (where q) bills, sum(purchases) filter (where q) purchases,
                sum(distributor) filter (where q) distributor, sum(kitchen) filter (where q) kitchen, sum(others) filter (where q) others,
                count(*) filter (where q and food is not null) lstores, sum(net) filter (where q and food is not null) lnet,
                sum(food) filter (where q) food, sum(paper) filter (where q) paper, sum(premium) filter (where q) premium, sum(other) filter (where q) other, sum(unknown) filter (where q) unknown,
                count(*) filter (where q and food is not null and food_up is not null) ustores, sum(net) filter (where q and food is not null and food_up is not null) unet,
                sum(food - food_up) filter (where q and food is not null and food_up is not null) ufood, sum(paper - paper_up) filter (where q and food is not null and food_up is not null) upaper,
                sum(food_up) filter (where q and food is not null and food_up is not null) food_up, sum(paper_up) filter (where q and food is not null and food_up is not null) paper_up,
                min(open_day) filter (where q and food_up is not null) open_day, max(close_day) filter (where q and food_up is not null) close_day
         from sm group by m)
  select
    (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'days', days, 'days_in', extract(day from (m + interval '1 month' - interval '1 day'))::int, 'stores', stores, 'stores_with_bills', stores_with_bills, 'stores_with_sales', stores_with_sales,
        'net', round(net, 2), 'bills', bills, 'purchases', round(purchases, 2), 'purchases_pct', round(100 * purchases / nullif(net, 0), 1),
        'distributor', round(distributor, 2), 'donut_kitchen', round(kitchen, 2), 'other_vendors', round(others, 2),
        'food', round(food, 2), 'paper', round(paper, 2), 'premium', round(premium, 2), 'other', round(other, 2), 'unknown', round(unknown, 2),
        'food_pct', round(100 * food / nullif(lnet, 0), 1), 'paper_pct', round(100 * paper / nullif(lnet, 0), 1), 'food_paper_pct', round(100 * (food + paper) / nullif(lnet, 0), 1),
        'used', case when ustores > 0 then jsonb_build_object('stores', ustores, 'net', round(unet, 2), 'open_day', open_day, 'close_day', close_day,
            'food_stock_up', round(food_up, 2), 'paper_stock_up', round(paper_up, 2), 'food', round(ufood, 2), 'paper', round(upaper, 2),
            'food_pct', round(100 * ufood / nullif(unet, 0), 1), 'paper_pct', round(100 * upaper / nullif(unet, 0), 1), 'food_paper_pct', round(100 * (ufood + upaper) / nullif(unet, 0), 1)) end,
        'target', v_target) order by m), '[]'::jsonb) from mo),
    (select coalesce(jsonb_agg(jsonb_build_object('code', l.code, 'name', l.name, 'city', l.city, 'state', l.state, 'open', l.active,
        'net', x.net, 'purchases', x.purchases, 'purchases_pct', x.purchases_pct, 'food_pct', x.food_pct, 'paper_pct', x.paper_pct, 'food_paper_pct', x.food_paper_pct,
        'used_food_paper_pct', x.used_pct) order by l.name), '[]'::jsonb)
     from (select c, jsonb_agg(round(net, 2) order by m) net, jsonb_agg(round(purchases, 2) order by m) purchases,
                  jsonb_agg(case when q then round(100 * purchases / nullif(net, 0), 1) end order by m) purchases_pct,
                  jsonb_agg(case when q then round(100 * food / nullif(net, 0), 1) end order by m) food_pct,
                  jsonb_agg(case when q then round(100 * paper / nullif(net, 0), 1) end order by m) paper_pct,
                  jsonb_agg(case when q then round(100 * (food + paper) / nullif(net, 0), 1) end order by m) food_paper_pct,
                  jsonb_agg(case when q and food_up is not null then round(100 * (food - food_up + paper - paper_up) / nullif(net, 0), 1) end order by m) used_pct
           from sm group by c having bool_or(purchases > 0) or bool_or(net > 0)) x join st l on l.code = x.c),
    (select jsonb_agg(to_char(m, 'YYYY-MM') order by m) from ms)
  into j_months, j_stores, j_list;

  if p_what in ('all', 'months') then v_out := v_out || jsonb_build_object('months', j_months); end if;
  if p_what in ('all', 'stores') then v_out := v_out || jsonb_build_object('stores', j_stores, 'store_months', j_list); end if;
  return v_out;
end
$function$;

revoke all on function public.dunkin_food(text, text) from public, anon;
grant execute on function public.dunkin_food(text, text) to authenticated;
