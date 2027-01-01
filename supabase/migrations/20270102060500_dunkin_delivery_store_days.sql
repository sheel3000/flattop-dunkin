-- dunkin_delivery(): adds 'store_days', one row a month: [period, stores that traded, their days of $100 or more added up], from Crunchtime's
-- sales. App sales and orders by store a year ago aren't on file, so a same-store change can't be worked out: the page divides each month's
-- total by these store days and shows the change for one store instead. Nothing else in the answer changed. Started from the function as it was live.
CREATE OR REPLACE FUNCTION public.dunkin_delivery()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb; d date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  -- the newest day whose payment types are on file for most stores: one day, every store
  select x.day into d from (select day, count(distinct location_code) n from ct_mix_detail where kind = 5 group by 1) x where x.n >= 50 order by 1 desc limit 1;
  with gm as (select m.* from orc_group_month m where m.kind in ('order_type', 'tender') and m.read_at = (select max(x.read_at) from orc_group_month x where x.kind = m.kind and x.period = m.period)),
  ty as (select period, delivery_app(name) app, sum(n1) net, sum(n2) checks from gm where kind = 'order_type' and delivery_app(name) is not null group by 1, 2),
  te as (select period, delivery_app(name) app, sum(n1) amt, sum(n2) cnt from gm where kind = 'tender' and delivery_app(name) is not null group by 1, 2),
  ofr as (select o.*, delivery_app(o.offer) app from orc_offer_day o where delivery_app(o.offer) is not null),
  pr as (select to_char(day, 'YYYY-MM') period, app, sum(uses) uses, sum(amount) usd, count(distinct day) days from ofr group by 1, 2),
  tot as (select period, sum(n1) net, sum(n2) checks, sum(n1) filter (where name in ('Drive Thru', 'Eat In', 'Carry Out')) cnet, sum(n2) filter (where name in ('Drive Thru', 'Eat In', 'Carry Out')) cchecks from gm where kind = 'order_type' group by 1),
  ct as (select to_char(day, 'YYYY-MM') period, sum(net) net from ct_sales_day where day >= (select to_date(min(period), 'YYYY-MM') from tot) group by 1),
  sm as (select m.location_code c, m.period, coalesce(delivery_app(m.name), case when m.name in ('Drive Thru', 'Eat In', 'Carry Out') then 'Counter' else 'Rest' end) app, sum(m.n1) net, sum(m.n2) checks
         from orc_store_month m join ct_locations l on l.code = m.location_code where l.active and l.code <> '000000' and m.kind = 'order_type' group by 1, 2, 3),
  -- how many stores traded in each month, and their days of $100 or more added up: what a total is divided by to read it for one store
  sdm as (select to_char(s.day, 'YYYY-MM') period, count(distinct s.location_code) stores, count(*) days from ct_sales_day s where s.location_code <> '000000' and s.net >= 100 and s.day >= (select to_date(min(period), 'YYYY-MM') from tot) group by 1),
  dy as (select m.location_code c, delivery_app(g.name) app, sum(m.amount) amt from ct_mix_detail m join ct_gl g on g.code = m.gl where m.day = d and m.kind = 5 and delivery_app(g.name) is not null group by 1, 2),
  full_days as (select day from (select day, count(distinct location_code) n from ct_items_day where not part group by 1) x where n >= 90 order by 1 desc limit 28),
  pd as (select i.location_code c, delivery_app(i.item) app, -sum(i.amount) usd from ct_items_day i where i.item like '999%' and i.day in (select day from full_days) and delivery_app(i.item) is not null group by 1, 2),
  tops as (select substring(offer from '^[A-Z]+[0-9]{4}') code, app, (array_agg(offer order by length(offer) desc, offer))[1] name, sum(uses) uses, sum(amount) usd, min(day) a, max(day) z from ofr where day > (select max(day) from orc_offer_day) - 92 group by 1, 2)
  select jsonb_build_object('allowed', true,
    'months', (select coalesce(jsonb_agg(jsonb_build_array(t.period, round(t.net, 2), t.checks, round(t.cnet, 2), t.cchecks, round(ct.net, 2)) order by t.period), '[]') from tot t left join ct using (period)),
    'month_columns', '["period","net","checks","counter_net","counter_checks","crunchtime_net"]'::jsonb,
    'store_days', (select coalesce(jsonb_agg(jsonb_build_array(period, stores, days) order by period), '[]') from sdm), 'store_day_columns', '["period","stores","store_days"]'::jsonb,
    'apps', (select coalesce(jsonb_agg(jsonb_build_array(y.period, y.app, round(y.net, 2), y.checks, round(te.amt, 2), te.cnt, pr.uses, round(pr.usd, 2), pr.days) order by y.period, y.net desc), '[]') from ty y left join te using (period, app) left join pr using (period, app)),
    'app_columns', '["period","app","net","checks","paid_with_tax","paid_count","promo_uses","promo_usd","promo_days"]'::jsonb,
    'store_months', (select coalesce(jsonb_agg(jsonb_build_array(c, period, app, round(net, 2), checks) order by period, c, app), '[]') from sm),
    'day', (select jsonb_build_object('day', d, 'rows', coalesce(jsonb_agg(jsonb_build_array(s.location_code, round(s.gross, 2), round(a.dd, 2), round(a.ue, 2), round(a.gh, 2), round(a.ot, 2)) order by s.location_code), '[]')) from ct_sales_day s
              left join (select c, sum(amt) filter (where app = 'DoorDash') dd, sum(amt) filter (where app = 'Uber Eats') ue, sum(amt) filter (where app = 'Grubhub') gh, sum(amt) filter (where app = 'Other') ot from dy group by 1) a on a.c = s.location_code
            where s.day = d and s.net > 0 and exists (select 1 from ct_mix_detail m where m.day = d and m.kind = 5 and m.location_code = s.location_code)),
    'promo_stores', jsonb_build_object('days', (select coalesce(jsonb_agg(day order by day), '[]') from full_days), 'rows', (select coalesce(jsonb_agg(jsonb_build_array(c, app, round(usd, 2)) order by c, app), '[]') from pd)),
    'offers', (select coalesce(jsonb_agg(jsonb_build_array(name, app, uses, round(usd, 2), a, z) order by usd desc), '[]') from (select * from tops order by usd desc limit 15) q),
    'offers_from', (select max(day) - 91 from orc_offer_day), 'offers_to', (select max(day) from orc_offer_day),
    'statements', (select coalesce(jsonb_agg(jsonb_build_array(app, location_code, m, n, sales, commission, other_fees, ads, promo_store, promo_app, credits, errors, adjustments, net, unexplained, tax) order by m, app, location_code), '[]')
       from (select app, location_code, to_char(paid_on, 'YYYY-MM') m, count(*) n, sum(sales) sales, sum(commission) commission, sum(other_fees) other_fees, sum(ads) ads, sum(promo_store) promo_store, sum(promo_app) promo_app, sum(credits) credits, sum(errors) errors, sum(adjustments) adjustments, sum(net) net, sum(unexplained) unexplained, sum(tax) tax from delivery_statements group by 1, 2, 3) q),
    'statement_columns', '["app","store","month","payouts","sales","commission","other_fees","ads","promo_store","promo_app","credits","errors","adjustments","net","unexplained","tax"]'::jsonb,
    'files', (select coalesce(jsonb_agg(jsonb_build_object('app', app, 'name', name, 'from', from_day, 'to', to_day, 'payouts', payouts, 'net', net, 'at', loaded_at) order by loaded_at desc), '[]') from (select * from delivery_files order by loaded_at desc limit 20) q),
    'can_add', exists (select 1 from members m where m.user_id = auth.uid() and m.role = 'owner')) into r;
  return r;
end $function$;
