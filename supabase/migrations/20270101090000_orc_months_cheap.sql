-- Adds only; deletes nothing.
-- Oracle MICROS by MONTH, cheaply: (1) every store's net sales and checks for a month, from ONE all-stores answer of the Order Channel
-- report; (2) order types and tenders for all stores together for a month, from the Daily Operations report. Each month is asked by its
-- first and last day. Kept raw in raw_pulls (site oracle, what orc_storemonths and orc_allparts). Store and group totals only.

create or replace function public.orc_month_of(p_span text) returns text language sql stable as $$
  select case when p_span ~ '^\d{4}-\d{2}-01\*\d{4}-\d{2}-\d{2}$' and split_part(p_span, '*', 2)::date = (date_trunc('month', split_part(p_span, '*', 1)::date) + interval '1 month' - interval '1 day')::date then left(p_span, 7) end $$;
comment on function public.orc_month_of(text) is 'YYYY-MM when the text is first day*last day of one calendar month (the way Oracle writes a range), else null.';

create table if not exists public.orc_store_month_sales (
  location_code text not null, period text not null, net numeric, checks numeric, read_at timestamptz not null,
  primary key (location_code, period));
alter table public.orc_store_month_sales enable row level security;
comment on table public.orc_store_month_sales is 'Oracle MICROS net sales and check count by store and calendar month (period = YYYY-MM), from the Order Channel report asked for all stores and one whole month. Not affected by the doubling seen in the day-by-day Speed of Service answers.';

create table if not exists public.orc_group_month (
  period text not null, kind text not null, name text not null, n1 numeric, n2 numeric, n3 numeric, n4 numeric, n5 numeric, n6 numeric, read_at timestamptz not null,
  primary key (period, kind, name));
alter table public.orc_group_month enable row level security;
comment on table public.orc_group_month is 'Oracle MICROS for ALL stores together by calendar month (period = YYYY-MM). kind order_type: n1 net sales, n2 checks. kind tender: n1 amount, n2 count. kind job: n1 regular hours, n2 overtime hours, n3 total hours, n4 regular pay, n5 overtime pay, n6 total pay. kind adjust: n1 count, n2 amount. kind sales: n1 amount. Lines Oracle lists twice under one name are added together.';

create or replace function public.orc_store_month_sales_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(read_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_store_month_sales;
  insert into orc_store_month_sales (location_code, period, net, checks, read_at)
  select code, period, sum(net) net, sum(checks) checks, max(at) read_at
  from (select y.period, y.at, coalesce((select l.location_code from orc_locations l where l.name = c2->'attr'->>'col-0' limit 1), substring(c2->'attr'->>'col-0' from '(\d{5,7})')) code,
               orc_num(c2->'attr'->>(y.hk->>'Net Sales Total')) net, orc_num(c2->'attr'->>(y.hk->>'Checks')) checks
        from (select x.*, dense_rank() over (partition by x.period order by x.id desc) rk
              from (select p.id, p.pulled_at at, f, (select jsonb_object_agg(v, k) from jsonb_each_text(f->'data'->'tableHeader') e(k, v) where k ~ '^col-\d+$') hk,
                           orc_month_of(substring(t->>'sent' from 'selectionValues":\[\["(\d{4}-\d{2}-\d{2}\*\d{4}-\d{2}-\d{2})"\]\]')) period
                    from raw_pulls p, jsonb_array_elements(p.body->'texts') t, lateral (select (t->>'text')::jsonb j) jj, jsonb_array_elements(coalesce(jj.j->'topicReport', '[]'::jsonb)) f
                    where p.site = 'oracle' and p.what = 'orc_storemonths' and p.pulled_at > since and t->>'sent' ~ 'selectionSystemTypes":\[""\]' and t->>'sent' ~ 'locationIdList":\[\["All"\]\]'
                      and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}' and jj.j->>'reportName' = 'OrderChannelDailyOps_MainRpt' and f->>'typeProperty' = 'table' and f->>'name' like 'mainframe%'
                      and jsonb_typeof(f->'data'->'tableHeader') = 'object') x
              where x.period is not null) y,
             jsonb_array_elements(coalesce(y.f->'data'->'rawData', '[]'::jsonb)) c0, jsonb_array_elements(coalesce(c0->'children', '[]'::jsonb)) c1, jsonb_array_elements(coalesce(c1->'children', '[]'::jsonb)) c2
        where y.rk = 1) q
  where code is not null and exists (select 1 from ct_locations c where c.code = q.code)
  group by code, period
  on conflict (location_code, period) do update set net = excluded.net, checks = excluded.checks, read_at = excluded.read_at where excluded.read_at >= orc_store_month_sales.read_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'months', (select count(distinct period) from orc_store_month_sales), 'first', (select min(period) from orc_store_month_sales), 'last', (select max(period) from orc_store_month_sales));
