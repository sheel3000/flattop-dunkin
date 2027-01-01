-- Adds only; deletes nothing.
-- The closing read also keeps the day's adjustments (returns, voids, manager voids, error corrects, cancels: count and amount) and its
-- sales figures (net sales, discounts, tax, service charges, collections), all stores together, as kinds 'adjust' and 'sales' of orc_rows;
-- dunkin_orc_on returns them as a small block "totals".

create or replace function public.orc_close_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(read_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_rows where closed;
  insert into orc_rows (kind, l1, l2, l3, n1, n2, n3, n4, n5, n6, day, read_at, closed)
  select kind, l1, l2, l3, sum(n1), sum(n2), sum(n3), sum(n4), sum(n5), sum(n6), day, max(at), true
  from (
    with src as (select p.id, p.pulled_at at, orc_day_of(t->>'sent') dd, (t->>'text')::jsonb j
                 from raw_pulls p, jsonb_array_elements(p.body->'texts') t
                 where p.site = 'oracle' and p.what = 'orc_close' and p.pulled_at > since and t->>'sent' ~ 'selectionSystemTypes":\[""\]' and t->>'sent' ~ 'locationIdList":\[\["All"\]\]'
                   and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}'),
         one as (select s.*, s.j->>'reportName' rn, dense_rank() over (partition by s.dd, s.j->>'reportName' order by s.id desc) rk from src s where s.dd is not null and s.dd < (s.at at time zone 'America/Chicago')::date),
         tr as (select o.dd as day, o.at, o.rn, t.depth, t.path, t.name, t.cols from one o, orc_tree(o.j) t
                where o.rk = 1 and o.rn in ('DailyOperations_HrsPayJob', 'DailyOperations_OrderType', 'DailyOperations_DayPart', 'DailyOperations_Tenders', 'SalesMixReport_MainRpt')),
         gr as (select o.dd as day, o.at, o.rn, r->'attr'->>'col-0' name, orc_num(r->'attr'->>'col-1') c1, orc_num(r->'attr'->>'col-2') c2
                from one o, jsonb_array_elements(coalesce(o.j->'topicReport', '[]'::jsonb)) f, jsonb_array_elements(coalesce(f->'data'->'rawData', '[]'::jsonb)) r
                where o.rk = 1 and o.rn in ('DailyOperations_Adjustments', 'DailyOperations_SalesMetrics') and f->>'typeProperty' = 'grid' and f->>'name' like 'mainframe%'
                  and coalesce(r->'attr'->>'col-0', '') not in ('', 'Name'))
    select day, at, 'type' kind, coalesce(nullif(regexp_replace(name, '\s*\(\d+\)$', ''), ''), 'Not named') l1, '' l2, '' l3, orc_num(cols->>'col-1') n1, orc_num(cols->>'col-6') n2, null::numeric n3, null::numeric n4, null::numeric n5, null::numeric n6 from tr where rn = 'DailyOperations_OrderType' and depth = 1
    union all select day, at, 'quarter', split_part(path, ' > ', 2), lpad(name, 3, '0'), '', orc_num(cols->>'col-1'), orc_num(cols->>'col-6'), (name::int - 1) * 15, null, null, null from tr where rn = 'DailyOperations_DayPart' and depth = 2 and name ~ '^\d{1,3}$'
    union all select day, at, 'daypart', coalesce(nullif(name, ''), 'Not named'), '', '', orc_num(cols->>'col-1'), orc_num(cols->>'col-6'), null, null, null, null from tr where rn = 'DailyOperations_DayPart' and depth = 1
    union all select day, at, 'job', coalesce(nullif(regexp_replace(name, '\s*\(\d+\)$', ''), ''), 'Not named'), '', '', orc_num(cols->>'col-1'), orc_num(cols->>'col-2'), orc_num(cols->>'col-3'), null, null, null from tr where rn = 'DailyOperations_HrsPayJob' and depth = 1
    union all select day, at, 'labor', 'Total', '', '', orc_num(cols->>'col-1'), orc_num(cols->>'col-2'), orc_num(cols->>'col-3'), orc_num(cols->>'col-6'), orc_num(cols->>'col-7'), null from tr where rn = 'DailyOperations_HrsPayJob' and depth = 0
    union all select day, at, 'tender', coalesce(nullif(name, ''), 'Not named'), '', '', orc_num(cols->>'col-1'), orc_num(cols->>'col-2'), null, null, null, null from tr where rn = 'DailyOperations_Tenders' and depth = 1
    union all select day, at, 'mix', coalesce(nullif(regexp_replace(split_part(path, ' > ', 2), '\s*\(\d+\)$', ''), ''), 'Not named'), coalesce(nullif(regexp_replace(split_part(path, ' > ', 3), '\s*\(\d+\)$', ''), ''), 'Not named'), coalesce(nullif(name, ''), 'Not named'),
           orc_num(cols->>'col-1'), orc_num(cols->>'col-2'), orc_num(cols->>'col-3'), orc_num(cols->>'col-5'), null, null from tr where rn = 'SalesMixReport_MainRpt' and depth = 3
    union all select day, at, 'adjust', name, '', '', c1, c2, null, null, null, null from gr where rn = 'DailyOperations_Adjustments'
    union all select day, at, 'sales', name, '', '', c1, null, null, null, null, null from gr where rn = 'DailyOperations_SalesMetrics') q
  group by kind, day, l1, l2, l3
  on conflict (kind, day, l1, l2, l3) do update set n1 = excluded.n1, n2 = excluded.n2, n3 = excluded.n3, n4 = excluded.n4, n5 = excluded.n5, n6 = excluded.n6, read_at = excluded.read_at, closed = true
    where not orc_rows.closed or excluded.read_at >= orc_rows.read_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'closed_days', (select count(distinct day) from orc_rows where closed), 'last', (select max(day) from orc_rows where closed));
