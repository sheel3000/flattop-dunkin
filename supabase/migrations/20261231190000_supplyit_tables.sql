-- Run AFTER 20261231181500_orc_rows_and_dcp_items.sql (it uses orc_num from there). Adds only; deletes nothing.
-- Supplyit (donut orders from the central kitchen): tidy tables built from the kept exports, and what the app reads.
create table if not exists public.sup_stores (code text primary key, name text, loaded_at timestamptz not null default now());
create table if not exists public.sup_order_lines (
  location_code text not null, order_id text not null, day date not null, status text, shift text not null default '',
  product text, product_code text not null, category text,
  starting numeric, cust_adj numeric, sup_adj numeric, ordered numeric, invoiced numeric, unit_price numeric, order_total numeric,
  loaded_at timestamptz not null default now(),
  primary key (location_code, order_id, product_code, shift));
create index if not exists sup_order_lines_day on public.sup_order_lines (day);
create table if not exists public.sup_invoice_items (
  location_code text not null, invoice_id text not null, invoice_date date, invoice_amount numeric,
  item_type text not null, description text not null default '', value numeric, order_id text not null default '', order_date date,
  loaded_at timestamptz not null default now(),
  primary key (location_code, invoice_id, item_type, description, order_id));
create table if not exists public.sup_invoices (
  location_code text not null, invoice_id text not null, invoice_date date, from_day date, to_day date, total numeric,
  loaded_at timestamptz not null default now(), primary key (location_code, invoice_id));
alter table public.sup_stores enable row level security;
alter table public.sup_order_lines enable row level security;
alter table public.sup_invoice_items enable row level security;
alter table public.sup_invoices enable row level security;
comment on table public.sup_order_lines is 'Supplyit: one row per product on a store''s daily purchase order from the central kitchen. starting = the standing order, cust_adj = the store''s change, sup_adj = the kitchen''s change, ordered = what was ordered, invoiced = what was billed.';
comment on table public.sup_invoice_items is 'Supplyit: the lines of a weekly invoice: each day''s order amount (item_type Order) and each fee (item_type Adjustment: delivery, software, fuel, surcharge).';

-- the value of a named column in one row of a kept CSV
create or replace function public.csv_col(hd text[], r jsonb, name text) returns text language sql immutable as $$ select r->>(array_position(hd, name) - 1) $$;

