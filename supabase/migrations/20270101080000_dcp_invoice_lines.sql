-- Adds only; deletes nothing of yours. Run after 20261231181500_orc_rows_and_dcp_items.sql.
-- National DCP invoices made tidy: one row for each line of each kept invoice page, what the app reads from them
-- (price per case on every delivery, and spend by store and month), and a fix to the item history tidy step.
--
-- Where the rows come from: raw_pulls, site 'ndcp', kept as dcp_inv_<store>_<YYYYMMDD>. Two shapes:
--   body.tables            one invoice (the page's small tables and its line table)
--   body.sets[]            several invoices, one per set; set.option is the invoice number clicked, set.tables as above
-- The line table is the one marked "whole": true. Its item lines have nine cells (ordered, shipped, item number, description,
-- schedule B, division, taxed, price, extended); a row ["#", name] is a category heading for the lines under it.
-- The date in the kept name is the newest invoice of that request, so dates are taken from each invoice's own DATES table.
-- Credits and returns list positive amounts on the page: sign says which way the money goes.
-- A page can list a line twice: under its own category and again under "Commitments". The invoice's own line count and subtotal
-- count it once, so the Commitments copy is left out when those two figures confirm it, and the line that stays is marked.

create table if not exists public.dcp_invoice_lines (
  location_code text not null, invoice text not null, line_no int not null,
  order_type text, kind text not null, sign int not null,
  invoice_date date, ship_date date,
  item text not null, description text, category text, commitment boolean not null default false,
  qty_ordered numeric, qty_shipped numeric, price numeric, ext numeric,
  loaded_at timestamptz not null default now(),
  primary key (invoice, line_no));
create index if not exists dcp_invoice_lines_store_item on public.dcp_invoice_lines (location_code, item, invoice_date);
create index if not exists dcp_invoice_lines_store_day on public.dcp_invoice_lines (location_code, invoice_date);
alter table public.dcp_invoice_lines enable row level security;
revoke all on table public.dcp_invoice_lines from public, anon, authenticated;
comment on table public.dcp_invoice_lines is 'National DCP invoice lines, one row per line of each invoice, credit or memo of a store. kind: delivery (weekly and special deliveries), direct (billed through DCP, shipped by someone else), credit, return, charge (debit memos). sign is -1 for credits and returns, whose amounts are listed positive. price is per case; ext = price x cases shipped. commitment: the line was on a commitment (listed under the page''s Commitments heading).';

-- what kind of document an order type is
create or replace function public.dcp_kind(t text) returns text language sql immutable as $$
  select case when t in ('Std Order Shipment', 'Special Delivery', 'Redelivery Order') then 'delivery'
              when t in ('Bill-to/Ship-to', 'Drop Ship') then 'direct'
              when t = 'Return Order' then 'return'
              when t ~* 'credit|quality control' then 'credit'
              when t ~* 'debit' then 'charge'
              else 'other' end $$;

-- which of three baskets an invoice category falls in: PAPER, OTHER, and FOOD for everything else
create or replace function public.dcp_group(category text) returns text language sql immutable as $$
  select case when category in ('Hot Cups & Lids', 'Cold Cups & Lids', 'Boxes & Trays', 'Bags', 'Paper & Plastic Items', 'Newsprint & Liners',
                                'Register Tapes & Ribbons', 'Paper Cup Substitutes', 'Baskin Bags', 'Baskin Cake Boxes', 'Baskin Cold Cups & Lids',
                                'Baskin Ice Cream Cups & Containers', 'Baskin Paper & Plastic') then 'paper'
              when category in ('Janitorial & Maintenance', 'Chemicals', 'Decals & Signs & Labels', 'Uniforms', 'Equipment', 'Retail Merchandise',
                                'Office/Shop Supplies', 'Storage Containers', 'Water Filters & Cartridges', 'Service Fees', 'Subscription',
                                'Coffee Services', 'Baskin Equipment', 'Baskin Retail') then 'other'
              else 'food' end $$;

create or replace function public.dcp_invoices_refresh() returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  with docs as (
    select p.id::text || ':' dkey, p.id, substring(p.what from '^dcp_inv_(\d+)_\d{8}$') pc, p.pulled_at, null::text opt, p.body->'tables' tabs
    from raw_pulls p
    where p.site = 'ndcp' and p.what ~ '^dcp_inv_\d+_\d{8}$' and jsonb_typeof(p.body->'tables') = 'array'
    union all
    select p.id::text || ':' || coalesce(s->>'option', ''), p.id, substring(p.what from '^dcp_inv_(\d+)_\d{8}$'), p.pulled_at, s->>'option', s->'tables'
    from raw_pulls p
         cross join lateral jsonb_array_elements(case when jsonb_typeof(p.body->'sets') = 'array' then p.body->'sets' else '[]'::jsonb end) s
    where p.site = 'ndcp' and p.what ~ '^dcp_inv_\d+_\d{8}$' and jsonb_typeof(s->'tables') = 'array'),
  tt as (
    select d.dkey, x.t, x.tn
    from docs d
         cross join lateral (select t, row_number() over () tn
                             from jsonb_array_elements(d.tabs) g
                                  cross join lateral jsonb_array_elements(case when jsonb_typeof(g->'tables') = 'array' then g->'tables' else '[]'::jsonb end) t) x
    where jsonb_typeof(x.t->'rows') = 'array'),
  head as (
    select tt.dkey, jsonb_object_agg(r->>0, r->>1) kv
    from tt cross join lateral jsonb_array_elements(tt.t->'rows') r
    where tt.t->'head'->>0 in ('SHIPPING INFO', 'ORDER SUMMARY', 'DATES', 'MISC INFORMATION') and jsonb_typeof(r) = 'array' and jsonb_array_length(r) >= 2 and coalesce(r->>0, '') <> ''
    group by tt.dkey),
  -- one reading per invoice: the newest. A set whose page is not the invoice that was clicked is left out.
  doc as (
    select distinct on (h.kv->>'Invoice #:') d.dkey, d.pc, d.pulled_at, h.kv->>'Invoice #:' inv, h.kv->>'Order Type:' otype,
           case when h.kv->>'Invoiced:' ~ '^\d{2}/\d{2}/\d{4}$' then to_date(h.kv->>'Invoiced:', 'MM/DD/YYYY') end inv_d,
           case when h.kv->>'Shipped:' ~ '^\d{2}/\d{2}/\d{4}$' then to_date(h.kv->>'Shipped:', 'MM/DD/YYYY') end ship_d
    from docs d join head h on h.dkey = d.dkey
    where h.kv->>'Invoice #:' ~ '^\d+$' and (d.opt is null or d.opt = h.kv->>'Invoice #:')
      and exists (select 1 from ct_locations l where l.code = d.pc)
    order by h.kv->>'Invoice #:', d.id desc),
  rw as (
    select tt.dkey, tt.tn, a.ord, a.r,
           count(*) filter (where a.r->>0 = '#') over (partition by tt.dkey, tt.tn order by a.ord) grp
    from tt cross join lateral jsonb_array_elements(tt.t->'rows') with ordinality a(r, ord)
    where tt.t->>'whole' = 'true' and jsonb_typeof(a.r) = 'array'),
  rc as (
    select rw.*, max(case when r->>0 = '#' then r->>1 end) over (partition by dkey, tn, grp) cat from rw),
  l0 as (
    select dkey, tn, ord, r, nullif(cat, '') cat from rc where jsonb_array_length(r) = 9 and r->>2 ~ '^\d+$'),
  -- a Commitments line that repeats a line of another category on the same invoice
  tw as (
    select c.dkey, c.tn, c.ord, c.r->>2 item, us_num(c.r->>8) ext
    from l0 c
    where c.cat = 'Commitments'
      and exists (select 1 from l0 o where o.dkey = c.dkey and o.cat is distinct from 'Commitments' and o.r->>2 = c.r->>2
                    and o.r->>0 = c.r->>0 and o.r->>1 = c.r->>1 and o.r->>7 = c.r->>7 and o.r->>8 = c.r->>8)),
  -- the repeats are left out only where the invoice's own line count and subtotal say they were counted once
  rep as (
    select a.dkey
    from (select dkey, count(*) n, coalesce(sum(us_num(r->>8)), 0) e from l0 group by dkey) a
         join (select dkey, count(*) n, coalesce(sum(ext), 0) e from tw group by dkey) b on b.dkey = a.dkey
         join head h on h.dkey = a.dkey
    where a.n - b.n = us_num(h.kv->>'Total Detail Lines:') and abs(a.e - b.e - us_num(h.kv->>'Item Subtotal:')) <= 0.01),
  ln as (
    select l.dkey, (row_number() over (partition by l.dkey order by l.tn, l.ord))::int line_no, l.r, l.cat,
           (l.cat is not distinct from 'Commitments' or exists (select 1 from tw t where t.dkey = l.dkey and t.item = l.r->>2)) commitment
    from l0 l
    where not exists (select 1 from tw t join rep on rep.dkey = t.dkey where t.dkey = l.dkey and t.tn = l.tn and t.ord = l.ord))
  insert into dcp_invoice_lines (location_code, invoice, line_no, order_type, kind, sign, invoice_date, ship_date, item, description, category, commitment,
                                 qty_ordered, qty_shipped, price, ext, loaded_at)
  select doc.pc, doc.inv, ln.line_no, doc.otype, dcp_kind(doc.otype), case when dcp_kind(doc.otype) in ('credit', 'return') then -1 else 1 end,
         doc.inv_d, doc.ship_d, ln.r->>2, ln.r->>3, ln.cat, ln.commitment, us_num(ln.r->>0), us_num(ln.r->>1), us_num(ln.r->>7), us_num(ln.r->>8), doc.pulled_at
  from doc join ln on ln.dkey = doc.dkey
  on conflict (invoice, line_no) do update set location_code = excluded.location_code, order_type = excluded.order_type, kind = excluded.kind,
    sign = excluded.sign, invoice_date = excluded.invoice_date, ship_date = excluded.ship_date, item = excluded.item, description = excluded.description,
    category = excluded.category, commitment = excluded.commitment, qty_ordered = excluded.qty_ordered, qty_shipped = excluded.qty_shipped, price = excluded.price, ext = excluded.ext,
    loaded_at = excluded.loaded_at;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.dcp_invoices_refresh() from public, anon, authenticated;

-- Item history, corrected: the page can list one item under two categories, and those are separate cases, so they are added
-- (before, one of the two rows was kept). The newest reading of each category of a store and period is the one that counts.
-- Still true of the site itself: its item history counts a returned case as one more case shipped; the invoices have it right.
create or replace function public.dcp_items_refresh() returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  insert into dcp_item_history (location_code, item, description, category, qty, total, from_day, to_day, loaded_at)
  select pc, item, max(descr), (array_agg(cat order by coalesce(us_num(tot), 0) desc, cat))[1], sum(us_num(qty)), sum(us_num(tot)), f, t, max(at)
  from (select r->>1 pc, r->>2 item, r->>3 descr, q.cat, r->>4 qty, r->>5 tot, q.at, q.f, q.t
        from (select distinct on (st, cat, f, t) st, cat, f, t, at, s
              from (select coalesce(substring(p.what from '^dcp_items_(\d+)'), '') st, s->>'option' cat, p.pulled_at at, p.id, s,
                           -- a pull kept as dcp_items_<store>_<YYYYMM> is that calendar month; without the month it is the 30 days before the pull
                           case when p.what ~ '^dcp_items_\d+_\d{6}$' then to_date(right(p.what, 6), 'YYYYMM') else (p.pulled_at at time zone 'America/Chicago')::date - 30 end f,
                           case when p.what ~ '^dcp_items_\d+_\d{6}$' then (to_date(right(p.what, 6), 'YYYYMM') + interval '1 month' - interval '1 day')::date else (p.pulled_at at time zone 'America/Chicago')::date end t
                    from raw_pulls p, jsonb_array_elements(p.body->'sets') s
                    where p.site = 'ndcp' and p.what like 'dcp\_items\_%') z
              order by st, cat, f, t, id desc) q,
             jsonb_array_elements(q.s->'tables') tb, jsonb_array_elements(tb->'tables') x, jsonb_array_elements(x->'rows') r
        where jsonb_array_length(r) >= 6) w
  where pc ~ '^\d{5,7}$' and item ~ '^\d+$' and exists (select 1 from ct_locations l where l.code = w.pc)
  group by pc, item, f, t
  on conflict (location_code, item, from_day, to_day) do update set description = excluded.description, category = excluded.category, qty = excluded.qty, total = excluded.total, loaded_at = excluded.loaded_at;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.dcp_items_refresh() from public, anon, authenticated;

-- What the app reads (signed-in members only).
-- Price per case on each delivery. With p_item: every delivery of that item at the store. Always: the items whose price
-- stepped from one delivery to the next, biggest change first, with the day of each step.
create or replace function public.dunkin_dcp_prices(p_store text, p_item text default null, p_limit int default 40) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare res jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  with d as (   -- one row per item and delivery
    select item, coalesce(ship_date, invoice_date) as day, invoice, max(description) name, max(category) category,
           sum(qty_shipped) qty, max(price) price, sum(ext) ext
    from dcp_invoice_lines
    where location_code = p_store and kind = 'delivery' and coalesce(qty_shipped, 0) > 0 and price is not null
    group by item, coalesce(ship_date, invoice_date), invoice),
  s as (select d.*, lag(price) over (partition by item order by day, invoice) prev,
               row_number() over (partition by item order by day, invoice) n_up,
               row_number() over (partition by item order by day desc, invoice desc) n_down
        from d),
  i as (select item, max(name) name, max(category) category, count(*) deliveries, sum(qty) cases, round(sum(ext), 2) spent,
               min(price) low, max(price) high, min(day) first_day, max(day) last_day,
               max(price) filter (where n_up = 1) first_price, max(price) filter (where n_down = 1) last_price,
               count(*) filter (where prev is not null and price <> prev) steps
        from s group by item)
  select jsonb_build_object('allowed', true, 'store', p_store,
    'name', (select l.name from ct_locations l where l.code = p_store),
    'from', (select min(day) from d), 'to', (select max(day) from d),
    'deliveries', (select count(distinct invoice) from d), 'items', (select count(*) from i),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', x.location_code, 'name', l.name, 'from', x.f, 'to', x.t, 'deliveries', x.n) order by x.location_code), '[]')
               from (select location_code, min(coalesce(ship_date, invoice_date)) f, max(coalesce(ship_date, invoice_date)) t, count(distinct invoice) n
                     from dcp_invoice_lines where kind = 'delivery' group by location_code) x left join ct_locations l on l.code = x.location_code),
    'item', case when p_item is null then null else (select jsonb_build_object('item', i.item, 'name', i.name, 'category', i.category, 'deliveries', i.deliveries,
                   'cases', i.cases, 'spent', i.spent, 'low', i.low, 'high', i.high, 'first_price', i.first_price, 'last_price', i.last_price, 'steps', i.steps,
                   'rows', (select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'invoice', s.invoice, 'cases', s.qty, 'price', s.price, 'ext', round(s.ext, 2),
                                                                         'change', case when s.prev is not null and s.price <> s.prev then round(s.price - s.prev, 2) end) order by s.day, s.invoice), '[]')
                            from s where s.item = i.item)) from i where i.item = p_item) end,
    'stepped', (select coalesce(jsonb_agg(z.o order by z.k desc, z.item), '[]') from (
                  select i.item, abs(i.last_price - i.first_price) / nullif(i.first_price, 0) k,
                         jsonb_build_object('item', i.item, 'name', i.name, 'category', i.category, 'deliveries', i.deliveries, 'cases', i.cases,
                           'first_day', i.first_day, 'first_price', i.first_price, 'last_day', i.last_day, 'last_price', i.last_price, 'low', i.low, 'high', i.high,
                           'change', round(i.last_price - i.first_price, 2),
                           'change_pct', round(100 * (i.last_price - i.first_price) / nullif(i.first_price, 0), 1), 'steps', i.steps,
                           'step_days', (select coalesce(jsonb_agg(jsonb_build_object('day', q.day, 'from', q.prev, 'to', q.price) order by q.day), '[]')
                                         from (select s.day, s.prev, s.price from s where s.item = i.item and s.prev is not null and s.price <> s.prev
                                               order by s.day desc limit 12) q)) o
                  from i where i.steps > 0
                  order by 2 desc nulls last, i.item limit greatest(1, least(coalesce(p_limit, 40), 500))) z))
  into res;
  return res;
