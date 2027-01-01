-- Adds only; deletes nothing.
-- Oracle MICROS by store for a whole MONTH, from parts of the Daily Operations report asked for one store and one of Oracle's named
-- periods (Last Month). One small answer per store and part. Kept raw in raw_pulls (site oracle, what orc_parts_YYYY_MM).
-- Store totals only: order types, tenders, hours and pay by JOB CODE (never by person), adjustments, sales figures.

create table if not exists public.orc_store_month (
  location_code text not null, period text not null, kind text not null, name text not null,
  n1 numeric, n2 numeric, n3 numeric, n4 numeric, n5 numeric, n6 numeric,
  read_at timestamptz not null,
  primary key (location_code, period, kind, name));
alter table public.orc_store_month enable row level security;
comment on table public.orc_store_month is 'Oracle MICROS by store and month (period = YYYY-MM). kind order_type: name = order type (Drive Thru, Mobile DT, Eat In, Delivery:DoorDash ...), n1 net sales, n2 checks. kind tender: name = tender type, n1 amount, n2 count. kind job: name = job code (never a person), n1 regular hours, n2 overtime hours, n3 total hours, n4 regular pay, n5 overtime pay, n6 total pay. kind adjust: name = Returns / Voids / Manager Voids / Error Corrects / Cancels, n1 count, n2 amount. kind sales: name = Net Sales / Service Charges / Tax Collected / Total Revenue / Non-Revenue Total / Total Collections / Total Discounts, n1 amount.';

-- Reads the kept month answers into orc_store_month. Only answers asked for ONE store; the month is the one named in the label.
create or replace function public.orc_store_month_refresh() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0;
begin
  insert into orc_store_month (location_code, period, kind, name, n1, n2, n3, n4, n5, n6, read_at)
  select distinct on (code, period, kind, nm) code, period, kind, nm, n1, n2, n3, n4, n5, n6, at
  from (
    with src as (select p.id, p.pulled_at at, replace(substring(p.what from '^orc_parts_(\d{4}_\d{2})$'), '_', '-') period, l.location_code code, (t->>'text')::jsonb j
                 from raw_pulls p, jsonb_array_elements(p.body->'texts') t, orc_locations l
                 where p.site = 'oracle' and p.what ~ '^orc_parts_\d{4}_\d{2}$' and l.location_id = substring(t->>'sent' from 'locationIdList":\[\["(\d+)"\]\]')
                   and t->>'sent' !~ 'selectionSystemTypes":\["MostRecentOperations"\]' and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}'),
         fr as (select s.*, f, f->'data'->'tableHeader' h from src s, jsonb_array_elements(coalesce(s.j->'topicReport', '[]'::jsonb)) f where f->>'typeProperty' in ('table', 'grid') and f->>'name' like 'mainframe%'),
         tab as (select fr.code, fr.period, fr.id, fr.at, fr.j->>'reportName' rn, r, (select jsonb_object_agg(v, k) from jsonb_each_text(fr.h) e(k, v) where k ~ '^col-\d+$') hk
                 from fr, jsonb_array_elements(coalesce(fr.f->'data'->'rawData'->0->'children', '[]'::jsonb)) r where fr.f->>'typeProperty' = 'table' and jsonb_typeof(fr.h) = 'object'),
         grd as (select fr.code, fr.period, fr.id, fr.at, fr.j->>'reportName' rn, r from fr, jsonb_array_elements(coalesce(fr.f->'data'->'rawData', '[]'::jsonb)) r where fr.f->>'typeProperty' = 'grid' and r->'attr'->>'col-0' <> 'Name')
    select code, period, id, at, 'order_type' kind, regexp_replace(r->'attr'->>'col-0', '\s*\(\d+\)$', '') nm, orc_num(r->'attr'->>(hk->>'Net Sales')) n1, orc_num(r->'attr'->>(hk->>'Checks')) n2, null::numeric n3, null::numeric n4, null::numeric n5, null::numeric n6 from tab where rn = 'DailyOperations_OrderType'
    union all select code, period, id, at, 'tender', r->'attr'->>'col-0', orc_num(r->'attr'->>(hk->>'Payment Total')), orc_num(r->'attr'->>(hk->>'Count')), null, null, null, null from tab where rn = 'DailyOperations_Tenders'
    union all select code, period, id, at, 'job', regexp_replace(r->'attr'->>'col-0', '\s*\(\d+\)$', ''), orc_num(r->'attr'->>(hk->>'Regular Hours')), orc_num(r->'attr'->>(hk->>'Overtime Hours')), orc_num(r->'attr'->>(hk->>'Total Hours')), orc_num(r->'attr'->>(hk->>'Regular Pay')), orc_num(r->'attr'->>(hk->>'Overtime Pay')), orc_num(r->'attr'->>(hk->>'Total Pay')) from tab where rn = 'DailyOperations_HrsPayJob'
    union all select code, period, id, at, 'adjust', r->'attr'->>'col-0', orc_num(r->'attr'->>'col-1'), orc_num(r->'attr'->>'col-2'), null, null, null, null from grd where rn = 'DailyOperations_Adjustments'
    union all select code, period, id, at, 'sales', r->'attr'->>'col-0', orc_num(r->'attr'->>'col-1'), null, null, null, null, null from grd where rn = 'DailyOperations_SalesMetrics') q
  where period is not null and coalesce(nm, '') <> '' and exists (select 1 from ct_locations l where l.code = q.code)
  order by code, period, kind, nm, id desc
  on conflict (location_code, period, kind, name) do update set n1 = excluded.n1, n2 = excluded.n2, n3 = excluded.n3, n4 = excluded.n4, n5 = excluded.n5, n6 = excluded.n6, read_at = excluded.read_at
    where excluded.read_at >= orc_store_month.read_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'by_kind', (select jsonb_object_agg(kind, c) from (select kind, count(distinct location_code) c from orc_store_month group by kind) z));
