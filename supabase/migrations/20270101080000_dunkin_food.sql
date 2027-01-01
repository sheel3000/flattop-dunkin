-- dunkin_food(p_what, p_store): food cost by store and month, from Crunchtime's orders and bills, their lines, and the stock counts.
-- Read-only. Members only, like the other functions. Nothing is changed by calling it.
--
--   p_what   'months'  one row a month: all stores together, or the one store in p_store
--            'stores'  one row a store, with one value a month (a store-by-month grid)
--            'all'     both
--   p_store  a store code, to look at one store only
--
-- What the numbers are:
--   * purchases: the totals of the vendor bills dated in the month (ct_orders), every vendor, tax and delivery fees included.
--     distributor is the part billed by NDCP, donut_kitchen the part billed by the donut kitchen (vendor SUP), other_vendors the rest.
--   * food, paper, premium, other: the lines of those bills (ct_order_lines), put in a group by the product's Crunchtime category:
--     "... Food COGS" is food, "... Paper COGS" is paper, "... Premium COGS" is premium (mugs, buckets, gift card carriers);
--     everything else (equipment, cleaning, uniforms, office, delivery fees) is other. "unknown" is a product with no category on file.
--   * used: what was bought, less the rise in counted stock between the count that closes the month before and the count that
--     closes this month (the last Saturday count in the seven days up to the month's last day). Only where both counts exist.
--     Stock is counted stock only: lines Crunchtime holds under no storage place (storage UNASGN) are book quantities that are
--     never counted (donuts received and never taken out), so they are left out.
--   * every percent is over net sales (ct_sales_day) of the same stores and month. A store and month counts only when its sales
--     are whole for the month (at most two days short, for Christmas and one more) and it has bills; "stores" says how many did.
--   * target: the owner's food cost target, 28 percent of sales.
-- Months run from the first month with bills on file (July 2025 at the earliest) to the latest.

create or replace function public.dunkin_food(p_what text default 'all', p_store text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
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
  select date_trunc('month', min(o.invoice_date))::date, date_trunc('month', max(o.invoice_date))::date into v_m0, v_m1
  from ct_orders o join ct_locations l on l.code = o.location_code
  where l.code <> '000000' and o.invoice_date >= date '2025-07-01' and o.invoice_date <= (now() at time zone 'America/Chicago')::date
    and coalesce(o.status, 0) <> 4 and (p_store is null or o.location_code = p_store);
  select count(distinct c.day), min(c.day), max(c.day) into v_cd, v_c0, v_c1 from ct_counts c where (p_store is null or c.location_code = p_store);
  v_out := jsonb_build_object('allowed', true, 'what', p_what, 'store', p_store, 'target', v_target,
           'loaded', jsonb_build_object('first_month', to_char(v_m0, 'YYYY-MM'), 'last_month', to_char(v_m1, 'YYYY-MM'), 'count_days', v_cd, 'first_count', v_c0, 'last_count', v_c1));
  if v_m1 is null then
    return v_out || jsonb_build_object('months', '[]'::jsonb, 'stores', '[]'::jsonb, 'store_months', '[]'::jsonb);
  end if;

  with st as (select code, name, city, state, active from ct_locations where code <> '000000' and (p_store is null or code = p_store)),
  ms as (select generate_series(v_m0::timestamp, v_m1::timestamp, interval '1 month')::date m),
  ms0 as (select generate_series((v_m0 - interval '1 month')::timestamp, v_m1::timestamp, interval '1 month')::date m),
  grp as (select product_number, case when max(category) ilike '%food cogs%' then 'food' when max(category) ilike '%paper cogs%' then 'paper'
                 when max(category) ilike '%premium cogs%' then 'premium' else 'other' end g from ct_stock group by 1),
  sal as (select s.location_code c, date_trunc('month', s.day)::date m, sum(s.net) net, count(*) filter (where s.net >= 100) days
          from ct_sales_day s join st on st.code = s.location_code
          where s.day >= v_m0 and s.day < (v_m1 + interval '1 month')::date group by 1, 2),
  bil as (select o.location_code c, date_trunc('month', o.invoice_date)::date m, count(*) bills, sum(o.total) purchases,
                 coalesce(sum(o.total) filter (where o.vendor_code = 'NDCP'), 0) distributor, coalesce(sum(o.total) filter (where o.vendor_code = 'SUP'), 0) kitchen,
                 coalesce(sum(o.total) filter (where o.vendor_code is null or o.vendor_code not in ('NDCP', 'SUP')), 0) others
          from ct_orders o join st on st.code = o.location_code
          where o.invoice_date >= v_m0 and o.invoice_date < (v_m1 + interval '1 month')::date and coalesce(o.status, 0) <> 4 group by 1, 2),
  lin as (select l.location_code c, date_trunc('month', l.invoice_date)::date m,
                 coalesce(sum(l.amount) filter (where g.g = 'food'), 0) food, coalesce(sum(l.amount) filter (where g.g = 'paper'), 0) paper,
                 coalesce(sum(l.amount) filter (where g.g = 'premium'), 0) premium, coalesce(sum(l.amount) filter (where g.g = 'other'), 0) other,
                 coalesce(sum(l.amount) filter (where g.g is null), 0) unknown
          from ct_order_lines l join st on st.code = l.location_code join ct_orders o on o.id = l.order_id and coalesce(o.status, 0) <> 4
               left join grp g on g.product_number = l.product_number
          where l.invoice_date >= v_m0 and l.invoice_date < (v_m1 + interval '1 month')::date group by 1, 2),
  cday as (select c.location_code c, c.day, coalesce(sum(c.value) filter (where g.g = 'food'), 0) food, coalesce(sum(c.value) filter (where g.g = 'paper'), 0) paper
           from ct_counts c join st on st.code = c.location_code left join grp g on g.product_number = c.product_number
           where c.storage <> 'UNASGN' and c.day > (v_m0 - interval '40 days')::date group by 1, 2),
  -- the count that closes a month: the store's last count in the seven days up to the month's last day
  clo as (select distinct on (ms0.m, cd.c) ms0.m, cd.c, cd.day, cd.food, cd.paper
          from ms0 join cday cd on cd.day <= (ms0.m + interval '1 month' - interval '1 day')::date and cd.day > (ms0.m + interval '1 month' - interval '8 days')::date
          order by ms0.m, cd.c, cd.day desc),
  sm as (select st.code c, ms.m, s.net, coalesce(s.days, 0) days, b.bills, b.purchases, b.distributor, b.kitchen, b.others, l.food, l.paper, l.premium, l.other, l.unknown,
                o.day open_day, k.day close_day, k.food - o.food food_up, k.paper - o.paper paper_up,
                (coalesce(s.days, 0) >= extract(day from (ms.m + interval '1 month' - interval '1 day'))::int - 2 and coalesce(b.purchases, 0) > 0) q
         from st cross join ms
         left join sal s on s.c = st.code and s.m = ms.m left join bil b on b.c = st.code and b.m = ms.m left join lin l on l.c = st.code and l.m = ms.m
         left join clo k on k.c = st.code and k.m = ms.m left join clo o on o.c = st.code and o.m = (ms.m - interval '1 month')::date),
  mo as (select m, count(*) filter (where q) stores, count(*) filter (where purchases > 0) stores_with_bills, count(*) filter (where net > 0) stores_with_sales,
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
    (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'stores', stores, 'stores_with_bills', stores_with_bills, 'stores_with_sales', stores_with_sales,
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
