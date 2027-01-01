-- Adds only; deletes nothing (orc_refresh keeps its own replace-the-same-day step, unchanged, and now leaves a closed day alone).
-- (1) Days through the Order Channel report: every store's net and checks for one business day in one quick answer, not doubled.
--     They go into orc_store_day; the Speed of Service answers then only bring the kitchen-screen times and parked cars.
-- (2) The closing read: the cards of "today so far" (order types, tenders, hours by job, day parts and quarter-hours, what sold),
--     asked for a FINISHED business day by its date, all stores together, filed in orc_rows under the day asked and marked closed.
--     orc_refresh (the look during the day) now files under the business day the page asked for, never the clock date of the read.

alter table public.orc_store_day add column if not exists net16_at timestamptz;
alter table public.orc_store_day add column if not exists sos_at timestamptz;
comment on column public.orc_store_day.net16_at is 'When net and checks were read from the Order Channel report (not doubled). Empty = they come from the Speed of Service answer.';
comment on column public.orc_store_day.sos_at is 'When the Speed of Service answer (kitchen-screen times, parked cars) was read. Empty = not read for this day.';
update public.orc_store_day set sos_at = read_at where sos_at is null and net16_at is null;

create or replace function public.orc_day_of(p_sent text) returns date language sql stable as $$
  select case when m[2] is null or m[2] = m[1] then m[1]::date end from (select regexp_match(p_sent, 'selectionValues":\[\["(\d{4}-\d{2}-\d{2})(?:\*(\d{4}-\d{2}-\d{2}))?"\]\]') m) z $$;
comment on function public.orc_day_of(text) is 'The one business day a kept Oracle request asked for (a single date, or a range whose two ends are the same day), else null.';

create or replace function public.orc_store_day_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(sos_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_store_day;
  insert into orc_store_day (location_code, day, net, checks, speed_hours, prep_hours, parked_cars, read_at, sos_at)
  select distinct on (code, d) code, d, net, checks, speed, prep, parked, at, at
  from (select regexp_replace(r->'attr'->>'col-0', '^DD(BR)?', '') code, x.d, x.at, x.id,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Net Sales' limit 1)) net,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Check Count' limit 1)) checks,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Average Speed of Service' limit 1)) speed,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Average Prep Time' limit 1)) prep,
               orc_num(r->'attr'->>(select k from jsonb_each_text(x.h) e(k, v) where v = 'Parked Cars Count' limit 1)) parked
        from (select p.id, p.pulled_at at, j, j->'topicReport'->0->'data'->'tableHeader' h, substring(t->>'sent' from 'selectionValues":\[\["(\d{4}-\d{2}-\d{2})"\]\]')::date d
              from raw_pulls p, jsonb_array_elements(p.body->'texts') t, lateral (select (t->>'text')::jsonb j) jj
              where p.site = 'oracle' and p.what = 'orc_storeday' and p.pulled_at > since
                and t->>'sent' ~ 'selectionValueTypes":\[1\]' and t->>'sent' ~ 'locationIdList":\[\["All"\]\]'
                and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}') x,
             jsonb_array_elements(case when x.j->>'reportName' = 'SpeedOfService_MainRpt' and jsonb_typeof(x.h) = 'object' then x.j->'topicReport'->0->'data'->'rawData' else '[]'::jsonb end) r
        where x.d is not null and x.d < (x.at at time zone 'America/Chicago')::date and r->'attr'->>'col-0' ~ '^DD(BR)?\d{5,7}$') q
  where exists (select 1 from ct_locations l where l.code = q.code)
  order by code, d, (parked is null), id desc
  on conflict (location_code, day) do update set
    net = case when orc_store_day.net16_at is null then excluded.net else orc_store_day.net end,
    checks = case when orc_store_day.net16_at is null then excluded.checks else orc_store_day.checks end,
    speed_hours = excluded.speed_hours, prep_hours = excluded.prep_hours, parked_cars = coalesce(excluded.parked_cars, orc_store_day.parked_cars),
    sos_at = excluded.sos_at, read_at = greatest(excluded.read_at, orc_store_day.read_at)
    where orc_store_day.sos_at is null or excluded.sos_at >= orc_store_day.sos_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'days', (select count(distinct day) from orc_store_day), 'first', (select min(day) from orc_store_day), 'last', (select max(day) from orc_store_day));
end $$;
revoke all on function public.orc_store_day_refresh(boolean) from public, anon, authenticated;

