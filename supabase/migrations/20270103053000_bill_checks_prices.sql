-- One store's price against the rest, and the morning run. Service role only.
--   bill_check_prices(from, to)   one store's price against the other stores', on the lines of the bills between two days
--   keep_bills(from)              all the checks, for bills from a day on (the last five weeks when left out), then the run is written down
-- Stores are compared only with stores on the same list: DCP together, the kitchen by state, with stores not (yet) on Supplyit apart, because ten Illinois stores paid another list until they moved
-- over in June and August 2026. A bill waits eight days before it is judged, so the others' next bills are in. A price the others paid the two weeks before or after is a price change that reached one store first,
-- not an error: that alone explained nearly every difference in 18 months of bills.
create or replace function public.bill_check_prices(p_from date, p_to date) returns jsonb language plpgsql security definer set search_path to 'public' set jit to off set work_mem to '64MB' as $$
#variable_conflict use_column
declare r jsonb; j jsonb; n int;
begin
  create temp table bl on commit drop as
  select l.location_code s, l.vendor_code v, case when l.vendor_code = 'SUP' then c.state || case when l.invoice_date >= u.a then '+' else '' end else '' end k, l.vendor_item it, l.package pk, l.invoice_number no, l.invoice_date d, l.invoice_date - extract(dow from l.invoice_date)::int w, round(l.price_billed, 3) p, l.qty_billed q, l.line
  from ct_order_lines l join ct_locations c on c.code = l.location_code left join (select location_code, min(day) a from sup_order_lines group by 1) u on u.location_code = l.location_code
  where l.vendor_code in ('NDCP', 'SUP') and l.invoice_date between p_from - 14 and p_to and l.amount > 0;
  get diagnostics n = row_count;
  create temp table bw on commit drop as select v, k, it, pk, w, p, count(distinct s) c from bl group by 1, 2, 3, 4, 5, 6;
  with m as (select v, k, it, pk, w, sum(c) n, max(c) top, (array_agg(p order by c desc, p))[1] mp from bw group by 1, 2, 3, 4, 5),
  x as (select b.*, m.mp, m.n, m.top from bl b join m using (v, k, it, pk, w) where b.d >= p_from and b.d <= (select max(d) from bl) - 8 and m.n >= 8 and m.top >= 0.6 * m.n and b.p > m.mp * 1.02 and (b.p - m.mp) * b.q >= 5),
  y as (select x.* from x where not exists (select 1 from bw o where o.v = x.v and o.k = x.k and o.it = x.it and o.pk = x.pk and o.w between x.w - 14 and x.w + 14 and o.c >= 3 and abs(o.p - x.p) <= 0.005 * x.p + 0.002))
  select jsonb_agg(jsonb_build_object('id', no || '-' || line || '-' || s, 'grp', s || '-' || it, 'side', 'claim', 'code', s, 'vendor', v, 'bill', case when v = 'SUP' then split_part(no, '-', 3) else coalesce((select i.invoice from dcp_invoices i where i.location_code = y.s and i.order_no = split_part(y.no, '-', 1) order by i.amount desc limit 1), split_part(no, '-', 1)) end, 'day', d,
    'says', round(p * q, 2), 'should', round(mp * q, 2), 'amount', (p - mp) * q, 'sure', 0.55, 'facts', jsonb_build_object('stores', n, 'same', top, 'price', p, 'usual', mp, 'qty', q),
    'rows', jsonb_build_array(jsonb_build_array(coalesce((select min(description) from dcp_catalog g where g.item = y.it), (select min(product) from sup_order_templates g where g.product_code = y.it), 'Item ' || y.it), q, round(mp * q, 2), q, round(p * q, 2))))) into j from y;
  r := jsonb_build_object('price', bill_put('price', j, p_from) || jsonb_build_object('read', n));
  -- 14. A price that jumped on one bill and was back on the next, both within ten days
  with b as (select s, v, it, pk, no, d, max(line) line, avg(p) p, sum(q) q from bl group by 1, 2, 3, 4, 5, 6),
  e as (select b.*, lag(p) over y a, lead(p) over y z, lag(d) over y ad, lead(d) over y zd from b window y as (partition by s, v, it, pk order by d, no))
  select jsonb_agg(jsonb_build_object('id', no || '-' || line || '-' || s, 'grp', it || '-' || (d - extract(dow from d)::int), 'side', 'claim', 'code', s, 'vendor', v, 'bill', case when v = 'SUP' then split_part(no, '-', 3) else coalesce((select i.invoice from dcp_invoices i where i.location_code = e.s and i.order_no = split_part(e.no, '-', 1) order by i.amount desc limit 1), split_part(no, '-', 1)) end, 'day', d, 'says', round(p * q, 2), 'should', round(greatest(a, z) * q, 2), 'amount', (p - greatest(a, z)) * q, 'sure', 0.45,
    'facts', jsonb_build_object('price', round(p, 3), 'before', a, 'after', z, 'before_day', ad, 'after_day', zd, 'qty', q), 'rows', jsonb_build_array(jsonb_build_array(coalesce((select min(description) from dcp_catalog g where g.item = e.it), (select min(product) from sup_order_templates g where g.product_code = e.it), 'Item ' || e.it), q, round(greatest(a, z) * q, 2), q, round(p * q, 2))))) into j
  from e where d >= p_from and p > a * 1.05 and p > z * 1.05 and abs(a - z) <= 0.02 * a and d - ad <= 10 and zd - d <= 10 and (p - greatest(a, z)) * q >= 5;
  return r || jsonb_build_object('jump', bill_put('jump', j, p_from) || jsonb_build_object('read', n));
end $$;

create or replace function public.keep_bills(p_from date default null) returns jsonb language plpgsql security definer set search_path to 'public' set jit to off as $$
#variable_conflict use_column
declare t0 timestamptz := clock_timestamp(); v_from date := coalesce(p_from, (now() at time zone 'America/Chicago')::date - 35); r jsonb; n int;
begin
  n := bill_numbers_fill(3000);
  r := bill_check_dcp() || bill_check_kitchen() || bill_check_books() || bill_check_prices(v_from, (now() at time zone 'America/Chicago')::date + 2) || jsonb_build_object('new_bills', n);
  insert into bill_runs (from_day, took_ms, checks) values (v_from, (extract(epoch from clock_timestamp() - t0) * 1000)::int, r);
  return r;
end $$;
revoke all on function public.bill_check_prices(date, date), public.keep_bills(date) from public, anon, authenticated;
