-- SALES > ITEMS > ADD-ONS (branch addons). New functions only, nothing is replaced. Reads ct_addons_hour and never fills it: days join by themselves, whether they come from
-- the loads by hand or from the morning read (20270102112000_night_addons.sql, not applied when this was written).
--   An add-on: a check with a drink that also has food or a donut. Rates are of checks with a drink.
--   Like with like: what a store's rate would be if it did what all stores together do in each hour, each way of ordering, weekdays and weekends apart. Stores with a drive-thru
--   and stores without one are kept apart. The store's own rate less that is its gap. The app then holds the gap against the 12 stores nearest in visits (addons.ts).
--   Which days: the ones picked when 7 or more of them are on file (the last 63 of a longer stretch). Otherwise the last 28 days on file up to the last day picked, or the first 28
--   when nothing is that old. A day is on file with 10 stores or more. A store counts with half of the days and 300 checks with a drink at the window and counter.
create or replace function public.addon_lane(w text) returns text language sql immutable set search_path to '' as $$
  select case w when '3' then 'dt' when '1' then 'in' when '10' then 'adt' when '9' then 'awi' when '17' then 'kio' when '18' then 'kio' when '19' then 'del' when '20' then 'del' when '21' then 'del' else 'oth' end $$;
revoke all on function public.addon_lane(text) from public, anon, authenticated;

create or replace function public.addons_days(p_from date, p_to date) returns date[] language plpgsql stable security definer set search_path to 'public' as $fn$
declare al date[]; r date[];
begin
  with recursive q as (select min(day) as day from ct_addons_hour union all select (select min(a.day) from ct_addons_hour a where a.day > q.day) from q where q.day is not null)
  select array_agg(q.day order by q.day) into al from q where q.day is not null and (select count(*) from (select 1 from ct_locations l where l.active and l.code <> '000000' and exists (select 1 from ct_addons_hour a where a.location_code = l.code and a.day = q.day) limit 10) z) >= 10;
  if al is null then return '{}'; end if;
  select array_agg(d order by d) into r from (select d from unnest(al) d where d between p_from and p_to order by d desc limit 63) z;
  if coalesce(cardinality(r), 0) >= 7 then return r; end if;
  select array_agg(d order by d) into r from (select d from unnest(al) d where d <= coalesce(p_to, al[cardinality(al)]) order by d desc limit 28) z;
  if coalesce(cardinality(r), 0) >= 7 then return r; end if;
  return al[1:28];
end $fn$;
revoke all on function public.addons_days(date, date) from public, anon, authenticated;

