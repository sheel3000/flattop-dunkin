-- Day tables behind Donuts and month sums behind Prices, so any stretch of days adds up in well under a second (branch period-ops). New tables and functions only.
--   donut_kitchen_days      one row a store and day of donut orders: the standing order, what was changed, what came, what it cost, and how many kinds of each
--   donut_kitchen_products  one row a day, product and price
--   ct_price_month          what each store paid for each vendor item, a month at a time (qty and dollars). A stretch takes its whole months from here and the days at its ends from the bills
-- Filled by period_days_sync(), never by hand. Nothing is taken out of any table: a row that is gone at the source goes to zero.
create table if not exists public.donut_kitchen_days (
  location_code text not null, day date not null, pend integer not null default 0, standing numeric not null default 0, up numeric not null default 0, down numeric not null default 0, kitchen numeric not null default 0, ordered numeric not null default 0,
  units numeric not null default 0, dollars numeric not null default 0, lines integer not null default 0, changed integer not null default 0, dd numeric not null default 0, dc numeric not null default 0, md numeric not null default 0, mc numeric not null default 0,
  dk integer not null default 0, dp integer not null default 0, fk integer not null default 0, fp integer not null default 0, mk integer not null default 0, mp integer not null default 0, made_at timestamptz not null default now(), primary key (location_code, day));
comment on table public.donut_kitchen_days is 'dk, fk, mk: lines of donuts, fancies and Munchkins that came; dp, fp, mp: those of them that were one pack (12, 6, 120) or less';
create index if not exists donut_kitchen_days_day on public.donut_kitchen_days (day);
alter table public.donut_kitchen_days enable row level security; revoke all on public.donut_kitchen_days from public, anon, authenticated;
create table if not exists public.donut_kitchen_products (
  day date not null, product text not null, category text not null default '', unit_price numeric not null default 0, units numeric not null default 0, total numeric not null default 0, lines integer not null default 0, stores integer not null default 0, made_at timestamptz not null default now(), primary key (day, product, category, unit_price));
alter table public.donut_kitchen_products enable row level security; revoke all on public.donut_kitchen_products from public, anon, authenticated;
create table if not exists public.ct_price_month (
  month date not null, location_code text not null, vendor_code text not null, vendor_item text not null, package text not null default '', product_number text, qty numeric not null default 0, amount numeric not null default 0, made_at timestamptz not null default now(), primary key (month, location_code, vendor_code, vendor_item, package));
alter table public.ct_price_month enable row level security; revoke all on public.ct_price_month from public, anon, authenticated;

