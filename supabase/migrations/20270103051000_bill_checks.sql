-- The checks themselves. Each was read by hand on the real bills first (Jan 2, 2027); what that taught is in the comments, so nobody loosens a rule by accident. Service role only.
--   bill_numbers_fill(n)          takes the vendor's number for Crunchtime bills that have none kept yet
--   bill_put(kind, rows)          files what a check found; a finding that is no longer true gets a gone_on day instead of being removed
--   bill_check_dcp()              National DCP's own list of bills and credits
create or replace function public.bill_numbers_fill(p_n int default 5000) returns int language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare n int;
begin
  insert into bill_numbers (order_id, location_code, vendor_code, day, no)
  select o.id, o.location_code, o.vendor_code, o.invoice_date, case when o.vendor_code = 'SUP' then split_part(x.invoice_number, '-', 3) when o.vendor_code = 'NDCP' then split_part(x.invoice_number, '-', 1) else x.invoice_number end
  from (select o.* from ct_orders o where o.invoice_date is not null and not exists (select 1 from bill_numbers b where b.order_id = o.id) limit p_n) o
  join lateral (select l.invoice_number from ct_order_lines l where l.order_id = o.id order by l.line limit 1) x on true
  on conflict do nothing;
  get diagnostics n = row_count; return n;
end $$;