create or replace function public.addons_make(v_days date[]) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '32MB' as $fn$
declare r jsonb; a date := v_days[1]; z date := v_days[cardinality(v_days)]; n integer := cardinality(v_days);
begin
  if coalesce(n, 0) = 0 then return jsonb_build_object('none', true); end if;
  with x as materialized (select location_code c, addon_lane(way) w, hour h, extract(isodow from day) >= 6 we, sum(checks) ck, sum(drink) dr, sum(food) fo, sum(donut) dn, sum(drink_any) da, sum(drink_food) df, sum(drink_donut) dd, sum(items) it, sum(cup_s + cup_m + cup_l + cup_xl) cu, sum(cup_l + cup_xl) bg, sum(amount) am, sum(amount_drink_only) ao, sum(amount_drink_any) aa
      from ct_addons_hour where day between a and z and day = any (v_days) group by 1, 2, 3, 4),
  sd as (select location_code c, count(distinct day) n from ct_addons_hour where day between a and z and day = any (v_days) group by 1),
  vo as (select location_code c, avg(checks)::float8 v from ct_sales_day where day between a and z and day = any (v_days) and checks > 0 group by 1),
  st as materialized (select x.c, max(sd.n) n, max(vo.v) v, coalesce(sum(ck) filter (where w = 'dt'), 0) >= 0.1 * sum(ck) filter (where w in ('dt', 'in')) dt from x join sd using (c) join vo using (c) group by 1 having max(sd.n) * 2 >= cardinality(v_days) and sum(dr) filter (where w in ('dt', 'in')) >= 300),
  y as materialized (select x.*, st.dt from x join st using (c)),
  g as materialized (select dt, w, h, we, sum(da)::float8 / nullif(sum(dr), 0) a, sum(df)::float8 / nullif(sum(dr), 0) f, sum(dd)::float8 / nullif(sum(dr), 0) d, sum(bg)::float8 / nullif(sum(cu), 0) b from y group by 1, 2, 3, 4),
  e as materialized (select y.c, y.h, y.w, sum(dr) dr, sum(da) da, sum(df) df, sum(dd) dd, sum(cu) cu, sum(bg) bg, sum(dr * g.a) ea, sum(dr * g.f) ef, sum(dr * g.d) ed, sum(cu * g.b) eb from y join g using (dt, w, h, we) where y.w in ('dt', 'in', 'adt', 'awi') group by 1, 2, 3),
  ea as (select c, jsonb_build_array(sum(dr), sum(da), round(sum(ea)), sum(df), round(sum(ef)), sum(dd), round(sum(ed)), sum(cu), sum(bg), round(sum(eb))) j from e where w in ('dt', 'in') group by 1),
  ep as (select c, jsonb_build_array(sum(dr), sum(da), round(sum(ea))) j from e where w in ('adt', 'awi') group by 1),
  ln as (select c, jsonb_object_agg(w, jsonb_build_array(ck, dr, da, df, dd, it, cu, bg)) j from (select c, w, sum(ck) ck, sum(dr) dr, sum(da) da, sum(df) df, sum(dd) dd, sum(it) it, sum(cu) cu, sum(bg) bg from y group by 1, 2) q group by 1),
  it as (select sum(qty) filter (where cat in ('Breakfast sandwiches', 'Wraps, hash browns and snacks', 'Bagels', 'Muffins', 'Other bakery')) fq, sum(amount) filter (where cat in ('Breakfast sandwiches', 'Wraps, hash browns and snacks', 'Bagels', 'Muffins', 'Other bakery')) fa from (select item_category(item) cat, sum(qty) qty, sum(amount) amount from item_days_kept where day between a and z and day = any (v_days) and not part and amount > 0 group by 1) q),
  cp as (select item, sum(amount)::float8 / sum(qty)::float8 p, sum(qty)::float8 q from item_days_kept where day between a and z and day = any (v_days) and not part and amount > 0 and qty > 0 and (item like '%Medium%' or item like '%Large%') group by 1 having sum(qty) >= 50),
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
revoke all on function public.addons_make(date[]) from public, anon, authenticated;
grant execute on function public.addon_lane(text), public.addons_days(date, date), public.addons_make(date[]) to service_role;

create or replace function public.keep_addons() returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare t timestamptz := clock_timestamp(); d date[] := addons_days(null, null); v jsonb := addons_make(d) || jsonb_build_object('key', md5(d::text)); ms integer := round(extract(epoch from clock_timestamp() - t) * 1000);
begin
  insert into kept_answers as k (k, answer, took_ms, made_at) values ('addons', v, ms, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return ms;
end $fn$;
revoke all on function public.keep_addons() from public, anon, authenticated;
grant execute on function public.keep_addons() to service_role;

-- For the app. Members only. The latest 28 days come ready; any other stretch is worked out when asked
create or replace function public.dunkin_addons(p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare d date[]; v jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  d := addons_days(p_from, p_to);
  select answer into v from kept_answers where k = 'addons' and answer->>'key' = md5(d::text);
  return jsonb_build_object('allowed', true, 'picked', (select count(*) from unnest(d) x where x between p_from and p_to)) || coalesce(v, addons_make(d));
end $fn$;
revoke all on function public.dunkin_addons(date, date) from public, anon;
grant execute on function public.dunkin_addons(date, date) to authenticated, service_role;
