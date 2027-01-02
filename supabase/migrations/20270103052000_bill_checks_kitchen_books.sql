-- The donut kitchen's bills (Supplyit) and Crunchtime's own copy. Service role only.
--   bill_check_kitchen()          the donut kitchen's orders against what it billed, its fees, and days a store was shut
--   bill_check_books()            Crunchtime's copy of the bills against the vendors' own
create or replace function public.bill_check_kitchen() returns jsonb language plpgsql security definer set search_path to 'public' set jit to off as $$
#variable_conflict use_column
declare r jsonb := '{}'; j jsonb; n int;
begin
  -- 7. More billed than ordered. Usually whole trays across many kinds, so a store may well have phoned for more: worth asking, not an error. A bill with a charge for boxes on an add-on order explains itself.
  with u as (select location_code s, order_id o, day d, product, ordered, invoiced, unit_price p, (invoiced - ordered) * unit_price x from sup_order_lines where invoiced <> ordered),
  g as (select s, o, d, sum(x) x, jsonb_agg(jsonb_build_array(product, ordered, round(ordered * p, 2), invoiced, round(invoiced * p, 2)) order by x desc) j from u group by 1, 2, 3 having sum(x) >= 10),
  k as (select g.*, (select i.invoice_id from sup_invoice_items i where i.location_code = g.s and i.order_id = g.o limit 1) inv, (select max(order_total) from sup_order_lines l where l.location_code = g.s and l.order_id = g.o) t from g)
  select jsonb_agg(jsonb_build_object('id', s || '-' || o, 'grp', s, 'side', 'claim', 'code', s, 'vendor', 'SUP', 'bill', coalesce(inv, o), 'day', d, 'says', t, 'should', t - x, 'amount', x, 'sure', 0.25, 'facts', jsonb_build_object('order', o), 'rows', j)) into j
  from k where not exists (select 1 from sup_invoice_items i where i.location_code = k.s and i.item_type = 'Adjustment' and i.description ~* '^boxes for' and i.invoice_id = k.inv);
  select count(distinct (location_code, order_id)) into n from sup_order_lines; r := r || jsonb_build_object('more', bill_put('more', j) || jsonb_build_object('read', n));

  -- 8. Fees. The weekly ones are the same every week ($160 at 41 stores, $210 at five, $360 at one): one that goes up at a few stores only is flagged; when most stores move together it is a new price, and Donuts > Products and fees shows it.
  -- A fee for one job, billed again within three weeks in the same words, is flagged too. Catch-up weeks name their dates, and so do not match.
  with f as (select location_code s, invoice_id i, invoice_date d, regexp_replace(description, '\s*\(.*$', '') w, value v from sup_invoice_items where item_type = 'Adjustment' and value > 0),
  usual as (select w from f group by 1 having count(distinct d) >= 6),
  e as (select f.*, lag(v) over q was, lag(i) over q fi, lag(d) over q fd from f join usual using (w) window q as (partition by s, w order by d)),
  m as (select w, d, count(*) filter (where v > was) up, count(*) n from e group by 1, 2),
  x as (select e.s, e.i, e.d, e.w, e.v, e.was, e.fi, e.fd, 'up' why, e.v - e.was a from e join m using (w, d) where e.v > e.was and m.up < 0.3 * m.n
    union all select b.s, b.i, b.d, b.w, b.v, 0, a.i, a.d, 'twice', b.v from f b join f a on a.s = b.s and a.w = b.w and a.i < b.i and b.d - a.d between 1 and 21 where b.w not in (select w from usual) and b.w !~* 'set ?up|credit')
  select jsonb_agg(jsonb_build_object('id', s || '-' || i || '-' || md5(w), 'side', 'claim', 'code', s, 'vendor', 'SUP', 'bill', i, 'day', d, 'says', v, 'should', was, 'amount', a, 'sure', case why when 'up' then 0.6 else 0.4 end, 'facts', jsonb_build_object('fee', w, 'why', why, 'first', fi, 'first_day', fd))) into j from x;
  select count(*) into n from sup_invoice_items where item_type = 'Adjustment'; r := r || jsonb_build_object('fee', bill_put('fee', j) || jsonb_build_object('read', n));

  -- 9. Donuts billed for a day the store rang up nothing, in the middle of a stretch it was open. Stock bought before an opening is left out (no sales in the ten days before), and so are groceries: they keep. Where Supplyit is on file, its final amount is used.
  with b as (select o.location_code s, o.invoice_date d, o.total t, n.no from ct_orders o join bill_numbers n on n.order_id = o.id where o.vendor_code = 'SUP' and o.total > 0 and not exists (select 1 from ct_sales_day x where x.location_code = o.location_code and x.day = o.invoice_date and x.net > 0)),
  y as (select b.*, (select max(l.order_total) from sup_order_lines l where l.location_code = b.s and l.order_id = b.no) k, exists (select 1 from sup_order_lines l where l.location_code = b.s and l.day < b.d) us from b)
  select jsonb_agg(jsonb_build_object('id', s || '-' || no, 'grp', s, 'side', 'claim', 'code', s, 'vendor', 'SUP', 'bill', no, 'day', d, 'says', coalesce(k, t), 'should', 0, 'amount', coalesce(k, t), 'sure', 0.5, 'facts', jsonb_build_object('order', no))) into j
  from y where coalesce(k, t) >= 25 and not (us and k is null) and exists (select 1 from ct_sales_day x where x.location_code = y.s and x.net > 0 and x.day between y.d - 10 and y.d - 1) and exists (select 1 from ct_sales_day x where x.location_code = y.s and x.net > 0 and x.day between y.d + 1 and y.d + 10);
  select count(*) into n from ct_orders where vendor_code = 'SUP'; r := r || jsonb_build_object('closed', bill_put('closed', j) || jsonb_build_object('read', n));
  return r;
