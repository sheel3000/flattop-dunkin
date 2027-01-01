# National DCP invoices: what is kept and what the app can ask

Migration: `supabase/migrations/20270101080000_dcp_invoice_lines.sql` (adds only).

## Where the rows come from

Whole invoice pages of National DCP are kept raw in `raw_pulls` (site `ndcp`, kept as `dcp_inv_<store>_<YYYYMMDD>`; the date is the
newest invoice of that request). Two shapes: `body.tables` (one invoice) and `body.sets[]` (several; `set.option` is the invoice number).
Each invoice has four small tables (SHIPPING INFO, ORDER SUMMARY, DATES, MISC INFORMATION) and the line table (`"whole": true`).
The bill-to and ship-to blocks are never kept. Healthcare Order documents are never opened.

`select public.dcp_invoices_refresh();` turns them into `dcp_invoice_lines`, one row per line:

| column | meaning |
| --- | --- |
| location_code, invoice, line_no | store, document number, line in page order |
| order_type, kind, sign | the page's order type; kind = delivery, direct, credit, return, charge; sign = -1 for credits and returns (their amounts are listed positive) |
| invoice_date, ship_date | from the invoice's DATES table; credits and memos have no ship date |
| item, description, category | category is the heading the line sits under on the page |
| commitment | the line was on a commitment |
| qty_ordered, qty_shipped, price, ext | cases and dollars; price is per case |

Things learned on the real pages:

- A page can list a line twice, under its own category and again under "Commitments". The invoice's own line count and subtotal count it
  once. The refresh leaves the Commitments copy out only when those two figures confirm it, and marks the line that stays.
- The site's item history equals the delivery invoices (standard and special deliveries) by ship date. It does not net credits, and it
  counts a returned case as one more case shipped. Invoices are the better source.
- On the item history page one item can sit under two categories with separate cases; `dcp_items_refresh()` now adds them.

## For the app (signed-in members only; anyone else gets `{"allowed": false}`)

`dunkin_dcp_prices(p_store text, p_item text default null, p_limit int default 40)`

```
{ allowed, store, name, from, to, deliveries, items,
  stores:  [{ code, name, from, to, deliveries }],            -- every store with invoices on file, for a picker
  item:    null | { item, name, category, deliveries, cases, spent, low, high, first_price, last_price, steps,
                    rows: [{ day, invoice, cases, price, ext, change }] },   -- change is null unless the price moved that day
  stepped: [{ item, name, category, deliveries, cases, first_day, first_price, last_day, last_price, low, high,
              change, change_pct, steps, step_days: [{ day, from, to }] }] } -- biggest change first; step_days holds the latest 12
```

`dunkin_dcp_spend(p_store text default null)` (null = every store)

```
{ allowed, store, baskets: { paper, other, food },            -- what each basket holds, in words
  months: [{ store, name, month, deliveries, food, paper, other, delivered, direct, credits, returns, charges, net }],
  categories: [{ month, category, basket, lines, cases, total }] }           -- only when p_store is given
```

`delivered = food + paper + other` (delivery invoices only). `direct` is billed through DCP but shipped by someone else. `credits`,
`returns` and `charges` are positive numbers; `net = delivered + direct + charges - credits - returns`.
Baskets: paper = cups and lids, boxes and trays, bags, paper and plastic, liners, register tape; other = janitorial, chemicals, signs,
uniforms, equipment, retail merchandise, office supplies, service fees; food = everything else.

## Proven

Inside a transaction that was rolled back, on the project: the refresh run twice gives the same rows; every invoice of the sample store
ties to its own line count and subtotal; the invoice with a repeated Commitments line comes out at the invoice's own count and subtotal;
corrected item history equals the delivery invoices for the months on file (apart from the returned case the site itself miscounts);
a member gets both answers; a member cannot read the table or run the refresh; a non-member gets `{"allowed": false}`; the public key
is refused.
