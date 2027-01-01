-- Any stretch of days on Labor, Buying and Donuts (branch period-ops). This file: three small day tables, so that a stretch of any length adds up quickly.
--   ct_food_day          what each store was billed on each bill date, split the same way food_month_refresh() splits a month
--   donut_sell_days      one row a donut kitchen store and day with register items on file: delivered, and rung up by kind of button
--   donut_sell_buttons   the register buttons behind it
-- Filled by the two functions below, never by hand, and kept in step by two timers. Nothing is taken out of any table.
create table if not exists public.ct_food_day (
  location_code text not null, day date not null, bills integer not null default 0, purchases numeric not null default 0, distributor numeric not null default 0, kitchen numeric not null default 0, others numeric not null default 0,
  lines integer not null default 0, food numeric not null default 0, paper numeric not null default 0, premium numeric not null default 0, other numeric not null default 0, unknown numeric not null default 0,
  refreshed_at timestamptz not null default now(), primary key (location_code, day));
create index if not exists ct_food_day_day on public.ct_food_day (day);
alter table public.ct_food_day enable row level security; revoke all on public.ct_food_day from public, anon, authenticated;

create table if not exists public.donut_sell_days (
  location_code text not null, day date not null, dd numeric, dc numeric, md numeric, mc numeric, fd numeric, fc numeric, dk integer, mk integer, chg numeric,
  net numeric, ds numeric, da numeric, ms numeric, ma numeric, fs numeric, fa numeric, dob numeric, doa numeric, mob numeric, moa numeric, dof numeric, dofa numeric, mof numeric, mofa numeric,
  made_at timestamptz not null default now(), primary key (location_code, day));
create index if not exists donut_sell_days_day on public.donut_sell_days (day);
alter table public.donut_sell_days enable row level security; revoke all on public.donut_sell_days from public, anon, authenticated;

create table if not exists public.donut_sell_buttons (
  location_code text not null, day date not null, item text not null, kind text not null, pcs numeric, qty numeric not null default 0, amount numeric not null default 0, made_at timestamptz not null default now(), primary key (location_code, day, item));
create index if not exists donut_sell_buttons_day on public.donut_sell_buttons (day);
alter table public.donut_sell_buttons enable row level security; revoke all on public.donut_sell_buttons from public, anon, authenticated;

-- One month of bills, a row a store and bill date. The same bills, the same lines and the same split as food_month_refresh(), so a whole month adds up to ct_food_month
create or replace function public.food_day_refresh(p_month date) returns integer language plpgsql security definer set search_path to 'public' set enable_nestloop to 'off' as $$
declare a date := date_trunc('month', p_month)::date; z date := (date_trunc('month', p_month) + interval '1 month')::date; n int;
begin
  with st as (select code from ct_locations where code <> '000000'),
  grp as (select product_number, case when max(category) ilike '%food cogs%' then 'food' when max(category) ilike '%paper cogs%' then 'paper' when max(category) ilike '%premium cogs%' then 'premium' else 'other' end g from ct_stock group by 1),
  b as (select o.location_code c, o.invoice_date d, count(*) bills, sum(o.total) t, sum(o.total) filter (where o.vendor_code = 'NDCP') dist, sum(o.total) filter (where o.vendor_code = 'SUP') kit, sum(o.total) filter (where o.vendor_code is null or o.vendor_code not in ('NDCP', 'SUP')) oth
        from ct_orders o join st on st.code = o.location_code where o.invoice_date >= a and o.invoice_date < z and coalesce(o.status, 0) <> 4 group by 1, 2),
  l as (select x.location_code c, x.invoice_date d, count(*) lines, sum(x.amount) filter (where g.g = 'food') food, sum(x.amount) filter (where g.g = 'paper') paper, sum(x.amount) filter (where g.g = 'premium') premium,
               sum(x.amount) filter (where g.g = 'other') other, sum(x.amount) filter (where g.g is null) unknown
        from ct_order_lines x join st on st.code = x.location_code left join grp g on g.product_number = x.product_number
        where x.invoice_date >= a and x.invoice_date < z and x.order_id not in (select o.id from ct_orders o where o.status = 4 and o.invoice_date >= a and o.invoice_date < z) group by 1, 2)
  insert into ct_food_day as f (location_code, day, bills, purchases, distributor, kitchen, others, lines, food, paper, premium, other, unknown, refreshed_at)
  select coalesce(b.c, l.c), coalesce(b.d, l.d), coalesce(b.bills, 0), coalesce(b.t, 0), coalesce(b.dist, 0), coalesce(b.kit, 0), coalesce(b.oth, 0), coalesce(l.lines, 0), coalesce(l.food, 0), coalesce(l.paper, 0), coalesce(l.premium, 0), coalesce(l.other, 0), coalesce(l.unknown, 0), now()
  from b full join l on l.c = b.c and l.d = b.d
  on conflict (location_code, day) do update set bills = excluded.bills, purchases = excluded.purchases, distributor = excluded.distributor, kitchen = excluded.kitchen, others = excluded.others, lines = excluded.lines,
    food = excluded.food, paper = excluded.paper, premium = excluded.premium, other = excluded.other, unknown = excluded.unknown, refreshed_at = excluded.refreshed_at;
  get diagnostics n = row_count;
  -- a bill that moved to another date leaves its old date at zero
  update ct_food_day f set bills = 0, purchases = 0, distributor = 0, kitchen = 0, others = 0, lines = 0, food = 0, paper = 0, premium = 0, other = 0, unknown = 0, refreshed_at = now()
  where f.day >= a and f.day < z and f.refreshed_at < now() and (f.bills > 0 or f.lines > 0);
  return n;
