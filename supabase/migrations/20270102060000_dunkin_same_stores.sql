-- dunkin_same_stores(p_state): each month against the same month a year before, with the change split into what the same stores did and what
-- newly opened stores added. Read-only, members only. For Stores > Years.
--   p_state  'IL', 'IN' or 'MI' for one state's stores, null for every store
-- The rules are dunkin_years' own, so the two never disagree:
--   * same: a store on a date counts when it sold $100 or more on that date and on the same date a year before. Christmas is held against
--     Christmas, and a month against the same dates of the month a year before.
--   * the month still in progress is held against the same dates a year before.
-- The rest of each month is put in one of three places, so the parts add up to the all-store change to the cent:
--   * new: a store's sales on dates before it had been open a year (its first day of $100 or more is later than the same date a year before).
--     A store moves from new to same by itself on its first matching date, so it can be both in one month. A stricter rule, a store counting
--     only from its fourteenth month, moves the group by at most 0.2 points.
--   * closed: sales a year before at a store that has since stopped trading (no longer open, or nothing for four weeks).
--   * other: everything else. A day sold in only one of the two years (a holiday shut in one of them, a repair), and test dollars.
-- change = (same.net - same.ly_net) + new.net - closed.ly_net + (other.net - other.ly_net)
-- new.stores: [code, first day, sales in the month on those dates], biggest first. They add up to new.net.
-- Months start a year after the first whole month on file.
create or replace function public.dunkin_same_stores(p_state text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $function$
declare v_first date; v_last date; v_m0 date; v_m1 date; v_out jsonb; v_floor constant numeric := 100;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select min(s.day), max(s.day) into v_first, v_last from ct_sales_day s join ct_locations l on l.code = s.location_code where l.code <> '000000' and s.net >= v_floor;
  if v_last is null then return jsonb_build_object('allowed', true, 'months', '[]'::jsonb); end if;
  v_m1 := date_trunc('month', v_last)::date;
  v_m0 := greatest((case when extract(day from v_first) <= 2 then date_trunc('month', v_first) else date_trunc('month', v_first) + interval '1 month' end + interval '1 year')::date, (v_m1 - interval '17 months')::date);
  with s as materialized (select s.location_code c, s.day, s.net from ct_sales_day s join ct_locations l on l.code = s.location_code
          where l.code <> '000000' and s.net is not null and (p_state is null or coalesce(l.state, 'No state') = p_state)),
  f as materialized (select s.c, min(s.day) filter (where s.net >= v_floor) a, max(s.day) filter (where s.net >= v_floor) z, bool_or(l.active) active from s join ct_locations l on l.code = s.c group by 1),
  -- this year's days, each with the same date a year before. Feb 29 has none
  n as materialized (select date_trunc('month', s.day)::date m, s.c, s.day, s.net, y.net ly, f.a, coalesce(s.net >= v_floor and y.net >= v_floor, false) same, coalesce((s.day - interval '1 year')::date < f.a, false) young
          from s join f using (c) left join s y on y.c = s.c and y.day = (s.day - interval '1 year')::date and to_char(s.day, 'MMDD') <> '0229' where s.day >= v_m0),
  -- last year's days that had no match, up to the same date a year before the latest day
  p as materialized (select date_trunc('month', s.day + interval '1 year')::date m, s.c, s.day, s.net, coalesce(f.z < (s.day + interval '1 year')::date and (not f.active or f.z < v_last - 27), true) gone
          from s join f using (c) where s.day >= (v_m0 - interval '1 year')::date and s.day <= (v_last - interval '1 year')::date and not exists (select 1 from n where n.c = s.c and n.same and (n.day - interval '1 year')::date = s.day)),
  nm as (select m, sum(net) net, count(distinct day) filter (where net >= v_floor) days, count(distinct c) filter (where net >= v_floor) stores, count(*) filter (where net >= v_floor) sd,
                count(distinct c) filter (where same) same_n, count(*) filter (where same) same_d, coalesce(sum(net) filter (where same), 0) same_net, coalesce(sum(ly) filter (where same), 0) same_ly,
                coalesce(sum(net) filter (where not same and young), 0) new_net, count(distinct c) filter (where not same and young and net >= v_floor) new_n,
                coalesce(sum(net) filter (where not same and not young), 0) other_net from n group by 1),
  pm as (select m, coalesce(sum(net) filter (where gone), 0) gone_ly, count(distinct c) filter (where gone and net >= v_floor) gone_n, coalesce(sum(net) filter (where not gone), 0) other_ly from p group by 1),
  ly as (select date_trunc('month', s.day + interval '1 year')::date m, count(distinct s.day) filter (where net >= v_floor) days, count(distinct s.c) filter (where net >= v_floor) stores, count(*) filter (where net >= v_floor) sd
         from s where s.day >= (v_m0 - interval '1 year')::date and s.day <= (v_last - interval '1 year')::date group by 1),
  nl as (select m, jsonb_agg(jsonb_build_array(c, a, net) order by net desc, c) j from (select m, c, a, sum(net) net from n where not same and young group by 1, 2, 3) q group by 1)
  select jsonb_build_object('allowed', true, 'state', p_state, 'first', v_first, 'last', v_last, 'floor', v_floor,
    'months', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(nm.m, 'YYYY-MM'),
        'whole', nm.days = extract(day from nm.m + interval '1 month' - interval '1 day')::int, 'through', case when nm.m = v_m1 and v_last < (v_m1 + interval '1 month' - interval '1 day')::date then v_last end,
        'net', nm.net, 'ly_net', nm.same_ly + coalesce(pm.gone_ly, 0) + coalesce(pm.other_ly, 0), 'change', nm.net - nm.same_ly - coalesce(pm.gone_ly, 0) - coalesce(pm.other_ly, 0),
        'stores', nm.stores, 'ly_stores', ly.stores, 'store_days', nm.sd, 'ly_store_days', ly.sd,
        'same', jsonb_build_object('stores', nm.same_n, 'days', nm.same_d, 'net', nm.same_net, 'ly_net', nm.same_ly, 'change', nm.same_net - nm.same_ly),
        'new', jsonb_build_object('count', nm.new_n, 'net', nm.new_net, 'stores', coalesce(nl.j, '[]'::jsonb)),
        'closed', jsonb_build_object('count', coalesce(pm.gone_n, 0), 'ly_net', coalesce(pm.gone_ly, 0)),
        'other', jsonb_build_object('net', nm.other_net, 'ly_net', coalesce(pm.other_ly, 0), 'change', nm.other_net - coalesce(pm.other_ly, 0))) order by nm.m), '[]'::jsonb)
      from nm join ly using (m) left join pm using (m) left join nl using (m)))
  into v_out;
  return v_out;
end $function$;
revoke all on function public.dunkin_same_stores(text) from public, anon;
grant execute on function public.dunkin_same_stores(text) to authenticated, service_role;
