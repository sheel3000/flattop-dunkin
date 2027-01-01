-- Any stretch of days added up in the database: a day, a week, a month, a range, a whole year. Two functions, both new; nothing else changes.
-- dunkin_period: one row a store and one row a day for p_from to p_to, next to the stretch a year before (p_year_from, p_year_to) and the one just before (p_prev_from, p_prev_to).
--   Same store, same day, $100 or more on both sides, for every change. Two days are the same day when they are as far into their own stretch: the page sends 364 days back for a
--   day, a week and a range, and the 1st of the month a year before for a month, so the same rule gives "same weekday" and "same date".
--   Labor is ct_labor_used (the punches the Labor page leaves out are left out here too), and its share counts a store's day only with hours worked and $100 or more in sales.
--   Checks are the sales feed's own count (ct_sales_day.checks), on file for every day; the average check is over the days that have one.
-- dunkin_period_grid: every store against every day, week (Monday) or month of a stretch, for the heat maps.
create or replace function public.dunkin_period(p_from date, p_to date, p_year_from date default null, p_year_to date default null, p_prev_from date default null, p_prev_to date default null, p_codes text[] default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare v_out jsonb; v_floor constant numeric := 100; v_yf date; v_yt date; v_pf date; v_pt date; v_y int; v_p int;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then return jsonb_build_object('allowed', true, 'error', 'a first and a last day are needed, at most three years apart'); end if;
  v_yf := coalesce(p_year_from, p_from - 364); v_yt := coalesce(p_year_to, v_yf + (p_to - p_from)); v_pf := coalesce(p_prev_from, p_from - (p_to - p_from + 1)); v_pt := coalesce(p_prev_to, v_pf + (p_to - p_from));
  v_y := p_from - v_yf; v_p := p_from - v_pf;
  with st as materialized (select code c from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))),
  s as materialized (select s.location_code c, s.day, s.net, coalesce(s.checks, 0)::numeric tx, coalesce(s.comps, 0) comps, coalesce(s.voids, 0) voids, coalesce(s.void_count, 0) vn
         from ct_sales_day s join st on st.c = s.location_code where s.net is not null and (s.day between p_from and p_to or s.day between v_yf and v_yt or s.day between v_pf and v_pt)),
  b as materialized (select b.location_code c, b.day, coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) hours, coalesce(b.ot_hours, 0) ot, coalesce(b.cost, 0) cost
         from ct_labor_used b join st on st.c = b.location_code where b.day between p_from and p_to or b.day between v_yf and v_yt or b.day between v_pf and v_pt),
  w(k, a, z) as (values ('cur', p_from, p_to), ('year', v_yf, v_yt), ('prev', v_pf, v_pt)),
  -- each stretch on its own: everything on file in it
  ws as materialized (select w.k, s.c, s.day, s.net, s.tx, s.comps, s.voids, s.vn from w join s on s.day between w.a and w.z),
  wb as materialized (select w.k, b.c, b.day, b.hours, b.ot, b.cost, s.net, (b.hours > 0 and coalesce(s.net, 0) >= v_floor) ok from w join b on b.day between w.a and w.z left join s on s.c = b.c and s.day = b.day),
  t as (select k, c, sum(net) net, count(*) filter (where net >= v_floor) days, sum(tx) filter (where tx > 0) tx, sum(net) filter (where tx > 0) tx_net, sum(comps) comps, sum(voids) voids, sum(vn) vn from ws group by 1, 2),
  l as (select k, c, sum(cost) cost, sum(hours) hours, sum(ot) ot, sum(cost) filter (where ok) lcost, sum(net) filter (where ok) lnet, sum(hours) filter (where ok) lhours from wb group by 1, 2),
  -- the same store on the same day
  y as materialized (select a.c, a.day, a.net cur, o.net was, case when a.tx > 0 and o.tx > 0 then a.tx end cur_tx, case when a.tx > 0 and o.tx > 0 then o.tx end was_tx from s a join s o on o.c = a.c and o.day = a.day - v_y where a.day between p_from and p_to and o.day between v_yf and v_yt and a.net >= v_floor and o.net >= v_floor),
  p as materialized (select a.c, a.day, a.net cur, o.net was, case when a.tx > 0 and o.tx > 0 then a.tx end cur_tx, case when a.tx > 0 and o.tx > 0 then o.tx end was_tx from s a join s o on o.c = a.c and o.day = a.day - v_p where a.day between p_from and p_to and o.day between v_pf and v_pt and a.net >= v_floor and o.net >= v_floor),
  ys as (select c, count(*) days, sum(cur) cur, sum(was) was, sum(cur_tx) cur_tx, sum(was_tx) was_tx from y group by 1),
  ps as (select c, count(*) days, sum(cur) cur, sum(was) was, sum(cur_tx) cur_tx, sum(was_tx) was_tx from p group by 1),
  dd as (select day, sum(net) net, count(*) filter (where net >= v_floor) stores, sum(tx) filter (where tx > 0) tx, sum(net) filter (where tx > 0) tx_net from ws where k = 'cur' group by 1),
  dl as (select day, sum(cost) filter (where ok) lcost, sum(net) filter (where ok) lnet, sum(hours) filter (where ok) lhours, sum(ot) ot from wb where k = 'cur' group by 1),
  dy as (select day, count(*) stores, sum(cur) cur, sum(was) was from y group by 1),
  da as (select day + v_y as day, sum(net) net from ws where k = 'year' group by 1)
  select jsonb_build_object('allowed', true, 'floor', v_floor,
    'from', p_from, 'to', p_to, 'year', jsonb_build_object('from', v_yf, 'to', v_yt), 'prev', jsonb_build_object('from', v_pf, 'to', v_pt),
    'on_file', (select jsonb_object_agg(w.k, jsonb_build_object('sales', (select count(distinct day) from ws where ws.k = w.k and net >= v_floor), 'labor', (select count(distinct day) from wb where wb.k = w.k and hours > 0))) from w),
    'store_columns', jsonb_build_array('store', 'net', 'days', 'checks', 'checks_net', 'comps', 'voids', 'void_count', 'labor_cost', 'hours', 'ot', 'labor_share_cost', 'labor_share_net', 'labor_share_hours',
      'year_days', 'year_cur', 'year_was', 'year_cur_checks', 'year_was_checks', 'prev_days', 'prev_cur', 'prev_was', 'prev_cur_checks', 'prev_was_checks',
      'y_net', 'y_days', 'y_labor_share_cost', 'y_labor_share_net', 'p_net', 'p_days', 'p_checks', 'p_checks_net', 'p_labor_share_cost', 'p_labor_share_net', 'p_ot'),
    'stores', (select coalesce(jsonb_agg(jsonb_build_array(st.c, round(a.net, 2), a.days, a.tx, round(a.tx_net, 2), round(a.comps, 2), round(a.voids, 2), a.vn, round(la.cost, 2), round(la.hours, 2), round(la.ot, 2), round(la.lcost, 2), round(la.lnet, 2), round(la.lhours, 2),
        ys.days, round(ys.cur, 2), round(ys.was, 2), ys.cur_tx, ys.was_tx, ps.days, round(ps.cur, 2), round(ps.was, 2), ps.cur_tx, ps.was_tx,
        round(ty.net, 2), ty.days, round(ly.lcost, 2), round(ly.lnet, 2), round(tp.net, 2), tp.days, tp.tx, round(tp.tx_net, 2), round(lp.lcost, 2), round(lp.lnet, 2), round(lp.ot, 2)) order by st.c), '[]'::jsonb)
      from st left join t a on a.c = st.c and a.k = 'cur' left join t ty on ty.c = st.c and ty.k = 'year' left join t tp on tp.c = st.c and tp.k = 'prev'
      left join l la on la.c = st.c and la.k = 'cur' left join l ly on ly.c = st.c and ly.k = 'year' left join l lp on lp.c = st.c and lp.k = 'prev' left join ys on ys.c = st.c left join ps on ps.c = st.c
      where a.c is not null or ty.c is not null or tp.c is not null),
    'day_columns', jsonb_build_array('day', 'net', 'stores', 'checks', 'checks_net', 'labor_share_cost', 'labor_share_net', 'labor_share_hours', 'ot', 'year_stores', 'year_cur', 'year_was', 'y_net'),
    'days', (select coalesce(jsonb_agg(jsonb_build_array(dd.day, round(dd.net, 2), dd.stores, dd.tx, round(dd.tx_net, 2), round(dl.lcost, 2), round(dl.lnet, 2), round(dl.lhours, 2), round(dl.ot, 2), dy.stores, round(dy.cur, 2), round(dy.was, 2), round(da.net, 2)) order by dd.day), '[]'::jsonb)
      from dd left join dl using (day) left join dy using (day) left join da using (day)))
  into v_out;
  return v_out;