-- The days whose orders were read again since they were added up here
create or replace function public.donut_kitchen_refresh() returns integer language plpgsql security definer set search_path to 'public' as $$
declare v date[]; n integer;
begin
  select array_agg(s.day) into v from (select day, max(loaded_at) l from sup_order_lines group by 1) s left join (select day, max(made_at) m from donut_kitchen_days group by 1) k on k.day = s.day where k.m is null or k.m < s.l;
  if v is null then return 0; end if;
  insert into donut_kitchen_days as t (location_code, day, pend, standing, up, down, kitchen, ordered, units, dollars, lines, changed, dd, dc, md, mc, dk, dp, fk, fp, mk, mp, made_at)
  select location_code, day, count(*) filter (where status <> 'Invoiced'), coalesce(sum(starting), 0), coalesce(sum(cust_adj) filter (where cust_adj > 0), 0), coalesce(-sum(cust_adj) filter (where cust_adj < 0), 0), coalesce(sum(sup_adj), 0), coalesce(sum(ordered), 0),
    coalesce(sum(invoiced), 0), coalesce(sum(invoiced * unit_price), 0), count(*), count(*) filter (where cust_adj <> 0),
    coalesce(sum(invoiced) filter (where category in ('Donuts', 'Donuts: Custom', 'Fancies')), 0), coalesce(sum(invoiced * unit_price) filter (where category in ('Donuts', 'Donuts: Custom', 'Fancies')), 0), coalesce(sum(invoiced) filter (where category = 'Munchkins'), 0), coalesce(sum(invoiced * unit_price) filter (where category = 'Munchkins'), 0),
    count(*) filter (where category in ('Donuts', 'Donuts: Custom') and invoiced > 0), count(*) filter (where category in ('Donuts', 'Donuts: Custom') and invoiced > 0 and invoiced <= 12), count(*) filter (where category = 'Fancies' and invoiced > 0), count(*) filter (where category = 'Fancies' and invoiced > 0 and invoiced <= 6),
    count(*) filter (where category = 'Munchkins' and invoiced > 0), count(*) filter (where category = 'Munchkins' and invoiced > 0 and invoiced <= 120), now()
  from sup_order_lines where day = any (v) group by 1, 2
  on conflict (location_code, day) do update set pend = excluded.pend, standing = excluded.standing, up = excluded.up, down = excluded.down, kitchen = excluded.kitchen, ordered = excluded.ordered, units = excluded.units, dollars = excluded.dollars, lines = excluded.lines, changed = excluded.changed,
    dd = excluded.dd, dc = excluded.dc, md = excluded.md, mc = excluded.mc, dk = excluded.dk, dp = excluded.dp, fk = excluded.fk, fp = excluded.fp, mk = excluded.mk, mp = excluded.mp, made_at = excluded.made_at;
  get diagnostics n = row_count;
  update donut_kitchen_days set pend = 0, standing = 0, up = 0, down = 0, kitchen = 0, ordered = 0, units = 0, dollars = 0, lines = 0, changed = 0, dd = 0, dc = 0, md = 0, mc = 0, dk = 0, dp = 0, fk = 0, fp = 0, mk = 0, mp = 0, made_at = now() where day = any (v) and made_at < now();
  insert into donut_kitchen_products as t (day, product, category, unit_price, units, total, lines, stores, made_at)
  select day, coalesce(product, 'Not named'), coalesce(category, ''), coalesce(unit_price, 0), coalesce(sum(invoiced), 0), coalesce(sum(invoiced * unit_price), 0), count(*), count(distinct location_code), now() from sup_order_lines where day = any (v) group by 1, 2, 3, 4
  on conflict (day, product, category, unit_price) do update set units = excluded.units, total = excluded.total, lines = excluded.lines, stores = excluded.stores, made_at = excluded.made_at;
  update donut_kitchen_products set units = 0, total = 0, lines = 0, stores = 0, made_at = now() where day = any (v) and made_at < now();
  return n;
end $$;

-- One month of bills: what each store paid for each item
create or replace function public.price_month_refresh(p_month date) returns integer language plpgsql security definer set search_path to 'public' as $$
declare a date := date_trunc('month', p_month)::date; z date := (date_trunc('month', p_month) + interval '1 month')::date; n integer;
begin
  insert into ct_price_month as t (month, location_code, vendor_code, vendor_item, package, product_number, qty, amount, made_at)
  select a, x.location_code, coalesce(x.vendor_code, ''), x.vendor_item, coalesce(x.package, ''), max(x.product_number), sum(x.qty_billed), sum(x.qty_billed * x.price_billed), now()
  from ct_order_lines x join ct_locations s on s.code = x.location_code and s.code <> '000000' where x.invoice_date >= a and x.invoice_date < z and x.qty_billed > 0 and x.price_billed > 0 and x.vendor_item is not null group by 2, 3, 4, 5
  on conflict (month, location_code, vendor_code, vendor_item, package) do update set product_number = excluded.product_number, qty = excluded.qty, amount = excluded.amount, made_at = excluded.made_at;
  get diagnostics n = row_count;
  update ct_price_month set qty = 0, amount = 0, made_at = now() where month = a and made_at < now() and qty <> 0;
  return n;
end $$;

-- All of it, a little at a time: two months of prices a run, and nothing at all when nothing is new
create or replace function public.period_days_sync() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare m date; f integer; k integer; s integer; p integer := 0;
begin
  f := food_day_sync(); k := donut_kitchen_refresh(); s := donut_sell_refresh(case when k > 0 then 7 else 0 end);
  for m in select x.month from (select month, max(refreshed_at) r from ct_food_month group by 1) x left join (select month, max(made_at) r from ct_price_month group by 1) d on d.month = x.month where d.r is null or d.r < x.r order by 1 desc limit 2 loop p := p + price_month_refresh(m); end loop;
  return jsonb_build_object('food', f, 'kitchen', k, 'register', s, 'prices', p);
end $$;
revoke all on function public.donut_kitchen_refresh(), public.price_month_refresh(date), public.period_days_sync() from public, anon, authenticated;
grant execute on function public.donut_kitchen_refresh(), public.price_month_refresh(date), public.period_days_sync() to service_role;
-- At a quarter past every hour. The last run before the morning page views is the one after the night's reads
select cron.schedule('period-days', '15 * * * *', 'select public.period_days_sync()');
