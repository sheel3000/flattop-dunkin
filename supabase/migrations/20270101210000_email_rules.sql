-- The two emails' numbers follow the site's rules. Written and tested first in a rolled-back transaction.
-- Additive: no table is touched, both functions keep every field they had, service role only as before.
--   1. Labor's share of sales counts only stores and days with hours worked and at least $100 in sales (the rule of dunkin_labor_time), on both sides of a
--      comparison. 'cost' and 'net' under labor are for those. left_out says how many stores (weekly: store days) had sales or hours but not both.
--   2. Overtime counts only states where any is on file (by the data). Elsewhere it is null, never 0. ot_base: stores the count is out of. ot_states, ot_none.
--   3. Daily: donuts_offer and munchkins_offer, pieces free on an offer. They ring up as singles, so they are INSIDE donuts_alone and munchkins_alone, which
--      keep their meaning: the email takes them out to show what was paid.
--   4. Weekly: sdays, bdays (days at $100 or more, and those with hours too) by store, sal_stores and both_stores by day, the same for the week before.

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
-- states where overtime is on file at all (as dunkin_labor_time): one joins by itself once any of its stores has some
ots as (select distinct coalesce(l.state, 'No state') st from ct_locations l where l.code <> '000000' and exists (select 1 from ct_labor_day b where b.location_code = l.code and b.ot_hours > 0)),
la as (select b.location_code c, b.day, coalesce(nm.state, 'No state') st, coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) hours, coalesce(b.cost, 0) cost,
              case when coalesce(nm.state, 'No state') in (select st from ots) then coalesce(b.ot_hours, 0) end ot
         from ct_labor_day b cross join v left join nm on nm.c = b.location_code
        where b.day in (v.d, v.d - 7) and b.location_code <> '000000' and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0),
-- ok: hours worked and at least $100 in sales. Only these count in labor's share of sales
lb as (select la.*, s.net, coalesce(s.net >= 100, false) ok from la join v on la.day = v.d left join s on s.c = la.c),
lp as (select la.*, p.net, coalesce(p.net >= 100, false) ok from la join v on la.day = v.d - 7 left join p on p.c = la.c),
pair as (select s.c, s.net cur, p.net was, s.tx, p.tx ptx from s join p on p.c = s.c where s.net > 0 and p.net > 0),
lpair as (select lb.c, lb.hours, lb.ot, lb.cost, lp.hours phours, lp.ot pot, lp.cost pcost, lb.net, lp.net pnet from lb join lp on lp.c = lb.c where lb.ok and lp.ok),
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
         -- free on an offer: rung up as singles, with a discount line (999...) that takes the price off. Same names as sellthrough2_make()
         sum(i.qty) filter (where i.item ~ '^999' and (i.item ~ 'LR5149' or i.item ~* 'free (classic )?donut')) dof,
         3 * sum(i.qty) filter (where i.item ~ '^999' and not (i.item ~ 'LR5149' or i.item ~* 'free (classic )?donut') and (i.item ~ 'LR5150' or i.item ~* 'free 3 ?ct')) mof,
         sum(i.qty * k.pieces) filter (where k.grp = 'Donuts' and k.how = 'alone') da, sum(i.qty * k.pieces) filter (where k.grp = 'Donuts' and k.how = 'box') db, sum(i.qty * k.pieces) filter (where k.grp = 'Donuts' and k.how = 'combo') dc,
         sum(i.qty * k.pieces) filter (where k.grp = 'Munchkins' and k.how = 'alone') ma, sum(i.qty * k.pieces) filter (where k.grp = 'Munchkins' and k.how = 'box') mb, sum(i.qty * k.pieces) filter (where k.grp = 'Munchkins' and k.how = 'combo') mc,
         sum(i.qty) filter (where k.how = 'combo' and k.pieces is null) cu,
         sum(case i.item when '1 Donut' then i.qty when '6 Donuts' then 6 * i.qty when '12 Donuts' then 12 * i.qty when '1 Specialty Donut' then i.qty else 0 end) ds,
         sum(case i.item when '1 Munchkin' then i.qty when '3 Munchkins' then 3 * i.qty when '5 Munchkins' then 5 * i.qty when '10 Munchkins' then 10 * i.qty when '25 Munchkins' then 25 * i.qty when '50 Munchkins' then 50 * i.qty else 0 end) ms
    from ct_items_day i cross join dd left join lateral public.register_pieces(i.item, i.amount) k on i.item ~* 'donut|munchkin' or i.item ~* '^"?x?[DF][- ]'
   where i.day = dd.day and i.location_code in (select code from sup_stores) group by 1),
