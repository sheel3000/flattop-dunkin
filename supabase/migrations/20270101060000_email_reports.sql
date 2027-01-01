-- Applied Dec 31, 2026, 9:21 PM Central (migration email_reports), after the approval card was answered. Everything below this line is what was applied, and the two functions have the same md5 as the database.
-- Email reports for Flattop for Dunkin': who gets the daily and weekly emails, the master switch, a log of what was sent,
-- and the two reads the emails are drawn from. Additive only: nothing existing is changed or dropped.
-- Only the email-reports edge function (service role) touches any of it: row security is on with no policies, and the two
-- functions can be run by the service role alone (they answer for every store and check no sign-in themselves).

-- ---------- tables
create table if not exists public.email_settings (
  id int primary key default 1 check (id = 1),
  sending_on boolean not null default false,             -- the master switch: nothing real is sent while this is off
  from_name text not null default 'Flattop Reports',
  from_email text not null default 'reports@flattop.ai',
  reply_to text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.email_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.email_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reports boolean not null default false,                -- the daily email, and the weekly one on Mondays
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- No address is kept here: the person is known by user_id only.
create table if not exists public.email_log (
  id bigserial primary key,
  user_id uuid,
  kind text not null check (kind in ('daily', 'weekly')),
  report_date date not null,                             -- the day the daily is about, or the Sunday that ends the week
  subject text,
  test boolean not null default false,
  status text not null check (status in ('sent', 'failed')),
  provider_id text,
  error text,
  created_at timestamptz not null default now()
);
-- one real email per person, kind and report date
create unique index if not exists email_log_once on public.email_log (user_id, kind, report_date) where status = 'sent' and not test;
create index if not exists email_log_recent on public.email_log (created_at desc);

alter table public.email_settings enable row level security;
alter table public.email_prefs enable row level security;
alter table public.email_log enable row level security;
revoke all on public.email_settings, public.email_prefs, public.email_log from anon, authenticated;
revoke all on sequence public.email_log_id_seq from anon, authenticated;

-- ---------- the daily email's numbers
-- The day: the one asked for, or the latest complete day on file. A day is complete when it is over in Chicago and has sales
-- from at least nine in ten of the usual number of stores (the middle count of the fourteen days before it). Thanksgiving and
-- Christmas count with however many stores opened. Days on file after it that are not complete yet are listed in "skipped".
-- Every comparison is with the same weekday a week earlier, counting only stores with a number on both days.
-- Labor is compared the same way: only stores with clock-ins and sales on both days.
-- Transactions: ct_sales_day.checks, or the day's checks by hour when that is empty (the same rule as dunkin_years).
-- Over or short is only read for stores with a deposit entered for the day: without one Crunchtime shows the whole day's cash as short.
-- Donuts and Munchkins: the same buttons and kitchen categories as dunkin_sellthrough(). Change both together.
create or replace function public.email_daily_data(p_day date default null)
returns jsonb language sql stable security definer set search_path to 'public' as $fn$
with t as (select (now() at time zone 'America/Chicago')::date today),
days as (
  select a.day, count(*) filter (where a.net > 0) n
    from ct_sales_day a, t
   where a.location_code <> '000000' and a.day > coalesce(p_day, t.today) - 75 and a.day <= coalesce(p_day, t.today - 1)
   group by 1),
cand as (
  select a.day, a.n,
         (select percentile_cont(0.5) within group (order by b.n) from days b where b.day between a.day - 14 and a.day - 1 and b.n > 0) usual,
         (to_char(a.day, 'MM-DD') = '12-25' or (extract(month from a.day) = 11 and extract(dow from a.day) = 4 and extract(day from a.day) between 22 and 28)) holiday
    from days a where a.n > 0),
flag as (select c.day, c.n, c.usual, c.holiday, (c.day < t.today and (c.usual is null or c.n >= 0.9 * c.usual or c.holiday)) complete from cand c, t),
v as (select coalesce(p_day, (select max(f.day) from flag f, t where f.complete and f.day > t.today - 46)) d),
me as (select f.* from flag f, v where f.day = v.d),
nm as (select code c, name, city, state from ct_locations),
s as (
  select a.location_code c, a.net, a.voids, a.void_count, a.comps, a.over_short, a.deposits, a.loaded_at,
         coalesce(a.checks::numeric, (select sum(h.checks) from ct_hours_day h where h.location_code = a.location_code and h.day = a.day)::numeric) tx
    from ct_sales_day a, v where a.day = v.d and a.location_code <> '000000'),
p as (
  select a.location_code c, a.net,
         coalesce(a.checks::numeric, (select sum(h.checks) from ct_hours_day h where h.location_code = a.location_code and h.day = a.day)::numeric) tx
    from ct_sales_day a, v where a.day = v.d - 7 and a.location_code <> '000000'),
lb as (select b.location_code c, coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) hours, coalesce(b.ot_hours, 0) ot, coalesce(b.cost, 0) cost
         from ct_labor_day b, v where b.day = v.d and b.location_code <> '000000'),
