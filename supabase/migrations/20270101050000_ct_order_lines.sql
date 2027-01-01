-- Order lines from Crunchtime: what was on each vendor order or bill, line by line. Additive only: one new table and one
-- function that fills it. Nothing existing is changed.
--
-- Where it comes from: Crunchtime's orders feed gives the lines when asked with includeDetails=true, one store at a time
-- (always with a store code: without one the feed answers for stores that are not ours). The answers are kept as they came in
-- raw_pulls (site crunchtime, what ct_order_lines), minus any field that names a person; order_lines_refresh() tidies them here.
-- Only rows for stores in ct_locations are ever copied.
--
-- amount is worked out (quantity billed x price billed): Crunchtime gives no line total. On the sample checked, the lines
-- plus the order's tax, shipping and other charges add up to the bill total on every order.

create table if not exists public.ct_order_lines (
  order_id text not null,            -- '<store>:<order number>', the same id as ct_orders
  line integer not null,             -- the line's number on the order
  location_code text not null,
  vendor_code text,
  invoice_number text,
  invoice_date date,
  delivered date,
  received date,                     -- the day the store confirmed the delivery
  product_number text,               -- Crunchtime's product number
  vendor_item text,                  -- the vendor's own item number
  package text,                      -- the vendor's pack as written, for example "Case (120)"
  pack_units numeric,                -- stock units in one pack
  qty_ordered numeric,               -- what the store put on the order (0 when the vendor added the line)
  qty_billed numeric,
  qty_received numeric,
  price_expected numeric,            -- the price Crunchtime had on file when the order was made
  price_billed numeric,              -- the price on the vendor's bill, for one pack
  price_received numeric,
  amount numeric,                    -- qty_billed x price_billed
  loaded_at timestamptz not null default now(),
  primary key (order_id, line)
);
alter table public.ct_order_lines enable row level security;
create index if not exists ct_order_lines_item on public.ct_order_lines (vendor_code, vendor_item, invoice_date);
create index if not exists ct_order_lines_store on public.ct_order_lines (location_code, invoice_date);
comment on table public.ct_order_lines is 'Crunchtime vendor orders and bills, line by line (our stores only). price_billed is for one pack; amount = qty_billed x price_billed.';

create or replace function public.order_lines_refresh()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare n int;
begin
  insert into ct_order_lines (order_id, line, location_code, vendor_code, invoice_number, invoice_date, delivered, received,
                              product_number, vendor_item, package, pack_units, qty_ordered, qty_billed, qty_received,
                              price_expected, price_billed, price_received, amount, loaded_at)
  select distinct on (1, 2)
         (s->>'store') || ':' || (r->>'transactionNumber'), (d->>'poLineNumber')::int, s->>'store', r->>'vendorCode', r->>'invoiceNumber',
         us_date(left(r->>'invoiceDate', 10)), us_date(left(r->>'actualDeliveryDate', 10)), us_date(left(r->>'confirmReceiptDate', 10)),
         d->>'productNumber', d->>'vendorProductNumber', d->>'vendorPackage', (d->>'cnvReconcileToInventory')::numeric,
         (d->>'quantityEntry')::numeric, (d->>'quantityInvoice')::numeric, (d->>'quantityReconcile')::numeric,
         (d->>'priceEntry')::numeric, (d->>'priceInvoice')::numeric, (d->>'priceReconcile')::numeric,
         round((d->>'quantityInvoice')::numeric * (d->>'priceInvoice')::numeric, 2), p.pulled_at
  from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'rows') r, jsonb_array_elements(r->'details') d
  where p.site = 'crunchtime' and p.what = 'ct_order_lines'
    and s->>'store' in (select code from ct_locations where code <> '000000')
    and r->>'locationCode' = s->>'store'
    and r->>'transactionNumber' is not null and d->>'poLineNumber' is not null
  order by 1, 2, p.pulled_at desc
  on conflict (order_id, line) do update set
    location_code = excluded.location_code, vendor_code = excluded.vendor_code, invoice_number = excluded.invoice_number,
    invoice_date = excluded.invoice_date, delivered = excluded.delivered, received = excluded.received,
    product_number = excluded.product_number, vendor_item = excluded.vendor_item, package = excluded.package, pack_units = excluded.pack_units,
    qty_ordered = excluded.qty_ordered, qty_billed = excluded.qty_billed, qty_received = excluded.qty_received,
    price_expected = excluded.price_expected, price_billed = excluded.price_billed, price_received = excluded.price_received,
    amount = excluded.amount, loaded_at = excluded.loaded_at;
  get diagnostics n = row_count;
  return n;
end
$function$;

revoke all on function public.order_lines_refresh() from public, anon, authenticated;