j as (select dl.c, coalesce(dl.dd, 0) dd, coalesce(dl.md, 0) md, coalesce(rg.ds, 0) ds, coalesce(rg.ms, 0) ms,
           coalesce(rg.da, 0) da, coalesce(rg.db, 0) db, coalesce(rg.dc, 0) dc, coalesce(rg.ma, 0) ma, coalesce(rg.mb, 0) mb, coalesce(rg.mc, 0) mc, coalesce(rg.cu, 0) cu, coalesce(rg.dof, 0) dof, coalesce(rg.mof, 0) mof
      from dl join rg on rg.c = dl.c where coalesce(dl.dd, 0) + coalesce(dl.md, 0) > 0)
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
    'ot_base', (select count(ot) from lb), 'ot_states', (select coalesce(jsonb_agg(distinct st), '[]'::jsonb) from lb where ot is not null), 'ot_none', (select coalesce(jsonb_agg(distinct st), '[]'::jsonb) from lb where ot is null),
    'cost', (select round(sum(cost), 2) from lb where ok), 'net', (select round(sum(net), 2) from lb where ok), 'share_stores', (select count(*) from lb where ok),
    'left_out', (select count(*) from open_s full join lb on lb.c = open_s.c where lb.ok is not true),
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
               'donuts_delivered', round(sum(j.dd)), 'donuts_rung', round(sum(j.ds)), 'munchkins_delivered', round(sum(j.md)), 'munchkins_rung', round(sum(j.ms)),
               'donuts_alone', round(sum(j.da)), 'donuts_boxes', round(sum(j.db)), 'donuts_combos', round(sum(j.dc)), 'donuts_left', round(sum(j.dd)) - round(sum(j.da)) - round(sum(j.db)) - round(sum(j.dc)),
               'munchkins_alone', round(sum(j.ma)), 'munchkins_boxes', round(sum(j.mb)), 'munchkins_combos', round(sum(j.mc)), 'munchkins_left', round(sum(j.md)) - round(sum(j.ma)) - round(sum(j.mb)) - round(sum(j.mc)),
               'donuts_offer', round(sum(j.dof)), 'munchkins_offer', round(sum(j.mof)),
               'combos_open', round(sum(j.cu))) end from j),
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
-- states where overtime is on file at all, as in email_daily_data
ots as (select distinct coalesce(l.state, 'No state') st from ct_locations l where l.code <> '000000' and exists (select 1 from ct_labor_day b where b.location_code = l.code and b.ot_hours > 0)),
-- a store day is here when hours were worked. ok: and it sold at least $100. Only these count in labor's share of sales
ld as (
  select q.*, coalesce(q.net >= 100, false) ok from (
    select b.location_code c, b.day, coalesce(nm.state, 'No state') st, coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) hours, coalesce(b.cost, 0) cost,
           case when coalesce(nm.state, 'No state') in (select st from ots) then coalesce(b.ot_hours, 0) end ot, sd.net
      from ct_labor_day b cross join v left join nm on nm.c = b.location_code left join sd on sd.c = b.location_code and sd.day = b.day
     where b.day between v.ps and v.e and b.location_code <> '000000' and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0) q),
-- store days with sales or hours, and how many of them did not have both
lo as (select (coalesce(sd.day, ld.day) >= v.s) cur, count(*) store_days, count(*) filter (where ld.ok is not true) left_out from sd full join ld on ld.c = sd.c and ld.day = sd.day cross join v group by 1),
wk as (
  select (sd.day >= v.s) cur, count(distinct sd.day) days, count(distinct sd.c) stores, round(sum(sd.net), 2) net,
         count(distinct sd.day) filter (where sd.tx > 0) tx_days, sum(sd.tx) filter (where sd.tx > 0) tx, round(sum(sd.net) filter (where sd.tx > 0), 2) tx_net
    from sd, v group by 1),
