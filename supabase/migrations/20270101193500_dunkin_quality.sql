-- Food quality, from what is on file: three signs by store, none of them a measure of the food itself. One read, members only.
--   voids    Crunchtime: items or orders taken off after they were rung up, for each 1,000 checks. The last 91 days and the 91 before. It can be a typing mistake as easily as a bad order.
--   returns  Oracle's month: money handed back, for each 1,000 checks. The nearest thing on file to a guest bringing food back.
--   credits  National DCP: deliveries followed by a credit for a short, damaged or poor item (OS&D Credit and Quality Control), for each 100 deliveries. The last 6 months and the 6 before. This is about the supplier.
--   donuts   trading days in the last 30 with no donut delivery on file that day (Crunchtime's copy of the kitchen's orders). Christmas Day isn't counted: some stores open and the kitchen doesn't send.
-- Left out on purpose: comps (at these stores they are the offers and loyalty rewards, not remakes) and kitchen screen time (most stores clear the screen late).
create or replace function public.dunkin_quality() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare z date; m text; iz date; r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members x where x.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(day) into z from ct_sales_day where net > 0; select max(period) into m from orc_store_month where kind = 'adjust'; select max(invoice_date) into iz from dcp_invoices;
  with v as (select location_code c, sum(void_count) filter (where day > z - 91) v1, sum(checks) filter (where day > z - 91) c1, sum(void_count) filter (where day <= z - 91) v0, sum(checks) filter (where day <= z - 91) c0, count(*) filter (where day <= z - 91) d0, count(*) filter (where day > z - 30) d30
             from ct_sales_day where day > z - 182 and net > 0 and checks > 0 group by 1),
  rt as (select location_code c, sum(n1) n, -sum(n2) usd from orc_store_month where kind = 'adjust' and name = 'Returns' and period = m group by 1),
  rc as (select location_code c, sum(checks) checks from orc_store_month_sales where period = m group by 1),
  dc as (select location_code c, count(*) filter (where order_type = 'Std Order Shipment' and invoice_date > iz - 182) d1, count(*) filter (where order_type in ('OS&D Credit', 'Quality Control') and invoice_date > iz - 182) k1, sum(amount) filter (where order_type in ('OS&D Credit', 'Quality Control') and invoice_date > iz - 182) usd,
               count(*) filter (where order_type = 'Std Order Shipment' and invoice_date <= iz - 182) d0, count(*) filter (where order_type in ('OS&D Credit', 'Quality Control') and invoice_date <= iz - 182) k0 from dcp_invoices where invoice_date > iz - 364 group by 1),
  dd as (select distinct location_code c, delivered as day from ct_order_lines where vendor_code = 'SUP' and delivered > z - 30 and delivered <= z and qty_billed > 0),
  dn as (select s.location_code c, count(*) filter (where dd.c is null) missed, count(dd.c) got from ct_sales_day s left join dd on dd.c = s.location_code and dd.day = s.day where s.day > z - 30 and s.net > 0 and to_char(s.day, 'MM-DD') <> '12-25' group by 1),
  mo as (select to_char(day, 'YYYY-MM') p, sum(void_count) n, sum(checks) checks, -sum(voids) usd from ct_sales_day where net > 0 and checks > 0 and day > z - 760 group by 1),
  dm as (select to_char(invoice_date, 'YYYY-MM') p, count(*) filter (where order_type = 'Std Order Shipment') d, count(*) filter (where order_type in ('OS&D Credit', 'Quality Control')) k, sum(amount) filter (where order_type in ('OS&D Credit', 'Quality Control')) usd from dcp_invoices where invoice_date >= date '2025-01-01' group by 1)
  select jsonb_build_object('allowed', true, 'day', z, 'returns_month', m, 'invoices_to', iz,
    'columns', '["store","checks","voids_per_1000","voids_per_1000_before","returns","returns_per_1000","returns_usd","deliveries","credits_per_100","credits_per_100_before","credits_usd","days_without_donuts","days_open"]'::jsonb,
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(v.c, v.c1, round(1000.0 * v.v1 / nullif(v.c1, 0), 2), case when v.d0 >= 60 then round(1000.0 * v.v0 / nullif(v.c0, 0), 2) end, rt.n, round(1000.0 * rt.n / nullif(rc.checks, 0), 2), round(rt.usd, 2),
         dc.d1, case when dc.d1 >= 10 then round(100.0 * dc.k1 / dc.d1, 1) end, case when dc.d0 >= 10 then round(100.0 * dc.k0 / dc.d0, 1) end, round(dc.usd, 2), case when dn.got > 0 then dn.missed end, v.d30) order by v.c), '[]')
       from v join ct_locations l on l.code = v.c left join rt on rt.c = v.c left join rc on rc.c = v.c left join dc on dc.c = v.c left join dn on dn.c = v.c where l.active and v.c1 > 5000),
    'months', (select coalesce(jsonb_agg(jsonb_build_array(mo.p, mo.n, mo.checks, round(mo.usd, 2), dm.d, dm.k, round(dm.usd, 2)) order by mo.p), '[]') from mo left join dm using (p)),
    'month_columns', '["period","voids","checks","voids_usd","deliveries","credits","credits_usd"]'::jsonb) into r;
  return r;
end $$;
revoke all on function public.dunkin_quality() from public, anon;
grant execute on function public.dunkin_quality() to authenticated;