end $function$;
revoke all on function public.dunkin_period(date, date, date, date, date, date, text[]) from public, anon;
grant execute on function public.dunkin_period(date, date, date, date, date, date, text[]) to authenticated, service_role;

create or replace function public.dunkin_period_grid(p_from date, p_to date, p_grain text default 'day', p_codes text[] default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare v_out jsonb; v_floor constant numeric := 100;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_grain not in ('day', 'week', 'month') or (p_to - p_from) > (case p_grain when 'day' then 61 when 'week' then 370 else 1100 end) then
    return jsonb_build_object('allowed', true, 'error', 'days up to 62 at a time, weeks up to a year, months up to three years'); end if;
  with st as materialized (select code c from ct_locations where active and code <> '000000' and (p_codes is null or code = any (p_codes))),
  s as materialized (select s.location_code c, s.day, (case p_grain when 'day' then s.day else date_trunc(p_grain, s.day)::date end) g, s.net, s.checks::numeric tx from ct_sales_day s join st on st.c = s.location_code where s.net is not null and s.day between p_from and p_to),
  a as (select c, g, sum(net) net, count(*) filter (where net >= v_floor) days, sum(tx) filter (where tx > 0) tx from s group by 1, 2),
  l as (select s.c, s.g, sum(b.cost) cost, sum(s.net) net from s join ct_labor_used b on b.location_code = s.c and b.day = s.day where s.net >= v_floor and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0 and b.day between p_from and p_to group by 1, 2)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'grain', p_grain, 'columns', jsonb_build_array('store', 'start', 'net', 'days', 'checks', 'labor_share_cost', 'labor_share_net'),
    'spans', (select coalesce(jsonb_agg(jsonb_build_array(g, n) order by g), '[]'::jsonb) from (select g, count(distinct day) n from s where net >= v_floor group by 1) q),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(a.c, a.g, round(a.net, 0), a.days, a.tx, round(l.cost, 0), round(l.net, 0)) order by a.c, a.g), '[]'::jsonb) from a left join l using (c, g)))
  into v_out;
  return v_out;
end $function$;
revoke all on function public.dunkin_period_grid(date, date, text, text[]) from public, anon;
grant execute on function public.dunkin_period_grid(date, date, text, text[]) to authenticated, service_role;
