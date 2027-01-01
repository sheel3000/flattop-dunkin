-- Adds only; deletes nothing.
-- dunkin_orc_store_months says, per month, whether it has been compared with Crunchtime and whether it ties, so the page never draws
-- an untied month as fact (September 2025 does not tie: Oracle's month is about 11% above Crunchtime's at nearly every store).

-- What the app reads (signed-in members only): every store month by month. p_code = one store (null = all stores).
--   periods [period, days in the month, stores with sales, net, checks, same stores, their net, their net a year earlier, unchecked days, discounts, discount share,
--            compared (Crunchtime holds the whole month), ties (true / false; empty when not compared), Crunchtime's net for the same stores,
--            year_ago_ties (the same for the month a year earlier)]  (always all stores). A month is drawn as fact only when ties is true.
--   rows    [store, period, net, checks, average check, net per day, had sales in the same month a year earlier, net a year earlier, checks a year earlier,
--            gross sales, discounts (dollars given away, positive), discounts as a share of gross sales]   (the last three are empty for a month not yet read from Operations Analysis)
create or replace function public.dunkin_orc_store_months(p_code text default null) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with s as (select m.location_code, m.period, m.net, m.checks, m.read_at, m.gross, m.discounts, (m.period || '-01')::date d0 from orc_store_month_sales m join ct_locations l on l.code = m.location_code where l.code <> '000000'),
             j as (select s.*, y.net net_ya, y.checks checks_ya, extract(day from (s.d0 + interval '1 month' - interval '1 day'))::int days
                   from s left join s y on y.location_code = s.location_code and y.d0 = (s.d0 - interval '1 year')::date),
             ct as (select to_char(day, 'YYYY-MM') period, day, count(net) cn from ct_sales_day where day >= (select min(d0) from s) group by 1, 2),
             per as (select j.period, max(j.days) days, count(*) filter (where j.net > 0) stores, round(sum(j.net), 2) net, sum(j.checks) checks,
                            count(*) filter (where j.net > 0 and j.net_ya > 0) same_stores, round(sum(j.net) filter (where j.net > 0 and j.net_ya > 0), 2) same_net,
                            round(sum(j.net_ya) filter (where j.net > 0 and j.net_ya > 0), 2) same_net_ya, round(sum(j.discounts), 2) discounts, round(sum(j.discounts) / nullif(sum(j.gross), 0), 4) discount_share
                     from j group by j.period),
             cs as (select to_char(day, 'YYYY-MM') period, location_code, sum(net) net from ct_sales_day where day >= (select min(d0) from s) group by 1, 2),
             cmp as (select s.period, sum(s.net) o_net, sum(cs.net) c_net from s join cs on cs.location_code = s.location_code and cs.period = s.period group by 1),
             pc as (select p.*, greatest(p.days - (select count(*) filter (where c.cn >= 0.8 * p.stores) + least(1, count(*) filter (where c.cn >= 0.25 * p.stores and c.cn < 0.8 * p.stores)) from ct c where c.period = p.period), 0)::int unchecked from per p),   -- one thin day a month is allowed (a holiday when few stores open)
             pf as (select pc.*, (pc.unchecked = 0) compared, case when pc.unchecked = 0 and cmp.c_net > 0 then abs(cmp.o_net - cmp.c_net) <= 0.0025 * cmp.c_net end ties, round(cmp.c_net, 2) ct_net from pc left join cmp using (period))
        select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Order Channel report: every store for one month in one answer', 'store', p_code, 'read_at', (select max(read_at) from s),
          'period_columns', '["period","days","stores_with_sales","net","checks","same_stores","same_store_net","same_store_net_year_ago","unchecked_days","discounts","discount_share","compared","ties","crunchtime_net","year_ago_ties"]'::jsonb,
          'periods', (select coalesce(jsonb_agg(jsonb_build_array(p.period, p.days, p.stores, p.net, p.checks, p.same_stores, p.same_net, p.same_net_ya, p.unchecked, p.discounts, p.discount_share, p.compared, p.ties, p.ct_net, (select y.ties from pf y where y.period = to_char((p.period || '-01')::date - interval '1 year', 'YYYY-MM'))) order by p.period), '[]') from pf p),
          'columns', '["store","period","net","checks","avg_check","net_per_day","sales_year_ago","net_year_ago","checks_year_ago","gross","discounts","discount_share"]'::jsonb,
          'rows', (select coalesce(jsonb_agg(jsonb_build_array(j.location_code, j.period, round(j.net, 2), j.checks, round(j.net / nullif(j.checks, 0), 2), round(j.net / j.days, 2), coalesce(j.net_ya > 0, false), round(j.net_ya, 2), j.checks_ya, round(j.gross, 2), round(j.discounts, 2), round(j.discounts / nullif(j.gross, 0), 4)) order by j.location_code, j.period), '[]')
                   from j where p_code is null or j.location_code = p_code),
          'note', 'periods are for all stores whatever store is asked. same_stores = stores with sales in that month and in the same month a year earlier. unchecked_days = days of that month for which Crunchtime does not yet hold most stores (one thin day, such as Christmas, is allowed). compared = Crunchtime holds the whole month. ties = Oracle and Crunchtime net for the same stores agree within a quarter of one percent (empty when not compared). Draw a month as fact only when ties is true; a year-ago comparison only when year_ago_ties is true too.')) end $$;
revoke all on function public.dunkin_orc_store_months(text) from public, anon;
grant execute on function public.dunkin_orc_store_months(text) to authenticated;