end $$;
revoke all on function public.orc_store_month_refresh() from public, anon, authenticated;

-- How an order type is grouped for the headline view.
create or replace function public.orc_type_group(p_name text) returns text language sql immutable as $$
  select case when p_name ilike 'Delivery%' then 'Delivery apps' when p_name ilike 'Mobile%' or p_name ilike 'Online%' or p_name ilike 'Curbside%' then 'Mobile'
              when p_name ilike 'Drive Thru%' then 'Drive-thru' when p_name ilike 'Kiosk%' then 'Kiosk' when p_name ilike 'Eat In%' or p_name ilike 'Carry Out%' then 'Eat in / carry out' else 'Other' end $$;

-- What the app reads (signed-in members only): a month by store from Oracle. p_period 'YYYY-MM' (null = the latest on file).
--   p_kind 'order_type': rows [store, order type, group, net, checks, average check, share of the store's net, share of the store's checks];
--                        groups [store, group, net, checks, average check, share of net, share of checks];
--                        middle [group, the middle store's share of net, its share of checks, its average check] (the median across stores).
--   p_kind 'tender':     rows [store, tender, amount, count, share of the store's amount]
--   p_kind 'job':        rows [store, job code, regular hours, overtime hours, total hours, regular pay, overtime pay, total pay]
--   p_kind 'adjust':     rows [store, name, count, amount]   (Returns, Voids, Manager Voids, Error Corrects, Cancels)
--   p_kind 'sales':      rows [store, name, amount]          (Net Sales, Total Discounts, Tax Collected ...)
create or replace function public.dunkin_orc_month(p_kind text, p_period text default null) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with per as (select coalesce(p_period, (select max(period) from orc_store_month where kind = p_kind)) p),
             d as (select m.* from orc_store_month m join ct_locations l on l.code = m.location_code, per where l.active and l.code <> '000000' and m.kind = p_kind and m.period = per.p),
             tot as (select location_code, sum(n1) t1, sum(n2) t2 from d group by 1),
             g as (select d.location_code, orc_type_group(d.name) grp, sum(d.n1) net, sum(d.n2) checks from d group by 1, 2),
             gs as (select g.*, g.net / nullif(t.t1, 0) sn, g.checks / nullif(t.t2, 0) sc, g.net / nullif(g.checks, 0) as avg_chk from g join tot t using (location_code))
        select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Daily Operations report, one store and one month at a time', 'kind', p_kind, 'period', (select p from per),
          'periods', (select coalesce(jsonb_agg(distinct period), '[]') from orc_store_month where kind = p_kind),
          'stores', (select count(distinct location_code) from d), 'read_at', (select max(read_at) from d),
          'columns', case p_kind when 'order_type' then '["store","order_type","group","net","checks","avg_check","share_net","share_checks"]'::jsonb when 'tender' then '["store","tender","amount","count","share"]'::jsonb
                       when 'job' then '["store","job","regular_hours","overtime_hours","total_hours","regular_pay","overtime_pay","total_pay"]'::jsonb when 'adjust' then '["store","name","count","amount"]'::jsonb else '["store","name","amount"]'::jsonb end,
          'rows', case p_kind
            when 'order_type' then (select coalesce(jsonb_agg(jsonb_build_array(d.location_code, d.name, orc_type_group(d.name), round(d.n1, 2), d.n2, round(d.n1 / nullif(d.n2, 0), 2), round(d.n1 / nullif(t.t1, 0), 4), round(d.n2 / nullif(t.t2, 0), 4)) order by d.location_code, d.n1 desc nulls last), '[]') from d join tot t using (location_code))
            when 'tender' then (select coalesce(jsonb_agg(jsonb_build_array(d.location_code, d.name, round(d.n1, 2), d.n2, round(d.n1 / nullif(t.t1, 0), 4)) order by d.location_code, d.n1 desc nulls last), '[]') from d join tot t using (location_code))
            when 'job' then (select coalesce(jsonb_agg(jsonb_build_array(d.location_code, d.name, round(d.n1, 2), round(d.n2, 2), round(d.n3, 2), round(d.n4, 2), round(d.n5, 2), round(d.n6, 2)) order by d.location_code, d.n3 desc nulls last), '[]') from d)
            when 'adjust' then (select coalesce(jsonb_agg(jsonb_build_array(d.location_code, d.name, d.n1, round(d.n2, 2)) order by d.location_code, d.name), '[]') from d)
            else (select coalesce(jsonb_agg(jsonb_build_array(d.location_code, d.name, round(d.n1, 2)) order by d.location_code, d.name), '[]') from d) end,
          'groups', case when p_kind = 'order_type' then (select coalesce(jsonb_agg(jsonb_build_array(location_code, grp, round(net, 2), checks, round(avg_chk, 2), round(sn, 4), round(sc, 4)) order by location_code, net desc nulls last), '[]') from gs) end,
          'middle', case when p_kind = 'order_type' then (select coalesce(jsonb_agg(jsonb_build_array(grp, round(msn::numeric, 4), round(msc::numeric, 4), round(mavg::numeric, 2)) order by msn desc nulls last), '[]')
                      from (select x.grp, percentile_cont(0.5) within group (order by coalesce(gs.sn, 0)) msn, percentile_cont(0.5) within group (order by coalesce(gs.sc, 0)) msc, percentile_cont(0.5) within group (order by gs.avg_chk) mavg
                            from (select distinct grp from gs) x cross join (select distinct location_code from d) s left join gs on gs.grp = x.grp and gs.location_code = s.location_code group by x.grp) z) end)) end $$;