lw as (
  select (ld.day >= v.s) cur, count(distinct ld.day) days, count(distinct ld.c) stores, round(sum(ld.hours), 1) hours, round(sum(ld.ot), 1) ot,
         round(sum(ld.cost) filter (where ld.ok), 2) cost, round(sum(ld.net) filter (where ld.ok), 2) net,
         coalesce(jsonb_agg(distinct ld.st) filter (where ld.ot is not null), '[]'::jsonb) ot_states, coalesce(jsonb_agg(distinct ld.st) filter (where ld.ot is null), '[]'::jsonb) ot_none
    from ld, v group by 1),
bs as (
  select sd.c, sum(sd.net) filter (where sd.day >= v.s) net, sum(sd.net) filter (where sd.day < v.s) pnet,
         count(*) filter (where sd.day >= v.s) days, count(*) filter (where sd.day < v.s) pdays,
         count(*) filter (where sd.day >= v.s and sd.net >= 100) sdays, count(*) filter (where sd.day < v.s and sd.net >= 100) psdays,
         sum(sd.tx) filter (where sd.day >= v.s and sd.tx > 0) tx, sum(sd.tx) filter (where sd.day < v.s and sd.tx > 0) ptx,
         count(*) filter (where sd.day >= v.s and sd.tx > 0) tx_days, count(*) filter (where sd.day < v.s and sd.tx > 0) ptx_days
    from sd, v group by 1),
bl as (
  select ld.c, sum(ld.cost) filter (where ld.day >= v.s and ld.ok) cost, sum(ld.net) filter (where ld.day >= v.s and ld.ok) lnet, sum(ld.ot) filter (where ld.day >= v.s) ot, sum(ld.hours) filter (where ld.day >= v.s) hours,
         sum(ld.cost) filter (where ld.day < v.s and ld.ok) pcost, sum(ld.net) filter (where ld.day < v.s and ld.ok) plnet, sum(ld.ot) filter (where ld.day < v.s) pot,
         count(*) filter (where ld.day >= v.s) ldays, count(*) filter (where ld.day < v.s) pldays,
         count(*) filter (where ld.day >= v.s and ld.ok) bdays, count(*) filter (where ld.day < v.s and ld.ok) pbdays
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
             'labor_stores', (select count(*) from ld where ld.day = g.day::date),
             'sal_stores', (select count(*) from sd where sd.day = g.day::date and sd.net >= 100), 'both_stores', (select count(*) from ld where ld.day = g.day::date and ld.ok)) order by g.day)
             from generate_series(v.ps::timestamp, v.e::timestamp, interval '1 day') g(day)),
  'week', jsonb_build_object('sales', (select to_jsonb(w) - 'cur' from wk w where w.cur), 'labor', (select to_jsonb(l) - 'cur' || (select to_jsonb(o) - 'cur' from lo o where o.cur) from lw l where l.cur)),
  'before', jsonb_build_object('sales', (select to_jsonb(w) - 'cur' from wk w where not w.cur), 'labor', (select to_jsonb(l) - 'cur' || (select to_jsonb(o) - 'cur' from lo o where not o.cur) from lw l where not l.cur)),
  'stores', (select coalesce(jsonb_agg(jsonb_build_object('name', nm.name, 'city', nm.city, 'state', nm.state,
               'net', round(bs.net, 2), 'pnet', round(bs.pnet, 2), 'days', bs.days, 'pdays', bs.pdays, 'tx', bs.tx, 'ptx', bs.ptx, 'tx_days', bs.tx_days, 'ptx_days', bs.ptx_days,
               'cost', round(bl.cost, 2), 'lnet', round(bl.lnet, 2), 'ot', round(bl.ot, 1), 'hours', round(bl.hours, 1), 'pcost', round(bl.pcost, 2), 'plnet', round(bl.plnet, 2), 'pot', round(bl.pot, 1),
               'ldays', coalesce(bl.ldays, 0), 'pldays', coalesce(bl.pldays, 0),
               'sdays', bs.sdays, 'psdays', bs.psdays, 'bdays', coalesce(bl.bdays, 0), 'pbdays', coalesce(bl.pbdays, 0), 'ot_on_file', coalesce(nm.state, 'No state') in (select st from ots)) order by bs.net desc), '[]'::jsonb)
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