end $$;
revoke all on function public.orc_store_month_sales_refresh(boolean) from public, anon, authenticated;

create or replace function public.orc_group_month_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(read_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_group_month;
  insert into orc_group_month (period, kind, name, n1, n2, n3, n4, n5, n6, read_at)
  select period, kind, nm, sum(n1) n1, sum(n2) n2, sum(n3) n3, sum(n4) n4, sum(n5) n5, sum(n6) n6, max(at) read_at
  from (
    with src as (select p.id, p.pulled_at at, (t->>'text')::jsonb j, orc_month_of(substring(t->>'sent' from 'selectionValues":\[\["(\d{4}-\d{2}-\d{2}\*\d{4}-\d{2}-\d{2})"\]\]')) period
                 from raw_pulls p, jsonb_array_elements(p.body->'texts') t
                 where p.site = 'oracle' and p.what = 'orc_allparts' and p.pulled_at > since and t->>'sent' ~ 'selectionSystemTypes":\[""\]' and t->>'sent' ~ 'locationIdList":\[\["All"\]\]'
                   and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}'),
         one as (select s.*, dense_rank() over (partition by s.period, s.j->>'reportName' order by s.id desc) rk from src s where s.period is not null),
         fr as (select o.period, o.at, o.j->>'reportName' rn, f, f->'data'->'tableHeader' h from one o, jsonb_array_elements(coalesce(o.j->'topicReport', '[]'::jsonb)) f
                where o.rk = 1 and f->>'typeProperty' in ('table', 'grid') and f->>'name' like 'mainframe%'),
         tab as (select fr.period, fr.at, fr.rn, r, (select jsonb_object_agg(v, k) from jsonb_each_text(fr.h) e(k, v) where k ~ '^col-\d+$') hk
                 from fr, jsonb_array_elements(coalesce(fr.f->'data'->'rawData'->0->'children', '[]'::jsonb)) r where fr.f->>'typeProperty' = 'table' and jsonb_typeof(fr.h) = 'object'),
         grd as (select fr.period, fr.at, fr.rn, r from fr, jsonb_array_elements(coalesce(fr.f->'data'->'rawData', '[]'::jsonb)) r where fr.f->>'typeProperty' = 'grid' and r->'attr'->>'col-0' <> 'Name')
    select period, at, 'order_type' kind, regexp_replace(r->'attr'->>'col-0', '\s*\(\d+\)$', '') nm, orc_num(r->'attr'->>(hk->>'Net Sales')) n1, orc_num(r->'attr'->>(hk->>'Checks')) n2, null::numeric n3, null::numeric n4, null::numeric n5, null::numeric n6 from tab where rn = 'DailyOperations_OrderType'
    union all select period, at, 'tender', r->'attr'->>'col-0', orc_num(r->'attr'->>(hk->>'Payment Total')), orc_num(r->'attr'->>(hk->>'Count')), null, null, null, null from tab where rn = 'DailyOperations_Tenders'
    union all select period, at, 'job', regexp_replace(r->'attr'->>'col-0', '\s*\(\d+\)$', ''), orc_num(r->'attr'->>(hk->>'Regular Hours')), orc_num(r->'attr'->>(hk->>'Overtime Hours')), orc_num(r->'attr'->>(hk->>'Total Hours')), orc_num(r->'attr'->>(hk->>'Regular Pay')), orc_num(r->'attr'->>(hk->>'Overtime Pay')), orc_num(r->'attr'->>(hk->>'Total Pay')) from tab where rn = 'DailyOperations_HrsPayJob'
    union all select period, at, 'adjust', r->'attr'->>'col-0', orc_num(r->'attr'->>'col-1'), orc_num(r->'attr'->>'col-2'), null, null, null, null from grd where rn = 'DailyOperations_Adjustments'
    union all select period, at, 'sales', r->'attr'->>'col-0', orc_num(r->'attr'->>'col-1'), null, null, null, null, null from grd where rn = 'DailyOperations_SalesMetrics') q
  where coalesce(nm, '') <> ''
  group by period, kind, nm
  on conflict (period, kind, name) do update set n1 = excluded.n1, n2 = excluded.n2, n3 = excluded.n3, n4 = excluded.n4, n5 = excluded.n5, n6 = excluded.n6, read_at = excluded.read_at
    where excluded.read_at >= orc_group_month.read_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'by_kind', (select jsonb_object_agg(kind, c) from (select kind, count(distinct period) c from orc_group_month group by kind) z));
