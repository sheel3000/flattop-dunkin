-- dunkin_food, fourth version (Jan 1, 2027): "used" is null everywhere and "used_note" says why. Additive: one function replaced.
-- Crunchtime's weekly "counts" turned out to be its own book quantities, not shelf counts: every line is marked "by exception",
-- the value of the same stores' stock climbs in a straight line month after month, and paper goods rise by exactly what was
-- delivered. Taking that growth off what was bought made food cost read about 2.7 points too low. So food cost here is what was
-- bought, and nothing else: months rows keep the key "used" with null, stores rows keep "used_food_paper_pct" as a list of nulls
-- (so the shape does not move), and the answer carries "used_note". The count tables stay as they are; nothing is deleted.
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
  v_note constant text := 'Crunchtime''s weekly counts are its own book quantities, not shelf counts, so food cost here is what was bought.';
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
  v_out := jsonb_build_object('allowed', true, 'what', p_what, 'store', p_store, 'target', v_target, 'used_note', v_note,
           'loaded', jsonb_build_object('first_month', to_char(v_m0, 'YYYY-MM'), 'last_month', to_char(v_m1, 'YYYY-MM'), 'count_days', v_cd, 'first_count', v_c0, 'last_count', v_c1));
  if v_m1 is null then
    return v_out || jsonb_build_object('months', '[]'::jsonb, 'stores', '[]'::jsonb, 'store_months', '[]'::jsonb);
  end if;

  with st as (select code, name, city, state, active from ct_locations where code <> '000000' and (p_store is null or code = p_store)),
  ms as (select generate_series(v_m0::timestamp, v_m1::timestamp, interval '1 month')::date m),
  sal as (select s.location_code c, date_trunc('month', s.day)::date m, sum(s.net) net, count(*) filter (where s.net >= 100) days
          from ct_sales_day s join st on st.code = s.location_code
          where s.day >= v_m0 and s.day < (v_m1 + interval '1 month')::date group by 1, 2),
  fm as (select f.location_code c, f.month m, f.bills, f.purchases, f.distributor, f.kitchen, f.others, f.food, f.paper, f.premium, f.other, f.unknown
         from ct_food_month f join st on st.code = f.location_code where f.month between v_m0 and v_m1),   -- filled by food_month_refresh()
  sm as (select st.code c, ms.m, s.net, coalesce(s.days, 0) days, b.bills, b.purchases, b.distributor, b.kitchen, b.others, b.food, b.paper, b.premium, b.other, b.unknown,
                (coalesce(s.days, 0) >= extract(day from (ms.m + interval '1 month' - interval '1 day'))::int - 2 and coalesce(b.purchases, 0) > 0) q
         from st cross join ms
         left join sal s on s.c = st.code and s.m = ms.m left join fm b on b.c = st.code and b.m = ms.m),
  df as (select date_trunc('month', f."day")::date m, count(*) filter (where f.on_file)::int full_days
         from ct_days_on_file(v_m0, (v_m1 + interval '1 month' - interval '1 day')::date, p_store) f group by 1),   -- days of each month on file for (nearly) every store
  mo as (select m, count(*) filter (where q) stores, count(*) filter (where purchases > 0) stores_with_bills, count(*) filter (where net > 0) stores_with_sales,
                sum(net) filter (where q) net, sum(bills) filter (where q) bills, sum(purchases) filter (where q) purchases,
                sum(distributor) filter (where q) distributor, sum(kitchen) filter (where q) kitchen, sum(others) filter (where q) others,
                count(*) filter (where q and food is not null) lstores, sum(net) filter (where q and food is not null) lnet,
                sum(food) filter (where q) food, sum(paper) filter (where q) paper, sum(premium) filter (where q) premium, sum(other) filter (where q) other, sum(unknown) filter (where q) unknown
         from sm group by m)
  select
    (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'days', coalesce((select x.full_days from df x where x.m = mo.m), 0), 'days_in', extract(day from (m + interval '1 month' - interval '1 day'))::int, 'stores', stores, 'stores_with_bills', stores_with_bills, 'stores_with_sales', stores_with_sales,
        'net', round(net, 2), 'bills', bills, 'purchases', round(purchases, 2), 'purchases_pct', round(100 * purchases / nullif(net, 0), 1),
        'distributor', round(distributor, 2), 'donut_kitchen', round(kitchen, 2), 'other_vendors', round(others, 2),
        'food', round(food, 2), 'paper', round(paper, 2), 'premium', round(premium, 2), 'other', round(other, 2), 'unknown', round(unknown, 2),
        'food_pct', round(100 * food / nullif(lnet, 0), 1), 'paper_pct', round(100 * paper / nullif(lnet, 0), 1), 'food_paper_pct', round(100 * (food + paper) / nullif(lnet, 0), 1),
        'used', null,   -- see used_note: the counts are book quantities, so nothing is taken off what was bought
        'target', v_target) order by m), '[]'::jsonb) from mo),
    (select coalesce(jsonb_agg(jsonb_build_object('code', l.code, 'name', l.name, 'city', l.city, 'state', l.state, 'open', l.active,
        'net', x.net, 'purchases', x.purchases, 'purchases_pct', x.purchases_pct, 'food_pct', x.food_pct, 'paper_pct', x.paper_pct, 'food_paper_pct', x.food_paper_pct,
        'used_food_paper_pct', x.used_pct) order by l.name), '[]'::jsonb)
     from (select c, jsonb_agg(round(net, 2) order by m) net, jsonb_agg(round(purchases, 2) order by m) purchases,
                  jsonb_agg(case when q then round(100 * purchases / nullif(net, 0), 1) end order by m) purchases_pct,
                  jsonb_agg(case when q then round(100 * food / nullif(net, 0), 1) end order by m) food_pct,
                  jsonb_agg(case when q then round(100 * paper / nullif(net, 0), 1) end order by m) paper_pct,
                  jsonb_agg(case when q then round(100 * (food + paper) / nullif(net, 0), 1) end order by m) food_paper_pct,
                  jsonb_agg(null::numeric order by m) used_pct   -- always empty, see used_note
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
