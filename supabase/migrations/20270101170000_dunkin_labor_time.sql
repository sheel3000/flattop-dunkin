-- dunkin_labor_time(p_store, p_grain, p_from, p_to, p_state): labor over days, weeks or months for one store, one state, or every
-- store together. Read-only. Members only, like the other functions. One answer holds the stretch, the same stretch a year earlier,
-- the stretch before it, and the group's middle store.
--   p_store  a store code, or null for all of them
--   p_grain  'day', 'week' (Monday to Sunday, as on the Labor page) or 'month'
--   p_from   the first day. Null: 30 days, 13 weeks, or every month with labor on file. A week or month start is pulled back to its first day
--   p_to     the last day, never past the latest day on file. The period it falls in is cut there, and so is the same period a year earlier
--   p_state  'IL', 'IN', 'MI' to add up one state's stores (only used when p_store is null)
-- Applied Jan 1, 2027 as dunkin_labor_time, then again as dunkin_labor_time_faster (same answers, every store over every month in about
-- 0.6 seconds instead of 9). This file is the second one.
-- What counts, on purpose:
--   * hours are regular plus overtime hours; hours, overtime and cost are everything on file for the period.
--   * labor percent, sales per labor hour and checks per labor hour use only store-days with BOTH hours worked and sales (from $100, the
--     floor dunkin_years uses). So Christmas, a closed day, or a day with only one of the two on file cannot tilt them.
--   * pay per hour is cost over hours on days somebody worked.
--   * overtime is null, never 0, for a store whose whole state has none on file (Indiana and Michigan today). "ot_states" says which have it.
--   * "ly" is the same period a year earlier (same date for months; 364 days earlier, so the same weekday, for days and weeks). It is left
--     out until labor is on file for at least 90% of the store-days that had sales then, so it appears by itself as history loads.
--   * "gap" is true when a period has labor for less than 90% of its store-days with sales.
--   * "mid" is the median over all the group's stores, whichever stores are asked for: only stores that worked at least 80% as many
--     days in the period as the store that worked the most.
--   * "before" and "year" compare the whole stretch on matched store-days only: same store, and somebody worked on both dates. They carry
--     both sides (x and x0), the dates they cover, and "cover", the share of the stretch's store-days that could be matched.
create or replace function public.dunkin_labor_time(p_store text default null, p_grain text default 'day', p_from date default null, p_to date default null, p_state text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
set enable_nestloop to 'off'   -- the steps below carry no row counts, and every store over every month went from under a second to nine with nested loops
set jit to 'off'
set work_mem to '48MB'
as $function$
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
    and exists (select 1 from ct_labor_day b where b.location_code = l.code);
  select min(b.day), max(b.day) into v_first, v_last from ct_labor_day b where b.location_code = any (v_codes) and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0;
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
  where l.code <> '000000' and exists (select 1 from ct_labor_day b where b.location_code = l.code and b.ot_hours > 0);

  with loc as materialized (
    select l.code c, l.code = any (v_codes) ins, coalesce(l.state, 'No state') = any (coalesce(v_ot, '{}')) has_ot from ct_locations l where l.code <> '000000'),
  d as materialized (
    select x.c, x."day", loc.ins, loc.has_ot, x.h, x.cost, case when loc.has_ot then x.ot end ot, x.net, x.ck, x.h > 0 lab, x.net >= v_floor sal, (x.h > 0 and x.net >= v_floor) both_
    from (select coalesce(s.location_code, b.location_code) c, coalesce(s.day, b.day) "day", coalesce(s.net, 0)::float8 net, coalesce(s.checks, 0)::float8 ck,
                 (coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0))::float8 h, coalesce(b.ot_hours, 0)::float8 ot, coalesce(b.cost, 0)::float8 cost
          from (select location_code, day, net, checks from ct_sales_day where day between least(v_from - 366, v_from - v_shift) and v_to) s
          full join (select location_code, day, reg_hours, ot_hours, cost from ct_labor_day where day between least(v_from - 366, v_from - v_shift) and v_to) b on b.location_code = s.location_code and b.day = s.day) x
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
           count(*) filter (where lab) lsd, count(*) filter (where sal) ssd, count(*) filter (where sal and not lab) gsd
    from f group by 1, 2, 3),
  dy as (select yr, k, count(*) n from (select yr, k, md from f where ins and lab group by 1, 2, 3) q group by 1, 2),
  a as (select yr, k, sum(h) h, sum(ot) ot, sum(cost) cost, sum(ck) ck, count(*) filter (where lsd > 0) stores, sum(nb) nb, sum(cb) cb, sum(hb) hb, sum(kb) kb, sum(net) net, sum(lsd) lsd, sum(ssd) ssd, sum(gsd) gsd
        from ms where ins group by 1, 2),
  aj as (select a.yr, a.k, lsd, gsd > 0.1 * ssd gap, jsonb_build_object('h', round(h::numeric, 2), 'ot', round(ot::numeric, 2), 'cost', round(cost::numeric, 2), 'pct', round((100 * cb / nullif(nb, 0))::numeric, 2), 'pay', round((cost / nullif(h, 0))::numeric, 2),
               'splh', round((nb / nullif(hb, 0))::numeric, 2), 'ck', ck, 'cplh', round((kb / nullif(hb, 0))::numeric, 2), 'net', round(net::numeric, 2), 'days', coalesce(dy.n, 0), 'stores', stores) j
         from a left join dy on dy.yr = a.yr and dy.k = a.k),
  mx as (select k, max(lsd) m from ms where yr = 0 group by 1),
  mj as (select ms.k, jsonb_build_object('n', count(*), 'h', round((percentile_cont(0.5) within group (order by h))::numeric, 2), 'cost', round((percentile_cont(0.5) within group (order by cost))::numeric, 2),
               'ot', round((percentile_cont(0.5) within group (order by ot) filter (where ms.has_ot))::numeric, 2),
               'pct', round((percentile_cont(0.5) within group (order by 100 * cb / nullif(nb, 0)))::numeric, 2), 'pay', round((percentile_cont(0.5) within group (order by cost / nullif(h, 0)))::numeric, 2),
               'splh', round((percentile_cont(0.5) within group (order by nb / nullif(hb, 0)))::numeric, 2)) j
         from ms join mx on mx.k = ms.k where ms.yr = 0 and ms.lsd > 0 and ms.lsd >= 0.8 * mx.m group by 1),
  rw as (select jsonb_agg(coalesce(c.j, '{}'::jsonb) || jsonb_build_object('k', ps.k, 'z', ps.z, 'gap', coalesce(c.gap, true), 'ly', case when y.lsd > 0 and not y.gap then y.j end, 'mid', mj.j) order by ps.k) j
         from ps left join aj c on c.k = ps.k and c.yr = 0 left join aj y on y.k = ps.k and y.yr = 1 left join mj on mj.k = ps.k),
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

revoke all on function public.dunkin_labor_time(text, text, date, date, text) from public, anon;
grant execute on function public.dunkin_labor_time(text, text, date, date, text) to authenticated;