lp as (select b.location_code c, coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) hours, coalesce(b.ot_hours, 0) ot, coalesce(b.cost, 0) cost
         from ct_labor_day b, v where b.day = v.d - 7 and b.location_code <> '000000'),
pair as (select s.c, s.net cur, p.net was, s.tx, p.tx ptx from s join p on p.c = s.c where s.net > 0 and p.net > 0),
lpair as (select lb.c, lb.hours, lb.ot, lb.cost, lp.hours phours, lp.ot pot, lp.cost pcost, pair.cur net, pair.was pnet from lb join lp on lp.c = lb.c join pair on pair.c = lb.c),
open_s as (select s.* from s where s.net > 0),
dep as (select s.* from s where s.net > 0 and coalesce(s.deposits, 0) <> 0),
dd as (
  select max(o.day) as day from sup_order_lines o, v
   where o.day <= v.d and o.day > v.d - 14 and o.category in ('Donuts', 'Donuts: Custom', 'Fancies', 'Munchkins') and coalesce(o.invoiced, 0) > 0
     and exists (select 1 from ct_items_day i where i.day = o.day and i.location_code = o.location_code)),
dl as (
  select o.location_code c, sum(o.invoiced) filter (where o.category in ('Donuts', 'Donuts: Custom', 'Fancies')) dd, sum(o.invoiced) filter (where o.category = 'Munchkins') md
    from sup_order_lines o, dd where o.day = dd.day group by 1),
rg as (
  select i.location_code c,
         sum(case i.item when '1 Donut' then i.qty when '6 Donuts' then 6 * i.qty when '12 Donuts' then 12 * i.qty when '1 Specialty Donut' then i.qty else 0 end) ds,
         sum(case i.item when '1 Munchkin' then i.qty when '3 Munchkins' then 3 * i.qty when '5 Munchkins' then 5 * i.qty when '10 Munchkins' then 10 * i.qty when '25 Munchkins' then 25 * i.qty when '50 Munchkins' then 50 * i.qty else 0 end) ms
    from ct_items_day i, dd where i.day = dd.day and i.location_code in (select code from sup_stores) group by 1),
