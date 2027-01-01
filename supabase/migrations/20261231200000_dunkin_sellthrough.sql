-- Applied Dec 31, 2026, 8:00 PM Central.
-- Donuts and Munchkins: pieces the kitchen delivered (Supplyit) next to pieces rung up at the register as donuts or Munchkins (Crunchtime),
-- by day and by store, for the days both exist. The gap is thrown out, given away, or rung under another button: it is an upper limit on waste, not waste itself.
-- Register buttons counted: 1 Donut, 6 Donuts, 12 Donuts, 1 Specialty Donut; 1, 3, 5, 10, 25 and 50 Munchkins.
create or replace function public.dunkin_sellthrough() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  with d as (
    select location_code, day,
      sum(invoiced) filter (where category in ('Donuts', 'Donuts: Custom', 'Fancies')) dd, sum(invoiced * unit_price) filter (where category in ('Donuts', 'Donuts: Custom', 'Fancies')) dc,
      sum(invoiced) filter (where category = 'Munchkins') md, sum(invoiced * unit_price) filter (where category = 'Munchkins') mc
    from sup_order_lines group by 1, 2),
  g as (
    select location_code, day,
      sum(case item when '1 Donut' then qty when '6 Donuts' then 6 * qty when '12 Donuts' then 12 * qty when '1 Specialty Donut' then qty else 0 end) ds,
      sum(case item when '1 Munchkin' then qty when '3 Munchkins' then 3 * qty when '5 Munchkins' then 5 * qty when '10 Munchkins' then 10 * qty when '25 Munchkins' then 25 * qty when '50 Munchkins' then 50 * qty else 0 end) ms,
      sum(amount) filter (where item in ('1 Donut', '6 Donuts', '12 Donuts', '1 Specialty Donut')) da,
      sum(amount) filter (where item in ('1 Munchkin', '3 Munchkins', '5 Munchkins', '10 Munchkins', '25 Munchkins', '50 Munchkins')) ma
    from ct_items_day where location_code in (select code from sup_stores) group by 1, 2),
  j as (select d.location_code, d.day, coalesce(d.dd, 0) dd, coalesce(d.dc, 0) dc, coalesce(d.md, 0) md, coalesce(d.mc, 0) mc, coalesce(g.ds, 0) ds, coalesce(g.ms, 0) ms, coalesce(g.da, 0) da, coalesce(g.ma, 0) ma
        from d join g on g.location_code = d.location_code and g.day = d.day where coalesce(d.dd, 0) + coalesce(d.md, 0) > 0)
  select jsonb_build_object(
    'from', (select min(day) from j), 'to', (select max(day) from j),
    'total', (select jsonb_build_object('stores', count(distinct location_code), 'donuts_delivered', round(sum(dd)), 'donuts_rung', round(sum(ds)), 'donut_pct', round(100 * sum(ds) / nullif(sum(dd), 0)),
                'munchkins_delivered', round(sum(md)), 'munchkins_rung', round(sum(ms)), 'munchkin_pct', round(100 * sum(ms) / nullif(sum(md), 0)),
                'donut_cost', round(sum(dc)), 'donut_sales', round(sum(da)), 'munchkin_cost', round(sum(mc)), 'munchkin_sales', round(sum(ma)),
                'donut_gap_cost', round(coalesce(sum((dd - ds) * dc / nullif(dd, 0)), 0)), 'munchkin_gap_cost', round(coalesce(sum((md - ms) * mc / nullif(md, 0)), 0))) from j),
    'days', (select coalesce(jsonb_agg(x order by x->>'day'), '[]') from (select jsonb_build_object('day', day, 'stores', count(*), 'donuts_delivered', round(sum(dd)), 'donuts_rung', round(sum(ds)), 'donut_pct', round(100 * sum(ds) / nullif(sum(dd), 0)),
                'munchkins_delivered', round(sum(md)), 'munchkins_rung', round(sum(ms)), 'munchkin_pct', round(100 * sum(ms) / nullif(sum(md), 0))) x from j group by day) q),
    'stores', (select coalesce(jsonb_agg(x order by (x->>'donut_pct')::numeric nulls last), '[]') from (
        select jsonb_build_object('code', j.location_code, 'name', coalesce(max(l.name), max(s.name)), 'donuts_delivered', round(sum(dd)), 'donuts_rung', round(sum(ds)), 'donut_pct', round(100 * sum(ds) / nullif(sum(dd), 0)),
                 'munchkins_delivered', round(sum(md)), 'munchkins_rung', round(sum(ms)), 'munchkin_pct', round(100 * sum(ms) / nullif(sum(md), 0)),
                 'gap_cost', round(coalesce(sum((dd - ds) * dc / nullif(dd, 0)), 0) + coalesce(sum((md - ms) * mc / nullif(md, 0)), 0)),
                 'days', jsonb_agg(jsonb_build_object('day', j.day, 'donut_pct', round(100 * ds / nullif(dd, 0)), 'munchkin_pct', round(100 * ms / nullif(md, 0))) order by j.day)) x
        from j left join ct_locations l on l.code = j.location_code left join sup_stores s on s.code = j.location_code group by j.location_code) q)) into r;
  return r;
end $$;
revoke all on function public.dunkin_sellthrough() from public, anon;
grant execute on function public.dunkin_sellthrough() to authenticated;
