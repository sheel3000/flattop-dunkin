-- WHAT DONUTS AND MUNCHKINS COST AND SELL FOR (branch donutmoney, Jan 1, 2027). Additive: new tables and functions only, nothing else is touched.
--   donut_kinds       which of the donut kitchen's item numbers is a donut, a fancy (coffee roll, fritter) or a Munchkin
--   donut_menu_prices the price on a store's own menu for each donut and Munchkin button: the one most hours of sales came out at
--   donut_money_days  one row a store and day with register items on file: what came and what it cost, what was rung up on each button and for how much
-- Cost: for the stores on the Supplyit sign-in, billed pieces times the price on the order line. For every other store the same lines from Crunchtime's copy of the
-- kitchen's bills (vendor SUP); the two agree to the cent on 9 days in 10 where both are on file. The kitchen's weekly fees are not in either and are read on their own.
-- Money rung up is before sales tax: a store's item lines add up to its net sales. Discounts are lines of their own. Only those that name a donut or Munchkins are
-- taken here; a senior's 10%, a delivery app's money off an order and the bakery reward can't be tied to an item, store by store.
create table if not exists public.donut_kinds (vendor_item text primary key, name text not null, kind text not null check (kind in ('donut', 'fancy', 'munchkin', 'other')), said_by text not null, added_at timestamptz not null default now());
alter table public.donut_kinds enable row level security; revoke all on public.donut_kinds from public, anon, authenticated;
create table if not exists public.donut_menu_prices (location_code text not null, item text not null, price numeric not null, hours integer not null, upto date not null, made_at timestamptz not null default now(), primary key (location_code, item));
alter table public.donut_menu_prices enable row level security; revoke all on public.donut_menu_prices from public, anon, authenticated;
create table if not exists public.donut_money_days (
  location_code text not null, day date not null, src text not null, ok boolean not null default true,
  dd numeric not null default 0, dc numeric not null default 0, fd numeric not null default 0, fc numeric not null default 0, md numeric not null default 0, mc numeric not null default 0,
  d1q numeric not null default 0, d1a numeric not null default 0, dsq numeric not null default 0, dsa numeric not null default 0, d6q numeric not null default 0, d6a numeric not null default 0, d12q numeric not null default 0, d12a numeric not null default 0,
  dxp numeric not null default 0, dxa numeric not null default 0, dup numeric not null default 0, fq numeric not null default 0, fa numeric not null default 0,
  m1q numeric not null default 0, m1a numeric not null default 0, m3q numeric not null default 0, m3a numeric not null default 0, m5q numeric not null default 0, m5a numeric not null default 0, m10q numeric not null default 0, m10a numeric not null default 0,
  m25q numeric not null default 0, m25a numeric not null default 0, m50q numeric not null default 0, m50a numeric not null default 0, mxp numeric not null default 0, mxa numeric not null default 0,
  ofd numeric not null default 0, ofda numeric not null default 0, ofm numeric not null default 0, ofma numeric not null default 0,
  apd numeric, apdn numeric, apm numeric, apmn numeric, ck integer, ckd integer, ckdd integer,
  made_at timestamptz not null default now(), primary key (location_code, day));
create index if not exists donut_money_days_day on public.donut_money_days (day);
alter table public.donut_money_days enable row level security; revoke all on public.donut_money_days from public, anon, authenticated;
grant all on public.donut_kinds, public.donut_menu_prices, public.donut_money_days to service_role;
comment on table public.donut_money_days is 'src: kitchen (Supplyit) or bills (Crunchtime). ok: the item lines are within 2% of the day''s net sales. d = donut, f = fancy, m = Munchkins; d and c: pieces that came and their cost. q: times a button was rung, a: dollars, p: pieces. d1 single, ds specialty single, d6, d12, dx other counts; dup: the 50 cent specialty extra; mx: tins and special boxes, whose price holds a container. of: free on an offer that names it (pieces, dollars). apd of apdn: pieces sold at the delivery price of those that could be told apart. ck, ckd, ckdd: checks, with a donut, with a donut and a drink; null where not on file. Service only.';

