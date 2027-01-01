-- Adds only; deletes nothing.
-- Discounts by store and month, cheaply: the Operations Analysis report lists every store with net sales, gross sales, discounts, tax
-- and checks for a whole month in ONE all-stores answer. Kept raw under orc_opsmonths; filed beside the store months.

alter table public.orc_store_month_sales add column if not exists gross numeric;
alter table public.orc_store_month_sales add column if not exists discounts numeric;
alter table public.orc_store_month_sales add column if not exists tax numeric;
alter table public.orc_store_month_sales add column if not exists ops_at timestamptz;
comment on column public.orc_store_month_sales.discounts is 'Dollars given away in discounts that month, positive (Oracle shows them negative). From the Operations Analysis report; empty until that month is read from it. gross = gross sales, tax = tax amount, ops_at = when it was read.';

create or replace function public.orc_store_month_ops_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(ops_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_store_month_sales;
  insert into orc_store_month_sales (location_code, period, net, checks, read_at, gross, discounts, tax, ops_at)
  select code, period, sum(net), sum(checks), max(at), sum(gross), -sum(disc), sum(tax), max(at)
  from (select y.period, y.at, coalesce((select l.location_code from orc_locations l where l.name = r1->'attr'->>'col-0' limit 1), substring(r1->'attr'->>'col-0' from '(\d{5,7})')) code,
               orc_num(r1->'attr'->>(y.hk->>'Net Sales')) net, orc_num(r1->'attr'->>(y.hk->>'Check Count')) checks, orc_num(r1->'attr'->>(y.hk->>'Gross Sales')) gross,
               orc_num(r1->'attr'->>(y.hk->>'Discounts Amount')) disc, orc_num(r1->'attr'->>(y.hk->>'Tax Amount')) tax
        from (select x.*, dense_rank() over (partition by x.period order by x.id desc) rk
              from (select p.id, p.pulled_at at, f, (select jsonb_object_agg(v, k) from jsonb_each_text(f->'data'->'tableHeader') e(k, v) where k ~ '^col-\d+$') hk,
                           orc_month_of(substring(t->>'sent' from 'selectionValues":\[\["(\d{4}-\d{2}-\d{2}\*\d{4}-\d{2}-\d{2})"\]\]')) period
                    from raw_pulls p, jsonb_array_elements(p.body->'texts') t, lateral (select (t->>'text')::jsonb j) jj, jsonb_array_elements(coalesce(jj.j->'topicReport', '[]'::jsonb)) f
                    where p.site = 'oracle' and p.what = 'orc_opsmonths' and p.pulled_at > since and t->>'sent' ~ 'selectionSystemTypes":\[""\]' and t->>'sent' ~ 'locationIdList":\[\["All"\]\]'
                      and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}' and jj.j->>'reportName' = 'OperationsCube_MainRpt' and f->>'typeProperty' = 'table' and f->>'name' like 'mainframe%'
                      and jsonb_typeof(f->'data'->'tableHeader') = 'object') x
              where x.period is not null) y,
             jsonb_array_elements(coalesce(y.f->'data'->'rawData', '[]'::jsonb)) r0, jsonb_array_elements(coalesce(r0->'children', '[]'::jsonb)) r1
        where y.rk = 1) q
  where code is not null and exists (select 1 from ct_locations c where c.code = q.code)
  group by code, period
  on conflict (location_code, period) do update set gross = excluded.gross, discounts = excluded.discounts, tax = excluded.tax, ops_at = excluded.ops_at
    where orc_store_month_sales.ops_at is null or excluded.ops_at >= orc_store_month_sales.ops_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'months', (select count(distinct period) from orc_store_month_sales where ops_at is not null));
end $$;
revoke all on function public.orc_store_month_ops_refresh(boolean) from public, anon, authenticated;

-- What the app reads (signed-in members only): every store month by month. p_code = one store (null = all stores).
--   periods [period, days in the month, stores with sales, net, checks, same stores, their net, their net a year earlier, unchecked days]  (always all stores)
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
                     from j group by j.period)
        select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Order Channel report: every store for one month in one answer', 'store', p_code, 'read_at', (select max(read_at) from s),
          'period_columns', '["period","days","stores_with_sales","net","checks","same_stores","same_store_net","same_store_net_year_ago","unchecked_days","discounts","discount_share"]'::jsonb,
          'periods', (select coalesce(jsonb_agg(jsonb_build_array(p.period, p.days, p.stores, p.net, p.checks, p.same_stores, p.same_net, p.same_net_ya, greatest(p.days - (select count(*) from ct c where c.period = p.period and c.cn >= 0.8 * p.stores), 0)::int, p.discounts, p.discount_share) order by p.period), '[]') from per p),
          'columns', '["store","period","net","checks","avg_check","net_per_day","sales_year_ago","net_year_ago","checks_year_ago","gross","discounts","discount_share"]'::jsonb,
          'rows', (select coalesce(jsonb_agg(jsonb_build_array(j.location_code, j.period, round(j.net, 2), j.checks, round(j.net / nullif(j.checks, 0), 2), round(j.net / j.days, 2), coalesce(j.net_ya > 0, false), round(j.net_ya, 2), j.checks_ya, round(j.gross, 2), round(j.discounts, 2), round(j.discounts / nullif(j.gross, 0), 4)) order by j.location_code, j.period), '[]')
                   from j where p_code is null or j.location_code = p_code),
          'note', 'periods are for all stores whatever store is asked. same_stores = stores with sales in that month and in the same month a year earlier. unchecked_days = days of that month for which Crunchtime does not yet hold most stores, so the month could not be compared with it day by day.')) end $$;
revoke all on function public.dunkin_orc_store_months(text) from public, anon;
grant execute on function public.dunkin_orc_store_months(text) to authenticated;

select public.orc_store_month_ops_refresh() as discounts_by_store;
