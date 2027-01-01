-- dunkin_prices(p_what, p_vendor, p_store, p_item): what vendors' prices did, from the lines of their bills (ct_order_lines).
-- Read-only. Members only, like the other functions. Every comparison is one store against itself: a middle price taken across
-- stores misleads wherever a vendor bills stores on different price lists.
--
-- The window is the last 90 days with bills on file. "earlier" is its first 21 days, "recent" its last 28.
--   p_what  'basket'  by vendor and delivery day after the earlier days: what that day's cases cost, against the same cases at each
--                     store's own earlier price (its middle price for the product in the earlier days). A price rise shows as a jump.
--           'steps'   products whose price stepped and stayed: at a store, a product's price is 1 percent or more away from that
--                     store's earlier price on every delivery from some day on, up to its latest delivery, which is recent.
--                     Rises and falls apart, biggest dollars first. "month_cost" is an ESTIMATE: the step times what those
--                     stores bought in the recent 28 days, scaled to a month. It holds only if price and volume hold.
--                     "month_cost_if_all" is a wider ESTIMATE: the same percent step on every store that buys the product,
--                     for a step that has only reached the stores with a delivery since. "step_day" is the day most stores show it.
--           'item'    one product (p_item: the vendor's item number or Crunchtime's product number) on every delivery on file:
--                     for one store (p_store), or the middle, lowest and highest across stores by day.
--           'lists'   products one vendor bills at clearly different prices (more than 3 percent apart) to groups of five or more
--                     stores in the recent 28 days: each list's price, stores and states, and what the gap to the lowest list is
--                     worth a month at recent volume (an ESTIMATE). It says what the bills show and no more.
--           'stale'   by vendor, recent 28 days: price billed over the price Crunchtime expected when the bill was entered.
--           'all'     basket, steps, lists and stale
--   p_vendor  a vendor code (NDCP is the distributor, SUP the donut kitchen), or null for every vendor
--   p_store   a store code, or null for every store (lists need every store)
-- Prices are for one pack as the vendor bills it ("pack" says which: a case, a bag, or one piece for the kitchen).
--
-- Second version (Jan 1, 2027). The shape is the same, with three additions ("as_of", by_vendor and the two "_if_all" totals):
--   * For every store (p_store null) the answer is no longer worked out on each call. prices_refresh() works basket, steps, lists
--     and stale out once after a load of bills, for every vendor together and for each vendor, and keeps the answers in
--     ct_prices_answers; dunkin_prices hands them back. Before, each call read the window's 330,000 bill lines and sorted them
--     (1.3 to 2.7 seconds for basket, 2.3 for steps, with 20 to 30 MB of sorting each). "as_of" says when the answer was worked out.
--     One store (p_store) and one product ('item') are small and are still worked out on the spot.
--   * basket and steps are read off ONE pass over the window's bill lines (a row for each store and product with its earlier
--     middle price and its deliveries since) instead of two.
--   * steps.totals gains "rises_month_cost_if_all", "falls_month_cost_if_all" and "by_vendor": one row a vendor
--     {vendor, name, rises, falls, rises_month_cost, falls_month_cost, rises_month_cost_if_all, falls_month_cost_if_all}, from every
--     step (not only the 80 shown) over the same window as the answer it sits in. The totals are the sum of the vendors' rounded
--     figures, so vendor cards and a total taken from the same call agree to the dollar. Ask with p_vendor null for vendor cards:
--     a call with p_vendor set anchors its 90 days on that vendor's own last bill, so its window can differ.
--   * rises and falls with the same dollars now come in a fixed order (then by vendor, item and pack).
-- After bill lines are loaded or loaded again:  select public.prices_refresh();   (service only; the nightly read does it itself)

create table if not exists public.ct_prices_answers (
  vendor text not null default '',          -- '' is every vendor together
  what text not null check (what in ('basket', 'steps', 'lists', 'stale')),
  answer jsonb not null,
  win jsonb not null,                       -- the window the answer was worked out on
  refreshed_at timestamptz not null default now(),
  primary key (vendor, what)
);
alter table public.ct_prices_answers enable row level security;
comment on table public.ct_prices_answers is 'dunkin_prices answers for every store, worked out by prices_refresh() after a load of bills. Read by dunkin_prices.';

