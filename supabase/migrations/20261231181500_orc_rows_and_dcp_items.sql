-- Adds only; deletes nothing of yours. Run this first, then 20261231190000_supplyit_tables.sql.
-- Oracle "today so far" rows made tidy from the kept reports, and National DCP item history (what a store bought, by item).
create table if not exists public.orc_rows (
  kind text not null, l1 text not null default '', l2 text not null default '', l3 text not null default '',
  n1 numeric, n2 numeric, n3 numeric, n4 numeric, n5 numeric, n6 numeric,
  day date not null, read_at timestamptz not null,
  primary key (kind, day, l1, l2, l3));
alter table public.orc_rows enable row level security;
comment on table public.orc_rows is 'Oracle MICROS, all stores together, one business day. kind: mix (l1 major group, l2 family, l3 item; n1 gross, n2 discounts, n3 net, n4 qty), type (l1 order type; n1 net, n2 checks), quarter (l1 daypart, l2 quarter-hour number; n1 net, n2 checks, n3 minutes after midnight), daypart (l1; n1 net, n2 checks), job (l1 job; n1 regular hours, n2 overtime hours, n3 hours; no pay by job), labor (l1 Total; n1 regular hours, n2 overtime hours, n3 hours, n4 pay, n5 share of net), tender (l1; n1 amount, n2 count).';

create table if not exists public.dcp_item_history (
  location_code text not null, item text not null, description text, category text, qty numeric, total numeric,
  from_day date not null, to_day date not null, loaded_at timestamptz not null default now(),
  primary key (location_code, item, from_day, to_day));
alter table public.dcp_item_history enable row level security;
comment on table public.dcp_item_history is 'National DCP item history: what one store was shipped, by item, between two days (from the My NDCP item history search).';

create or replace function public.orc_num(v text) returns numeric language sql immutable as $$ select case when v ~ '^-?[0-9]+(\.[0-9]+)?([eE]-?[0-9]+)?$' then v::numeric end $$;

create or replace function public.orc_refresh() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a int := 0; b int := 0; d date; t timestamptz;
begin
  select max(read_at) into t from orc_flat('oracle_salesmix');
  if t is not null then
    d := (t at time zone 'America/Chicago')::date;
    delete from orc_rows where kind = 'mix' and day = d;
    insert into orc_rows (kind, l1, l2, l3, n1, n2, n3, n4, day, read_at)
    select 'mix', coalesce(nullif(regexp_replace(split_part(path, ' > ', 2), '\s*\(\d+\)$', ''), ''), 'Not named'), coalesce(nullif(regexp_replace(split_part(path, ' > ', 3), '\s*\(\d+\)$', ''), ''), 'Not named'), coalesce(nullif(name, ''), 'Not named'),
           sum(orc_num(cols->>'col-1')), sum(orc_num(cols->>'col-2')), sum(orc_num(cols->>'col-3')), sum(orc_num(cols->>'col-5')), d, t
    from orc_flat('oracle_salesmix') where frame = 1 and depth = 3 group by 2, 3, 4;
    get diagnostics a = row_count;
  end if;
  select max(read_at) into t from orc_flat('oracle_dailyops');
  if t is not null then
    d := (t at time zone 'America/Chicago')::date;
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
end $$;
revoke all on function public.orc_refresh() from public, anon, authenticated;

create or replace function public.dcp_items_refresh() returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  insert into dcp_item_history (location_code, item, description, category, qty, total, from_day, to_day, loaded_at)
  select distinct on (pc, item, f, t) pc, item, descr, cat, us_num(qty), us_num(tot), f, t, at
  from (select r->>1 pc, r->>2 item, r->>3 descr, s->>'option' cat, r->>4 qty, r->>5 tot, p.pulled_at at, p.id,
               -- a pull kept as dcp_items_<store>_<YYYYMM> is that calendar month; without the month it is the 30 days before the pull
               case when p.what ~ '^dcp_items_\d+_\d{6}$' then to_date(right(p.what, 6), 'YYYYMM') else (p.pulled_at at time zone 'America/Chicago')::date - 30 end f,
               case when p.what ~ '^dcp_items_\d+_\d{6}$' then (to_date(right(p.what, 6), 'YYYYMM') + interval '1 month' - interval '1 day')::date else (p.pulled_at at time zone 'America/Chicago')::date end t
        from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'tables') t, jsonb_array_elements(t->'tables') x, jsonb_array_elements(x->'rows') r
        where p.site = 'ndcp' and p.what like 'dcp\_items\_%' and jsonb_array_length(r) >= 6) q
  where pc ~ '^\d{5,7}$' and item ~ '^\d+$' and exists (select 1 from ct_locations l where l.code = q.pc)
  order by pc, item, f, t, id desc
  on conflict (location_code, item, from_day, to_day) do update set description = excluded.description, category = excluded.category, qty = excluded.qty, total = excluded.total, loaded_at = excluded.loaded_at;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.dcp_items_refresh() from public, anon, authenticated;

