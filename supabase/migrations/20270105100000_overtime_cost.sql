-- Labor > Overtime: what overtime costs, by store, over the last full week, the last full month and the last 12 months.
-- Reads ct_labor_used (manager clocks already left out). Store totals only, no names. Adds one function and changes no row.
-- No feed gives overtime dollars apart, so they are worked out: a store's plain hourly rate is its labor dollars over (regular hours + 1.5 x overtime hours), last 12 months.
-- Checked Jan 2, 2027 on 2,460 store-weeks: a week with more of its hours in overtime costs $8.26 more an overtime hour; half the plain rate is $7.34.
-- "extra" is the half rate on top: all that goes away when the same hours are worked by people under 40. Only states that send overtime hours (Illinois).
create or replace function public.dunkin_overtime_cost() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare z date; a date; wa date; ma date; mz date; v jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(day) into z from ct_labor_used where reg_hours + ot_hours > 0; if z is null then return jsonb_build_object('allowed', true, 'none', true); end if;
  a := z - 363; wa := date_trunc('week', z + 1)::date - 7; ma := (date_trunc('month', z + 1) - interval '1 month')::date; mz := (date_trunc('month', z + 1) - interval '1 day')::date;
  with st as (select distinct l.code, l.state from ct_locations l join ct_labor_used u on u.location_code = l.code where u.ot_hours > 0 and u.day > z - 364),
  ok as (select l.code from ct_locations l where l.state in (select state from st)),
  d as (select u.location_code c, u.day, u.reg_hours::float8 r, u.ot_hours::float8 o, u.cost::float8 cost from ct_labor_used u join ok on ok.code = u.location_code where u.day between least(a, ma) and z and u.reg_hours + u.ot_hours > 0),
  s as (select c, sum(cost) filter (where day >= a) / nullif(sum(r + 1.5 * o) filter (where day >= a), 0) base, count(*) filter (where day >= a) days,
      sum(o) filter (where day between wa and wa + 6) wo, sum(r + o) filter (where day between wa and wa + 6) wh, sum(cost) filter (where day between wa and wa + 6) wc,
      sum(o) filter (where day between ma and mz) mo, sum(r + o) filter (where day between ma and mz) mh, sum(cost) filter (where day between ma and mz) mc,
      sum(o) filter (where day >= a) yo, sum(r + o) filter (where day >= a) yh, sum(cost) filter (where day >= a) yc,
      sum(o) filter (where day between wa - 77 and wa + 6) / 12 per_week from d group by c),
  w as (select c, date_trunc('week', day)::date w, sum(o) o from d where day between wa - 77 and wa + 6 group by 1, 2),
  wks as (select c, jsonb_agg(round(coalesce(o, 0)::numeric, 1) order by g) t, count(*) filter (where o >= 20) over20 from (select s.c, g::date g, (select w.o from w where w.c = s.c and w.w = g::date) o from s cross join generate_series(wa - 77, wa, interval '7 days') g) q group by c),
  mon as (select date_trunc('month', d.day)::date m, sum(d.o) o, sum(.5 * d.o * s.base) x, count(distinct d.day) n from d join s using (c) group by 1)
  select jsonb_build_object('allowed', true, 'to', z, 'week', jsonb_build_array(wa, wa + 6), 'month', jsonb_build_array(ma, mz), 'year', jsonb_build_array(a, z), 'states', (select jsonb_agg(distinct state) from st),
    'columns', jsonb_build_array('code', 'rate', 'days', 'week_ot', 'week_hours', 'week_cost', 'month_ot', 'month_hours', 'month_cost', 'year_ot', 'year_hours', 'year_cost', 'ot_per_week', 'weeks_over_20', 'weekly'),
    'stores', (select jsonb_agg(jsonb_build_array(s.c, round(s.base::numeric, 2), s.days, round(wo::numeric, 1), round(wh::numeric, 1), round(wc::numeric), round(mo::numeric, 1), round(mh::numeric, 1), round(mc::numeric), round(yo::numeric, 1), round(yh::numeric, 1), round(yc::numeric), round(per_week::numeric, 1), k.over20, k.t) order by yo * base desc nulls last) from s join wks k using (c)),
    'months', (select jsonb_agg(jsonb_build_array(m, round(o::numeric), round(x::numeric), n) order by m) from mon),
    'unsure', (select coalesce(jsonb_agg(code), '[]') from labor_clock_state where paid is null)) into v;
  return v;
end $$;
revoke all on function public.dunkin_overtime_cost() from public, anon; grant execute on function public.dunkin_overtime_cost() to authenticated;
