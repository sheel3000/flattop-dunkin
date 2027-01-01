-- The bacon finding, read from Crunchtime's book where a store has one. Written from the function that was live on Jan 1, 2027 (md5 82b90cd27264853a5459a39ba3ec9dc9).
-- Why: the register way stretches a few item days over a quarter. At stores with only the days right after Christmas on file it listed five that the book, which has every day, puts level, and missed four.
-- by = 'book': slices bought for each slice the recipes used, from use_store (the same rows as Should have used), in each of its two stretches, against the middle store of its state group with a book.
-- by = 'register': a store with no book, worked out as before from strips rung on its item days, and only once ten of them are on file.
-- Everything else is as it was: two stretches each on its own, the smaller one used, Illinois by itself, stores open 182 days or more, dollars beyond the middle store's rate over a year, the same limit (bacon_over).
-- No double count: bacon is mode 'own' in use_products, so the finding 'use' never holds it.
create or replace function public.insight_bacon() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare v_to date; v_days date[]; v_out jsonb; v_up date; v_from date; v_mid date;
begin
  select least((select max(day) from ct_sales_day where net >= 100), (select max(invoice_date) from ct_order_lines where product_number = 'P10775' and invoice_date <= current_date)) into v_to;
  select array_agg(day order by day) into v_days from (select day from ct_items_day where day > (select max(day) from ct_items_day) - 30 and item = 'Bacon Egg & Cheese' and sched_holiday(day) is null group by day having count(*) >= 30 order by day desc limit 14) q;
  select max(upto) into v_up from use_store where product = 'P10775';
  select min(frm), min(mid) into v_from, v_mid from use_store where product = 'P10775' and upto = v_up;
  if v_to is null or (v_days is null and v_up is null) then return jsonb_build_object('allowed', true, 'to', null, 'stores', '[]'::jsonb); end if;
  with w(item, n) as (values ('4 Bacon', 4), ('2 Bacon', 2), ('4 Seasoned Bacon Default', 4), ('8 Seasoned Bacon Default', 8), ('2 Seasoned Bacon Default', 2), ('Add 4 Seasoned Bacon', 4), ('Extra Bacon', 2)),
  st as materialized (select l.code c, case when l.state = 'IL' then 'IL' else 'Other' end g from ct_locations l where l.active and l.code <> '000000' and (select min(s.day) from ct_sales_day s where s.location_code = l.code and s.net >= 100) <= v_to - 182),
  -- the book: 1 = the latest stretch, 2 = the one before
  bk as materialized (select s.location_code c, st.g, s.usd2::float8 a1, s.usd1::float8 a2, 2 * s.used2::float8 s1, (s.bought2 / s.used2)::float8 r1, (s.bought1 / s.used1)::float8 r2, s.upto - s.frm d from use_store s join st on st.c = s.location_code where s.product = 'P10775' and s.upto = v_up and s.used1 > 0 and s.used2 > 0),
  bm as (select g, percentile_cont(0.5) within group (order by r1) m1, percentile_cont(0.5) within group (order by r2) m2 from bk group by 1),
  -- the register, for the rest
  id as materialized (select i.location_code c, i.day, sum(i.qty * w.n)::float8 strips from ct_items_day i join w using (item) where i.day = any (v_days) and not i.part group by 1, 2),
  i as (select c, sum(strips) strips, count(*) days from id group by 1 having count(*) >= 10),
  v as (select id.c, sum(s.checks)::float8 v from id join ct_sales_day s on s.location_code = id.c and s.day = id.day group by 1),
  q as (select location_code c, case when day > v_to - 91 then 1 else 2 end k, sum(checks)::float8 v from ct_sales_day where day > v_to - 182 and day <= v_to group by 1, 2),
  b as (select location_code c, case when invoice_date > v_to - 91 then 1 else 2 end k, sum(amount)::float8 a from ct_order_lines where product_number = 'P10775' and invoice_date > v_to - 182 and invoice_date <= v_to group by 1, 2),
  r as materialized (select st.c, st.g, q.k, b.a, i.strips / v.v * q.v strips, b.a / (i.strips / v.v * q.v) rate, i.days from st join i using (c) join v using (c) join q using (c) join b on b.c = st.c and b.k = q.k where i.strips > 0 and v.v > 0 and q.v > 0),
  m as (select g, k, percentile_cont(0.5) within group (order by rate) m from r group by 1, 2 having count(*) >= 8),
  z as (select bk.c, bk.g, bk.a1, bk.a2, bk.s1, bk.r1 / bm.m1 x1, bk.r2 / bm.m2 x2, bk.d days, 365.0 / bk.d yr, 'book' way from bk join bm using (g)
        union all
        select r.c, r.g, max(r.a) filter (where r.k = 1), max(r.a) filter (where r.k = 2), max(r.strips) filter (where r.k = 1), max(r.rate / m.m) filter (where r.k = 1), max(r.rate / m.m) filter (where r.k = 2), max(r.days), 2, 'register'
        from r join m using (g, k) where not exists (select 1 from bk where bk.c = r.c) group by 1, 2 having count(*) = 2)
  select jsonb_build_object('allowed', true, 'from', coalesce(v_from + 1, v_to - 181), 'half', coalesce(v_mid + 1, v_to - 90), 'to', coalesce(v_up, v_to), 'item_days', to_jsonb(coalesce(v_days, '{}'::date[])),
    'reg', case when exists (select 1 from z where way = 'register') then jsonb_build_object('from', v_to - 181, 'half', v_to - 90, 'to', v_to) end,
    'left', (select coalesce(jsonb_agg(st.c order by st.c), '[]'::jsonb) from st where not exists (select 1 from z where z.c = st.c)),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', c, 'group', g, 'by', way, 'bought', round(a1::numeric), 'bought0', round(a2::numeric), 'usual', round((a1 / x1)::numeric), 'strips', round(s1::numeric), 'over', round((100 * (x1 - 1))::numeric, 1), 'over0', round((100 * (x2 - 1))::numeric, 1), 'item_days', days,
        'least', round((100 * (least(x1, x2) - 1))::numeric, 1), 'usd_year', round(((1 - 1 / least(x1, x2)) * (a1 + a2) * yr)::numeric)) order by least(x1, x2) desc), '[]'::jsonb) from z))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.insight_bacon() from public, anon, authenticated;