j as (select dl.c, coalesce(dl.dd, 0) dd, coalesce(dl.md, 0) md, coalesce(rg.ds, 0) ds, coalesce(rg.ms, 0) ms from dl join rg on rg.c = dl.c where coalesce(dl.dd, 0) + coalesce(dl.md, 0) > 0)
select jsonb_build_object(
  'kind', 'daily', 'today', t.today, 'day', v.d, 'prev', v.d - 7, 'picked', p_day is not null,
  'on_file', (select count(*) from open_s) > 0,
  'complete', coalesce((select complete from me), false),
  'holiday', coalesce((select holiday from me), false),
  'usual', (select round(usual::numeric) from me),
  'skipped', (select coalesce(jsonb_agg(jsonb_build_object('day', f.day, 'stores', f.n, 'usual', round(f.usual::numeric)) order by f.day), '[]'::jsonb) from flag f where f.day > v.d and not f.complete),
  'stores_open', (select count(*) from ct_locations where active and code <> '000000'),
  'sales', jsonb_build_object(
    'stores', (select count(*) from open_s), 'net', (select round(sum(net), 2) from s),
    'prev_stores', (select count(*) from p where net > 0), 'prev_net', (select round(sum(net), 2) from p),
    'both', (select jsonb_build_object('stores', count(*), 'now', round(sum(cur), 2), 'was', round(sum(was), 2)) from pair)),
  'tx', jsonb_build_object(
    'stores', (select count(*) from open_s where tx > 0), 'tx', (select sum(tx) from open_s where tx > 0), 'net', (select round(sum(net), 2) from open_s where tx > 0),
    'prev_stores', (select count(*) from p where net > 0 and tx > 0),
    'both', (select jsonb_build_object('stores', count(*), 'now', sum(tx), 'was', sum(ptx), 'net_now', round(sum(cur), 2), 'net_was', round(sum(was), 2)) from pair where tx > 0 and ptx > 0)),
  'labor', jsonb_build_object(
    'stores', (select count(*) from lb), 'hours', (select round(sum(hours), 1) from lb), 'ot', (select round(sum(ot), 1) from lb), 'ot_stores', (select count(*) from lb where ot > 0),
    'cost', (select round(sum(cost), 2) from lb), 'net', (select round(sum(s.net), 2) from lb join s on s.c = lb.c where s.net > 0),
    'prev_stores', (select count(*) from lp),
    'both', (select jsonb_build_object('stores', count(*), 'hours', round(sum(hours), 1), 'hours_was', round(sum(phours), 1), 'ot', round(sum(ot), 1), 'ot_was', round(sum(pot), 1),
               'cost', round(sum(cost), 2), 'cost_was', round(sum(pcost), 2), 'net', round(sum(net), 2), 'net_was', round(sum(pnet), 2)) from lpair)),
  'up', (select coalesce(jsonb_agg(jsonb_build_object('name', nm.name, 'city', nm.city, 'now', round(q.cur, 2), 'was', round(q.was, 2), 'pct', round(100 * (q.cur / q.was - 1), 1)) order by q.cur / q.was desc), '[]'::jsonb)
           from (select * from pair where was >= 300 and cur > was order by cur / was desc limit 5) q left join nm on nm.c = q.c),
  'down', (select coalesce(jsonb_agg(jsonb_build_object('name', nm.name, 'city', nm.city, 'now', round(q.cur, 2), 'was', round(q.was, 2), 'pct', round(100 * (q.cur / q.was - 1), 1)) order by q.cur / q.was), '[]'::jsonb)
             from (select * from pair where was >= 300 and cur < was order by cur / was limit 5) q left join nm on nm.c = q.c),
  'movers_stores', (select count(*) from pair where was >= 300),
  'overtime', (select coalesce(jsonb_agg(jsonb_build_object('name', nm.name, 'city', nm.city, 'ot', round(q.ot, 1), 'hours', round(q.hours, 1)) order by q.ot desc), '[]'::jsonb)
                 from (select * from lb where ot > 0 order by ot desc limit 5) q left join nm on nm.c = q.c),
  'voids', jsonb_build_object(
    'total', (select round(sum(abs(coalesce(voids, 0))), 2) from s), 'count', (select sum(coalesce(void_count, 0)) from s), 'stores', (select count(*) from s where coalesce(voids, 0) <> 0),
    'middle', (select round((percentile_cont(0.5) within group (order by abs(coalesce(voids, 0))))::numeric, 2) from s),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('name', nm.name, 'city', nm.city, 'amount', round(abs(q.voids), 2), 'count', q.void_count, 'net', round(q.net, 2)) order by abs(q.voids) desc), '[]'::jsonb)
              from (select * from s where coalesce(voids, 0) <> 0 order by abs(voids) desc limit 5) q left join nm on nm.c = q.c)),
  'discounts', jsonb_build_object(
    'total', (select round(sum(coalesce(comps, 0)), 2) from open_s), 'net', (select round(sum(net), 2) from open_s),
    'middle_pct', (select round((percentile_cont(0.5) within group (order by 100 * coalesce(comps, 0) / net))::numeric, 1) from open_s),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('name', nm.name, 'city', nm.city, 'amount', round(q.comps, 2), 'pct', round(100 * q.comps / q.net, 1)) order by q.comps / q.net desc), '[]'::jsonb)
              from (select * from open_s where coalesce(comps, 0) > 0 order by comps / net desc limit 5) q left join nm on nm.c = q.c)),
  'cash', jsonb_build_object(
    'with_deposit', (select count(*) from dep), 'without', (select count(*) from open_s where coalesce(deposits, 0) = 0),
    'within5', (select count(*) from dep where abs(coalesce(over_short, 0)) < 5), 'net', (select round(sum(coalesce(over_short, 0)), 2) from dep),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('name', nm.name, 'city', nm.city, 'amount', round(q.over_short, 2)) order by abs(q.over_short) desc), '[]'::jsonb)
              from (select * from dep where abs(coalesce(over_short, 0)) >= 5 order by abs(over_short) desc limit 5) q left join nm on nm.c = q.c)),
  'donuts', (select case when (select day from dd) is null or count(*) = 0 then null else jsonb_build_object('day', (select day from dd), 'stores', count(*),
               'donuts_delivered', round(sum(j.dd)), 'donuts_rung', round(sum(j.ds)), 'munchkins_delivered', round(sum(j.md)), 'munchkins_rung', round(sum(j.ms))) end from j),
  'coverage', jsonb_build_object(
    'sales_read', (select max(loaded_at) from s),
    'sales_to', (select max(day) from flag where n > 0), 'labor_to', (select max(b.day) from ct_labor_day b where b.day <= v.d and b.day > v.d - 75),
    'tx_to', (select max(day) from (select max(h.day) as day from ct_hours_day h where h.day <= v.d and h.day > v.d - 75 union all select max(a.day) from ct_sales_day a where a.checks is not null and a.day <= v.d and a.day > v.d - 75) q),
    'items_to', (select max(i.day) from ct_items_day i where i.day <= v.d),
    'kitchen_to', (select max(o.day) from sup_order_lines o where o.day <= v.d), 'kitchen_stores', (select count(*) from sup_stores),
    'kitchen_invoice_to', (select max(invoice_date) from sup_invoices),
    'dcp_invoice_to', (select max(invoice_date) from dcp_invoices), 'dcp_stores', (select count(distinct location_code) from dcp_invoices where invoice_date > v.d - 35),
    'dcp_items_stores', (select count(distinct location_code) from dcp_item_history), 'dcp_items_to', (select max(to_day) from dcp_item_history)))