end $$;
revoke all on function public.orc_group_month_refresh(boolean) from public, anon, authenticated;

-- What the app reads (signed-in members only): every store month by month. p_code = one store (null = all stores).
--   periods [period, days in the month, stores with sales, net, checks, same stores, their net, their net a year earlier, unchecked days]  (always all stores)
--   rows    [store, period, net, checks, average check, net per day, had sales in the same month a year earlier, net a year earlier, checks a year earlier]
create or replace function public.dunkin_orc_store_months(p_code text default null) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with s as (select m.location_code, m.period, m.net, m.checks, m.read_at, (m.period || '-01')::date d0 from orc_store_month_sales m join ct_locations l on l.code = m.location_code where l.code <> '000000'),
             j as (select s.*, y.net net_ya, y.checks checks_ya, extract(day from (s.d0 + interval '1 month' - interval '1 day'))::int days
                   from s left join s y on y.location_code = s.location_code and y.d0 = (s.d0 - interval '1 year')::date),
             ct as (select to_char(day, 'YYYY-MM') period, day, count(net) cn from ct_sales_day where day >= (select min(d0) from s) group by 1, 2),
             per as (select j.period, max(j.days) days, count(*) filter (where j.net > 0) stores, round(sum(j.net), 2) net, sum(j.checks) checks,
                            count(*) filter (where j.net > 0 and j.net_ya > 0) same_stores, round(sum(j.net) filter (where j.net > 0 and j.net_ya > 0), 2) same_net,
                            round(sum(j.net_ya) filter (where j.net > 0 and j.net_ya > 0), 2) same_net_ya
                     from j group by j.period)
        select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Order Channel report: every store for one month in one answer', 'store', p_code, 'read_at', (select max(read_at) from s),
          'period_columns', '["period","days","stores_with_sales","net","checks","same_stores","same_store_net","same_store_net_year_ago","unchecked_days"]'::jsonb,
          'periods', (select coalesce(jsonb_agg(jsonb_build_array(p.period, p.days, p.stores, p.net, p.checks, p.same_stores, p.same_net, p.same_net_ya, greatest(p.days - (select count(*) from ct c where c.period = p.period and c.cn >= 0.8 * p.stores), 0)::int) order by p.period), '[]') from per p),
          'columns', '["store","period","net","checks","avg_check","net_per_day","sales_year_ago","net_year_ago","checks_year_ago"]'::jsonb,
          'rows', (select coalesce(jsonb_agg(jsonb_build_array(j.location_code, j.period, round(j.net, 2), j.checks, round(j.net / nullif(j.checks, 0), 2), round(j.net / j.days, 2), coalesce(j.net_ya > 0, false), round(j.net_ya, 2), j.checks_ya) order by j.location_code, j.period), '[]')
                   from j where p_code is null or j.location_code = p_code),
          'note', 'periods are for all stores whatever store is asked. same_stores = stores with sales in that month and in the same month a year earlier. unchecked_days = days of that month for which Crunchtime does not yet hold most stores, so the month could not be compared with it day by day.')) end $$;