revoke all on function public.dunkin_orc_month(text, text) from public, anon;
grant execute on function public.dunkin_orc_month(text, text) to authenticated;

-- Discounts by offer, all stores together, one row per business day and offer (Discounts report, main part, one answer a day).
create table if not exists public.orc_offer_day (
  day date not null, offer text not null, uses numeric, amount numeric, pct numeric, read_at timestamptz not null,
  primary key (day, offer));
alter table public.orc_offer_day enable row level security;
comment on table public.orc_offer_day is 'Oracle MICROS discounts by offer for all stores together, by business day (Discounts report). uses = times the discount was applied, amount = dollars given away (positive; uses x Oracle''s average amount), pct = the discount''s percent where it has one (1 = 100%). Offers with the same name are added together.';

create or replace function public.orc_offer_day_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(read_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_offer_day;
  insert into orc_offer_day (day, offer, uses, amount, pct, read_at)
  select d, offer, sum(uses), round(sum(-uses * avg_amt), 2), max(pct), max(at)
  from (select x.d, x.at, btrim(r.v->'attr'->>'col-0') offer, orc_num(r.v->'attr'->>(x.hk->>'Discounts Count')) uses, orc_num(r.v->'attr'->>(x.hk->>'Average Amount')) avg_amt, orc_num(r.v->'attr'->>(x.hk->>'Discount Percent')) pct
        from (select y.*, dense_rank() over (partition by y.d order by y.id desc) rk
              from (select p.id, p.pulled_at at, f, (select jsonb_object_agg(v, k) from jsonb_each_text(f->'data'->'tableHeader') e(k, v) where k ~ '^col-\d+$') hk,
                           substring(t->>'sent' from 'selectionValues":\[\["(\d{4}-\d{2}-\d{2})"\]\]')::date d
                    from raw_pulls p, jsonb_array_elements(p.body->'texts') t, lateral (select (t->>'text')::jsonb j) jj, jsonb_array_elements(coalesce(jj.j->'topicReport', '[]'::jsonb)) f
                    where p.site = 'oracle' and p.what = 'orc_offers' and p.pulled_at > since and t->>'sent' ~ 'selectionValueTypes":\[1\]' and t->>'sent' ~ 'locationIdList":\[\["All"\]\]'
                      and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}' and jj.j->>'reportName' = 'DiscountsReport_MainRpt' and f->>'typeProperty' = 'table' and jsonb_typeof(f->'data'->'tableHeader') = 'object') y
              where y.d is not null and y.d < (y.at at time zone 'America/Chicago')::date) x,
             jsonb_array_elements(coalesce(x.f->'data'->'rawData', '[]'::jsonb)) r(v)
        where x.rk = 1) q
  where coalesce(offer, '') <> '' and offer <> 'Total'
  group by d, offer
  on conflict (day, offer) do update set uses = excluded.uses, amount = excluded.amount, pct = excluded.pct, read_at = excluded.read_at where excluded.read_at >= orc_offer_day.read_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'days', (select count(distinct day) from orc_offer_day), 'first', (select min(day) from orc_offer_day), 'last', (select max(day) from orc_offer_day));
