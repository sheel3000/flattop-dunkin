-- NOT APPLIED YET. Written Jan 1, 2027 for review; tested in a rolled-back transaction.
-- The daily email's donut block: what was delivered, split into rung up alone, in boxes, in combos, and not accounted for.
-- Additive: one new helper, and email_daily_data() with the same fields as before (donuts_rung and munchkins_rung keep their old rule) plus new ones:
--   donuts_alone, donuts_boxes, donuts_combos, donuts_left, the same four for Munchkins, and combos_open (combos rung up whose name does not say how many pieces).
-- Why: the old rule counted 1, 6 and 12 donuts, the specialty donut and Munchkins 1 to 50. "Delivered" holds coffee rolls and fritters too, but their own
-- buttons were left out, and so were Munchkin tins and buckets and odd box sizes (8, 9, 10, 11 donuts).
-- Combos: no button on file is a combo with a donut or a Munchkin in it. A meal deal is a discount line (999...) on items that are each rung up at full price,
-- and a free donut is a "1 Donut" line with a discount line next to it, so both are already in the count and are not added again.

-- How many pieces one press of a register button is. No row for a button that holds no donut or Munchkin.
--   grp: Donuts or Munchkins. how: alone (5 pieces or fewer), box (6 or more), combo. pieces: in one press; null when a combo's name does not say.
--   Flavor lines (D-Variety, F-Variety at $0) are the flavor picked, not a piece. Discount lines (999...) are dollars, never pieces.
create or replace function public.register_pieces(p_item text, p_amount numeric)
returns table (grp text, how text, pieces numeric) language sql immutable set search_path to '' as $fn$
  select q.g, case when q.combo then 'combo' when q.n <= 5 then 'alone' else 'box' end, q.n
  from (select case when p_item ~* 'munchkin' then 'Munchkins' else 'Donuts' end g,
               p_item ~* 'donut|munchkin' and p_item ~* '\m(combo|meal|bundle|deal)\M' combo,
               case
                 when p_item ~* '\m(combo|meal|bundle|deal)\M' then substring(lower(p_item) from '(\d+)\s*(?:ct|count|pc)?\.?\s*(?:classic |specialty )?(?:donut|munchkin)')::numeric
                 when p_item ~ '^\d+ (Donuts?\*?|Munchkins?)$' or p_item = '1 Specialty Donut' then substring(p_item from '^\d+')::numeric
                 when p_item ~ '^Donuts, \d+$' then substring(p_item from '\d+$')::numeric
                 when p_item ~* '^"?x?F[- ]' and p_item ~* 'coffee roll|fritter|eclair|long john|fancy' and p_amount <> 0 then 1
                 when p_item ~* '^"?D[- ]' then case when p_amount > 0 and p_item !~* 'munchkin|specialty donut \$' then 1 end
                 when p_item ~* 'munchkin' and p_item ~* 'tin|container|box|bucket' and p_item ~ '\d' and p_item !~* 'empty' then substring(p_item from '\d+')::numeric
               end n) q
  where p_item !~ '^999' and (q.combo or q.n > 0)
$fn$;
revoke all on function public.register_pieces(text, numeric) from public, anon, authenticated;
grant execute on function public.register_pieces(text, numeric) to service_role;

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
         sum(i.qty * k.pieces) filter (where k.grp = 'Donuts' and k.how = 'alone') da, sum(i.qty * k.pieces) filter (where k.grp = 'Donuts' and k.how = 'box') db, sum(i.qty * k.pieces) filter (where k.grp = 'Donuts' and k.how = 'combo') dc,
         sum(i.qty * k.pieces) filter (where k.grp = 'Munchkins' and k.how = 'alone') ma, sum(i.qty * k.pieces) filter (where k.grp = 'Munchkins' and k.how = 'box') mb, sum(i.qty * k.pieces) filter (where k.grp = 'Munchkins' and k.how = 'combo') mc,
         sum(i.qty) filter (where k.how = 'combo' and k.pieces is null) cu,
         sum(case i.item when '1 Donut' then i.qty when '6 Donuts' then 6 * i.qty when '12 Donuts' then 12 * i.qty when '1 Specialty Donut' then i.qty else 0 end) ds,
         sum(case i.item when '1 Munchkin' then i.qty when '3 Munchkins' then 3 * i.qty when '5 Munchkins' then 5 * i.qty when '10 Munchkins' then 10 * i.qty when '25 Munchkins' then 25 * i.qty when '50 Munchkins' then 50 * i.qty else 0 end) ms
    from ct_items_day i cross join dd left join lateral public.register_pieces(i.item, i.amount) k on i.item ~* 'donut|munchkin' or i.item ~* '^"?x?[DF][- ]'
   where i.day = dd.day and i.location_code in (select code from sup_stores) group by 1),
j as (select dl.c, coalesce(dl.dd, 0) dd, coalesce(dl.md, 0) md, coalesce(rg.ds, 0) ds, coalesce(rg.ms, 0) ms,
           coalesce(rg.da, 0) da, coalesce(rg.db, 0) db, coalesce(rg.dc, 0) dc, coalesce(rg.ma, 0) ma, coalesce(rg.mb, 0) mb, coalesce(rg.mc, 0) mc, coalesce(rg.cu, 0) cu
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
               'donuts_delivered', round(sum(j.dd)), 'donuts_rung', round(sum(j.ds)), 'munchkins_delivered', round(sum(j.md)), 'munchkins_rung', round(sum(j.ms)),
               'donuts_alone', round(sum(j.da)), 'donuts_boxes', round(sum(j.db)), 'donuts_combos', round(sum(j.dc)), 'donuts_left', round(sum(j.dd)) - round(sum(j.da)) - round(sum(j.db)) - round(sum(j.dc)),
               'munchkins_alone', round(sum(j.ma)), 'munchkins_boxes', round(sum(j.mb)), 'munchkins_combos', round(sum(j.mc)), 'munchkins_left', round(sum(j.md)) - round(sum(j.ma)) - round(sum(j.mb)) - round(sum(j.mc)),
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