create or replace function public.sup_refresh() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a int; b int; c int;
begin
  insert into sup_stores (code, name, loaded_at)
  select distinct on (code) code, name, at from (
    select csv_col(h.hd, r, 'LocationCode') code, csv_col(h.hd, r, 'LocationName') name, p.pulled_at at, p.id
    from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
    where p.site = 'supplyit' and s->>'url' like '%ExportOrders%') q
  where code ~ '^\d{5,7}$' order by code, id desc
  on conflict (code) do update set name = excluded.name, loaded_at = excluded.loaded_at;

  insert into sup_order_lines (location_code, order_id, day, status, shift, product, product_code, category, starting, cust_adj, sup_adj, ordered, invoiced, unit_price, order_total, loaded_at)
  select distinct on (loc, oid, pcode, shift) loc, oid, d::date, status, shift, product, pcode, category, orc_num(st), orc_num(ca), orc_num(sa), orc_num(uo), orc_num(ui), orc_num(up), orc_num(tot), at
  from (select regexp_replace(s->>'option', '\D', '', 'g') loc, csv_col(h.hd, r, 'OrderID') oid, csv_col(h.hd, r, 'OrderDate') d, csv_col(h.hd, r, 'OrderStatus') status, coalesce(csv_col(h.hd, r, 'ShiftName'), '') shift,
               csv_col(h.hd, r, 'ProductName') product, coalesce(csv_col(h.hd, r, 'ProductCode'), '') pcode, csv_col(h.hd, r, 'CategoryName') category,
               csv_col(h.hd, r, 'StartingOrder') st, csv_col(h.hd, r, 'CustomerAdjustment') ca, csv_col(h.hd, r, 'SupplierAdjustment') sa, csv_col(h.hd, r, 'UnitsOrdered') uo, csv_col(h.hd, r, 'UnitsInvoiced') ui, csv_col(h.hd, r, 'UnitPrice') up, csv_col(h.hd, r, 'TotalOrderAmount') tot,
               p.pulled_at at, p.id
        from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
        where p.site = 'supplyit' and s->>'url' like '%ExportOrders%' and csv_col(h.hd, r, 'OrderViewType') = 'PurchaseOrder') q
  where loc ~ '^\d{5,7}$' and oid ~ '^\d+$' and d ~ '^\d{4}-\d{2}-\d{2}$' and pcode <> ''
  order by loc, oid, pcode, shift, id desc
  on conflict (location_code, order_id, product_code, shift) do update set day = excluded.day, status = excluded.status, product = excluded.product, category = excluded.category, starting = excluded.starting, cust_adj = excluded.cust_adj, sup_adj = excluded.sup_adj, ordered = excluded.ordered, invoiced = excluded.invoiced, unit_price = excluded.unit_price, order_total = excluded.order_total, loaded_at = excluded.loaded_at;
  get diagnostics a = row_count;

  insert into sup_invoice_items (location_code, invoice_id, invoice_date, invoice_amount, item_type, description, value, order_id, order_date, loaded_at)
  select loc, iid, max(idate)::date, max(orc_num(amt)), typ, descr, sum(orc_num(val)), oid, max(nullif(odate, ''))::date, max(at)
  from (select q.*, max(id) over (partition by loc, iid) newest from (
          select regexp_replace(s->>'option', '\D', '', 'g') loc, csv_col(h.hd, r, 'InvoiceID') iid, csv_col(h.hd, r, 'InvoiceDate') idate, csv_col(h.hd, r, 'InvoiceAmount') amt,
                 coalesce(csv_col(h.hd, r, 'InvoiceItemType'), '') typ, coalesce(csv_col(h.hd, r, 'InvoiceItemDescription'), '') descr, csv_col(h.hd, r, 'InvoiceItemValue') val,
                 coalesce(csv_col(h.hd, r, 'OrderID'), '') oid, coalesce(csv_col(h.hd, r, 'OrderDate'), '') odate, p.pulled_at at, p.id
          from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
          where p.site = 'supplyit' and s->>'url' like '%ExportInvoices%') q
        where loc ~ '^\d{5,7}$' and iid ~ '^\d+$' and idate ~ '^\d{4}-\d{2}-\d{2}$' and typ <> '' and (odate = '' or odate ~ '^\d{4}-\d{2}-\d{2}$')) w
  where id = newest
  group by loc, iid, typ, descr, oid
  on conflict (location_code, invoice_id, item_type, description, order_id) do update set invoice_date = excluded.invoice_date, invoice_amount = excluded.invoice_amount, value = excluded.value, order_date = excluded.order_date, loaded_at = excluded.loaded_at;
  get diagnostics b = row_count;

  insert into sup_invoices (location_code, invoice_id, invoice_date, from_day, to_day, total, loaded_at)
  select distinct on (loc, iid) loc, iid, us_date(d), us_date(split_part(rng, ' - ', 1)), us_date(split_part(rng, ' - ', 2)), nullif(regexp_replace(amt, '[^0-9.-]', '', 'g'), '')::numeric, at
  from (select regexp_replace(s->>'option', '\D', '', 'g') loc, regexp_replace(r->>1, '\D', '', 'g') iid, r->>3 d, r->>4 rng, r->>5 amt, p.pulled_at at, p.id
        from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'tables') t, jsonb_array_elements(t->'tables') x, jsonb_array_elements(x->'rows') r
        where p.site = 'supplyit' and x->'head'->>3 = 'Invoice Date' and r->>1 like 'Invoice #%') q
  where loc ~ '^\d{5,7}$' and iid <> ''
  order by loc, iid, id desc
  on conflict (location_code, invoice_id) do update set invoice_date = excluded.invoice_date, from_day = excluded.from_day, to_day = excluded.to_day, total = excluded.total, loaded_at = excluded.loaded_at;
  insert into sup_invoices (location_code, invoice_id, invoice_date, total, loaded_at)
  select location_code, invoice_id, max(invoice_date), max(invoice_amount), max(loaded_at) from sup_invoice_items group by 1, 2
  on conflict (location_code, invoice_id) do update set invoice_date = excluded.invoice_date, total = excluded.total;
  select count(*) into c from sup_invoices;
  return jsonb_build_object('order_lines', a, 'invoice_items', b, 'invoices', c);
end $$;
revoke all on function public.sup_refresh() from public, anon, authenticated;