create or replace function public.orc_store_day16_refresh(p_all boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; since timestamptz;
begin
  select case when p_all then '-infinity'::timestamptz else coalesce(max(net16_at) - interval '5 minutes', '-infinity'::timestamptz) end into since from orc_store_day;
  insert into orc_store_day (location_code, day, net, checks, read_at, net16_at)
  select code, d, sum(net), sum(checks), max(at), max(at)
  from (select y.d, y.at, coalesce((select l.location_code from orc_locations l where l.name = c2->'attr'->>'col-0' limit 1), substring(c2->'attr'->>'col-0' from '(\d{5,7})')) code,
               orc_num(c2->'attr'->>(y.hk->>'Net Sales Total')) net, orc_num(c2->'attr'->>(y.hk->>'Checks')) checks
        from (select x.*, dense_rank() over (partition by x.d order by x.id desc) rk
              from (select p.id, p.pulled_at at, f, (select jsonb_object_agg(v, k) from jsonb_each_text(f->'data'->'tableHeader') e(k, v) where k ~ '^col-\d+$') hk, orc_day_of(t->>'sent') d
                    from raw_pulls p, jsonb_array_elements(p.body->'texts') t, lateral (select (t->>'text')::jsonb j) jj, jsonb_array_elements(coalesce(jj.j->'topicReport', '[]'::jsonb)) f
                    where p.site = 'oracle' and p.what = 'orc_days16' and p.pulled_at > since and t->>'sent' ~ 'selectionSystemTypes":\[""\]' and t->>'sent' ~ 'locationIdList":\[\["All"\]\]'
                      and left(t->>'text', 1) = '{' and right(t->>'text', 1) = '}' and jj.j->>'reportName' = 'OrderChannelDailyOps_MainRpt' and f->>'typeProperty' = 'table' and f->>'name' like 'mainframe%'
                      and jsonb_typeof(f->'data'->'tableHeader') = 'object') x
              where x.d is not null and x.d < (x.at at time zone 'America/Chicago')::date) y,
             jsonb_array_elements(coalesce(y.f->'data'->'rawData', '[]'::jsonb)) c0, jsonb_array_elements(coalesce(c0->'children', '[]'::jsonb)) c1, jsonb_array_elements(coalesce(c1->'children', '[]'::jsonb)) c2
        where y.rk = 1) q
  where code is not null and exists (select 1 from ct_locations c where c.code = q.code)
  group by code, d
  on conflict (location_code, day) do update set net = excluded.net, checks = excluded.checks, net16_at = excluded.net16_at, read_at = greatest(excluded.read_at, orc_store_day.read_at)
    where orc_store_day.net16_at is null or excluded.net16_at >= orc_store_day.net16_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'days', (select count(distinct day) from orc_store_day where net16_at is not null), 'first', (select min(day) from orc_store_day where net16_at is not null), 'last', (select max(day) from orc_store_day where net16_at is not null));
end $$;
revoke all on function public.orc_store_day16_refresh(boolean) from public, anon, authenticated;

alter table public.orc_rows add column if not exists closed boolean not null default false;
comment on column public.orc_rows.closed is 'true = from a closing read: the finished business day, asked by its date. false = a look during the day (so far).';

create or replace function public.orc_asked_day(p_what text) returns date language sql stable security definer set search_path to 'public' as $$
  select substring(t->>'sent' from 'selectionValues":\[\["(\d{4}-\d{2}-\d{2})')::date
  from (select body from raw_pulls where site = 'oracle' and what = p_what order by id desc limit 1) p, jsonb_array_elements(p.body->'texts') t
  where t->>'sent' ~ 'selectionValues":\[\["\d{4}-\d{2}-\d{2}' limit 1 $$;
revoke all on function public.orc_asked_day(text) from public, anon, authenticated;

create or replace function public.orc_tree(p_answer jsonb) returns table(frame int, depth int, path text, name text, cols jsonb) language sql stable as $$
  with recursive fr as (select row_number() over ()::int f, x from jsonb_array_elements(coalesce(p_answer->'topicReport', '[]'::jsonb)) x where x->>'typeProperty' = 'table'),
  tree as (select f, 0 d, (n->'attr'->>'col-0') path, n from fr, jsonb_array_elements(coalesce(x->'data'->'rawData', '[]'::jsonb)) n
           union all select t.f, t.d + 1, t.path || ' > ' || coalesce(c->'attr'->>'col-0', ''), c from tree t, jsonb_array_elements(coalesce(t.n->'children', '[]'::jsonb)) c where t.d < 5)
  select f, d, path, n->'attr'->>'col-0', (select jsonb_object_agg(k, v) from jsonb_each_text(n->'attr') e(k, v) where k ~ '^col-\d+$' and k <> 'col-0') from tree $$;