end $$;
revoke all on function public.dunkin_dcp_prices(text, text, int) from public, anon;
grant execute on function public.dunkin_dcp_prices(text, text, int) to authenticated;

-- Spend by store and month (the month of the ship date; the invoice date where a document has none). Delivered dollars are split
-- into food, paper and other by the invoice's own category; direct shipments, credits, returns and charges are kept apart.
-- p_store null = every store on file.
create or replace function public.dunkin_dcp_spend(p_store text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true, 'store', p_store,
    'baskets', jsonb_build_object(
      'paper', 'cups and lids, boxes and trays, bags, paper and plastic, liners, register tape',
      'other', 'janitorial, chemicals, signs, uniforms, equipment, retail merchandise, office supplies, service fees',
      'food', 'everything else'),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('store', m.location_code, 'name', l.name, 'month', m.mon,
                   'deliveries', m.deliveries, 'food', m.food, 'paper', m.paper, 'other', m.other, 'delivered', m.food + m.paper + m.other,
                   'direct', m.direct, 'credits', m.credits, 'returns', m.returns, 'charges', m.charges,
                   'net', m.food + m.paper + m.other + m.direct + m.charges - m.credits - m.returns) order by m.location_code, m.mon), '[]')
               from (select location_code, to_char(coalesce(ship_date, invoice_date), 'YYYY-MM') mon,
                            count(distinct invoice) filter (where kind = 'delivery') deliveries,
                            round(coalesce(sum(ext) filter (where kind = 'delivery' and dcp_group(category) = 'food'), 0), 2) food,
                            round(coalesce(sum(ext) filter (where kind = 'delivery' and dcp_group(category) = 'paper'), 0), 2) paper,
                            round(coalesce(sum(ext) filter (where kind = 'delivery' and dcp_group(category) = 'other'), 0), 2) other,
                            round(coalesce(sum(ext) filter (where kind = 'direct'), 0), 2) direct,
                            round(coalesce(sum(ext) filter (where kind = 'credit'), 0), 2) credits,
                            round(coalesce(sum(ext) filter (where kind = 'return'), 0), 2) as returns,
                            round(coalesce(sum(ext) filter (where kind in ('charge', 'other')), 0), 2) charges
                     from dcp_invoice_lines
                     where (p_store is null or location_code = p_store) and coalesce(ship_date, invoice_date) is not null
                     group by 1, 2) m left join ct_locations l on l.code = m.location_code),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('month', c.mon, 'category', c.category, 'basket', c.basket, 'lines', c.n, 'cases', c.cases, 'total', c.total)
                                             order by c.mon, c.total desc), '[]')
                   from (select to_char(coalesce(ship_date, invoice_date), 'YYYY-MM') mon, coalesce(category, '(none)') category, dcp_group(category) basket,
                                count(*) n, sum(qty_shipped) cases, round(sum(ext), 2) total
                         from dcp_invoice_lines
                         where p_store is not null and location_code = p_store and kind = 'delivery' and coalesce(ship_date, invoice_date) is not null
                         group by 1, 2, 3) c));
end $$;
revoke all on function public.dunkin_dcp_spend(text) from public, anon;
grant execute on function public.dunkin_dcp_spend(text) to authenticated;

select public.dcp_invoices_refresh() as invoice_lines, public.dcp_items_refresh() as item_history;