end $$;

-- Crunchtime's copy against the vendors' own. Nothing to claim here: these make food cost read wrong, and are put right in Crunchtime.
create or replace function public.bill_check_books() returns jsonb language plpgsql security definer set search_path to 'public' set jit to off as $$
#variable_conflict use_column
declare r jsonb := '{}'; j jsonb; n int; v_dcp date; v_sup date;
begin
  select (max(loaded_at) at time zone 'America/Chicago')::date into v_dcp from dcp_invoices; select max(invoice_date) into v_sup from sup_invoices;
  select count(*) into n from ct_orders;
  -- 10. One bill entered twice: the same store, vendor and bill number on two Crunchtime entries
  with b as (select n.location_code s, n.vendor_code v, n.no, n.day d, o.total t, o.id, row_number() over (partition by n.location_code, n.vendor_code, n.no order by o.id) k, first_value(o.total) over (partition by n.location_code, n.vendor_code, n.no order by o.id) t1, first_value(o.id) over (partition by n.location_code, n.vendor_code, n.no order by o.id) id1 from bill_numbers n join ct_orders o on o.id = n.order_id where n.no <> '' and o.total > 0)
  select jsonb_agg(jsonb_build_object('id', id, 'side', 'books', 'code', s, 'vendor', v, 'bill', no, 'day', d, 'says', t1 + t, 'should', t1, 'amount', t, 'sure', 0.95, 'facts', jsonb_build_object('entry', split_part(id, ':', 2), 'first', split_part(id1, ':', 2)))) into j from b where k > 1 and t = t1;
  r := r || jsonb_build_object('books2', bill_put('books2', j) || jsonb_build_object('read', n));
  -- 11. In Crunchtime and never billed by the vendor. June 13, 2026: no donuts came and the kitchen credited the delivery, yet Crunchtime carries that day's bills. DCP is given four days after its list was read.
  with b as (select n.location_code s, n.vendor_code v, n.no, n.day d, o.total t, o.id, count(*) over (partition by n.vendor_code, n.day) g from bill_numbers n join ct_orders o on o.id = n.order_id where o.total >= 5 and (
      n.vendor_code = 'SUP' and n.day < v_sup and exists (select 1 from sup_order_lines l where l.location_code = n.location_code and l.day between n.day - 7 and n.day - 1) and not exists (select 1 from sup_order_lines l where l.location_code = n.location_code and l.order_id = n.no)
      or n.vendor_code = 'NDCP' and n.day <= v_dcp - 4 and exists (select 1 from dcp_invoices i where i.location_code = n.location_code) and not exists (select 1 from dcp_invoices i where i.location_code = n.location_code and i.order_no = n.no)))
  select jsonb_agg(jsonb_build_object('id', id, 'grp', case when g >= 5 then v || ':' || d else id end, 'side', 'books', 'code', s, 'vendor', v, 'bill', no, 'day', d, 'says', t, 'should', 0, 'amount', t, 'sure', case when v = 'SUP' then 0.9 else 0.5 end, 'facts', jsonb_build_object('entry', split_part(id, ':', 2)))) into j from b;
  r := r || jsonb_build_object('nobill', bill_put('nobill', j) || jsonb_build_object('read', n));
  -- 12. Crunchtime carries $20 or more above what the vendor billed in the end: shorts taken off later never reach it. Two DCP bills with one order number are left out: the two systems pair them differently.
  with k as (select n.location_code s, 'SUP' v, n.no, n.day d, o.total t, (select max(l.order_total) from sup_order_lines l where l.location_code = n.location_code and l.order_id = n.no) b, o.id from bill_numbers n join ct_orders o on o.id = n.order_id where n.vendor_code = 'SUP'
    union all select n.location_code, 'NDCP', n.no, n.day, o.total, i.a, o.id from bill_numbers n join ct_orders o on o.id = n.order_id join lateral (select max(amount) a, count(*) c from dcp_invoices i where i.location_code = n.location_code and i.order_no = n.no) i on i.c = 1 where n.vendor_code = 'NDCP')
  select jsonb_agg(jsonb_build_object('id', id, 'grp', to_char(d, 'YYYY-MM'), 'side', 'books', 'code', s, 'vendor', v, 'bill', no, 'day', d, 'says', t, 'should', b, 'amount', t - b, 'sure', 0.9, 'facts', jsonb_build_object('entry', split_part(id, ':', 2)))) into j from k where t - b >= 20;
  r := r || jsonb_build_object('high', bill_put('high', j) || jsonb_build_object('read', n));
  -- 13. Bills Crunchtime never got. Measured where Supplyit shows the order; where the kitchen isn't on that sign-in, a day is only counted when 20 stores or more miss it while they sold and had donuts a week before and after, and the dollars are an estimate.
  with q as (select location_code s, date_trunc('month', day)::date m, order_id, max(day) d, max(order_total) t from sup_order_lines where day >= (select min(invoice_date) from ct_orders where vendor_code = 'SUP') and day < v_sup and location_code in (select code from ct_locations) group by 1, 2, 3),
  miss as (select q.* from q where q.t > 0 and not exists (select 1 from bill_numbers n where n.location_code = q.s and n.vendor_code = 'SUP' and n.no = q.order_id)),
  a as (select s, m, sum(t) t, count(*) c, max(d) d from miss group by 1, 2),
  w as (select o.location_code s, o.invoice_date d, sum(o.total) t from ct_orders o where o.vendor_code = 'SUP' and o.total > 0 group by 1, 2),
  e as (select w.s, w.d + 7 d, (w.t + x.t) / 2 t from w join w x on x.s = w.s and x.d = w.d + 14 where not exists (select 1 from w y where y.s = w.s and y.d = w.d + 7) and exists (select 1 from ct_sales_day z where z.location_code = w.s and z.day = w.d + 7 and z.net > 0) and not exists (select 1 from sup_order_lines l where l.location_code = w.s and l.day = w.d + 7)),
  g as (select e.*, count(*) over (partition by d) c from e)
  select jsonb_agg(x) into j from (
    select jsonb_build_object('id', s || '-' || m, 'grp', s, 'side', 'books', 'code', s, 'vendor', 'SUP', 'bill', null, 'day', d, 'says', 0, 'should', t, 'amount', t, 'sure', 0.9, 'facts', jsonb_build_object('bills', c, 'month', m)) x from a where t >= 20
    union all select jsonb_build_object('id', s || '-' || d, 'grp', 'days', 'side', 'books', 'code', s, 'vendor', 'SUP', 'bill', null, 'day', d, 'says', 0, 'should', t, 'amount', t, 'sure', 0.6, 'facts', jsonb_build_object('estimate', true, 'stores', c)) from g where c >= 20 and d not in (select make_date(y, 12, 25) from generate_series(2024, 2040) y)) z;
  r := r || jsonb_build_object('missing', bill_put('missing', j) || jsonb_build_object('read', n));
  return r;
end $$;
revoke all on function public.bill_check_kitchen(), public.bill_check_books() from public, anon, authenticated;