create or replace function public.orc_refresh() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a int := 0; b int := 0; d date; t timestamptz;
begin
  select max(read_at) into t from orc_flat('oracle_salesmix');
  d := coalesce(orc_asked_day('oracle_salesmix'), (t at time zone 'America/Chicago')::date);   -- the business day the page asked for, not the clock date of the read
  if t is not null and not exists (select 1 from orc_rows where kind = 'mix' and day = d and closed) then   -- a day already closed is left alone
    delete from orc_rows where kind = 'mix' and day = d;
    insert into orc_rows (kind, l1, l2, l3, n1, n2, n3, n4, day, read_at)
    select 'mix', coalesce(nullif(regexp_replace(split_part(path, ' > ', 2), '\s*\(\d+\)$', ''), ''), 'Not named'), coalesce(nullif(regexp_replace(split_part(path, ' > ', 3), '\s*\(\d+\)$', ''), ''), 'Not named'), coalesce(nullif(name, ''), 'Not named'),
           sum(orc_num(cols->>'col-1')), sum(orc_num(cols->>'col-2')), sum(orc_num(cols->>'col-3')), sum(orc_num(cols->>'col-5')), d, t
    from orc_flat('oracle_salesmix') where frame = 1 and depth = 3 group by 2, 3, 4;
    get diagnostics a = row_count;
  end if;
  select max(read_at) into t from orc_flat('oracle_dailyops');
  d := coalesce(orc_asked_day('oracle_dailyops'), (t at time zone 'America/Chicago')::date);
  if t is not null and not exists (select 1 from orc_rows where kind = 'quarter' and day = d and closed) then
    delete from orc_rows where kind in ('type', 'quarter', 'daypart', 'job', 'labor', 'tender') and day = d;
    insert into orc_rows (kind, l1, n1, n2, day, read_at)
    select 'type', coalesce(nullif(regexp_replace(name, '\s*\(\d+\)$', ''), ''), 'Not named'), sum(orc_num(cols->>'col-1')), sum(orc_num(cols->>'col-6')), d, t
    from orc_flat('oracle_dailyops') where frame = 4 and depth = 1 group by 2;
    insert into orc_rows (kind, l1, l2, n1, n2, n3, day, read_at)
    select 'quarter', split_part(path, ' > ', 2), lpad(name, 3, '0'), sum(orc_num(cols->>'col-1')), sum(orc_num(cols->>'col-6')), (name::int - 1) * 15, d, t
    from orc_flat('oracle_dailyops') where frame = 5 and depth = 2 and name ~ '^\d{1,3}$' group by 2, 3, name;
    insert into orc_rows (kind, l1, n1, n2, day, read_at)
    select 'daypart', coalesce(nullif(name, ''), 'Not named'), sum(orc_num(cols->>'col-1')), sum(orc_num(cols->>'col-6')), d, t
    from orc_flat('oracle_dailyops') where frame = 5 and depth = 1 group by 2;
    insert into orc_rows (kind, l1, n1, n2, n3, day, read_at)
    select 'job', coalesce(nullif(regexp_replace(name, '\s*\(\d+\)$', ''), ''), 'Not named'), sum(orc_num(cols->>'col-1')), sum(orc_num(cols->>'col-2')), sum(orc_num(cols->>'col-3')), d, t
    from orc_flat('oracle_dailyops') where frame = 1 and depth = 1 group by 2;
    insert into orc_rows (kind, l1, n1, n2, n3, n4, n5, day, read_at)
    select 'labor', 'Total', orc_num(cols->>'col-1'), orc_num(cols->>'col-2'), orc_num(cols->>'col-3'), orc_num(cols->>'col-6'), orc_num(cols->>'col-7'), d, t
    from orc_flat('oracle_dailyops') where frame = 1 and depth = 0 limit 1;
    insert into orc_rows (kind, l1, n1, n2, day, read_at)
    select 'tender', coalesce(nullif(name, ''), 'Not named'), sum(orc_num(cols->>'col-1')), sum(orc_num(cols->>'col-2')), d, t
    from orc_flat('oracle_dailyops') where frame = 6 and depth = 1 group by 2;
    select count(*) into b from orc_rows where day = d and kind <> 'mix';
  end if;
  return jsonb_build_object('mix', a, 'other', b);