end $$;
-- The months whose monthly row was worked out again since the days were: nothing to do most hours
create or replace function public.food_day_sync() returns integer language plpgsql security definer set search_path to 'public' as $$
declare m date; n int := 0;
begin
  for m in select f.month from (select month, max(refreshed_at) r from ct_food_month group by 1) f left join (select date_trunc('month', day)::date as mon, max(refreshed_at) r from ct_food_day group by 1) d on d.mon = f.month
           where d.r is null or d.r < f.r order by 1 desc loop n := n + food_day_refresh(m); end loop;
  return n;
end $$;

-- Delivered next to rung up, a row a store and day. The reading of the register's names is taken word for word from sellthrough2_make(), so the two can't differ.
-- p_days: work the last so many days out again. Besides those, every day with items on file at more or fewer stores than it has here
do $do$
declare f text := pg_get_functiondef('public.sellthrough2_make()'::regprocedure); a int; b int; part text; d0 constant text := 'from sup_order_lines group by 1, 2),'; r0 constant text := 'and i.day between rng.a and rng.z)';
begin
  a := position('  d as (' in f); b := position('  -- what is left after every button' in f);
  if a = 0 or b <= a then raise exception 'sellthrough2_make is not the one this file was written for'; end if;
  part := substring(f from a for b - a);
  if (length(part) - length(replace(part, d0, ''))) <> length(d0) or (length(part) - length(replace(part, r0, ''))) <> length(r0) then raise exception 'sellthrough2_make reads its days another way now'; end if;
  part := replace(part, d0, 'from sup_order_lines where day in (select day from want) group by 1, 2),');
  part := replace(part, r0, 'and i.day in (select day from want))');
  part := replace(part, 'from ct_items_day i, rng where', 'from ct_items_day i where');
  part := regexp_replace(part, ',\s*$', '');
  execute $f$create or replace function public.donut_sell_refresh(p_days integer default 0) returns integer language plpgsql security definer set search_path to 'public' as $b$
declare n integer;
begin
  with have as (select day, count(distinct location_code) n from ct_items_day where location_code in (select code from sup_stores) group by 1),
  want as materialized (select h.day from have h left join (select day, count(*) n from donut_sell_days group by 1) s on s.day = h.day where s.n is distinct from h.n or h.day > (select max(day) from have) - p_days),
$f$ || part || $f$,
  w1 as (insert into donut_sell_days as t (location_code, day, dd, dc, md, mc, fd, fc, dk, mk, chg, net, ds, da, ms, ma, fs, fa, dob, doa, mob, moa, dof, dofa, mof, mofa, made_at)
    select gd.location_code, gd.day, coalesce(j0.dd, 0), coalesce(j0.dc, 0), coalesce(j0.md, 0), coalesce(j0.mc, 0), coalesce(j0.fd, 0), coalesce(j0.fc, 0), j0.dk, j0.mk, coalesce(j0.chg, 0), gd.net,
      g.ds, g.da, g.ms, g.ma, g.fs, g.fa, g.dob, g.doa, g.mob, g.moa, g.dof, g.dofa, g.mof, g.mofa, now()
    from gd join g on g.location_code = gd.location_code and g.day = gd.day left join j0 on j0.location_code = gd.location_code and j0.day = gd.day
    on conflict (location_code, day) do update set dd = excluded.dd, dc = excluded.dc, md = excluded.md, mc = excluded.mc, fd = excluded.fd, fc = excluded.fc, dk = excluded.dk, mk = excluded.mk, chg = excluded.chg, net = excluded.net,
      ds = excluded.ds, da = excluded.da, ms = excluded.ms, ma = excluded.ma, fs = excluded.fs, fa = excluded.fa, dob = excluded.dob, doa = excluded.doa, mob = excluded.mob, moa = excluded.moa, dof = excluded.dof, dofa = excluded.dofa,
      mof = excluded.mof, mofa = excluded.mofa, made_at = excluded.made_at returning 1),
  w2 as (insert into donut_sell_buttons as t (location_code, day, item, kind, pcs, qty, amount, made_at)
    select location_code, day, item, max(kind), max(pcs), sum(qty), sum(amount), now() from b group by 1, 2, 3
    on conflict (location_code, day, item) do update set kind = excluded.kind, pcs = excluded.pcs, qty = excluded.qty, amount = excluded.amount, made_at = excluded.made_at returning 1)
  select count(*) into n from w1;
  -- a button that is gone from a day read again stays, at zero
  update donut_sell_buttons t set qty = 0, amount = 0, made_at = now() where t.qty <> 0 and t.made_at < now() and exists (select 1 from donut_sell_days s where s.location_code = t.location_code and s.day = t.day and s.made_at = now());
  return n;
end $b$ $f$;
end $do$;

revoke all on function public.food_day_refresh(date), public.food_day_sync(), public.donut_sell_refresh(integer) from public, anon, authenticated;
grant execute on function public.food_day_refresh(date), public.food_day_sync(), public.donut_sell_refresh(integer) to service_role;