end $$;
revoke all on function public.orc_offer_day_refresh(boolean) from public, anon, authenticated;

-- What the app reads (signed-in members only): discounts by offer, all stores together, between two days.
--   rows [offer, uses, amount, average amount, share of all discount dollars, percent]; by_day [day, uses, amount].
create or replace function public.dunkin_orc_offers(p_from date, p_to date default null) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with d as (select * from orc_offer_day where day >= p_from and day <= coalesce(p_to, p_from)), tot as (select sum(amount) a from d)
        select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Discounts report, all stores together, one business day at a time', 'from', p_from, 'to', coalesce(p_to, p_from),
          'on_file', (select jsonb_build_object('first', min(day), 'last', max(day), 'days', count(distinct day)) from orc_offer_day),
          'total', (select jsonb_build_object('uses', sum(uses), 'amount', round(sum(amount), 2), 'days', count(distinct day)) from d),
          'columns', '["offer","uses","amount","avg_amount","share_of_amount","pct"]'::jsonb,
          'rows', (select coalesce(jsonb_agg(jsonb_build_array(offer, u, round(a, 2), round(a / nullif(u, 0), 2), round(a / nullif((select a from tot), 0), 4), p) order by a desc nulls last), '[]')
                   from (select offer, sum(uses) u, sum(amount) a, max(pct) p from d group by offer) z),
          'by_day', (select coalesce(jsonb_agg(jsonb_build_array(day, u, round(a, 2)) order by day), '[]') from (select day, sum(uses) u, sum(amount) a from d group by day) z))) end $$;
revoke all on function public.dunkin_orc_offers(date, date) from public, anon;
grant execute on function public.dunkin_orc_offers(date, date) to authenticated;

select public.orc_store_month_refresh() as months, public.orc_offer_day_refresh(true) as offers;