from v, t
$fn$;
revoke all on function public.email_daily_data(date) from public, anon, authenticated;
grant execute on function public.email_daily_data(date) to service_role;

-- ---------- the weekly email's numbers
-- The week: Monday to Sunday, ending on the Sunday on or before the day asked for (or before today in Chicago), next to the
-- week before it. Totals are of what is on file; "days" says how many stores had sales, checks and labor on each of the
-- fourteen days, so the email can tell when a comparison is not whole and say "Not in yet" instead.
-- Donut kitchen: Supplyit bills weekly, dated Saturday, for Sunday to Saturday. The bill dated inside the week is shown.
-- National DCP prices: the average paid per case in the latest period on file against the period before, for the stores
-- whose item history is on file (total divided by cases shipped, so a credit or a mixed case size reads as a price change).
-- Food cost: only from real bills and sales. Purchases billed Sunday to Saturday (the kitchen's own week, so the three
-- line up) by the donut kitchen and National DCP, over net sales for the same seven days, for the stores with both suppliers
-- on file. DCP credits come off; its healthcare and drop-ship bills are left out. Nothing is estimated for the other stores.
-- The line it is shown against is the owner's: 28 percent of net sales. It is the only target anywhere in the emails.
create or replace function public.email_weekly_data(p_end date default null)
returns jsonb language sql stable security definer set search_path to 'public' as $fn$
with t as (select (now() at time zone 'America/Chicago')::date today),
v0 as (select coalesce(p_end, t.today - 1) x from t),
v1 as (select (x - (extract(isodow from x)::int % 7)) e from v0),
v as (select e, e - 6 s, e - 7 pe, e - 13 ps, e - 1 fe, e - 7 fs from v1),
nm as (select code c, name, city, state from ct_locations),
sd as (
  select a.location_code c, a.day, a.net,
         coalesce(a.checks::numeric, (select sum(h.checks) from ct_hours_day h where h.location_code = a.location_code and h.day = a.day)::numeric) tx
    from ct_sales_day a, v where a.day between v.ps and v.e and a.location_code <> '000000' and a.net > 0),
