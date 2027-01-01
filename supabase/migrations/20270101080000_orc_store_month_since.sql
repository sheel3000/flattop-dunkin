-- Adds only; deletes nothing.
-- orc_store_month_refresh read EVERY kept month reading on each run. It now reads only the readings kept since the newest row on
-- file (with five minutes of overlap), like the other Oracle refreshers. orc_store_month_refresh(true) still reads them all.

create or replace function public.orc_store_month_refresh(p_all boolean) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(read_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_store_month;
  insert into orc_store_month (location_code, period, kind, name, n1, n2, n3, n4, n5, n6, read_at)
  select distinct on (code, period, kind, nm) code, period, kind, nm, n1, n2, n3, n4, n5, n6, at
  from (
    with src as (select p.id, p.pulled_at at, replace(substring(p.what from '^orc_parts_(\d{4}_\d{2})$'), '_', '-') period, l.location_code code, (t->>'text')::jsonb j
                 from raw_pulls p, jsonb_array_elements(p.body->'texts') t, orc_locations l
                 where p.site = 'oracle' and p.what ~ '^orc_parts_\d{4}_\d{2}$' and p.pulled_at > since and l.location_id = substring(t->>'sent' from 'locationIdList":\[\["(\d+)"\]\]')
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
revoke all on function public.orc_store_month_refresh(boolean) from public, anon, authenticated;

create or replace function public.orc_store_month_refresh() returns jsonb language sql security definer set search_path to 'public' as $$
  select public.orc_store_month_refresh(false) $$;
revoke all on function public.orc_store_month_refresh() from public, anon, authenticated;