-- New item numbers from the kitchen: Supplyit's own category where it has one, the product's name in Crunchtime otherwise
create or replace function public.donut_kinds_add() returns integer language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  with v as (select distinct p.vendor_item, p.product_number from ct_price_month p where p.vendor_code = 'SUP' and not exists (select 1 from donut_kinds k where k.vendor_item = p.vendor_item)),
  s as (select product_code, max(product) product, max(category) category from donut_usual_lines group by 1),
  c as (select product_number, max(product) product from ct_stock where product_number in (select product_number from v) group by 1)
  insert into donut_kinds (vendor_item, name, kind, said_by)
  select v.vendor_item, coalesce(max(s.product), max(c.product)),
    case when max(s.category) in ('Donuts', 'Donuts: Custom') then 'donut' when max(s.category) = 'Fancies' then 'fancy' when max(s.category) = 'Munchkins' then 'munchkin' when max(s.category) is not null then 'other'
         when max(c.product) ~* '^munchkin' then 'munchkin' when max(c.product) ~* '^fancy' then 'fancy' when max(c.product) ~* '^donut' then 'donut' else 'other' end,
    case when max(s.category) is not null then 'Supplyit' else 'Crunchtime' end
  from v left join s on s.product_code = v.vendor_item left join c on c.product_number = v.product_number group by 1 having coalesce(max(s.product), max(c.product)) is not null
  on conflict (vendor_item) do nothing;
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.donut_menu_prices_make() returns integer language plpgsql security definer set search_path to 'public' as $$
declare n integer; z date := (select max(day) from ct_donut_hours);
begin
  insert into donut_menu_prices as t (location_code, item, price, hours, upto, made_at)
  select c, item, p, h, z, now() from (
    select c, item, p, count(*) h, row_number() over (partition by c, item order by count(*) desc, p) r from (
      select h.location_code c, l.key item, round((e.value->>1)::numeric / (e.value->>0)::numeric, 2) p
      from ct_donut_hours h cross join lateral jsonb_each(h.lines) l cross join lateral jsonb_each(l.value) e
      where h.day > z - 28 and l.key ~ '^(1|6|12) Donuts?$|^(1|3|5|10|25|50) Munchkins?$' and (e.value->>0)::numeric > 0 and (e.value->>1)::numeric > 0) q group by 1, 2, 3) q2 where r = 1 and h >= 3
  on conflict (location_code, item) do update set price = excluded.price, hours = excluded.hours, upto = excluded.upto, made_at = excluded.made_at;
  get diagnostics n = row_count; return n;
end $$;