ld as (
  select b.location_code c, b.day, coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) hours, coalesce(b.ot_hours, 0) ot, coalesce(b.cost, 0) cost,
         (select x.net from sd x where x.c = b.location_code and x.day = b.day) net
    from ct_labor_day b, v where b.day between v.ps and v.e and b.location_code <> '000000'),
wk as (
  select (sd.day >= v.s) cur, count(distinct sd.day) days, count(distinct sd.c) stores, round(sum(sd.net), 2) net,
         count(distinct sd.day) filter (where sd.tx > 0) tx_days, sum(sd.tx) filter (where sd.tx > 0) tx, round(sum(sd.net) filter (where sd.tx > 0), 2) tx_net
    from sd, v group by 1),
lw as (
  select (ld.day >= v.s) cur, count(distinct ld.day) days, count(distinct ld.c) stores, round(sum(ld.hours), 1) hours, round(sum(ld.ot), 1) ot, round(sum(ld.cost), 2) cost, round(sum(ld.net), 2) net
    from ld, v group by 1),
bs as (
  select sd.c, sum(sd.net) filter (where sd.day >= v.s) net, sum(sd.net) filter (where sd.day < v.s) pnet,
         count(*) filter (where sd.day >= v.s) days, count(*) filter (where sd.day < v.s) pdays,
         sum(sd.tx) filter (where sd.day >= v.s and sd.tx > 0) tx, sum(sd.tx) filter (where sd.day < v.s and sd.tx > 0) ptx,
         count(*) filter (where sd.day >= v.s and sd.tx > 0) tx_days, count(*) filter (where sd.day < v.s and sd.tx > 0) ptx_days
    from sd, v group by 1),
bl as (
  select ld.c, sum(ld.cost) filter (where ld.day >= v.s) cost, sum(ld.net) filter (where ld.day >= v.s) lnet, sum(ld.ot) filter (where ld.day >= v.s) ot, sum(ld.hours) filter (where ld.day >= v.s) hours,
         sum(ld.cost) filter (where ld.day < v.s) pcost, sum(ld.net) filter (where ld.day < v.s) plnet, sum(ld.ot) filter (where ld.day < v.s) pot,
         count(*) filter (where ld.day >= v.s) ldays, count(*) filter (where ld.day < v.s) pldays
    from ld, v group by 1),
ki as (select i.location_code c, i.invoice_date, i.total from sup_invoices i, v where i.invoice_date between v.ps and v.e),
kit as (select x.location_code c, x.invoice_date, x.item_type, x.description, x.value, x.order_date from sup_invoice_items x, v where x.invoice_date between v.ps and v.e),
hp as (select max(from_day) mx from dcp_item_history),
mv as (
  select a.location_code c, a.item, a.description, a.category, a.qty, round(b.total / b.qty, 2) was, round(a.total / a.qty, 2) cur, b.from_day wf, b.to_day wt
    from dcp_item_history a join dcp_item_history b on b.location_code = a.location_code and b.item = a.item
         and b.from_day = (select max(x.from_day) from dcp_item_history x where x.location_code = a.location_code and x.item = a.item and x.from_day < a.from_day)
   where a.from_day = (select mx from hp) and coalesce(a.qty, 0) > 0 and coalesce(b.qty, 0) > 0 and round(a.total / a.qty, 2) <> round(b.total / b.qty, 2)),