-- p: [{id, grp, side, code, vendor, bill, day, says, should, amount, sure, facts, rows}]. p_from: only findings on bills from this day on are allowed to go away in this run.
create or replace function public.bill_put(p_kind text, p jsonb, p_from date default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare n_new int; n int; v_today date := (now() at time zone 'America/Chicago')::date;
begin
  select count(*) filter (where not exists (select 1 from bill_flags f where f.id = p_kind || ':' || (x->>'id'))), count(*) into n_new, n from jsonb_array_elements(coalesce(p, '[]')) x;
  insert into bill_flags as f (id, kind, side, grp, code, vendor, bill, bill_day, says, should, amount, sure, facts, rows)
  select p_kind || ':' || x.id, p_kind, x.side, p_kind || ':' || coalesce(x.grp, x.id), x.code, x.vendor, x.bill, x.day, round(x.says, 2), round(x.should, 2), round(x.amount, 2), x.sure, coalesce(jsonb_strip_nulls(x.facts), '{}'), x.rows
  from jsonb_to_recordset(coalesce(p, '[]')) x (id text, grp text, side text, code text, vendor text, bill text, day date, says numeric, should numeric, amount numeric, sure numeric, facts jsonb, rows jsonb)
  on conflict (id) do update set grp = excluded.grp, side = excluded.side, says = excluded.says, should = excluded.should, amount = excluded.amount, sure = excluded.sure, facts = excluded.facts, rows = coalesce(excluded.rows, f.rows), last_seen = now(), gone_on = null;
  update bill_flags f set gone_on = v_today where f.kind = p_kind and f.gone_on is null and (p_from is null or f.bill_day >= p_from) and not exists (select 1 from jsonb_array_elements(coalesce(p, '[]')) x where p_kind || ':' || (x->>'id') = f.id);
  update bill_flags f set quiet_by = (select min(r.id) from bill_rules r where r.kind = f.kind and (r.code is null or r.code = f.code) and r.undone_at is null) where f.kind = p_kind;
  return jsonb_build_object('found', n, 'new', n_new);
end $$;

-- National DCP. Healthcare orders are never read. ref is the order or memo number written in a bill's reference, so a credit can be tied to what it pays back.
create or replace function public.bill_check_dcp() returns jsonb language plpgsql security definer set search_path to 'public' set jit to off as $$
#variable_conflict use_column
declare v_read date; r jsonb := '{}'; j jsonb; n int;
begin
  select (max(loaded_at) at time zone 'America/Chicago')::date into v_read from dcp_invoices;
  create temp table bd on commit drop as select location_code s, invoice i, order_no o, order_type t, kind k, invoice_date d, amount a, due, paid, ltrim(substring(po from '[0-9]{7,}'), '0') ref, po ~* 'return ?fee' retfee from dcp_invoices where order_type <> 'Healthcare Order';
  create index on bd (s, ref); create index on bd (s, o); analyze bd;

  -- 1. An item billed on the first bill, billed again when it was sent again, and never credited. At 243 of 268 the first one was credited, nearly always within a week: two weeks are allowed.
  -- With the lines on file the item has to be on both bills; when it was never on the first one (it was out of stock), the second bill is right. Credits for that order, or for the same dollars near that day, settle it.
  with a as (select b.*, f.i fi, f.d fd, f.a fa, f.o fo from bd b join bd f on f.s = b.s and f.o = b.ref and f.k = 'Invoice' where b.t = 'Redelivery Order' and b.a > 0 and b.d <= v_read - 14),
  n2 as (select a.*, (select order_id from bill_numbers q where q.location_code = a.s and q.vendor_code = 'NDCP' and q.no = a.o limit 1) id2, (select order_id from bill_numbers q where q.location_code = a.s and q.vendor_code = 'NDCP' and q.no = a.fo limit 1) id1 from a),
  c as (select n2.*, coalesce((select sum(x.a) from bd x where x.s = n2.s and x.k = 'Credit Memo' and x.ref in (n2.fo, n2.o)), 0) cr, exists (select 1 from bd x where x.s = n2.s and x.k = 'Credit Memo' and x.a = n2.a and x.d between n2.d - 45 and n2.d + 60) same from n2),
  l as (select c.*, w.v both_a, w.j from c left join lateral (select sum(y.amount) v, jsonb_agg(jsonb_build_array(coalesce((select min(k.description) from dcp_catalog k where k.item = y.vendor_item), 'Item ' || y.vendor_item), z.q, round(z.q * y.price_billed, 2), y.qty_billed, y.amount) order by y.amount desc) j
      from ct_order_lines y join lateral (select sum(qty_billed) q from ct_order_lines z where z.order_id = c.id1 and z.vendor_item = y.vendor_item having sum(qty_billed) > 0) z on true where y.order_id = c.id2) w on true)
  select jsonb_agg(jsonb_build_object('id', i, 'side', 'claim', 'code', s, 'vendor', 'NDCP', 'bill', i, 'day', d, 'says', a, 'should', round(a - q.x, 2), 'amount', q.x, 'sure', case when j is null then 0.45 else 0.8 end, 'facts', jsonb_build_object('first', fi, 'first_day', fd, 'credited', nullif(cr, 0), 'lines', j is not null), 'rows', j)) into j
  from l cross join lateral (select round(coalesce(both_a, case when id1 is null or id2 is null then a end) - cr, 2) x) q where not same and q.x >= 5 and (j is not null or cr = 0);
  select count(*) into n from bd where t = 'Redelivery Order'; r := r || jsonb_build_object('again', bill_put('again', j) || jsonb_build_object('read', n));

  -- 2. Two bills alike. The same dollars is not enough: at one store two $2,811.48 bills eleven days apart shared 22 of 58 items by chance. So: within four days, the same items and cases where the lines are on file, and no credit for those dollars.
  with p as (select x.*, y.i fi, y.d fd, y.o fo from bd x join bd y on y.s = x.s and y.a = x.a and y.i < x.i and x.d - y.d between 0 and 4 and y.k = 'Invoice' where x.k = 'Invoice' and x.a >= 20 and x.d <= v_read - 7
      and not exists (select 1 from bd c where c.s = x.s and c.k = 'Credit Memo' and (c.a = x.a and c.d between x.d - 10 and x.d + 60 or c.ref in (x.o, y.o)))),
  q as (select p.*, w1.j j1, w2.j j2 from p
    left join lateral (select jsonb_object_agg(vendor_item, qty_billed) j from ct_order_lines l where l.order_id = (select order_id from bill_numbers b where b.location_code = p.s and b.vendor_code = 'NDCP' and b.no = p.fo limit 1)) w1 on true
    left join lateral (select jsonb_object_agg(vendor_item, qty_billed) j from ct_order_lines l where l.order_id = (select order_id from bill_numbers b where b.location_code = p.s and b.vendor_code = 'NDCP' and b.no = p.o limit 1)) w2 on true)
  select jsonb_agg(jsonb_build_object('id', i, 'side', 'claim', 'code', s, 'vendor', 'NDCP', 'bill', i, 'day', d, 'says', a, 'should', 0, 'amount', a, 'sure', case when j1 is null then 0.4 when d = fd then 0.75 else 0.6 end, 'facts', jsonb_build_object('first', fi, 'first_day', fd, 'lines', j1 is not null),
    'rows', (select jsonb_agg(jsonb_build_array(coalesce((select min(k.description) from dcp_catalog k where k.item = e.key), 'Item ' || e.key), e.value, null, j2->e.key, null)) from jsonb_each(j1) e))) into j
  from (select distinct on (i) * from q where j1 is not distinct from j2 order by i, fd desc) q where not exists (select 1 from bill_flags f where f.id = 'again:' || q.i and f.gone_on is null);
  select count(*) into n from bd where k = 'Invoice'; r := r || jsonb_build_object('twice', bill_put('twice', j) || jsonb_build_object('read', n));

  -- 3. "Second delivery" fees that came on a bill of their own, always dated the Sunday after the week. DCP took back 31 of 79, every one in a week with two deliveries; in a week with one delivery it took back none of 42,
  -- so those are only worth asking about. Two bills on one day are one delivery.
  with f as (select b.*, b.d - 7 a0, b.d - 1 z0 from bd b where b.t = 'Debit Memo Request' and b.a between 99.5 and 112 and b.ref is null and not b.retfee and extract(dow from b.d) = 0 and not exists (select 1 from bd c where c.s = b.s and c.k = 'Credit Memo' and c.ref = b.o)),
  w as (select f.*, (select count(distinct x.d) from bd x where x.s = f.s and x.t in ('Std Order Shipment', 'Special Delivery') and x.a > 300 and x.d between f.a0 and f.z0) n, (select jsonb_agg(jsonb_build_array(x.d, x.i, x.a) order by x.d) from bd x where x.s = f.s and x.t in ('Std Order Shipment', 'Special Delivery') and x.a > 300 and x.d between f.a0 and f.z0) j from f)
  select jsonb_agg(jsonb_build_object('id', i, 'grp', s || case when n = 1 then ':1' else ':2' end, 'side', 'claim', 'code', s, 'vendor', 'NDCP', 'bill', i, 'day', d, 'says', a, 'should', 0, 'amount', a, 'sure', case when n = 1 then 0.25 else 0.65 end, 'facts', jsonb_build_object('deliveries', n, 'from', a0, 'to', z0, 'bills', j))) into j from w where d >= (select min(d) + 14 from bd);
  select count(*) into n from bd where t = 'Debit Memo Request' and a between 99.5 and 112; r := r || jsonb_build_object('fee2', bill_put('fee2', j) || jsonb_build_object('read', n));

  -- 4. Credits DCP wrote that were never used against a bill. They are used within days (half of them before they are due), so two weeks past due is long. One with an open charge for the same dollars cancels out.
  with c as (select b.*, count(*) over (partition by b.d) n from bd b where b.k = 'Credit Memo' and not b.paid and b.a >= 1 and b.due < v_read - 14 and not exists (select 1 from bd x where x.s = b.s and x.k <> 'Credit Memo' and not x.paid and x.a = b.a))
  select jsonb_agg(jsonb_build_object('id', i, 'grp', case when n >= 5 then d::text else s end, 'side', 'claim', 'code', s, 'vendor', 'NDCP', 'bill', i, 'day', d, 'says', 0, 'should', -a, 'amount', a, 'sure', case when n >= 5 then 0.7 else 0.8 end, 'facts', jsonb_build_object('ref', ref, 'same_day', n, 'due', due))) into j from c;
  select count(*) into n from bd where k = 'Credit Memo'; r := r || jsonb_build_object('unused', bill_put('unused', j) || jsonb_build_object('read', n));

  -- 5. Two charges for one return: the same return number on two fee memos.
  select jsonb_agg(jsonb_build_object('id', b.i, 'side', 'claim', 'code', b.s, 'vendor', 'NDCP', 'bill', b.i, 'day', b.d, 'says', b.a + f.a, 'should', greatest(b.a, f.a), 'amount', least(b.a, f.a), 'sure', 0.5, 'facts', jsonb_build_object('first', f.i, 'first_day', f.d, 'first_amount', f.a, 'this_amount', b.a, 'ref', b.ref))) into j
  from bd b join bd f on f.s = b.s and f.ref = b.ref and f.i < b.i and f.t = b.t and b.d - f.d <= 45 where b.t = 'Debit Memo Request' and b.ref is not null and not exists (select 1 from bd c where c.s = b.s and c.k = 'Credit Memo' and c.ref in (b.o, f.o));
  select count(*) into n from bd where t = 'Debit Memo Request'; r := r || jsonb_build_object('ref2', bill_put('ref2', j) || jsonb_build_object('read', n));

  -- 6. The other way round: bills DCP still shows as unpaid a week past due. DCP draws the money on the due date, so an old one is either void or still owed.
  select jsonb_agg(jsonb_build_object('id', i, 'grp', d, 'side', 'owe', 'code', s, 'vendor', 'NDCP', 'bill', i, 'day', d, 'says', a, 'should', a, 'amount', a, 'sure', 0.5, 'facts', jsonb_build_object('due', due))) into j
  from bd b where b.k <> 'Credit Memo' and not b.paid and b.a >= 1 and b.due < v_read - 7 and not exists (select 1 from bd x where x.s = b.s and x.k = 'Credit Memo' and not x.paid and x.a = b.a);
  select count(*) into n from bd where k <> 'Credit Memo'; r := r || jsonb_build_object('unpaid', bill_put('unpaid', j) || jsonb_build_object('read', n));
  return r || jsonb_build_object('dcp_read', v_read);
end $$;
revoke all on function public.bill_numbers_fill(int), public.bill_put(text, jsonb, date), public.bill_check_dcp() from public, anon, authenticated;