revoke all on function public.dunkin_orc_store_months(text) from public, anon;
grant execute on function public.dunkin_orc_store_months(text) to authenticated;

-- What the app reads (signed-in members only): all stores together month by month. p_kind 'order_type' (default), 'tender', and later 'job', 'adjust', 'sales'.
--   order_type: rows [period, order type, group, net, checks, average check, share of the month's net, share of its checks]; groups [period, group, net, checks, average check, share of net, share of checks]
--   tender:     rows [period, tender, amount, count, share of the month's amount].   totals [period, net or amount, checks or count]
create or replace function public.dunkin_orc_group_months(p_kind text default 'order_type') returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with d as (select * from orc_group_month where kind = p_kind), tot as (select period, sum(n1) t1, sum(n2) t2 from d group by 1),
             g as (select d.period, orc_type_group(d.name) grp, sum(d.n1) net, sum(d.n2) checks from d group by 1, 2)
        select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Daily Operations report, all stores together, one month at a time', 'kind', p_kind, 'read_at', (select max(read_at) from d),
          'periods', (select coalesce(jsonb_agg(period order by period), '[]') from tot),
          'totals', (select coalesce(jsonb_agg(jsonb_build_array(period, round(t1, 2), t2) order by period), '[]') from tot),
          'columns', case p_kind when 'order_type' then '["period","order_type","group","net","checks","avg_check","share_net","share_checks"]'::jsonb when 'tender' then '["period","tender","amount","count","share"]'::jsonb
                       when 'job' then '["period","job","regular_hours","overtime_hours","total_hours","regular_pay","overtime_pay","total_pay"]'::jsonb when 'adjust' then '["period","name","count","amount"]'::jsonb else '["period","name","amount"]'::jsonb end,
          'rows', case p_kind
            when 'order_type' then (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, orc_type_group(d.name), round(d.n1, 2), d.n2, round(d.n1 / nullif(d.n2, 0), 2), round(d.n1 / nullif(t.t1, 0), 4), round(d.n2 / nullif(t.t2, 0), 4)) order by d.period, d.n1 desc nulls last), '[]') from d join tot t using (period))
            when 'tender' then (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, round(d.n1, 2), d.n2, round(d.n1 / nullif(t.t1, 0), 4)) order by d.period, d.n1 desc nulls last), '[]') from d join tot t using (period))
            when 'job' then (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, round(d.n1, 2), round(d.n2, 2), round(d.n3, 2), round(d.n4, 2), round(d.n5, 2), round(d.n6, 2)) order by d.period, d.n3 desc nulls last), '[]') from d)
            when 'adjust' then (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, d.n1, round(d.n2, 2)) order by d.period, d.name), '[]') from d)
            else (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, round(d.n1, 2)) order by d.period, d.name), '[]') from d) end,
          'group_columns', case when p_kind = 'order_type' then '["period","group","net","checks","avg_check","share_net","share_checks"]'::jsonb end,
          'groups', case when p_kind = 'order_type' then (select coalesce(jsonb_agg(jsonb_build_array(g.period, g.grp, round(g.net, 2), g.checks, round(g.net / nullif(g.checks, 0), 2), round(g.net / nullif(t.t1, 0), 4), round(g.checks / nullif(t.t2, 0), 4)) order by g.period, g.net desc nulls last), '[]') from g join tot t using (period)) end)) end $$;
revoke all on function public.dunkin_orc_group_months(text) from public, anon;
grant execute on function public.dunkin_orc_group_months(text) to authenticated;

select public.orc_store_month_sales_refresh(true) as store_months, public.orc_group_month_refresh(true) as group_months;