end $$;
revoke all on function public.orc_close_refresh(boolean) from public, anon, authenticated;

-- What the app reads (signed-in members only): the cards for ONE business day. p_day empty = the latest closed day (else the latest day on file).
-- A closed day shows only its closing read. Same shapes as dunkin_orc('today') and dunkin_orc('mix'), plus tenders, closed, days [day, closed], and
-- totals { discounts, voids {count, amount}, sales [{name, amount}], adjustments [{name, count, amount}] } from the day's adjustments and sales figures.
create or replace function public.dunkin_orc_on(p_day date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare d date; c boolean; r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  d := coalesce(p_day, (select max(day) from orc_rows where closed), (select max(day) from orc_rows));
  c := exists (select 1 from orc_rows where day = d and closed);
  select jsonb_build_object('allowed', true, 'day', d, 'closed', c, 'read_at', (select max(read_at) from orc_rows where day = d and closed = c),
    'days', (select coalesce(jsonb_agg(jsonb_build_array(z.day, z.cl) order by z.day), '[]') from (select day, bool_or(closed) cl from orc_rows group by day) z),
    'types', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'net', round(n1, 2), 'checks', round(n2), 'avg_check', round(n1 / nullif(n2, 0), 2)) order by n1 desc nulls last), '[]') from orc_rows where kind = 'type' and day = d and closed = c and coalesce(n1, 0) <> 0),
    'tenders', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'amount', round(n1, 2), 'count', round(n2)) order by n1 desc nulls last), '[]') from orc_rows where kind = 'tender' and day = d and closed = c and coalesce(n1, 0) <> 0),
    'quarters', (select coalesce(jsonb_agg(jsonb_build_object('minutes', n3, 'daypart', l1, 'net', round(n1, 2), 'checks', round(n2)) order by n3), '[]') from orc_rows where kind = 'quarter' and day = d and closed = c),
    'dayparts', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'net', round(n1, 2), 'checks', round(n2)) order by n1 desc nulls last), '[]') from orc_rows where kind = 'daypart' and day = d and closed = c),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'hours', round(n3, 1), 'overtime', round(n2, 1)) order by n3 desc nulls last), '[]') from orc_rows where kind = 'job' and day = d and closed = c and coalesce(n3, 0) > 0),
    'labor', (select jsonb_build_object('hours', round(n3, 1), 'overtime', round(n2, 1), 'pay', round(n4), 'share', round(100 * n5, 1)) from orc_rows where kind = 'labor' and day = d and closed = c limit 1),
    'totals', jsonb_build_object(
      'discounts', (select round(n1, 2) from orc_rows where kind = 'sales' and day = d and closed = c and l1 = 'Total Discounts'),
      'voids', (select jsonb_build_object('count', round(n1), 'amount', round(n2, 2)) from orc_rows where kind = 'adjust' and day = d and closed = c and l1 = 'Voids'),
      'sales', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'amount', round(n1, 2)) order by l1), '[]') from orc_rows where kind = 'sales' and day = d and closed = c),
      'adjustments', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'count', round(n1), 'amount', round(n2, 2)) order by l1), '[]') from orc_rows where kind = 'adjust' and day = d and closed = c)),
    'mix', jsonb_build_object(
      'total', (select jsonb_build_object('net', round(sum(n3)), 'gross', round(sum(n1)), 'discounts', round(sum(n2)), 'qty', round(sum(n4)), 'items', count(*) filter (where coalesce(n4, 0) <> 0)) from orc_rows where kind = 'mix' and day = d and closed = c),
      'groups', (select coalesce(jsonb_agg(x order by (x->>'net')::numeric desc), '[]') from (select jsonb_build_object('name', l1, 'net', round(sum(n3)), 'discounts', round(sum(n2)), 'qty', round(sum(n4))) x from orc_rows where kind = 'mix' and day = d and closed = c group by l1 having sum(coalesce(n4, 0)) <> 0) q),
      'families', (select coalesce(jsonb_agg(x order by (x->>'net')::numeric desc), '[]') from (select jsonb_build_object('group', l1, 'name', l2, 'net', round(sum(n3)), 'discounts', round(sum(n2)), 'qty', round(sum(n4))) x from orc_rows where kind = 'mix' and day = d and closed = c group by l1, l2 having sum(coalesce(n4, 0)) <> 0) q),
      'items', (select coalesce(jsonb_agg(x order by (x->>'net')::numeric desc), '[]') from (select jsonb_build_object('group', l1, 'family', l2, 'name', l3, 'net', round(n3, 2), 'discounts', round(n2, 2), 'qty', round(n4), 'price', round(n1 / nullif(n4, 0), 2)) x from orc_rows where kind = 'mix' and day = d and closed = c and coalesce(n4, 0) <> 0 order by n3 desc nulls last limit 400) q))) into r;
  return r;
end $$;
revoke all on function public.dunkin_orc_on(date) from public, anon;
grant execute on function public.dunkin_orc_on(date) to authenticated;

select public.orc_close_refresh() as closing;
