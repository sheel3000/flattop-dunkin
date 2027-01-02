-- Add-ons, quicker: the same answer. Hours are added up before the way of ordering is named, and items before their category is. Takes the place of addons_make from 20270102220000.
create or replace function public.addons_make(v_days date[]) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '32MB' as $fn$
declare r jsonb; a date := v_days[1]; z date := v_days[cardinality(v_days)]; n integer := cardinality(v_days);
begin
  if coalesce(n, 0) = 0 then return jsonb_build_object('none', true); end if;
  with x0 as materialized (select location_code c, way, hour h, extract(isodow from day) >= 6 we, sum(checks) ck, sum(drink) dr, sum(drink_any) da, sum(drink_food) df, sum(drink_donut) dd, sum(items) it, sum(cup_s + cup_m + cup_l + cup_xl) cu, sum(cup_l + cup_xl) bg, sum(amount) am, sum(amount_drink_only) ao, sum(amount_drink_any) aa
      from ct_addons_hour where day between a and z and day = any (v_days) group by 1, 2, 3, 4),
  x as materialized (select c, addon_lane(way) w, h, we, sum(ck) ck, sum(dr) dr, sum(da) da, sum(df) df, sum(dd) dd, sum(it) it, sum(cu) cu, sum(bg) bg, sum(am) am, sum(ao) ao, sum(aa) aa from x0 group by 1, 2, 3, 4),
  sd as (select location_code c, count(distinct day) n from ct_addons_hour where day between a and z and day = any (v_days) group by 1),
  vo as (select location_code c, avg(checks)::float8 v from ct_sales_day where day between a and z and day = any (v_days) and checks > 0 group by 1),
  st as materialized (select x.c, max(sd.n) n, max(vo.v) v, coalesce(sum(ck) filter (where w = 'dt'), 0) >= 0.1 * sum(ck) filter (where w in ('dt', 'in')) dt from x join sd using (c) join vo using (c) group by 1 having max(sd.n) * 2 >= cardinality(v_days) and sum(dr) filter (where w in ('dt', 'in')) >= 300),
  y as materialized (select x.*, st.dt from x join st using (c)),
  g as materialized (select dt, w, h, we, sum(da)::float8 / nullif(sum(dr), 0) a, sum(df)::float8 / nullif(sum(dr), 0) f, sum(dd)::float8 / nullif(sum(dr), 0) d, sum(bg)::float8 / nullif(sum(cu), 0) b from y group by 1, 2, 3, 4),
  e as materialized (select y.c, y.h, y.w, sum(dr) dr, sum(da) da, sum(df) df, sum(dd) dd, sum(cu) cu, sum(bg) bg, sum(dr * g.a) ea, sum(dr * g.f) ef, sum(dr * g.d) ed, sum(cu * g.b) eb from y join g using (dt, w, h, we) where y.w in ('dt', 'in', 'adt', 'awi') group by 1, 2, 3),
  ea as (select c, jsonb_build_array(sum(dr), sum(da), round(sum(ea)), sum(df), round(sum(ef)), sum(dd), round(sum(ed)), sum(cu), sum(bg), round(sum(eb))) j from e where w in ('dt', 'in') group by 1),
  ep as (select c, jsonb_build_array(sum(dr), sum(da), round(sum(ea))) j from e where w in ('adt', 'awi') group by 1),
  ln as (select c, jsonb_object_agg(w, jsonb_build_array(ck, dr, da, df, dd, it, cu, bg)) j from (select c, w, sum(ck) ck, sum(dr) dr, sum(da) da, sum(df) df, sum(dd) dd, sum(it) it, sum(cu) cu, sum(bg) bg from y group by 1, 2) q group by 1),
  im as materialized (select item, sum(qty) qty, sum(amount) amount from item_days_kept where day between a and z and day = any (v_days) and not part and amount > 0 group by 1),
  it as (select sum(qty) filter (where cat in ('Breakfast sandwiches', 'Wraps, hash browns and snacks', 'Bagels', 'Muffins', 'Other bakery')) fq, sum(amount) filter (where cat in ('Breakfast sandwiches', 'Wraps, hash browns and snacks', 'Bagels', 'Muffins', 'Other bakery')) fa from (select item_category(item) cat, qty, amount from im) q),
  cp as (select item, amount::float8 / qty::float8 p, qty::float8 q from im where qty >= 50 and (item like '%Medium%' or item like '%Large%')),
  cd as (select sum((l.p - m.p) * least(l.q, m.q)) / nullif(sum(least(l.q, m.q)), 0) v from cp m join cp l on l.item = replace(m.item, 'Medium', 'Large') where m.item like '%Medium%'),
  dm as (select sum(d1a) / nullif(sum(d1q), 0) p, sum(dc) / nullif(sum(dd), 0) c from donut_money_days where day between a and z and day = any (v_days) and ok and dd > 0)
  select jsonb_build_object('from', a, 'to', z, 'days', n, 'on_file', between_runs(v_days), 'trading', (select count(distinct location_code) from ct_sales_day where day = z and net >= 100), 'some', (select count(*) from sd),
      'price', jsonb_build_object('food', (select round(fa / nullif(fq, 0), 2) from it), 'donut', (select round(p, 2) from dm), 'donut_cost', (select round(c, 3) from dm), 'cup', (select round(v::numeric, 2) from cd)),
      'lanes', (select jsonb_agg(jsonb_build_array(w, ck, dr, da, df, dd, it, cu, bg, round(am), round(ao), round(aa)) order by ck desc) from (select w, sum(ck) ck, sum(dr) dr, sum(da) da, sum(df) df, sum(dd) dd, sum(it) it, sum(cu) cu, sum(bg) bg, sum(am) am, sum(ao) ao, sum(aa) aa from y group by 1) q),
      'hours', (select jsonb_agg(jsonb_build_array(w, h, dr, da, df, dd, cu, bg) order by w, h) from (select w, h, sum(dr) dr, sum(da) da, sum(df) df, sum(dd) dd, sum(cu) cu, sum(bg) bg from y where w in ('dt', 'in') group by 1, 2) q),
      'stores', (select jsonb_agg(jsonb_build_object('code', st.c, 'dt', st.dt, 'days', st.n, 'visits', round(st.v), 'lanes', ln.j, 'asked', ea.j, 'app', ep.j) order by st.c) from st join ln using (c) join ea using (c) left join ep using (c)),
      'by_hour', (select jsonb_agg(jsonb_build_array(c, h, dr, da, ea, df, ef, dd, ed) order by c, h) from (select c, h, sum(dr) dr, sum(da) da, round(sum(ea)::numeric, 1) ea, sum(df) df, round(sum(ef)::numeric, 1) ef, sum(dd) dd, round(sum(ed)::numeric, 1) ed from e where w in ('dt', 'in') group by 1, 2 having sum(dr) >= 40) q)) into r;
  return r;
end $fn$;