fk as (select i.location_code c, sum(i.total) amt from sup_invoices i, v where i.invoice_date between v.fs and v.fe group by 1),
fd as (
  select i.location_code c, sum(case when i.kind = 'Credit Memo' then -i.amount when i.order_type in ('Healthcare Order', 'Drop Ship') then 0 else i.amount end) amt
    from dcp_invoices i, v where i.invoice_date between v.fs and v.fe group by 1),
fon as (select distinct i.location_code c from dcp_invoices i, v where i.invoice_date between v.fe - 34 and v.fe),
fsl as (select a.location_code c, sum(a.net) net from ct_sales_day a, v where a.day between v.fs and v.fe and a.location_code <> '000000' and a.net > 0 group by 1),
ff as (
  select fsl.c, fsl.net, coalesce(fk.amt, 0) kitchen, coalesce(fd.amt, 0) dcp, (fk.c is not null) has_k, (fon.c is not null) has_d
    from fsl left join fk on fk.c = fsl.c left join fd on fd.c = fsl.c left join fon on fon.c = fsl.c)
select jsonb_build_object(
  'kind', 'weekly', 'today', t.today, 'start', v.s, 'end', v.e, 'prev_start', v.ps, 'prev_end', v.pe, 'picked', p_end is not null, 'over', v.e < t.today,
  'stores_open', (select count(*) from ct_locations where active and code <> '000000'),
  'days', (select jsonb_agg(jsonb_build_object('day', g.day::date,
             'stores', (select count(*) from sd where sd.day = g.day::date), 'tx_stores', (select count(*) from sd where sd.day = g.day::date and sd.tx > 0),
             'labor_stores', (select count(*) from ld where ld.day = g.day::date)) order by g.day)
             from generate_series(v.ps::timestamp, v.e::timestamp, interval '1 day') g(day)),
  'week', jsonb_build_object('sales', (select to_jsonb(w) - 'cur' from wk w where w.cur), 'labor', (select to_jsonb(l) - 'cur' from lw l where l.cur)),
  'before', jsonb_build_object('sales', (select to_jsonb(w) - 'cur' from wk w where not w.cur), 'labor', (select to_jsonb(l) - 'cur' from lw l where not l.cur)),
  'stores', (select coalesce(jsonb_agg(jsonb_build_object('name', nm.name, 'city', nm.city, 'state', nm.state,
               'net', round(bs.net, 2), 'pnet', round(bs.pnet, 2), 'days', bs.days, 'pdays', bs.pdays, 'tx', bs.tx, 'ptx', bs.ptx, 'tx_days', bs.tx_days, 'ptx_days', bs.ptx_days,
               'cost', round(bl.cost, 2), 'lnet', round(bl.lnet, 2), 'ot', round(bl.ot, 1), 'hours', round(bl.hours, 1), 'pcost', round(bl.pcost, 2), 'plnet', round(bl.plnet, 2), 'pot', round(bl.pot, 1),
               'ldays', coalesce(bl.ldays, 0), 'pldays', coalesce(bl.pldays, 0)) order by bs.net desc), '[]'::jsonb)
               from bs left join bl on bl.c = bs.c left join nm on nm.c = bs.c where bs.net > 0),
  'kitchen', jsonb_build_object(
    'latest', (select max(invoice_date) from sup_invoices), 'stores_on_login', (select count(*) from sup_stores),
    'week', (select case when count(*) = 0 then null else jsonb_build_object('invoice_date', max(ki.invoice_date), 'stores', count(distinct ki.c), 'total', round(sum(ki.total), 2),
               'from', (select min(kit.order_date) from kit where kit.invoice_date >= v.s and kit.item_type = 'Order'), 'to', (select max(kit.order_date) from kit where kit.invoice_date >= v.s and kit.item_type = 'Order'),
               'orders', (select round(sum(kit.value), 2) from kit where kit.invoice_date >= v.s and kit.item_type = 'Order'),
               'fees', (select coalesce(jsonb_agg(jsonb_build_object('name', q.description, 'total', round(q.tt, 2), 'stores', q.n) order by q.tt desc), '[]'::jsonb)
                          from (select kit.description, sum(kit.value) tt, count(distinct kit.c) n from kit where kit.invoice_date >= v.s and kit.item_type <> 'Order' group by 1) q)) end
               from ki where ki.invoice_date >= v.s),
    'before', (select case when count(*) = 0 then null else jsonb_build_object('invoice_date', max(ki.invoice_date), 'stores', count(distinct ki.c), 'total', round(sum(ki.total), 2),
               'orders', (select round(sum(kit.value), 2) from kit where kit.invoice_date < v.s and kit.item_type = 'Order'),
               'fees_total', (select round(sum(kit.value), 2) from kit where kit.invoice_date < v.s and kit.item_type <> 'Order')) end
               from ki where ki.invoice_date < v.s)),
  'dcp_prices', (select case when hp.mx is null then null else jsonb_build_object(
      'stores', (select count(distinct h.location_code) from dcp_item_history h where h.from_day = hp.mx),
      'store', (select min(coalesce(nm.name, h.location_code)) from dcp_item_history h left join nm on nm.c = h.location_code where h.from_day = hp.mx),
      'items', (select count(*) from dcp_item_history h where h.from_day = hp.mx),
      'now_from', hp.mx, 'now_to', (select max(h.to_day) from dcp_item_history h where h.from_day = hp.mx),
      'was_from', (select min(mv.wf) from mv), 'was_to', (select max(mv.wt) from mv),
      'up', (select count(*) from mv where mv.cur > mv.was), 'down', (select count(*) from mv where mv.cur < mv.was),
      'moves', (select coalesce(jsonb_agg(jsonb_build_object('name', q.description, 'category', q.category, 'was', q.was, 'now', q.cur, 'qty', q.qty) order by abs(q.cur - q.was) * q.qty desc), '[]'::jsonb)
                  from (select * from mv order by abs(mv.cur - mv.was) * mv.qty desc limit 8) q)) end from hp),
  'food', jsonb_build_object('from', v.fs, 'to', v.fe, 'line', 28,
    'sales_days', (select count(distinct a.day) from ct_sales_day a where a.day between v.fs and v.fe and a.location_code <> '000000' and a.net > 0),
    'kitchen_invoice', (select count(*) from fk) > 0, 'kitchen_latest', (select max(invoice_date) from sup_invoices),
    'stores_with_sales', (select count(*) from ff), 'no_kitchen', (select count(*) from ff where not ff.has_k), 'no_dcp', (select count(*) from ff where ff.has_k and not ff.has_d),
    'all', (select case when count(*) = 0 then null else jsonb_build_object('stores', count(*), 'net', round(sum(ff.net), 2), 'kitchen', round(sum(ff.kitchen), 2), 'dcp', round(sum(ff.dcp), 2)) end from ff where ff.has_k and ff.has_d),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('name', nm.name, 'city', nm.city, 'net', round(ff.net, 2), 'kitchen', round(ff.kitchen, 2), 'dcp', round(ff.dcp, 2),
                 'pct', round(100 * (ff.kitchen + ff.dcp) / ff.net, 1)) order by (ff.kitchen + ff.dcp) / ff.net desc), '[]'::jsonb)
                 from ff left join nm on nm.c = ff.c where ff.has_k and ff.has_d)),
  'coverage', jsonb_build_object(
    'sales_to', (select max(a.day) from ct_sales_day a where a.day < t.today and a.day > t.today - 75 and a.net > 0 and a.location_code <> '000000'),
    'labor_to', (select max(b.day) from ct_labor_day b where b.day < t.today and b.day > t.today - 75),
    'kitchen_stores', (select count(*) from sup_stores), 'kitchen_invoice_to', (select max(invoice_date) from sup_invoices),
    'dcp_invoice_to', (select max(invoice_date) from dcp_invoices), 'dcp_stores', (select count(distinct location_code) from dcp_invoices where invoice_date > v.e - 35),
    'dcp_items_stores', (select count(distinct location_code) from dcp_item_history), 'dcp_items_to', (select max(to_day) from dcp_item_history)))
from v, t
$fn$;
revoke all on function public.email_weekly_data(date) from public, anon, authenticated;
grant execute on function public.email_weekly_data(date) to service_role;