-- The working out itself. Not for the app: service only. dunkin_prices and prices_refresh call it.
create or replace function public.prices_work(p_what text default 'all', p_vendor text default null, p_store text default null, p_item text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
set enable_nestloop to off
set work_mem to '64MB'
as $function$
declare
  v_last date; v_from date; v_b1 date; v_r0 date; v_out jsonb; j_a jsonb; j_b jsonb; j_c jsonb;
begin
  if p_what is null or p_what not in ('all', 'basket', 'steps', 'item', 'lists', 'stale') then
    return jsonb_build_object('allowed', true, 'what', p_what, 'error', 'what must be all, basket, steps, item, lists or stale');
  end if;
  select max(x.invoice_date) into v_last from ct_order_lines x
  where x.invoice_date <= (now() at time zone 'America/Chicago')::date and (p_vendor is null or x.vendor_code = p_vendor);
  v_from := v_last - 89; v_b1 := v_from + 20; v_r0 := v_last - 27;
  v_out := jsonb_build_object('allowed', true, 'what', p_what, 'vendor', p_vendor, 'store', p_store, 'item', p_item, 'as_of', now(),
           'window', jsonb_build_object('from', v_from, 'to', v_last, 'earlier_from', v_from, 'earlier_to', v_b1, 'recent_from', v_r0, 'recent_to', v_last));
  if v_last is null then return v_out; end if;

  if p_what = 'item' then
    if p_item is null then return v_out || jsonb_build_object('error', 'item needs p_item: the vendor''s item number or the product number'); end if;
    select jsonb_build_object('product', (select max(t.product) from ct_stock t where t.product_number = max(z.pn)), 'item_vendor', max(z.v), 'pack', max(z.k),
             'first_day', min(z.d), 'last_day', max(z.d),
             'days', coalesce(jsonb_agg(jsonb_build_object('day', z.d, 'stores', z.stores, 'price', z.mid, 'low', z.lo, 'high', z.hi, 'qty', z.q) order by z.d), '[]'::jsonb))
    into j_a
    from (select x.invoice_date d, max(x.vendor_code) v, max(x.package) k, max(x.product_number) pn, count(distinct x.location_code) stores,
                 round((percentile_cont(0.5) within group (order by x.price_billed))::numeric, 4) mid, min(x.price_billed) lo, max(x.price_billed) hi, sum(x.qty_billed) q
          from ct_order_lines x join ct_locations s on s.code = x.location_code and s.code <> '000000'
          where (x.vendor_item = p_item or x.product_number = p_item) and (p_vendor is null or x.vendor_code = p_vendor) and (p_store is null or x.location_code = p_store)
            and x.qty_billed > 0 and x.price_billed > 0 and x.invoice_date is not null
          group by 1) z;
    return v_out || coalesce(j_a, '{}'::jsonb);
  end if;

  if p_what in ('all', 'basket', 'steps') then
    -- One pass over the window: a row for each store and product with its earlier middle price and its deliveries since.
    -- Basket and steps are both read off that, so the bill lines are scanned once and nothing large is sorted or set aside.
    with g as (select x.vendor_code v, x.location_code c, x.vendor_item i, x.package k, max(x.product_number) pn,
                      (percentile_cont(0.5) within group (order by x.price_billed) filter (where x.invoice_date <= v_b1))::numeric p0,
                      array_agg(x.invoice_date) filter (where x.invoice_date > v_b1) ds, array_agg(x.price_billed) filter (where x.invoice_date > v_b1) ps,
                      array_agg(x.qty_billed) filter (where x.invoice_date > v_b1) qs, coalesce(sum(x.qty_billed) filter (where x.invoice_date >= v_r0), 0) q28
               from ct_order_lines x join ct_locations s on s.code = x.location_code and s.code <> '000000'
               where x.invoice_date between v_from and v_last and x.qty_billed > 0 and x.price_billed > 0 and x.vendor_item is not null
                 and (p_vendor is null or x.vendor_code = p_vendor) and (p_store is null or x.location_code = p_store)
               group by 1, 2, 3, 4),
    ok as (select * from g where p0 > 0 and ds is not null),
    bk as (select o.v, u.d, count(distinct o.c) stores, count(*) n, round(100 * (sum(u.q * u.p) / nullif(sum(u.q * o.p0), 0) - 1), 2) idx
           from ok o cross join lateral unnest(o.ds, o.ps, o.qs) u(d, p, q) group by 1, 2),
    tl as (select o.v, o.c, o.i, o.k, o.pn, o.p0, o.q28, a.last_d, a.last_same
           from ok o cross join lateral (select max(u.d) last_d, max(u.d) filter (where abs(u.p / o.p0 - 1) < 0.01) last_same from unnest(o.ds, o.ps) u(d, p)) a
           where a.last_d >= v_r0),
    st as (select t.v, t.c, t.i, t.k, t.pn, t.p0, t.q28, b.step_day, b.p1
           from tl t join ok o on o.v = t.v and o.c = t.c and o.i = t.i and o.k = t.k
           cross join lateral (select min(u.d) step_day, (array_agg(u.p order by u.d desc))[1] p1 from unnest(o.ds, o.ps) u(d, p) where u.d > coalesce(t.last_same, date '1900-01-01')) b
           where b.step_day is not null),
    buy as (select v, i, k, count(*) stores_buy, sum(p0 * q28) * 30.4 / 28 base_month from tl group by 1, 2, 3),
    agg as (select s.v, s.i, s.k, max(s.pn) pn, (s.p1 > s.p0) up, count(*) stores, min(s.step_day) d0, max(s.step_day) d1, percentile_disc(0.5) within group (order by s.step_day) dm,
                   (percentile_cont(0.5) within group (order by s.p0))::numeric was, (percentile_cont(0.5) within group (order by s.p1))::numeric now_,
                   sum((s.p1 - s.p0) * s.q28) * 30.4 / 28 month_cost
            from st s group by s.v, s.i, s.k, (s.p1 > s.p0)),
    rows_ as (select a.v, a.i, a.k, a.up, a.month_cost, (a.now_ / nullif(a.was, 0) - 1) * b.base_month month_all, row_number() over (partition by a.up order by abs(a.month_cost) desc, a.v, a.i, a.k) rn,
                     jsonb_build_object('vendor', a.v, 'item', a.i, 'product', (select max(t.product) from ct_stock t where t.product_number = a.pn), 'pack', a.k,
                       'step_day', a.dm, 'step_from', a.d0, 'step_to', a.d1, 'was', round(a.was, 4), 'now', round(a.now_, 4), 'pct', round(100 * (a.now_ / nullif(a.was, 0) - 1), 1),
                       'stores', a.stores, 'stores_buying', b.stores_buy, 'month_cost', round(a.month_cost), 'month_cost_if_all', round((a.now_ / nullif(a.was, 0) - 1) * b.base_month)) r
              from agg a join buy b on b.v = a.v and b.i = a.i and b.k = a.k),
    -- every step, not only the 80 shown, added up by vendor; the totals are the sum of these rounded rows, so the two always agree
    vt as (select v, count(*) filter (where up) rises, count(*) filter (where not up) falls,
                  round(coalesce(sum(month_cost) filter (where up), 0)) rmc, round(coalesce(sum(month_cost) filter (where not up), 0)) fmc,
                  round(coalesce(sum(month_all) filter (where up), 0)) rma, round(coalesce(sum(month_all) filter (where not up), 0)) fma
           from rows_ group by 1)
    select (select coalesce(jsonb_agg(jsonb_build_object('vendor', v, 'day', d, 'stores', stores, 'lines', n, 'index_pct', idx) order by v, d), '[]'::jsonb) from bk),
           jsonb_build_object(
              'rises', (select coalesce(jsonb_agg(r order by rn) filter (where up and rn <= 80), '[]'::jsonb) from rows_),
              'falls', (select coalesce(jsonb_agg(r order by rn) filter (where not up and rn <= 80), '[]'::jsonb) from rows_),
              'totals', (select jsonb_build_object('rises', coalesce(sum(rises), 0), 'falls', coalesce(sum(falls), 0),
                 'rises_month_cost', coalesce(sum(rmc), 0), 'falls_month_cost', coalesce(sum(fmc), 0),
                 'rises_month_cost_if_all', coalesce(sum(rma), 0), 'falls_month_cost_if_all', coalesce(sum(fma), 0),
                 'by_vendor', coalesce(jsonb_agg(jsonb_build_object('vendor', v, 'name', (select n.name from ct_vendors n where n.code = vt.v), 'rises', rises, 'falls', falls,
                    'rises_month_cost', rmc, 'falls_month_cost', fmc, 'rises_month_cost_if_all', rma, 'falls_month_cost_if_all', fma) order by abs(rmc) + abs(fmc) desc, v), '[]'::jsonb)) from vt))
    into j_a, j_b;
    if p_what in ('all', 'basket') then v_out := v_out || jsonb_build_object('basket', j_a); end if;
    if p_what in ('all', 'steps') then v_out := v_out || jsonb_build_object('steps', j_b); end if;
  end if;

  if p_what in ('all', 'lists') then
    with l as (select x.vendor_code v, x.location_code c, s.state st, x.vendor_item i, x.package k, x.product_number pn, x.qty_billed q, x.amount a
               from ct_order_lines x join ct_locations s on s.code = x.location_code and s.code <> '000000'
               where x.invoice_date between v_r0 and v_last and x.qty_billed > 0 and x.price_billed > 0 and x.vendor_item is not null
                 and (p_vendor is null or x.vendor_code = p_vendor)),
    sp as (select v, c, max(st) st, i, k, max(pn) pn, sum(a) / nullif(sum(q), 0) p, sum(q) q from l group by v, c, i, k),   -- a store's price: what it paid over what it got
    o as (select sp.*, lag(sp.p) over (partition by sp.v, sp.i, sp.k order by sp.p) prev from sp where sp.p > 0),
    g as (select o.*, sum(case when o.prev is null or o.p / o.prev - 1 > 0.03 then 1 else 0 end) over (partition by o.v, o.i, o.k order by o.p rows unbounded preceding) grp from o),
    gl as (select v, i, k, grp, max(pn) pn, count(*) stores, (percentile_cont(0.5) within group (order by p))::numeric price, sum(q) q, string_agg(distinct st, ', ' order by st) states
           from g group by 1, 2, 3, 4 having count(*) >= 5),
    it as (select v, i, k, max(pn) pn, min(price) low, max(price) high, sum(stores) stores,
                  jsonb_agg(jsonb_build_object('price', round(price, 4), 'stores', stores, 'states', states, 'qty', round(q)) order by price) lists
           from gl group by 1, 2, 3 having count(*) >= 2),
    gap as (select g.v, g.i, g.k, sum((g.p - it.low) * g.q) * 30.4 / 28 month_gap
            from g join gl on gl.v = g.v and gl.i = g.i and gl.k = g.k and gl.grp = g.grp join it on it.v = g.v and it.i = g.i and it.k = g.k group by 1, 2, 3),
    rows_ as (select gap.month_gap, row_number() over (order by gap.month_gap desc) rn,
                     jsonb_build_object('vendor', it.v, 'item', it.i, 'product', (select max(t.product) from ct_stock t where t.product_number = it.pn), 'pack', it.k,
                       'lists', it.lists, 'gap_pct', round(100 * (it.high / nullif(it.low, 0) - 1), 1), 'stores', it.stores, 'month_gap', round(gap.month_gap)) r
              from it join gap on gap.v = it.v and gap.i = it.i and gap.k = it.k)
    select coalesce(jsonb_agg(r order by month_gap desc) filter (where rn <= 120), '[]'::jsonb),
           jsonb_build_object('products', count(*), 'month_gap', round(coalesce(sum(month_gap), 0)))
    into j_a, j_b from rows_;
    v_out := v_out || jsonb_build_object('lists', jsonb_build_object('products', j_a, 'totals', j_b));
  end if;

  if p_what in ('all', 'stale') then
    select coalesce(jsonb_agg(jsonb_build_object('vendor', z.v, 'name', (select n.name from ct_vendors n where n.code = z.v), 'lines', z.n, 'stores', z.stores,
             'billed', round(z.billed, 2), 'expected', round(z.expected, 2), 'billed_over_expected_pct', round(100 * (z.billed / nullif(z.expected, 0) - 1), 1),
             'lines_same', z.same, 'lines_above', z.above, 'lines_below', z.below) order by z.billed desc), '[]'::jsonb) into j_a
    from (select x.vendor_code v, count(*) n, count(distinct x.location_code) stores, sum(x.qty_billed * x.price_billed) billed, sum(x.qty_billed * x.price_expected) expected,
                 count(*) filter (where abs(x.price_billed / x.price_expected - 1) < 0.005) same, count(*) filter (where x.price_billed / x.price_expected - 1 >= 0.005) above,
                 count(*) filter (where x.price_billed / x.price_expected - 1 <= -0.005) below
          from ct_order_lines x join ct_locations s on s.code = x.location_code and s.code <> '000000'
          where x.invoice_date between v_r0 and v_last and x.qty_billed > 0 and x.price_billed > 0 and x.price_expected > 0
            and (p_vendor is null or x.vendor_code = p_vendor) and (p_store is null or x.location_code = p_store) group by 1) z;
    v_out := v_out || jsonb_build_object('stale', j_a);
  end if;

  return v_out;
end
$function$;

revoke all on function public.prices_work(text, text, text, text) from public, anon, authenticated;

-- Works the every-store answers out again and keeps them: for every vendor together, then for each vendor with a bill in the last
-- 120 days. One vendor at a time. Returns the number of answers kept. Service only.
create or replace function public.prices_refresh()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v text; r jsonb; k text; n int := 0;
begin
  for v in select null::text union all
           (select z.vendor_code from (select distinct x.vendor_code from ct_order_lines x
             where x.invoice_date > (now() at time zone 'America/Chicago')::date - 120 and x.vendor_code is not null) z order by 1) loop
    r := prices_work('all', v, null, null);
    if r->'window'->>'to' is null then continue; end if;
    foreach k in array array['basket', 'steps', 'lists', 'stale'] loop
      insert into ct_prices_answers (vendor, what, answer, win, refreshed_at) values (coalesce(v, ''), k, r->k, r->'window', now())
      on conflict (vendor, what) do update set answer = excluded.answer, win = excluded.win, refreshed_at = excluded.refreshed_at;
      n := n + 1;
    end loop;
  end loop;
  return n;
end
$function$;
revoke all on function public.prices_refresh() from public, anon, authenticated;

create or replace function public.dunkin_prices(p_what text default 'all', p_vendor text default null, p_store text default null, p_item text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare j jsonb; w jsonb; t timestamptz; n int;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then
    return jsonb_build_object('allowed', false);
  end if;
  if p_what is null or p_what not in ('all', 'basket', 'steps', 'item', 'lists', 'stale') then
    return jsonb_build_object('allowed', true, 'what', p_what, 'error', 'what must be all, basket, steps, item, lists or stale');
  end if;
  if p_what = 'item' or p_store is not null then   -- one product, or one store: small, worked out on the spot
    return prices_work(p_what, p_vendor, p_store, p_item);
  end if;
  -- every store: the answers kept by prices_refresh()
  select jsonb_object_agg(a.what, a.answer), min(a.win::text)::jsonb, min(a.refreshed_at), count(*) into j, w, t, n
  from ct_prices_answers a where a.vendor = coalesce(p_vendor, '') and (p_what = 'all' or a.what = p_what);
  if n = (case when p_what = 'all' then 4 else 1 end) then
    return jsonb_build_object('allowed', true, 'what', p_what, 'vendor', p_vendor, 'store', null, 'item', p_item, 'as_of', t, 'window', w) || j;
  end if;
  return prices_work(p_what, p_vendor, null, p_item);   -- nothing kept for this vendor yet
end
$function$;

revoke all on function public.dunkin_prices(text, text, text, text) from public, anon;
grant execute on function public.dunkin_prices(text, text, text, text) to authenticated;

-- Right after applying, fill the answers once (about eight seconds of work, one vendor after another):  select public.prices_refresh();
-- Until then dunkin_prices works every-store answers out on the spot, as before.