-- What the app reads (signed-in members only). p_what: overview | day (p_day, default the newest day) | store (p_store).
create or replace function public.dunkin_donuts(p_what text, p_store text default null, p_day date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb; d date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_what = 'overview' then
    select jsonb_build_object(
      'read_at', (select max(loaded_at) from sup_order_lines), 'from', (select min(day) from sup_order_lines), 'to', (select max(day) from sup_order_lines),
      'weeks', (select coalesce(jsonb_agg(jsonb_build_object('invoice_date', invoice_date, 'total', round(t, 2), 'stores', n) order by invoice_date), '[]') from (select invoice_date, sum(total) t, count(distinct location_code) n from sup_invoices where invoice_date is not null group by 1) q),
      'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', s.code, 'name', coalesce(l.name, s.name), 'state', l.state, 'total', round(i.t, 2), 'units', o.u, 'orders', o.n, 'invoices', i.list) order by i.t desc nulls last), '[]')
                 from sup_stores s left join ct_locations l on l.code = s.code
                 left join (select location_code, sum(total) t, jsonb_agg(jsonb_build_object('invoice_date', invoice_date, 'total', total) order by invoice_date) list from sup_invoices group by 1) i on i.location_code = s.code
                 left join (select location_code, round(sum(invoiced)) u, count(distinct order_id) n from sup_order_lines group by 1) o on o.location_code = s.code),
      'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'total', round(t, 2), 'units', round(u), 'stores', n) order by day), '[]') from (select day, sum(invoiced * unit_price) t, sum(invoiced) u, count(distinct location_code) n from sup_order_lines group by 1) q),
      'categories', (select coalesce(jsonb_agg(jsonb_build_object('name', category, 'units', round(u), 'total', round(t, 2)) order by t desc nulls last), '[]') from (select category, sum(invoiced) u, sum(invoiced * unit_price) t from sup_order_lines group by 1) q),
      'products', (select coalesce(jsonb_agg(x order by (x->>'total')::numeric desc nulls last), '[]') from (select jsonb_build_object('name', product, 'category', max(category), 'units', round(sum(invoiced)), 'total', round(sum(invoiced * unit_price), 2), 'price_low', min(unit_price), 'price_high', max(unit_price), 'stores', count(distinct location_code)) x from sup_order_lines group by product order by sum(invoiced * unit_price) desc nulls last limit 200) q),
      'fees', (select coalesce(jsonb_agg(jsonb_build_object('name', description, 'total', round(t, 2), 'invoices', n) order by t desc nulls last), '[]') from (select description, sum(value) t, count(distinct invoice_id) n from sup_invoice_items where item_type <> 'Order' group by 1) q),
      'changes', (select jsonb_build_object('standing', round(sum(starting)), 'store_changes', round(sum(cust_adj)), 'kitchen_changes', round(sum(sup_adj)), 'ordered', round(sum(ordered)), 'billed', round(sum(invoiced))) from sup_order_lines)) into r;
  elsif p_what = 'day' then
    d := coalesce(p_day, (select max(day) from sup_order_lines where status in ('Invoiced', 'Closed', 'Processed')));
    select jsonb_build_object('day', d, 'has_day', exists (select 1 from sup_order_lines where day = d), 'first_day', (select min(day) from sup_order_lines), 'last_day', (select max(day) from sup_order_lines),
      'total', (select jsonb_build_object('total', round(sum(invoiced * unit_price), 2), 'units', round(sum(invoiced)), 'stores', count(distinct location_code), 'store_changes', round(sum(cust_adj))) from sup_order_lines where day = d),
      'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', q.location_code, 'name', coalesce(l.name, s.name), 'total', round(q.t, 2), 'units', round(q.u), 'store_changes', round(q.c)) order by q.t desc nulls last), '[]') from (select location_code, sum(invoiced * unit_price) t, sum(invoiced) u, sum(cust_adj) c from sup_order_lines where day = d group by 1) q left join ct_locations l on l.code = q.location_code left join sup_stores s on s.code = q.location_code),
      'products', (select coalesce(jsonb_agg(jsonb_build_object('name', product, 'category', c, 'units', round(u), 'total', round(t, 2), 'stores', n) order by t desc nulls last), '[]') from (select product, max(category) c, sum(invoiced) u, sum(invoiced * unit_price) t, count(distinct location_code) n from sup_order_lines where day = d group by 1) q)) into r;
  elsif p_what = 'store' then
    select jsonb_build_object('code', p_store, 'name', (select coalesce(l.name, s.name) from sup_stores s left join ct_locations l on l.code = s.code where s.code = p_store),
      'days', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'total', round(t, 2), 'units', round(u), 'store_changes', round(c)) order by day), '[]') from (select day, sum(invoiced * unit_price) t, sum(invoiced) u, sum(cust_adj) c from sup_order_lines where location_code = p_store group by 1) q),
      'products', (select coalesce(jsonb_agg(jsonb_build_object('name', product, 'category', c, 'units', round(u), 'total', round(t, 2), 'price', p) order by t desc nulls last), '[]') from (select product, max(category) c, sum(invoiced) u, sum(invoiced * unit_price) t, max(unit_price) p from sup_order_lines where location_code = p_store group by 1) q),
      'invoices', (select coalesce(jsonb_agg(jsonb_build_object('invoice_date', invoice_date, 'total', total) order by invoice_date), '[]') from sup_invoices where location_code = p_store),
      'fees', (select coalesce(jsonb_agg(jsonb_build_object('name', description, 'total', round(t, 2)) order by t desc nulls last), '[]') from (select description, sum(value) t from sup_invoice_items where location_code = p_store and item_type <> 'Order' group by 1) q)) into r;
  else r := jsonb_build_object('error', 'unknown');
  end if;
  return r;
end $$;
revoke all on function public.dunkin_donuts(text, text, date) from public, anon;
grant execute on function public.dunkin_donuts(text, text, date) to authenticated;

-- then, as its own statement (it reads about 40,000 kept rows):  select public.sup_refresh();
