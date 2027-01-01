-- sup_refresh(): tidy only the Supplyit readings that are new since the last run.
--
-- Before: every run re-read every Supplyit reading ever kept and rewrote every row of
-- sup_order_lines (about 370 MB of scratch space a run, growing with each month loaded).
-- Now: a one-row table remembers the last reading handled. Each run reads at most 100 newer
-- readings, oldest first, and answers "more": true when others are left (call again until false).
--
-- Also new: a row is filed only when the store written IN THE ROW is the store that was chosen
-- on the page (LocationCode on orders, CustomerCode on invoices). Rows of another store are left
-- out and counted in "skipped_other_store"; they stay in raw_pulls to be looked at.
--
-- Nothing is deleted. Rows already on file change only when a newer reading has them, as before.
-- sup_refresh_rewind(p_to) moves the mark BACK (never forward) to read again from a reading id;
-- after it, call sup_refresh() until "more" is false, because a newer reading must win.

create table if not exists public.sup_refresh_state (
  one boolean primary key default true check (one),
  last_pull_id bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.sup_refresh_state enable row level security;
revoke all on table public.sup_refresh_state from anon, authenticated;

-- Where to start. Every run so far read everything, so every reading up to the newest one that
-- produced rows is already handled. Start half an hour before that one to be safe: reading a
-- handled reading again changes nothing. An empty database starts at 0.
insert into public.sup_refresh_state (one, last_pull_id)
select true, case
  when (select max(loaded_at) from public.sup_order_lines) is null then 0
  else coalesce(
    (select min(id) - 1 from public.raw_pulls
      where site = 'supplyit'
        and pulled_at > (select max(loaded_at) from public.sup_order_lines) - interval '30 minutes'),
    (select max(id) from public.raw_pulls where site = 'supplyit'),
    0) end
on conflict (one) do nothing;

create or replace function public.sup_refresh()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  a int := 0; b int := 0; c int;
  v_from bigint; v_to bigint; v_n int; v_more boolean;
  v_skip_orders int := 0; v_skip_invoices int := 0;
begin
  -- one run at a time
  perform pg_advisory_xact_lock(hashtext('sup_refresh'));
  insert into sup_refresh_state (one) values (true) on conflict (one) do nothing;
  select last_pull_id into v_from from sup_refresh_state where one for update;

  select max(id), count(*) into v_to, v_n
  from (select id from raw_pulls where site = 'supplyit' and id > v_from order by id limit 100) q;

  if v_to is null then
    select count(*) into c from sup_invoices;
    return jsonb_build_object('order_lines', 0, 'invoice_items', 0, 'invoices', c,
      'readings', 0, 'from_id', v_from, 'to_id', v_from, 'more', false, 'skipped_other_store', 0);
  end if;
  v_more := exists (select 1 from raw_pulls where site = 'supplyit' and id > v_to);

  insert into sup_stores (code, name, loaded_at)
  select distinct on (code) code, name, at from (
    select csv_col(h.hd, r, 'LocationCode') code, csv_col(h.hd, r, 'LocationName') name, p.pulled_at at, p.id,
           regexp_replace(s->>'option', '\D', '', 'g') loc
    from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
    where p.site = 'supplyit' and p.id > v_from and p.id <= v_to and s->>'url' like '%ExportOrders%') q
  where code ~ '^\d{5,7}$' and code = loc order by code, id desc
  on conflict (code) do update set name = excluded.name, loaded_at = excluded.loaded_at;

  -- order rows that name another store than the one chosen: counted, not filed
  select count(*) into v_skip_orders
  from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
  where p.site = 'supplyit' and p.id > v_from and p.id <= v_to and s->>'url' like '%ExportOrders%'
    and csv_col(h.hd, r, 'OrderViewType') = 'PurchaseOrder'
    and regexp_replace(coalesce(csv_col(h.hd, r, 'LocationCode'), ''), '\D', '', 'g') <> regexp_replace(s->>'option', '\D', '', 'g');

  insert into sup_order_lines (location_code, order_id, day, status, shift, product, product_code, category, starting, cust_adj, sup_adj, ordered, invoiced, unit_price, order_total, loaded_at)
  select distinct on (loc, oid, pcode, shift) loc, oid, d::date, status, shift, product, pcode, category, orc_num(st), orc_num(ca), orc_num(sa), orc_num(uo), orc_num(ui), orc_num(up), orc_num(tot), at
  from (select regexp_replace(s->>'option', '\D', '', 'g') loc, csv_col(h.hd, r, 'OrderID') oid, csv_col(h.hd, r, 'OrderDate') d, csv_col(h.hd, r, 'OrderStatus') status, coalesce(csv_col(h.hd, r, 'ShiftName'), '') shift,
               csv_col(h.hd, r, 'ProductName') product, coalesce(csv_col(h.hd, r, 'ProductCode'), '') pcode, csv_col(h.hd, r, 'CategoryName') category,
               csv_col(h.hd, r, 'StartingOrder') st, csv_col(h.hd, r, 'CustomerAdjustment') ca, csv_col(h.hd, r, 'SupplierAdjustment') sa, csv_col(h.hd, r, 'UnitsOrdered') uo, csv_col(h.hd, r, 'UnitsInvoiced') ui, csv_col(h.hd, r, 'UnitPrice') up, csv_col(h.hd, r, 'TotalOrderAmount') tot,
               regexp_replace(coalesce(csv_col(h.hd, r, 'LocationCode'), ''), '\D', '', 'g') rowloc,
               p.pulled_at at, p.id
        from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
        where p.site = 'supplyit' and p.id > v_from and p.id <= v_to and s->>'url' like '%ExportOrders%' and csv_col(h.hd, r, 'OrderViewType') = 'PurchaseOrder') q
  where loc ~ '^\d{5,7}$' and rowloc = loc and oid ~ '^\d+$' and d ~ '^\d{4}-\d{2}-\d{2}$' and pcode <> ''
  order by loc, oid, pcode, shift, id desc
  on conflict (location_code, order_id, product_code, shift) do update set day = excluded.day, status = excluded.status, product = excluded.product, category = excluded.category, starting = excluded.starting, cust_adj = excluded.cust_adj, sup_adj = excluded.sup_adj, ordered = excluded.ordered, invoiced = excluded.invoiced, unit_price = excluded.unit_price, order_total = excluded.order_total, loaded_at = excluded.loaded_at;
  get diagnostics a = row_count;

  -- invoice rows that name another store than the one chosen: counted, not filed
  select count(*) into v_skip_invoices
  from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
  where p.site = 'supplyit' and p.id > v_from and p.id <= v_to and s->>'url' like '%ExportInvoices%'
    and regexp_replace(coalesce(csv_col(h.hd, r, 'CustomerCode'), ''), '\D', '', 'g') <> regexp_replace(s->>'option', '\D', '', 'g');

  insert into sup_invoice_items (location_code, invoice_id, invoice_date, invoice_amount, item_type, description, value, order_id, order_date, loaded_at)
  select loc, iid, max(idate)::date, max(orc_num(amt)), typ, descr, sum(orc_num(val)), oid, max(nullif(odate, ''))::date, max(at)
  from (select q.*, max(id) over (partition by loc, iid) newest from (
          select regexp_replace(s->>'option', '\D', '', 'g') loc, csv_col(h.hd, r, 'InvoiceID') iid, csv_col(h.hd, r, 'InvoiceDate') idate, csv_col(h.hd, r, 'InvoiceAmount') amt,
                 coalesce(csv_col(h.hd, r, 'InvoiceItemType'), '') typ, coalesce(csv_col(h.hd, r, 'InvoiceItemDescription'), '') descr, csv_col(h.hd, r, 'InvoiceItemValue') val,
                 coalesce(csv_col(h.hd, r, 'OrderID'), '') oid, coalesce(csv_col(h.hd, r, 'OrderDate'), '') odate,
                 regexp_replace(coalesce(csv_col(h.hd, r, 'CustomerCode'), ''), '\D', '', 'g') rowloc,
                 p.pulled_at at, p.id
          from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
          where p.site = 'supplyit' and p.id > v_from and p.id <= v_to and s->>'url' like '%ExportInvoices%') q
        where loc ~ '^\d{5,7}$' and rowloc = loc and iid ~ '^\d+$' and idate ~ '^\d{4}-\d{2}-\d{2}$' and typ <> '' and (odate = '' or odate ~ '^\d{4}-\d{2}-\d{2}$')) w
  where id = newest
  group by loc, iid, typ, descr, oid
  on conflict (location_code, invoice_id, item_type, description, order_id) do update set invoice_date = excluded.invoice_date, invoice_amount = excluded.invoice_amount, value = excluded.value, order_date = excluded.order_date, loaded_at = excluded.loaded_at;
  get diagnostics b = row_count;

  insert into sup_invoices (location_code, invoice_id, invoice_date, from_day, to_day, total, loaded_at)
  select distinct on (loc, iid) loc, iid, us_date(d), us_date(split_part(rng, ' - ', 1)), us_date(split_part(rng, ' - ', 2)), nullif(regexp_replace(amt, '[^0-9.-]', '', 'g'), '')::numeric, at
  from (select regexp_replace(s->>'option', '\D', '', 'g') loc, regexp_replace(r->>1, '\D', '', 'g') iid, r->>3 d, r->>4 rng, r->>5 amt, p.pulled_at at, p.id
        from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'tables') t, jsonb_array_elements(t->'tables') x, jsonb_array_elements(x->'rows') r
        where p.site = 'supplyit' and p.id > v_from and p.id <= v_to and x->'head'->>3 = 'Invoice Date' and r->>1 like 'Invoice #%') q
  where loc ~ '^\d{5,7}$' and iid <> ''
  order by loc, iid, id desc
  on conflict (location_code, invoice_id) do update set invoice_date = excluded.invoice_date, from_day = excluded.from_day, to_day = excluded.to_day, total = excluded.total, loaded_at = excluded.loaded_at;

  -- small table (one row an invoice): kept whole, as before
  insert into sup_invoices (location_code, invoice_id, invoice_date, total, loaded_at)
  select location_code, invoice_id, max(invoice_date), max(invoice_amount), max(loaded_at) from sup_invoice_items group by 1, 2
  on conflict (location_code, invoice_id) do update set invoice_date = excluded.invoice_date, total = excluded.total;

  update sup_refresh_state set last_pull_id = v_to, updated_at = now() where one;

  select count(*) into c from sup_invoices;
  return jsonb_build_object('order_lines', a, 'invoice_items', b, 'invoices', c,
    'readings', v_n, 'from_id', v_from, 'to_id', v_to, 'more', v_more,
    'skipped_other_store', v_skip_orders + v_skip_invoices);
end $function$;

create or replace function public.sup_refresh_rewind(p_to bigint default 0)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_old bigint; v_new bigint;
begin
  perform pg_advisory_xact_lock(hashtext('sup_refresh'));
  insert into sup_refresh_state (one) values (true) on conflict (one) do nothing;
  select last_pull_id into v_old from sup_refresh_state where one for update;
  v_new := greatest(0, least(coalesce(p_to, 0), v_old));  -- back only, never forward
  update sup_refresh_state set last_pull_id = v_new, updated_at = now() where one;
  return jsonb_build_object('was', v_old, 'now', v_new);
end $function$;

revoke execute on function public.sup_refresh() from public, anon, authenticated;
grant execute on function public.sup_refresh() to service_role;
revoke execute on function public.sup_refresh_rewind(bigint) from public, anon, authenticated;
grant execute on function public.sup_refresh_rewind(bigint) to service_role;
