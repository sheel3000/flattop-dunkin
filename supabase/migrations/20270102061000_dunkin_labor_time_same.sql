-- dunkin_labor_time(): each row also says how many store days it stands on ('sd', and 'osd' for the stores with overtime on file), and carries
-- 'same': hours, cost and overtime at the same stores on matching days somebody worked, this year and last, with their store days. The chart's
-- totals for a group were held against every store then open, so new stores read as more hours. Nothing else in the answer changed.
-- Started from the function as it was live (it reads ct_labor_used, branch clock).
CREATE OR REPLACE FUNCTION public.dunkin_labor_time(p_store text DEFAULT NULL::text, p_grain text DEFAULT 'day'::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_state text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
 SET enable_nestloop TO 'off'
 SET jit TO 'off'
 SET work_mem TO '48MB'
AS $function$
declare
  v_floor constant numeric := 100;
  v_codes text[]; v_first date; v_last date; v_from date; v_to date; v_n int; v_shift int; v_ot text[]; v_states text[]; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then
    return jsonb_build_object('allowed', false);
  end if;
  if p_grain is null or p_grain not in ('day', 'week', 'month') then
    return jsonb_build_object('allowed', true, 'error', 'grain must be day, week or month');
  end if;
  select array_agg(l.code), array_agg(distinct coalesce(l.state, 'No state')) into v_codes, v_states from ct_locations l
  where l.code <> '000000' and case when p_store is not null then l.code = p_store else p_state is null or coalesce(l.state, 'No state') = p_state end
    and exists (select 1 from ct_labor_used b where b.location_code = l.code);
  select min(b.day), max(b.day) into v_first, v_last from ct_labor_used b where b.location_code = any (v_codes) and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0;
  v_out := jsonb_build_object('allowed', true, 'store', p_store, 'state', case when p_store is null then p_state end, 'grain', p_grain, 'first', v_first, 'last', v_last);
  if v_first is null then return v_out || jsonb_build_object('rows', '[]'::jsonb); end if;
  -- the latest day is the latest with sales or labor anywhere in these stores, so a day whose labor is late still shows as missing
  select greatest(v_last, max(s.day)) into v_to from ct_sales_day s where s.location_code = any (v_codes) and s.net >= v_floor;
  v_to := least(coalesce(p_to, v_to), v_to);
  v_from := case p_grain when 'day' then greatest(coalesce(p_from, v_to - 29), v_to - 399)
                         when 'week' then date_trunc('week', coalesce(p_from, v_to - 84)::timestamp)::date
                         else date_trunc('month', coalesce(p_from, v_first)::timestamp)::date end;
  if v_from > v_to then return v_out || jsonb_build_object('from', v_from, 'to', v_to, 'rows', '[]'::jsonb); end if;
  v_n := v_to - v_from + 1;
  v_shift := case when p_grain = 'week' then ((v_n + 6) / 7) * 7 else v_n end;
  select array_agg(distinct coalesce(l.state, 'No state')) into v_ot from ct_locations l
  where l.code <> '000000' and exists (select 1 from ct_labor_used b where b.location_code = l.code and b.ot_hours > 0);

  with loc as materialized (
    select l.code c, l.code = any (v_codes) ins, coalesce(l.state, 'No state') = any (coalesce(v_ot, '{}')) has_ot from ct_locations l where l.code <> '000000'),
  d as materialized (
    select x.c, x."day", loc.ins, loc.has_ot, x.h, x.cost, case when loc.has_ot then x.ot end ot, x.net, x.ck, x.h > 0 lab, x.net >= v_floor sal, (x.h > 0 and x.net >= v_floor) both_
    from (select coalesce(s.location_code, b.location_code) c, coalesce(s.day, b.day) "day", coalesce(s.net, 0)::float8 net, coalesce(s.checks, 0)::float8 ck,
                 (coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0))::float8 h, coalesce(b.ot_hours, 0)::float8 ot, coalesce(b.cost, 0)::float8 cost
          from (select location_code, day, net, checks from ct_sales_day where day between least(v_from - 366, v_from - v_shift) and v_to) s
          full join (select location_code, day, reg_hours, ot_hours, cost from ct_labor_used where day between least(v_from - 366, v_from - v_shift) and v_to) b on b.location_code = s.location_code and b.day = s.day) x
    join loc on loc.c = x.c
    where loc.ins or x."day" >= v_from),
  f as materialized (   -- this stretch (yr 0), and the same stretch a year earlier moved onto it (yr 1). k is the day, week or month a row falls in
    select e.*, case p_grain when 'day' then md when 'week' then md - (extract(isodow from md)::int - 1) else md - (extract(day from md)::int - 1) end k
    from (select d.*, 0 yr, d."day" md from d where d."day" >= v_from
          union all
          select d.*, 1, case when p_grain = 'month' then (d."day" + interval '1 year')::date else d."day" + 364 end from d
          where d.ins and case when p_grain = 'month' then (d."day" + interval '1 year')::date else d."day" + 364 end between v_from and v_to) e),
  ps as (select g::date k, least((g + case p_grain when 'day' then interval '0' when 'week' then interval '6 days' else interval '1 month' - interval '1 day' end)::date, v_to) z
         from generate_series(v_from::timestamp, v_to::timestamp, case p_grain when 'day' then interval '1 day' when 'week' then interval '7 days' else interval '1 month' end) g),
  ms as materialized (   -- one line a store and period, for both years
    select yr, k, c, bool_or(ins) ins, bool_or(has_ot) has_ot, sum(h) h, sum(ot) ot, sum(cost) cost, sum(ck) ck, sum(net) net,
           sum(net) filter (where both_) nb, sum(cost) filter (where both_) cb, sum(h) filter (where both_) hb, sum(ck) filter (where both_) kb,
           count(*) filter (where lab) lsd, count(*) filter (where lab and has_ot) osd, count(*) filter (where sal) ssd, count(*) filter (where sal and not lab) gsd
    from f group by 1, 2, 3),
  dy as (select yr, k, count(*) n from (select yr, k, md from f where ins and lab group by 1, 2, 3) q group by 1, 2),
  a as (select yr, k, sum(h) h, sum(ot) ot, sum(cost) cost, sum(ck) ck, count(*) filter (where lsd > 0) stores, sum(nb) nb, sum(cb) cb, sum(hb) hb, sum(kb) kb, sum(net) net, sum(lsd) lsd, sum(osd) osd, sum(ssd) ssd, sum(gsd) gsd
        from ms where ins group by 1, 2),
  aj as (select a.yr, a.k, lsd, gsd > 0.1 * ssd gap, jsonb_build_object('h', round(h::numeric, 2), 'ot', round(ot::numeric, 2), 'cost', round(cost::numeric, 2), 'pct', round((100 * cb / nullif(nb, 0))::numeric, 2), 'pay', round((cost / nullif(h, 0))::numeric, 2),
               'splh', round((nb / nullif(hb, 0))::numeric, 2), 'ck', ck, 'cplh', round((kb / nullif(hb, 0))::numeric, 2), 'net', round(net::numeric, 2), 'days', coalesce(dy.n, 0), 'stores', stores, 'sd', lsd, 'osd', osd) j
         from a left join dy on dy.yr = a.yr and dy.k = a.k),
  sj as (   -- for each row, the same stores on matching days somebody worked, as the 'year' block is for the whole stretch. o: the ones with overtime on file
    select x.k, jsonb_build_object('stores', count(distinct x.c), 'sd', count(*), 'h', round(sum(x.h)::numeric, 2), 'h0', round(sum(o.h)::numeric, 2), 'cost', round(sum(x.cost)::numeric, 2), 'cost0', round(sum(o.cost)::numeric, 2),
             'osd', count(*) filter (where x.has_ot), 'ot', round(sum(x.ot)::numeric, 2), 'ot0', round(sum(o.ot)::numeric, 2)) j
    from f x join f o on o.c = x.c and o.md = x.md where x.yr = 0 and o.yr = 1 and x.ins and x.lab and o.lab group by 1),
  mx as (select k, max(lsd) m from ms where yr = 0 group by 1),
  mj as (select ms.k, jsonb_build_object('n', count(*), 'h', round((percentile_cont(0.5) within group (order by h))::numeric, 2), 'cost', round((percentile_cont(0.5) within group (order by cost))::numeric, 2),
               'ot', round((percentile_cont(0.5) within group (order by ot) filter (where ms.has_ot))::numeric, 2),
               'pct', round((percentile_cont(0.5) within group (order by 100 * cb / nullif(nb, 0)))::numeric, 2), 'pay', round((percentile_cont(0.5) within group (order by cost / nullif(h, 0)))::numeric, 2),
               'splh', round((percentile_cont(0.5) within group (order by nb / nullif(hb, 0)))::numeric, 2)) j
         from ms join mx on mx.k = ms.k where ms.yr = 0 and ms.lsd > 0 and ms.lsd >= 0.8 * mx.m group by 1),
  rw as (select jsonb_agg(coalesce(c.j, '{}'::jsonb) || jsonb_build_object('k', ps.k, 'z', ps.z, 'gap', coalesce(c.gap, true), 'ly', case when y.lsd > 0 and not y.gap then y.j end, 'same', case when y.lsd > 0 and not y.gap then sj.j end, 'mid', mj.j) order by ps.k) j
         from ps left join aj c on c.k = ps.k and c.yr = 0 left join aj y on y.k = ps.k and y.yr = 1 left join mj on mj.k = ps.k left join sj on sj.k = ps.k),
  tt as (select jsonb_build_object('h', round(sum(h)::numeric, 2), 'ot', round(sum(ot)::numeric, 2), 'cost', round(sum(cost)::numeric, 2), 'pct', round((100 * sum(cb) / nullif(sum(nb), 0))::numeric, 2), 'pay', round((sum(cost) / nullif(sum(h), 0))::numeric, 2),
               'splh', round((sum(nb) / nullif(sum(hb), 0))::numeric, 2), 'ck', sum(ck), 'cplh', round((sum(kb) / nullif(sum(hb), 0))::numeric, 2), 'net', round(sum(net)::numeric, 2), 'store_days', sum(lsd)) j, sum(lsd) sd from a where yr = 0),
  pr as (   -- matched store-days: the stretch before, and a year earlier
    select 'before' w, x."day", o."day" od, x.h, x.ot, x.cost, x.net, x.ck, o.h h0, o.ot ot0, o.cost cost0, o.net net0, o.ck ck0, x.both_ and o.both_ b
    from d x join d o on o.c = x.c and o."day" = x."day" - v_shift
    where x.ins and x."day" >= v_from and x.lab and o.lab
    union all
    select 'year', x."day", o."day", x.h, x.ot, x.cost, x.net, x.ck, o.h, o.ot, o.cost, o.net, o.ck, x.both_ and o.both_
    from f x join f o on o.c = x.c and o.md = x.md
    where x.yr = 0 and o.yr = 1 and x.ins and x.lab and o.lab),
  pj as (select w, jsonb_build_object('store_days', count(*), 'from', min("day"), 'to', max("day"), 'from0', min(od), 'to0', max(od), 'cover', round(count(*) / nullif((select sd from tt), 0), 3),
               'h', round(sum(h)::numeric, 2), 'h0', round(sum(h0)::numeric, 2), 'ot', round(sum(ot)::numeric, 2), 'ot0', round(sum(ot0)::numeric, 2), 'cost', round(sum(cost)::numeric, 2), 'cost0', round(sum(cost0)::numeric, 2),
               'pct', round((100 * sum(cost) filter (where b) / nullif(sum(net) filter (where b), 0))::numeric, 2), 'pct0', round((100 * sum(cost0) filter (where b) / nullif(sum(net0) filter (where b), 0))::numeric, 2),
               'hb', round((sum(h) filter (where b))::numeric, 2), 'hb0', round((sum(h0) filter (where b))::numeric, 2), 'ck', sum(ck) filter (where b), 'ck0', sum(ck0) filter (where b)) j from pr group by 1),
  ab as (select jsonb_agg(m order by m) j from (   -- months of the year earlier that have sales but hardly any labor on file yet
         select to_char("day", 'YYYY-MM') m from d where ins and "day" between v_from - 366 and v_to - 364 and sal group by 1 having count(*) filter (where not lab) > 0.5 * count(*)) q)
  select v_out || jsonb_build_object('from', v_from, 'to', v_to, 'stores', cardinality(v_codes), 'states', to_jsonb(v_states), 'ot_states', coalesce(to_jsonb(v_ot), '[]'::jsonb), 'rows', rw.j, 'now', tt.j,
         'before', (select j from pj where w = 'before'), 'year', (select j from pj where w = 'year'), 'no_labor', coalesce(ab.j, '[]'::jsonb))
  into v_out from rw, tt, ab;
  return v_out;
end
$function$;
