-- Days on file, said one way everywhere (Jan 1, 2027). Additive: one new function, two functions replaced in place. Nothing is dropped.
-- Why: dunkin_years "whole" and dunkin_food "days" counted a day as on file as soon as ONE store had sales for it, so a month read
-- whole while its last day was still loading. Both now ask ct_days_on_file().
-- The full text of dunkin_years after this change is in the file next to this one (dunkin_years v4); here it is patched in place.

-- ct_days_on_file(p_from, p_to, p_store, p_floor): for each day of a span of whole months, how many stores have sales on file and
-- whether the day counts as on file. Used by dunkin_years ("whole", "last_month") and dunkin_food ("days"), so both say the same.
--   A day is on file when at least 80% of its month's busiest day's stores have sales for it (net of p_floor or more).
--   A thinner day counts only when the load's own notes say nearly every one of those stores (95%) was asked and answered,
--   loaded or nothing there: that is Christmas, when about a quarter of the stores open, and never a day that is still loading.
--   For one store (p_store): the day has its sales, or a note that the store was asked and answered.
-- p_from must be the first day of a month and p_to the last day of one. Read-only; not for the app to call.
create or replace function public.ct_days_on_file(p_from date, p_to date, p_store text default null, p_floor numeric default 100)
returns table ("day" date, stores integer, on_file boolean)
language sql
stable
set search_path to 'public'
as $function$
  with g as (select generate_series(p_from::timestamp, p_to::timestamp, interval '1 day')::date dd),
  sn as (select s.day dd, count(*)::int n from ct_sales_day s
         where s.day between p_from and p_to and s.net >= p_floor and s.location_code <> '000000' and (p_store is null or s.location_code = p_store) group by 1),
  dn as (select g.dd, coalesce(sn.n, 0) n from g left join sn on sn.dd = g.dd),
  dx as (select date_trunc('month', dd)::date m, max(n) mx from dn group by 1)
  select dn.dd, dn.n,
         (dx.mx > 0 and case when dn.n >= 0.8 * dx.mx then true
            else (select count(*) from ct_history_log h where h.what = 'sales' and h.day = dn.dd and h.status in (200, 404)
                    and (p_store is null or h.location_code = p_store)) >= 0.95 * dx.mx end)
  from dn join dx on dx.m = date_trunc('month', dn.dd)::date
$function$;
revoke all on function public.ct_days_on_file(date, date, text, numeric) from public, anon, authenticated;

-- dunkin_food, third version: "days" on a months row is the number of days on file by ct_days_on_file(). Nothing else changed.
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
  df as (select date_trunc('month', f."day")::date m, count(*) filter (where f.on_file)::int full_days
         from ct_days_on_file(v_m0, (v_m1 + interval '1 month' - interval '1 day')::date, p_store) f group by 1),   -- days of each month on file for (nearly) every store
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
    (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'days', coalesce((select x.full_days from df x where x.m = mo.m), 0), 'days_in', extract(day from (m + interval '1 month' - interval '1 day'))::int, 'stores', stores, 'stores_with_bills', stores_with_bills, 'stores_with_sales', stores_with_sales,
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

-- dunkin_years, fourth version: "whole" and the "last_month" period go by ct_days_on_file().
do $do$
declare
  src text;
  a1 text := $q$j_months jsonb; j_weeks jsonb; j_stores jsonb; j_totals jsonb; j_heat jsonb; v_out jsonb;$q$;
  b1 text := $q$j_months jsonb; j_weeks jsonb; j_stores jsonb; j_totals jsonb; j_heat jsonb; v_out jsonb; v_whole boolean;$q$;
  a2 text := $q$  -- the last whole calendar month: the latest month itself when its last day is on file, otherwise the month before
  if v_last = (v_m1 + interval '1 month' - interval '1 day')::date then v_lm0 := v_m1; else v_lm0 := (v_m1 - interval '1 month')::date; end if;$q$;
  b2 text := $q$  -- the last whole calendar month: the latest month itself when every one of its days is on file (ct_days_on_file), otherwise the month before
  select coalesce(bool_and(f.on_file), false) into v_whole from ct_days_on_file(v_m1, (v_m1 + interval '1 month' - interval '1 day')::date, p_store, v_floor) f;
  if v_whole then v_lm0 := v_m1; else v_lm0 := (v_m1 - interval '1 month')::date; end if;$q$;
  a3 text := $q$    pair as (select a.c, date_trunc('month', a."day")::date m, a.net, b.net ly_net, a.checks, b.checks ly_checks, a.labor, b.labor ly_labor$q$;
  b3 text := $q$    df as (select date_trunc('month', f."day")::date m, count(*) filter (where f.on_file) full_days
           from ct_days_on_file(v_m0, (v_m1 + interval '1 month' - interval '1 day')::date, p_store, v_floor) f group by 1),   -- days of each month that are on file for (nearly) every store
    pair as (select a.c, date_trunc('month', a."day")::date m, a.net, b.net ly_net, a.checks, b.checks ly_checks, a.labor, b.labor ly_labor$q$;
  a4 text := $q$'whole', (coalesce(t.days, 0) = extract(day$q$;
  b4 text := $q$'whole', (coalesce(f.full_days, 0) = extract(day$q$;
  a5 text := $q$from ms left join mm t on t.m = ms.m left join my y on y.m = (ms.m - interval '1 year')::date left join sm s on s.m = ms.m;$q$;
  b5 text := $q$from ms left join mm t on t.m = ms.m left join my y on y.m = (ms.m - interval '1 year')::date left join sm s on s.m = ms.m left join df f on f.m = ms.m;$q$;
begin
  select pg_get_functiondef('public.dunkin_years(text, text)'::regprocedure) into src;
  if (length(src) - length(replace(src, a1, ''))) / length(a1) <> 1
     or (length(src) - length(replace(src, a2, ''))) / length(a2) <> 1
     or (length(src) - length(replace(src, a3, ''))) / length(a3) <> 1
     or (length(src) - length(replace(src, a4, ''))) / length(a4) <> 1
     or (length(src) - length(replace(src, a5, ''))) / length(a5) <> 1 then
    raise exception 'dunkin_years is not the version this change was written for';
  end if;
  execute replace(replace(replace(replace(replace(src, a1, b1), a2, b2), a3, b3), a4, b4), a5, b5);
end
$do$;
