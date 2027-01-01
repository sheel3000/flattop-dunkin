-- Written Dec 31, 2026. Tried first on an empty throwaway database: it runs, and every field of the first pass comes back the same. Whether it is applied is on the next line.
-- Applied Dec 31, 2026, 9:29 PM Central (migration dunkin_sellthrough2_packs), after the approval card was answered. This file is the function as applied (same md5 as the database).
-- dunkin_sellthrough2, second pass: every field of the first pass stays, under the same name with the same math. dunkin_sellthrough() is not touched.
-- New on top:
--   smallest: the smallest pack of every kind a store took (12 donuts, 6 fancies, 120 Munchkins on the days on file; read from the lines, not typed in) added up,
--     next to what was rung up; the store-days where the smallest packs alone were as much as or more than was rung up; and the pieces that came over both.
--     An estimate: it is the most that fewer packs of the same kinds could have taken off, with the day's sales known ahead. It is not a count of anything thrown out.
--   not_compared: deliveries in the same days with no register lines on file for that store and day (a store not in Crunchtime, a closed day). They are in no number here.
--   register: on how many store-days the register's lines add up to the day's net sales.
--   by store: donut_packs, munchkin_packs, donuts_above, munchkins_above, above_cost.
--   products: button = donut, fancy, munchkin or none (no button of its own on this page: bagels, muffins, croissants, unfinished shells).
create or replace function public.dunkin_sellthrough2() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  with rng as (select min(day) a, max(day) z from sup_order_lines),
  d as (
    select location_code, day,
      sum(invoiced) filter (where category in ('Donuts', 'Donuts: Custom', 'Fancies')) dd, sum(invoiced * unit_price) filter (where category in ('Donuts', 'Donuts: Custom', 'Fancies')) dc,
      sum(invoiced) filter (where category = 'Munchkins') md, sum(invoiced * unit_price) filter (where category = 'Munchkins') mc,
      sum(invoiced) filter (where category = 'Fancies') fd, sum(invoiced * unit_price) filter (where category = 'Fancies') fc,
      count(*) filter (where category in ('Donuts', 'Donuts: Custom') and invoiced > 0) dk, count(*) filter (where category = 'Munchkins' and invoiced > 0) mk,
      sum(abs(cust_adj)) chg
    from sup_order_lines group by 1, 2),
  raw as (select i.location_code, i.day, i.item, i.qty, i.amount from ct_items_day i, rng where i.location_code in (select code from sup_stores) and i.day between rng.a and rng.z),
  gd as (select location_code, day, sum(amount) net from raw group by 1, 2),
  b as (
    select q.* from (
      select location_code, day, item, qty, amount,
        case
          when item ~ '^999' and (item ~ 'LR5149' or item ~* 'free (classic )?donut') then 'offer_donut'
          when item ~ '^999' and (item ~ 'LR5150' or item ~* 'free 3 ?ct') then 'offer_munchkin'
          when item ~ '^999' then null
          when item ~ '^(1|6|12) Donuts?$' or item = '1 Specialty Donut' then 'donut'
          when item ~ '^\d+ Donuts?\*?$' then 'donut_other'
          when item ~ '^(1|3|5|10|25|50) Munchkins?$' then 'munchkin'
          when item ~* '^"?[DF][- ]?Variety' and amount = 0 then null
          when item ~* 'specialty donut \$' then 'not_counted'
          when item ~* '^"?F[- ]' and item ~* 'coffee roll|fritter|eclair|long john|fancy' then 'fancy'
          when item ~* '^"?D[- ]?Variety' and item ~* 'munchkin' then null
          when item ~* '^"?D[- ]?Variety' then 'donut_other'
          when item ~* 'munchkin' and item ~ '\d' then 'munchkin_other'
          when item ~* 'donut|munchkin' then 'not_counted'
          else null end kind,
        case
          when item ~ '^999' and (item ~ 'LR5150' or item ~* 'free 3 ?ct') then 3
          when item ~ '^999' then 1
          when item ~ '^\d+ Donuts?\*?$' or item ~ '^\d+ Munchkins?$' then substring(item from '^\d+')::numeric
          when item ~* '^"?[DF][- ]' then 1
          when item ~* 'munchkin' and item ~ '\d' then substring(item from '\d+')::numeric
          else 1 end pcs
      from raw where item ~* 'donut|munchkin' or item ~* '^"?[DF][- ]' or item ~ '^999') q
    where q.kind is not null),
  g as (
    select gd.location_code, gd.day, gd.net,
      coalesce(sum(b.qty * b.pcs) filter (where b.kind = 'donut'), 0) ds, coalesce(sum(b.amount) filter (where b.kind = 'donut'), 0) da,
      coalesce(sum(b.qty * b.pcs) filter (where b.kind = 'munchkin'), 0) ms, coalesce(sum(b.amount) filter (where b.kind = 'munchkin'), 0) ma,
      coalesce(sum(b.qty * b.pcs) filter (where b.kind = 'fancy'), 0) fs, coalesce(sum(b.amount) filter (where b.kind = 'fancy'), 0) fa,
      coalesce(sum(b.qty * b.pcs) filter (where b.kind = 'donut_other'), 0) dob, coalesce(sum(b.amount) filter (where b.kind = 'donut_other'), 0) doa,
      coalesce(sum(b.qty * b.pcs) filter (where b.kind = 'munchkin_other'), 0) mob, coalesce(sum(b.amount) filter (where b.kind = 'munchkin_other'), 0) moa,
      coalesce(sum(b.qty * b.pcs) filter (where b.kind = 'offer_donut'), 0) dof, coalesce(-sum(b.amount) filter (where b.kind = 'offer_donut'), 0) dofa,
      coalesce(sum(b.qty * b.pcs) filter (where b.kind = 'offer_munchkin'), 0) mof, coalesce(-sum(b.amount) filter (where b.kind = 'offer_munchkin'), 0) mofa
    from gd left join b on b.location_code = gd.location_code and b.day = gd.day group by 1, 2, 3),
  j0 as (
    select d.location_code, d.day, coalesce(d.dd, 0) dd, coalesce(d.dc, 0) dc, coalesce(d.md, 0) md, coalesce(d.mc, 0) mc, coalesce(d.fd, 0) fd, coalesce(d.fc, 0) fc, d.dk, d.mk, coalesce(d.chg, 0) chg,
      g.net, g.ds, g.da, g.ms, g.ma, g.fs, g.fa, g.dob, g.doa, g.mob, g.moa, g.dof, g.dofa, g.mof, g.mofa
    from d join g on g.location_code = d.location_code and g.day = d.day where coalesce(d.dd, 0) + coalesce(d.md, 0) > 0),
  -- what is left after every button, and its cost: donuts at the donut price, fancies at the fancy price, Munchkins at the Munchkin price, each store and day by itself
  j as (
    select j0.*, fs + dob dot, dd - ds - fs - dob dl, md - ms - mob ml,
      coalesce((dd - fd - ds - dob) * (dc - fc) / nullif(dd - fd, 0), 0) + coalesce((fd - fs) * fc / nullif(fd, 0), 0) dlc,
      coalesce((md - ms - mob) * mc / nullif(md, 0), 0) mlc
    from j0),
  s as (
    select location_code, count(*) n, sum(dd) dd, sum(dc) dc, sum(ds) ds, sum(dot) dot, sum(dl) dl, sum(dlc) dlc, sum(md) md, sum(mc) mc, sum(ms) ms, sum(mob) mob, sum(ml) ml, sum(mlc) mlc,
      sum(net) net, avg(dk) dk, avg(mk) mk, sum(chg) chg, sum(ds + dot) / nullif(sum(dd), 0) dshare, sum(ms + mob) / nullif(sum(md), 0) mshare
    from j group by 1),
  mid as (
    select percentile_cont(0.5) within group (order by dshare) dmed, percentile_cont(0.25) within group (order by dshare) dq1, percentile_cont(0.75) within group (order by dshare) dq3,
      percentile_cont(0.5) within group (order by mshare) mmed, percentile_cont(0.25) within group (order by mshare) mq1, percentile_cont(0.75) within group (order by mshare) mq3
    from s),
  bj as (select b.* from b join j on j.location_code = b.location_code and j.day = b.day),
  pj as (
    select o.product, o.category, o.invoiced, o.unit_price, o.location_code, o.day,
      case when o.category = 'Munchkins' then 'Munchkins' when o.category = 'Fancies' then 'Fancies' when o.category in ('Donuts', 'Donuts: Custom') then 'Donuts' else 'Other' end grp
    from sup_order_lines o join j on j.location_code = o.location_code and j.day = o.day where o.invoiced > 0),
  pk as (select grp, min(invoiced) pack from pj where grp <> 'Other' group by 1),
  -- the smallest pack of every kind a store took that day, added up, next to what it rang up under every button
  fl as (select pj.location_code, pj.day, coalesce(sum(pk.pack) filter (where pj.grp in ('Donuts', 'Fancies')), 0) dfl, coalesce(sum(pk.pack) filter (where pj.grp = 'Munchkins'), 0) mfl from pj join pk on pk.grp = pj.grp group by 1, 2),
  -- dneed, mneed: the larger of what was rung up and the smallest packs, never more than what came
  jf as (
    select j.location_code, j.day, j.dd, j.md, j.dc, j.mc, j.ds + j.dot dra, j.ms + j.mob mra, coalesce(fl.dfl, 0) dfl, coalesce(fl.mfl, 0) mfl,
      least(j.dd, greatest(j.ds + j.dot, coalesce(fl.dfl, 0))) dneed, least(j.md, greatest(j.ms + j.mob, coalesce(fl.mfl, 0))) mneed
    from j left join fl on fl.location_code = j.location_code and fl.day = j.day),
  sf as (
    select location_code, sum(dfl) dfl, sum(mfl) mfl, sum(dd - dneed) dab, sum(md - mneed) mab,
      coalesce(sum((dd - dneed) * dc / nullif(dd, 0)), 0) + coalesce(sum((md - mneed) * mc / nullif(md, 0)), 0) abc
    from jf group by 1),
  -- delivered in the same days to a store and day with no register lines on file: not in any number above
  nc as (
    select o.location_code, o.day, coalesce(sum(o.invoiced) filter (where o.category in ('Donuts', 'Donuts: Custom', 'Fancies')), 0) dd, coalesce(sum(o.invoiced) filter (where o.category = 'Munchkins'), 0) md,
      coalesce(sum(o.invoiced * o.unit_price) filter (where o.category in ('Donuts', 'Donuts: Custom', 'Fancies', 'Munchkins')), 0) c
    from sup_order_lines o
    where o.day between (select min(day) from j) and (select max(day) from j) and not exists (select 1 from j where j.location_code = o.location_code and j.day = o.day)
    group by 1, 2 having coalesce(sum(o.invoiced) filter (where o.category in ('Donuts', 'Donuts: Custom', 'Fancies', 'Munchkins')), 0) > 0)
  select jsonb_build_object(
    'from', (select min(day) from j), 'to', (select max(day) from j), 'waste_log', false,
    'total', (select jsonb_build_object('stores', count(distinct location_code), 'donuts_delivered', round(sum(dd)), 'donuts_rung', round(sum(ds)), 'donut_pct', round(100 * sum(ds) / nullif(sum(dd), 0)),
                'munchkins_delivered', round(sum(md)), 'munchkins_rung', round(sum(ms)), 'munchkin_pct', round(100 * sum(ms) / nullif(sum(md), 0)),
                'donut_cost', round(sum(dc)), 'donut_sales', round(sum(da)), 'munchkin_cost', round(sum(mc)), 'munchkin_sales', round(sum(ma)),
                'donut_gap_cost', round(coalesce(sum((dd - ds) * dc / nullif(dd, 0)), 0)), 'munchkin_gap_cost', round(coalesce(sum((md - ms) * mc / nullif(md, 0)), 0)),
                'store_days', count(*),
                'fancies_delivered', round(sum(fd)), 'fancies_rung', round(sum(fs)), 'fancy_cost', round(sum(fc)), 'fancy_sales', round(sum(fa)),
                'donuts_other_sizes', round(sum(dob)), 'donuts_other', round(sum(dot)), 'donuts_other_sales', round(sum(fa + doa)),
                'donuts_on_offer', round(sum(dof)), 'donut_offer_dollars', round(sum(dofa)),
                'donuts_left', round(sum(dl)), 'donut_left_cost', round(sum(dlc)), 'donut_all_pct', round(100 * sum(ds + dot) / nullif(sum(dd), 0)),
                'munchkins_other', round(sum(mob)), 'munchkins_other_sales', round(sum(moa)),
                'munchkins_on_offer', round(sum(mof)), 'munchkin_offer_dollars', round(sum(mofa)),
                'munchkins_left', round(sum(ml)), 'munchkin_left_cost', round(sum(mlc)), 'munchkin_all_pct', round(100 * sum(ms + mob) / nullif(sum(md), 0)),
                'stores_no_change', (select count(*) from s where chg = 0)) from j),
    'days', (select coalesce(jsonb_agg(x order by x->>'day'), '[]') from (select jsonb_build_object('day', day, 'stores', count(*), 'donuts_delivered', round(sum(dd)), 'donuts_rung', round(sum(ds)), 'donut_pct', round(100 * sum(ds) / nullif(sum(dd), 0)),
                'munchkins_delivered', round(sum(md)), 'munchkins_rung', round(sum(ms)), 'munchkin_pct', round(100 * sum(ms) / nullif(sum(md), 0)),
                'donuts_other', round(sum(dot)), 'donuts_left', round(sum(dl)), 'donut_all_pct', round(100 * sum(ds + dot) / nullif(sum(dd), 0)),
                'munchkins_other', round(sum(mob)), 'munchkins_left', round(sum(ml)), 'munchkin_all_pct', round(100 * sum(ms + mob) / nullif(sum(md), 0)),
                'donut_left_cost', round(sum(dlc)), 'munchkin_left_cost', round(sum(mlc)), 'left_cost', round(sum(dlc + mlc)), 'net', round(sum(net)),
                'donut_stores_over', count(*) filter (where dd > 0 and ds + dot > dd), 'munchkin_stores_over', count(*) filter (where md > 0 and ms + mob > md)) x from j group by day) q),
    'weekdays', (select coalesce(jsonb_agg(x order by (x->>'dow')::int), '[]') from (select jsonb_build_object('dow', extract(isodow from day)::int, 'days', count(distinct day), 'store_days', count(*),
                'donuts_delivered', round(sum(dd)), 'donuts_rung_all', round(sum(ds + dot)), 'donut_all_pct', round(100 * sum(ds + dot) / nullif(sum(dd), 0)),
                'munchkins_delivered', round(sum(md)), 'munchkins_rung_all', round(sum(ms + mob)), 'munchkin_all_pct', round(100 * sum(ms + mob) / nullif(sum(md), 0)),
                'left_cost', round(sum(dlc + mlc))) x from j group by extract(isodow from day)::int) q),
    'stores', (select coalesce(jsonb_agg(x order by (x->>'donut_pct')::numeric nulls last), '[]') from (
        select jsonb_build_object('code', j.location_code, 'name', coalesce(max(l.name), max(ss.name)), 'donuts_delivered', round(sum(dd)), 'donuts_rung', round(sum(ds)), 'donut_pct', round(100 * sum(ds) / nullif(sum(dd), 0)),
                 'munchkins_delivered', round(sum(md)), 'munchkins_rung', round(sum(ms)), 'munchkin_pct', round(100 * sum(ms) / nullif(sum(md), 0)),
                 'gap_cost', round(coalesce(sum((dd - ds) * dc / nullif(dd, 0)), 0) + coalesce(sum((md - ms) * mc / nullif(md, 0)), 0)),
                 'days', jsonb_agg(jsonb_build_object('day', j.day, 'donut_pct', round(100 * ds / nullif(dd, 0)), 'munchkin_pct', round(100 * ms / nullif(md, 0)),
                            'donut_all_pct', round(100 * (ds + dot) / nullif(dd, 0)), 'munchkin_all_pct', round(100 * (ms + mob) / nullif(md, 0)), 'left_cost', round(dlc + mlc)) order by j.day),
                 'day_count', count(*), 'donuts_other', round(sum(dot)), 'donuts_left', round(sum(dl)), 'donut_all_pct', round(100 * sum(ds + dot) / nullif(sum(dd), 0)),
                 'munchkins_other', round(sum(mob)), 'munchkins_left', round(sum(ml)), 'munchkin_all_pct', round(100 * sum(ms + mob) / nullif(sum(md), 0)),
                 'donut_left_cost', round(sum(dlc)), 'munchkin_left_cost', round(sum(mlc)), 'left_cost', round(sum(dlc + mlc)),
                 'sales_day', round(sum(net) / count(*)), 'donuts_day', round(sum(dd) / count(*)), 'munchkins_day', round(sum(md) / count(*)),
                 'donut_kinds', round(avg(dk), 1), 'munchkin_kinds', round(avg(mk), 1), 'changed', round(sum(chg)),
                 'donut_packs', round(max(sf.dfl)), 'munchkin_packs', round(max(sf.mfl)), 'donuts_above', round(max(sf.dab)), 'munchkins_above', round(max(sf.mab)), 'above_cost', round(max(sf.abc))) x
        from j left join ct_locations l on l.code = j.location_code left join sup_stores ss on ss.code = j.location_code left join sf on sf.location_code = j.location_code group by j.location_code) q),
    'middle', (select jsonb_build_object('donut_all_pct', round((100 * dmed)::numeric, 1), 'donut_low_quarter', round((100 * dq1)::numeric, 1), 'donut_high_quarter', round((100 * dq3)::numeric, 1),
                 'munchkin_all_pct', round((100 * mmed)::numeric, 1), 'munchkin_low_quarter', round((100 * mq1)::numeric, 1), 'munchkin_high_quarter', round((100 * mq3)::numeric, 1)) from mid),
    -- an estimate, not a finding: what the stores below the middle store would not have taken had they rung up the middle store's share of what they got
    'estimate', (select jsonb_build_object(
                 'donut_stores', (select count(*) from s where dshare < mid.dmed), 'donuts', (select round(coalesce(sum(dd - (ds + dot) / mid.dmed), 0)::numeric) from s where dshare < mid.dmed),
                 'donut_cost', (select round(coalesce(sum((dd - (ds + dot) / mid.dmed) * dc / nullif(dd, 0)), 0)::numeric) from s where dshare < mid.dmed),
                 'munchkin_stores', (select count(*) from s where mshare < mid.mmed), 'munchkins', (select round(coalesce(sum(md - (ms + mob) / mid.mmed), 0)::numeric) from s where mshare < mid.mmed),
                 'munchkin_cost', (select round(coalesce(sum((md - (ms + mob) / mid.mmed) * mc / nullif(md, 0)), 0)::numeric) from s where mshare < mid.mmed)) from mid),
    'packs', (select coalesce(jsonb_agg(jsonb_build_object('group', pk.grp, 'pack', pk.pack, 'lines', (select count(*) from pj where pj.grp = pk.grp), 'lines_at_pack', (select count(*) from pj where pj.grp = pk.grp and pj.invoiced = pk.pack)) order by pk.grp), '[]') from pk),
    -- an estimate, not a finding: "above" is what came over both the smallest packs and what was rung up, so the most that fewer packs of the same kinds could have taken off with the day's sales known ahead
    'smallest', (select jsonb_build_object('store_days', count(*),
                 'donut_packs', round(sum(dfl)), 'donuts_rung_all', round(sum(dra)), 'donut_days_packs_over', count(*) filter (where dd > 0 and dfl >= dra), 'donut_days', count(*) filter (where dd > 0),
                 'donuts_in_packs', round(sum(greatest(dneed - dra, 0))), 'donut_in_packs_cost', round(coalesce(sum(greatest(dneed - dra, 0) * dc / nullif(dd, 0)), 0)),
                 'donuts_above', round(sum(dd - dneed)), 'donut_above_cost', round(coalesce(sum((dd - dneed) * dc / nullif(dd, 0)), 0)),
                 'donut_days_rung_over', count(*) filter (where dd > 0 and dra > dd), 'donuts_rung_over', round(coalesce(sum(dra - dd) filter (where dd > 0 and dra > dd), 0)),
                 'munchkin_packs', round(sum(mfl)), 'munchkins_rung_all', round(sum(mra)), 'munchkin_days_packs_over', count(*) filter (where md > 0 and mfl >= mra), 'munchkin_days', count(*) filter (where md > 0),
                 'munchkins_in_packs', round(sum(greatest(mneed - mra, 0))), 'munchkin_in_packs_cost', round(coalesce(sum(greatest(mneed - mra, 0) * mc / nullif(md, 0)), 0)),
                 'munchkins_above', round(sum(md - mneed)), 'munchkin_above_cost', round(coalesce(sum((md - mneed) * mc / nullif(md, 0)), 0)),
                 'munchkin_days_rung_over', count(*) filter (where md > 0 and mra > md), 'munchkins_rung_over', round(coalesce(sum(mra - md) filter (where md > 0 and mra > md), 0))) from jf),
    'not_compared', (select jsonb_build_object('stores', count(distinct location_code), 'store_days', count(*), 'donuts', round(coalesce(sum(dd), 0)), 'munchkins', round(coalesce(sum(md), 0)), 'cost', round(coalesce(sum(c), 0)),
                 'stores_not_in_register', count(distinct location_code) filter (where location_code not in (select code from ct_locations))) from nc),
    -- do the register's lines add up to the day's net sales (within 1 percent), store and day by store and day
    'register', (select jsonb_build_object('store_days', count(*), 'with_sales_total', count(sd.net), 'whole', count(*) filter (where sd.net is not null and abs(j.net - sd.net) <= greatest(1, 0.01 * abs(sd.net))))
                 from j left join ct_sales_day sd on sd.location_code = j.location_code and sd.day = j.day),
    'buttons', (select coalesce(jsonb_agg(x order by x->>'group', (x->>'order')::int, (x->>'pieces')::numeric desc), '[]') from (
        select jsonb_build_object('item', item, 'group', case when kind in ('munchkin', 'munchkin_other', 'offer_munchkin') then 'Munchkins' else 'Donuts' end,
                 'kind', case when kind in ('donut', 'munchkin') then 'counted' when kind in ('offer_donut', 'offer_munchkin') then 'offer' when kind = 'fancy' then 'fancy' else 'other' end,
                 'order', case when kind in ('donut', 'munchkin') then 1 when kind in ('offer_donut', 'offer_munchkin') then 3 else 2 end,
                 'each', max(pcs), 'rung', round(sum(qty)), 'pieces', round(sum(qty * pcs)), 'dollars', round(sum(amount)), 'stores', count(distinct location_code)) x
        from bj where kind <> 'not_counted' group by item, kind) q),
    'not_counted', (select coalesce(jsonb_agg(jsonb_build_object('item', item, 'rung', rung, 'dollars', dollars) order by rung desc), '[]') from (select item, round(sum(qty)) rung, round(sum(amount)) dollars from bj where kind = 'not_counted' group by item) q),
    'products', (select coalesce(jsonb_agg(jsonb_build_object('product', product, 'category', category, 'group', grp, 'pieces', pieces, 'cost', cost, 'stores', stores,
                 'button', case when grp = 'Other' then 'none' when product ~* '^unfinished' then 'none' when grp = 'Munchkins' then 'munchkin' when grp = 'Fancies' then 'fancy' else 'donut' end) order by grp, pieces desc), '[]') from (
        select product, max(category) category, grp, round(sum(invoiced)) pieces, round(sum(invoiced * unit_price)) cost, count(distinct location_code) stores from pj group by product, grp) q)) into r;
  return r;
end $$;
revoke all on function public.dunkin_sellthrough2() from public, anon;
grant execute on function public.dunkin_sellthrough2() to authenticated;