-- p_from, p_to: work those days out again. Without them: of the last 45 days, the ones with items at more or fewer stores than here, the add-on totals in since, and the last three
create or replace function public.donut_money_refresh(p_from date default null, p_to date default null) returns integer language plpgsql security definer set search_path to 'public' set jit to 'off' as $$
declare v date[]; n integer := 0; k integer; d date; z date;
begin
  if not pg_try_advisory_xact_lock(hashtext('donut_money_refresh')) then return 0; end if;
  perform donut_kinds_add(); perform donut_menu_prices_make();
  select max(day) into z from ct_items_day;
  if p_from is not null then select array_agg(g::date order by g) into v from generate_series(p_from::timestamp, coalesce(p_to, p_from)::timestamp, interval '1 day') g;
  else
    select array_agg(h.day order by h.day) into v from (select i.day, count(distinct i.location_code) n from ct_items_day i where i.day > z - 45 and i.location_code <> '000000' group by 1) h
      left join (select m.day, count(*) n, count(ck) c from donut_money_days m where m.day > z - 45 group by 1) s on s.day = h.day
      left join (select a.day, count(distinct a.location_code) n from ct_addons_hour a where a.day > z - 45 group by 1) a on a.day = h.day
      where s.n is distinct from h.n or coalesce(a.n, 0) > coalesce(s.c, 0) or h.day > z - 3;
  end if;
  foreach d in array coalesce(v, '{}') loop
    with b as materialized (
      select i.location_code c, i.item, i.qty q, i.amount a,
        case when i.item ~ '^999' then case when i.item ~ 'LR5149' or i.item ~* 'free (classic )?donut' then 'ofd' when i.item ~ 'LR5150' or i.item ~* 'free 3 ?ct' then 'ofm' end
             when i.item ~* 'specialty donut \$' then 'dup' when i.item = '1 Specialty Donut' then 'ds'
             when i.item ~ '^(1|6|12) Donuts?$' then 'd' || substring(i.item from '^\d+') when i.item ~ '^(1|3|5|10|25|50) Munchkins?$' then 'm' || substring(i.item from '^\d+')
             when p.grp = 'Munchkins' then 'mx' when p.grp = 'Donuts' and i.item ~* 'coffee roll|fritter' then 'f' when p.grp = 'Donuts' and i.item ~* '^"?x?[DF][- ]' then 'd1' when p.grp = 'Donuts' then 'dx' end w,
        coalesce(p.pieces, 1) pcs
      from ct_items_day i left join lateral register_pieces(i.item, i.amount) p on true
      where i.day = d and i.location_code <> '000000' and (i.item ~* 'donut|munchkin|LR5149|LR5150|free 3 ?ct' or i.item ~* '^"?x?[DF][- ]')),
    g as (select i.location_code c, sum(i.amount) net from ct_items_day i where i.day = d and i.location_code <> '000000' group by 1),
    -- pieces at the delivery price: that price is a quarter above the menu's, so the dollars over the menu say how many. Left out where they don't come to a whole number
    ap as (select q.c, sum(x * pcs) filter (where w like 'd%') apd, sum(q * pcs) filter (where w like 'd%') apdn, sum(x * pcs) filter (where w like 'm%') apm, sum(q * pcs) filter (where w like 'm%') apmn
      from (select b.c, b.w, b.q, b.pcs, round((b.a - b.q * m.price) / (0.25 * m.price)) x, (b.a - b.q * m.price) / (0.25 * m.price) y from b join donut_menu_prices m on m.location_code = b.c and m.item = b.item and abs(m.upto - d) <= 45 where b.w ~ '^[dm]\d' and b.q > 0) q
      where x between 0 and q.q and abs(x - y) <= 0.3 group by 1),
    r as (select c, sum(q) filter (where w = 'd1') d1q, sum(a) filter (where w = 'd1') d1a, sum(q) filter (where w = 'ds') dsq, sum(a) filter (where w = 'ds') dsa, sum(q) filter (where w = 'd6') d6q, sum(a) filter (where w = 'd6') d6a, sum(q) filter (where w = 'd12') d12q, sum(a) filter (where w = 'd12') d12a,
        sum(q * pcs) filter (where w = 'dx') dxp, sum(a) filter (where w = 'dx') dxa, sum(a) filter (where w = 'dup') dup, sum(q) filter (where w = 'f') fq, sum(a) filter (where w = 'f') fa,
        sum(q) filter (where w = 'm1') m1q, sum(a) filter (where w = 'm1') m1a, sum(q) filter (where w = 'm3') m3q, sum(a) filter (where w = 'm3') m3a, sum(q) filter (where w = 'm5') m5q, sum(a) filter (where w = 'm5') m5a, sum(q) filter (where w = 'm10') m10q, sum(a) filter (where w = 'm10') m10a,
        sum(q) filter (where w = 'm25') m25q, sum(a) filter (where w = 'm25') m25a, sum(q) filter (where w = 'm50') m50q, sum(a) filter (where w = 'm50') m50a, sum(q * pcs) filter (where w = 'mx') mxp, sum(a) filter (where w = 'mx') mxa,
        sum(q) filter (where w = 'ofd') ofd, -sum(a) filter (where w = 'ofd') ofda, 3 * sum(q) filter (where w = 'ofm') ofm, -sum(a) filter (where w = 'ofm') ofma from b group by 1),
    e as (
      select o.location_code c, 'kitchen' src, sum(o.invoiced) filter (where o.category in ('Donuts', 'Donuts: Custom')) dd, sum(o.invoiced * o.unit_price) filter (where o.category in ('Donuts', 'Donuts: Custom')) dc,
        sum(o.invoiced) filter (where o.category = 'Fancies') fd, sum(o.invoiced * o.unit_price) filter (where o.category = 'Fancies') fc, sum(o.invoiced) filter (where o.category = 'Munchkins') md, sum(o.invoiced * o.unit_price) filter (where o.category = 'Munchkins') mc
      from sup_order_lines o where o.day = d group by 1
      union all
      select x.location_code, 'bills', sum(x.qty_billed * coalesce(x.pack_units, 1)) filter (where k.kind = 'donut'), sum(x.qty_billed * x.price_billed) filter (where k.kind = 'donut'), sum(x.qty_billed * coalesce(x.pack_units, 1)) filter (where k.kind = 'fancy'), sum(x.qty_billed * x.price_billed) filter (where k.kind = 'fancy'),
        sum(x.qty_billed * coalesce(x.pack_units, 1)) filter (where k.kind = 'munchkin'), sum(x.qty_billed * x.price_billed) filter (where k.kind = 'munchkin')
      from ct_order_lines x join donut_kinds k on k.vendor_item = x.vendor_item where x.invoice_date = d and x.vendor_code = 'SUP' and not exists (select 1 from sup_stores s where s.code = x.location_code)
        and not exists (select 1 from ct_orders o where o.id = x.order_id and o.status = 4) group by 1),
    h as (select a.location_code c, sum(a.checks) ck, sum(a.donut) ckd, sum(a.drink_donut) ckdd from ct_addons_hour a where a.day = d group by 1)
    insert into donut_money_days as t (location_code, day, src, ok, dd, dc, fd, fc, md, mc, d1q, d1a, dsq, dsa, d6q, d6a, d12q, d12a, dxp, dxa, dup, fq, fa, m1q, m1a, m3q, m3a, m5q, m5a, m10q, m10a, m25q, m25a, m50q, m50a, mxp, mxa, ofd, ofda, ofm, ofma, apd, apdn, apm, apmn, ck, ckd, ckdd, made_at)
    select g.c, d, coalesce(e.src, case when exists (select 1 from sup_stores s where s.code = g.c) then 'kitchen' else 'bills' end), coalesce(abs(g.net - s.net) <= 0.02 * greatest(s.net, 1), true),
      coalesce(e.dd, 0), coalesce(e.dc, 0), coalesce(e.fd, 0), coalesce(e.fc, 0), coalesce(e.md, 0), coalesce(e.mc, 0), coalesce(r.d1q, 0), coalesce(r.d1a, 0), coalesce(r.dsq, 0), coalesce(r.dsa, 0), coalesce(r.d6q, 0), coalesce(r.d6a, 0), coalesce(r.d12q, 0), coalesce(r.d12a, 0), coalesce(r.dxp, 0), coalesce(r.dxa, 0), coalesce(r.dup, 0), coalesce(r.fq, 0), coalesce(r.fa, 0),
      coalesce(r.m1q, 0), coalesce(r.m1a, 0), coalesce(r.m3q, 0), coalesce(r.m3a, 0), coalesce(r.m5q, 0), coalesce(r.m5a, 0), coalesce(r.m10q, 0), coalesce(r.m10a, 0), coalesce(r.m25q, 0), coalesce(r.m25a, 0), coalesce(r.m50q, 0), coalesce(r.m50a, 0), coalesce(r.mxp, 0), coalesce(r.mxa, 0),
      coalesce(r.ofd, 0), coalesce(r.ofda, 0), coalesce(r.ofm, 0), coalesce(r.ofma, 0), ap.apd, ap.apdn, ap.apm, ap.apmn, h.ck, h.ckd, h.ckdd, now()
    from g left join r on r.c = g.c left join e on e.c = g.c left join ap on ap.c = g.c left join h on h.c = g.c left join ct_sales_day s on s.location_code = g.c and s.day = d
    on conflict (location_code, day) do update set src = excluded.src, ok = excluded.ok, dd = excluded.dd, dc = excluded.dc, fd = excluded.fd, fc = excluded.fc, md = excluded.md, mc = excluded.mc, d1q = excluded.d1q, d1a = excluded.d1a, dsq = excluded.dsq, dsa = excluded.dsa, d6q = excluded.d6q, d6a = excluded.d6a,
      d12q = excluded.d12q, d12a = excluded.d12a, dxp = excluded.dxp, dxa = excluded.dxa, dup = excluded.dup, fq = excluded.fq, fa = excluded.fa, m1q = excluded.m1q, m1a = excluded.m1a, m3q = excluded.m3q, m3a = excluded.m3a, m5q = excluded.m5q, m5a = excluded.m5a, m10q = excluded.m10q, m10a = excluded.m10a,
      m25q = excluded.m25q, m25a = excluded.m25a, m50q = excluded.m50q, m50a = excluded.m50a, mxp = excluded.mxp, mxa = excluded.mxa, ofd = excluded.ofd, ofda = excluded.ofda, ofm = excluded.ofm, ofma = excluded.ofma, apd = excluded.apd, apdn = excluded.apdn, apm = excluded.apm, apmn = excluded.apmn, ck = excluded.ck, ckd = excluded.ckd, ckdd = excluded.ckdd, made_at = excluded.made_at;
    get diagnostics k = row_count; n := n + k;
  end loop;
  return n;
end $$;
revoke all on function public.donut_kinds_add(), public.donut_menu_prices_make(), public.donut_money_refresh(date, date) from public, anon, authenticated;
grant execute on function public.donut_kinds_add(), public.donut_menu_prices_make(), public.donut_money_refresh(date, date) to service_role;