-- What the app reads (signed-in members only).
create or replace function public.dunkin_orc(p_what text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb; d date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_what = 'today' then   -- order types, quarter-hours, dayparts, hours by job: all stores together, today so far
    select max(day) into d from orc_rows where kind = 'quarter';
    select jsonb_build_object('day', d, 'read_at', (select max(read_at) from orc_rows where day = d and kind = 'quarter'),
      'types', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'net', round(n1, 2), 'checks', round(n2), 'avg_check', round(n1 / nullif(n2, 0), 2)) order by n1 desc nulls last), '[]') from orc_rows where kind = 'type' and day = d and coalesce(n1, 0) <> 0),
      'quarters', (select coalesce(jsonb_agg(jsonb_build_object('minutes', n3, 'daypart', l1, 'net', round(n1, 2), 'checks', round(n2)) order by n3), '[]') from orc_rows where kind = 'quarter' and day = d),
      'dayparts', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'net', round(n1, 2), 'checks', round(n2)) order by n1 desc nulls last), '[]') from orc_rows where kind = 'daypart' and day = d),
      'jobs', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'hours', round(n3, 1), 'overtime', round(n2, 1)) order by n3 desc nulls last), '[]') from orc_rows where kind = 'job' and day = d and coalesce(n3, 0) > 0),
      'labor', (select jsonb_build_object('hours', round(n3, 1), 'overtime', round(n2, 1), 'pay', round(n4), 'share', round(100 * n5, 1)) from orc_rows where kind = 'labor' and day = d limit 1)) into r;
  elsif p_what = 'mix' then   -- menu items sold today so far, all stores together
    select max(day) into d from orc_rows where kind = 'mix';
    select jsonb_build_object('day', d, 'read_at', (select max(read_at) from orc_rows where day = d and kind = 'mix'),
      'total', (select jsonb_build_object('net', round(sum(n3)), 'gross', round(sum(n1)), 'discounts', round(sum(n2)), 'qty', round(sum(n4)), 'items', count(*) filter (where coalesce(n4, 0) <> 0)) from orc_rows where kind = 'mix' and day = d),
      'groups', (select coalesce(jsonb_agg(x order by (x->>'net')::numeric desc), '[]') from (select jsonb_build_object('name', l1, 'net', round(sum(n3)), 'discounts', round(sum(n2)), 'qty', round(sum(n4))) x from orc_rows where kind = 'mix' and day = d group by l1 having sum(coalesce(n4, 0)) <> 0) q),
      'families', (select coalesce(jsonb_agg(x order by (x->>'net')::numeric desc), '[]') from (select jsonb_build_object('group', l1, 'name', l2, 'net', round(sum(n3)), 'discounts', round(sum(n2)), 'qty', round(sum(n4))) x from orc_rows where kind = 'mix' and day = d group by l1, l2 having sum(coalesce(n4, 0)) <> 0) q),
      'items', (select coalesce(jsonb_agg(x order by (x->>'net')::numeric desc), '[]') from (select jsonb_build_object('group', l1, 'family', l2, 'name', l3, 'net', round(n3, 2), 'discounts', round(n2, 2), 'qty', round(n4), 'price', round(n1 / nullif(n4, 0), 2)) x from orc_rows where kind = 'mix' and day = d and coalesce(n4, 0) <> 0 order by n3 desc nulls last limit 400) q)) into r;
  elsif p_what = 'dcp_items' then   -- National DCP: what the sample store was shipped in the last 30 days, by item, next to today's price list
    select jsonb_build_object(
      'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', h.location_code, 'name', l.name, 'from', h.f, 'to', h.t, 'items', h.n, 'total', round(h.tot, 2)) order by h.location_code), '[]') from (select location_code, min(from_day) f, max(to_day) t, count(*) n, sum(total) tot from dcp_item_history where from_day = (select max(from_day) from dcp_item_history) group by 1) h left join ct_locations l on l.code = h.location_code),
      'categories', (select coalesce(jsonb_agg(x order by (x->>'total')::numeric desc), '[]') from (select jsonb_build_object('name', category, 'items', count(*), 'qty', round(sum(qty), 1), 'total', round(sum(total), 2)) x from dcp_item_history where from_day = (select max(from_day) from dcp_item_history) group by category) q),
      'periods', (select coalesce(jsonb_agg(jsonb_build_object('from', f, 'to', t, 'items', n, 'total', round(tot, 2)) order by f), '[]') from (select from_day f, to_day t, count(*) n, sum(total) tot from dcp_item_history group by 1, 2) q),
      'price_moves', (select coalesce(jsonb_agg(jsonb_build_object('store', a.location_code, 'item', a.item, 'name', a.description, 'category', a.category, 'was', round(b.total / nullif(b.qty, 0), 2), 'now', round(a.total / nullif(a.qty, 0), 2), 'was_from', b.from_day, 'now_from', a.from_day, 'qty_now', a.qty) order by abs(a.total / nullif(a.qty, 0) - b.total / nullif(b.qty, 0)) * a.qty desc nulls last), '[]')
                      from dcp_item_history a join dcp_item_history b on b.location_code = a.location_code and b.item = a.item and b.from_day = (select max(x.from_day) from dcp_item_history x where x.location_code = a.location_code and x.item = a.item and x.from_day < a.from_day)
                      where a.from_day = (select max(from_day) from dcp_item_history) and coalesce(a.qty, 0) > 0 and coalesce(b.qty, 0) > 0 and round(a.total / a.qty, 2) <> round(b.total / b.qty, 2)),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('store', h.location_code, 'item', h.item, 'name', h.description, 'category', h.category, 'from', h.from_day, 'to', h.to_day, 'qty', h.qty, 'total', h.total, 'paid_each', round(h.total / nullif(h.qty, 0), 2), 'list_price', c.price) order by h.from_day desc, h.total desc nulls last), '[]') from dcp_item_history h left join dcp_catalog c on c.item = h.item)) into r;
  else r := jsonb_build_object('error', 'unknown');
  end if;
  return r;
end $$;
revoke all on function public.dunkin_orc(text) from public, anon;
grant execute on function public.dunkin_orc(text) to authenticated;

select public.orc_refresh() as orc, public.dcp_items_refresh() as dcp;