end
$$;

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
                where o.rk = 1 and o.rn in ('DailyOperations_HrsPayJob', 'DailyOperations_OrderType', 'DailyOperations_DayPart', 'DailyOperations_Tenders', 'SalesMixReport_MainRpt'))
    select day, at, 'type' kind, coalesce(nullif(regexp_replace(name, '\s*\(\d+\)$', ''), ''), 'Not named') l1, '' l2, '' l3, orc_num(cols->>'col-1') n1, orc_num(cols->>'col-6') n2, null::numeric n3, null::numeric n4, null::numeric n5, null::numeric n6 from tr where rn = 'DailyOperations_OrderType' and depth = 1
    union all select day, at, 'quarter', split_part(path, ' > ', 2), lpad(name, 3, '0'), '', orc_num(cols->>'col-1'), orc_num(cols->>'col-6'), (name::int - 1) * 15, null, null, null from tr where rn = 'DailyOperations_DayPart' and depth = 2 and name ~ '^\d{1,3}$'
    union all select day, at, 'daypart', coalesce(nullif(name, ''), 'Not named'), '', '', orc_num(cols->>'col-1'), orc_num(cols->>'col-6'), null, null, null, null from tr where rn = 'DailyOperations_DayPart' and depth = 1
    union all select day, at, 'job', coalesce(nullif(regexp_replace(name, '\s*\(\d+\)$', ''), ''), 'Not named'), '', '', orc_num(cols->>'col-1'), orc_num(cols->>'col-2'), orc_num(cols->>'col-3'), null, null, null from tr where rn = 'DailyOperations_HrsPayJob' and depth = 1
    union all select day, at, 'labor', 'Total', '', '', orc_num(cols->>'col-1'), orc_num(cols->>'col-2'), orc_num(cols->>'col-3'), orc_num(cols->>'col-6'), orc_num(cols->>'col-7'), null from tr where rn = 'DailyOperations_HrsPayJob' and depth = 0
    union all select day, at, 'tender', coalesce(nullif(name, ''), 'Not named'), '', '', orc_num(cols->>'col-1'), orc_num(cols->>'col-2'), null, null, null, null from tr where rn = 'DailyOperations_Tenders' and depth = 1
    union all select day, at, 'mix', coalesce(nullif(regexp_replace(split_part(path, ' > ', 2), '\s*\(\d+\)$', ''), ''), 'Not named'), coalesce(nullif(regexp_replace(split_part(path, ' > ', 3), '\s*\(\d+\)$', ''), ''), 'Not named'), coalesce(nullif(name, ''), 'Not named'),
           orc_num(cols->>'col-1'), orc_num(cols->>'col-2'), orc_num(cols->>'col-3'), orc_num(cols->>'col-5'), null, null from tr where rn = 'SalesMixReport_MainRpt' and depth = 3) q
  group by kind, day, l1, l2, l3
  on conflict (kind, day, l1, l2, l3) do update set n1 = excluded.n1, n2 = excluded.n2, n3 = excluded.n3, n4 = excluded.n4, n5 = excluded.n5, n6 = excluded.n6, read_at = excluded.read_at, closed = true
    where not orc_rows.closed or excluded.read_at >= orc_rows.read_at;
  get diagnostics n = row_count;
  return jsonb_build_object('rows', n, 'closed_days', (select count(distinct day) from orc_rows where closed), 'last', (select max(day) from orc_rows where closed));
end $$;
revoke all on function public.orc_close_refresh(boolean) from public, anon, authenticated;

-- What the app reads (signed-in members only): the cards for ONE business day. p_day empty = the latest closed day (else the latest day on file).
-- A closed day shows only its closing read. Same shapes as dunkin_orc('today') and dunkin_orc('mix'), plus tenders, closed, and days [day, closed].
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
    'mix', jsonb_build_object(
      'total', (select jsonb_build_object('net', round(sum(n3)), 'gross', round(sum(n1)), 'discounts', round(sum(n2)), 'qty', round(sum(n4)), 'items', count(*) filter (where coalesce(n4, 0) <> 0)) from orc_rows where kind = 'mix' and day = d and closed = c),
      'groups', (select coalesce(jsonb_agg(x order by (x->>'net')::numeric desc), '[]') from (select jsonb_build_object('name', l1, 'net', round(sum(n3)), 'discounts', round(sum(n2)), 'qty', round(sum(n4))) x from orc_rows where kind = 'mix' and day = d and closed = c group by l1 having sum(coalesce(n4, 0)) <> 0) q),
      'families', (select coalesce(jsonb_agg(x order by (x->>'net')::numeric desc), '[]') from (select jsonb_build_object('group', l1, 'name', l2, 'net', round(sum(n3)), 'discounts', round(sum(n2)), 'qty', round(sum(n4))) x from orc_rows where kind = 'mix' and day = d and closed = c group by l1, l2 having sum(coalesce(n4, 0)) <> 0) q),
      'items', (select coalesce(jsonb_agg(x order by (x->>'net')::numeric desc), '[]') from (select jsonb_build_object('group', l1, 'family', l2, 'name', l3, 'net', round(n3, 2), 'discounts', round(n2, 2), 'qty', round(n4), 'price', round(n1 / nullif(n4, 0), 2)) x from orc_rows where kind = 'mix' and day = d and closed = c and coalesce(n4, 0) <> 0 order by n3 desc nulls last limit 400) q))) into r;
  return r;
end $$;
revoke all on function public.dunkin_orc_on(date) from public, anon;
grant execute on function public.dunkin_orc_on(date) to authenticated;

select public.orc_store_day16_refresh() as days16, public.orc_close_refresh() as closing;
