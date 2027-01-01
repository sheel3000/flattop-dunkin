-- Adds only; deletes nothing.
-- Discounts by store and DAY: the Operations Analysis report asked for one finished business day lists every store with net sales,
-- gross sales, discounts and checks in one all-stores answer. Kept raw under orc_opsdays; filed in orc_store_day.

alter table public.orc_store_day add column if not exists gross numeric;
alter table public.orc_store_day add column if not exists discounts numeric;
alter table public.orc_store_day add column if not exists ops_at timestamptz;
comment on column public.orc_store_day.discounts is 'Dollars given away in discounts that day, positive (Oracle shows them negative). From the Operations Analysis report; empty until that day is read from it. gross = gross sales, ops_at = when it was read.';

create or replace function public.orc_store_day_ops_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(ops_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_store_day;
  insert into orc_store_day (location_code, day, net, checks, read_at, gross, discounts, ops_at)
  select code, d, sum(net), sum(checks), max(at), sum(gross), -sum(disc), max(at)
  from (select y.d, y.at, coalesce((select l.location_code from orc_locations l where l.name = r1->'attr'->>'col-0' limit 1), substring(r1->'attr'->>'col-0' from '(\d{5,7})')) code,
               orc_num(r1->'attr'->>(y.hk->>'Net Sales')) net, orc_num(r1->'attr'->>(y.hk->>'Check Count')) checks, orc_num(r1->'attr'->>(y.hk->>'Gross Sales')) gross, orc_num(r1->'attr'->>(y.hk->>'Discounts Amount')) disc
        from (select x.*, dense_rank() over (partition by x.d order by x.id desc) rk
              from (select p.id, p.pulled_at at, f, (select jsonb_object_agg(v, k) from jsonb_each_text(f->'data'->'tableHeader') e(k, v) where k ~ '^col-\d+$') hk, orc_day_of(t->>'sent') d
                    from raw_pulls p, jsonb_array_elements(p.body->'texts') t, lateral (select (t->>'text')::jsonb j) jj, jsonb_array_elements(coalesce(jj.j->'topicReport', '[]'::jsonb)) f
                    where p.site = 'oracle' and p.what = 'orc_opsdays' and p.pulled_at > since and t->>'sent' ~ 'selectionSystemTypes":\[""\]' and t->>'sent' ~ 'locationIdList":\[\["All"\]\]'
                      and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}' and jj.j->>'reportName' = 'OperationsCube_MainRpt' and f->>'typeProperty' = 'table' and f->>'name' like 'mainframe%'
                      and jsonb_typeof(f->'data'->'tableHeader') = 'object') x
              where x.d is not null and x.d < (x.at at time zone 'America/Chicago')::date) y,
             jsonb_array_elements(coalesce(y.f->'data'->'rawData', '[]'::jsonb)) r0, jsonb_array_elements(coalesce(r0->'children', '[]'::jsonb)) r1
        where y.rk = 1) q
  where code is not null and exists (select 1 from ct_locations c where c.code = q.code)
  group by code, d
  on conflict (location_code, day) do update set gross = excluded.gross, discounts = excluded.discounts, ops_at = excluded.ops_at, read_at = greatest(excluded.read_at, orc_store_day.read_at)
    where orc_store_day.ops_at is null or excluded.ops_at >= orc_store_day.ops_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'days', (select count(distinct day) from orc_store_day where ops_at is not null), 'last', (select max(day) from orc_store_day where ops_at is not null));
end $$;
revoke all on function public.orc_store_day_ops_refresh(boolean) from public, anon, authenticated;

select public.orc_store_day_ops_refresh() as discounts_by_store_and_day;
