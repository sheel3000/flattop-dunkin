-- Goals: a target a store, month and number, suggested from the store's own forecast and what similar stores reach, and set only when an owner says so. Additive.
--   store_goals          what is set: sales and visits for the month, labor and food as a share of sales. A cleared goal keeps its row with cleared_at
--   store_goal_changes   every change, who and when. Nothing is taken away
-- Food is 28% everywhere because that is the one target the owner gave; it needs no row. A row changes it for one store and month.
-- Nothing here sets a goal by itself: a suggestion is only ever shown until somebody accepts it.
create table if not exists public.store_goals (code text not null, month date not null check (extract(day from month) = 1), what text not null check (what in ('sales', 'visits', 'labor', 'food')), goal numeric not null check (goal > 0), suggested numeric, accepted boolean not null default false,
  set_at timestamptz not null default now(), set_by uuid, set_name text, cleared_at timestamptz, primary key (code, month, what));
create table if not exists public.store_goal_changes (id bigint generated always as identity primary key, at timestamptz not null default now(), by uuid, by_name text, code text not null, month date not null, what text not null, was numeric, became numeric, accepted boolean not null default false);
create index if not exists store_goal_changes_store on public.store_goal_changes (code, month);
alter table public.store_goals enable row level security; alter table public.store_goal_changes enable row level security;
revoke all on public.store_goals, public.store_goal_changes from public, anon, authenticated;

-- One month, every store: how it is heading and what is suggested. One row a store, in this order:
--  0 code, 1 the month as it was forecast on its first morning: sales, 2 visits, 3 sales so far, 4 visits so far, 5 days so far, 6 sales still expected, 7 visits still expected, 8 days still to come, 9 how far off the rest can land (80%), 10 and 11 the same dates a year before: sales, visits,
--  12 labor so far, 13 sales on those days, 14 labor still expected, 15 food bought so far, 16 paper bought so far, 17 and 18 food and paper as a share of sales over the last 13 weeks,
--  19 suggested sales, 20 suggested visits, 21 suggested labor %, 22 why: { g, r, gv, rv: this store's and the top third of similar stores' change on a year ago, sales and visits; l: labor % it is heading for; o: dollars a day over (or under) stores with the same visits; n: similar stores }
create or replace function public.goals_make(p_month date) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' as $$
declare ms date := date_trunc('month', p_month)::date; me date := (date_trunc('month', p_month) + interval '1 month')::date - 1; v_first date; v_now date; v_rows jsonb; v_last date := (select max(s.day) from ct_sales_day s where s.net >= 100);
begin
  select min(f.made) into v_first from forecast_kept f where f.code = 'all' and f.how = 'live' and f.made between ms and me;
  select max(f.made) into v_now from forecast_kept f where f.code = 'all' and f.how = 'live' and f.made <= me + 1;
  if v_first is null then v_first := v_now; end if;
  if v_first is null or v_first + 34 < me or v_first > ms + 6 then return jsonb_build_object('month', ms, 'none', true); end if;
  with l as (select c.code, case when c.state = 'IL' then 'IL' else 'Other' end g from ct_locations c where c.active and c.code <> '000000'),
  ln as (select z->>'group' g, (z->>'per_visit')::float8 pv from insight_answers a, jsonb_array_elements(a.answer->'lines') z where a.what = 'labor'),
  ov as (select z->>'code' code, (z->>'over')::float8 o from insight_answers a, jsonb_array_elements(a.answer->'stores') z where a.what = 'labor'),
  f as materialized (select k.made, k.code, k.made + i - 1 as day, k.net[i]::float8 n, k.checks[i]::float8 c, k.net_w[least(i, 14)]::float8 w from forecast_kept k cross join generate_series(1, 35) i where k.made in (v_first, v_now) and k.code <> 'all' and k.net[i] is not null),
  s as materialized (select d.location_code code, d.day, d.net::float8 n, d.checks::float8 c from ct_sales_day d where d.net >= 100 and d.day between v_last - 90 and v_last),
  gt as materialized (select d.location_code code, d.day, d.net::float8 n, d.checks::float8 c from ct_sales_day d where d.net >= 100 and d.day between ms and least(me, v_now - 1)),
  f0 as (select q.code, sum(q.n) n, sum(q.c) c from (select f.code, f.n, f.c from f where f.made = v_first and f.day between ms and me union all select gt.code, gt.n, gt.c from gt where gt.day < v_first) q group by 1),
  rs as (select f.code, sum(f.n) n, sum(f.c) c, count(*) filter (where f.n > 0) d, 0.42 * avg(f.w) w from f where f.made = v_now and f.day between greatest(ms, v_now) and me group by 1),
  gs as (select gt.code, sum(gt.n) n, sum(gt.c) c, count(*) d from gt group by 1),
  ly as (select d.location_code code, sum(d.net)::float8 n, sum(d.checks)::float8 c from ct_sales_day d where d.net >= 100 and d.day between (ms - interval '1 year')::date and (me - interval '1 year')::date group by 1 having count(*) >= 0.9 * (me - ms + 1)),
  lb as (select b.location_code code, avg(b.cost)::float8 cost, avg(s.c) v from ct_labor_used b join s on s.code = b.location_code and s.day = b.day where b.cost > 0 and b.day between v_last - 90 and v_last group by 1 having count(*) >= 60),
  lg as (select b.location_code code, sum(b.cost)::float8 cost, sum(gt.n) n from ct_labor_used b join gt on gt.code = b.location_code and gt.day = b.day where b.cost > 0 and b.day between ms and me group by 1),
  fd as (select d.location_code code, sum(d.food) filter (where d.day between ms and least(me, v_now - 1))::float8 f, sum(d.paper) filter (where d.day between ms and least(me, v_now - 1))::float8 p, sum(d.food) filter (where d.day > v_last - 91)::float8 f91, sum(d.paper) filter (where d.day > v_last - 91)::float8 p91 from ct_food_day d where d.day between least(ms, v_last - 90) and greatest(me, v_last) group by 1),
  s91 as (select s.code, sum(s.n) n, avg(s.c) v, count(*) d from s group by 1),
  b as materialized (select l.code, l.g, f0.n fn, f0.c fc, coalesce(gs.n, 0) gn, coalesce(gs.c, 0) gc, coalesce(gs.d, 0) gd, coalesce(rs.n, 0) rn, coalesce(rs.c, 0) rc, coalesce(rs.d, 0) rd, coalesce(rs.w, 0) w, ly.n ln, ly.c lc, f0.n / ly.n - 1 dn, f0.c / nullif(ly.c, 0) - 1 dc, s91.v, lg.cost lcost, lg.n lnet,
        -- labor a day: the store's own last 13 weeks, moved by half of what the line between stores says a visit costs. Of four ways tried on December, January and July it missed least (1.1 to 1.4 points of sales)
        lb.cost + 0.5 * ln.pv * (f0.c / (me - ms + 1) - lb.v) lday, lb.cost + 0.5 * ln.pv * (rs.c / nullif(rs.d, 0) - lb.v) lrest, ov.o, fd.f, fd.p, case when s91.d >= 85 then fd.f91 / s91.n end f91, case when s91.d >= 85 then fd.p91 / s91.n end p91
      from l join f0 on f0.code = l.code left join gs on gs.code = l.code left join rs on rs.code = l.code left join ly on ly.code = l.code left join lb on lb.code = l.code left join lg on lg.code = l.code left join fd on fd.code = l.code left join s91 on s91.code = l.code left join ln on ln.g = l.g left join ov on ov.code = l.code where f0.n > 0),
  nb as (select b.code, o.dn, o.dc, row_number() over (partition by b.code order by abs(o.v - b.v), o.code) r from b join b o on o.g = b.g and o.code <> b.code where o.dn is not null and b.v is not null),
  pe as (select nb.code, percentile_cont(0.67) within group (order by nb.dn) rn, percentile_cont(0.67) within group (order by nb.dc) rc, count(*) n from nb where nb.r <= 12 group by 1),
  q as (select b.*, pe.rn pn, pe.rc pc, pe.n peers, case when b.dn is null or pe.rn is null then 0.01 else greatest(0.01, least(0.05, (pe.rn - b.dn) / 2)) end un, case when b.dc is null or pe.rc is null then 0.01 else greatest(0.01, least(0.05, (pe.rc - b.dc) / 2)) end uc, 100 * b.lday * (me - ms + 1) / b.fn lp from b left join pe on pe.code = b.code)
  select jsonb_agg(jsonb_build_array(q.code, round(q.fn), round(q.fc), round(q.gn), round(q.gc), q.gd, round(q.rn), round(q.rc), q.rd, round(q.w::numeric, 4), round(q.ln), round(q.lc), round(q.lcost), round(q.lnet), round(q.lrest * q.rd), round(q.f), round(q.p), round(q.f91::numeric, 4), round(q.p91::numeric, 4),
      round((q.fn * (1 + q.un) / 100)::numeric) * 100, round((q.fc * (1 + q.uc) / 10)::numeric) * 10, round((q.lp - case when q.o > 0 then 50 * q.o * (me - ms + 1) / q.fn else 0 end)::numeric, 1),
      jsonb_strip_nulls(jsonb_build_object('g', round(100 * q.dn::numeric, 1), 'r', round(100 * q.pn::numeric, 1), 'gv', round(100 * q.dc::numeric, 1), 'rv', round(100 * q.pc::numeric, 1), 'un', round(100 * q.un::numeric, 1), 'uv', round(100 * q.uc::numeric, 1), 'l', round(q.lp::numeric, 1), 'o', round(q.o), 'n', q.peers))) order by q.fn desc) into v_rows from q;
  return jsonb_build_object('month', ms, 'end', me, 'first', v_first, 'made', v_now, 'last', v_last, 'stores', coalesce(v_rows, '[]'::jsonb));
end $$;

-- Each morning after the forecast: this month, next month once the forecast reaches its end, and last month until the tenth so its last days come in
create or replace function public.keep_goals() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_day date := (now() at time zone 'America/Chicago')::date; d date; j jsonb; t timestamptz; o jsonb := '{}';
begin
  foreach d in array array[(date_trunc('month', v_day) - interval '1 month')::date, date_trunc('month', v_day)::date, (date_trunc('month', v_day) + interval '1 month')::date] loop
    continue when d < date '2027-01-01' or d < date_trunc('month', v_day) and extract(day from v_day) > 10;
    t := clock_timestamp(); j := goals_make(d); continue when coalesce((j->>'none')::boolean, false);
    insert into kept_answers (k, answer, took_ms, made_at) values ('goals_' || to_char(d, 'YYYY-MM'), j, (1000 * extract(epoch from clock_timestamp() - t))::int, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
    o := o || jsonb_build_object(to_char(d, 'YYYY-MM'), (1000 * extract(epoch from clock_timestamp() - t))::int);
  end loop;
  return o;
end $$;

-- The page, the store's card and the Stores table. p_if_set: answer with nothing but { none } when no goal is set that month, for the two places that only show goals once there are some
create or replace function public.dunkin_goals(p_month date default null, p_if_set boolean default false) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_role text; ms date := date_trunc('month', coalesce(p_month, (now() at time zone 'America/Chicago')::date))::date; v jsonb; g jsonb;
begin
  select m.role into v_role from members m where m.user_id = auth.uid();
  if auth.uid() is null or v_role is null then return jsonb_build_object('allowed', false); end if;
  select jsonb_agg(jsonb_build_array(s.code, s.what, s.goal, s.accepted, s.set_name, s.set_at) order by s.code, s.what) into g from store_goals s where s.month = ms and s.cleared_at is null;
  if p_if_set and g is null then return jsonb_build_object('allowed', true, 'none', true); end if;
  select a.answer || jsonb_build_object('kept', a.made_at) into v from kept_answers a where a.k = 'goals_' || to_char(ms, 'YYYY-MM');
  return jsonb_build_object('allowed', true, 'month', ms, 'owner', v_role = 'owner', 'food', 28, 'goals', coalesce(g, '[]'::jsonb), 'months', (select coalesce(jsonb_agg(substr(a.k, 7) order by a.k), '[]'::jsonb) from kept_answers a where a.k ~ '^goals_\d{4}-\d{2}$')) || coalesce(v, jsonb_build_object('stores', null));
end $$;

-- Owners only. { month, name?, items: [{ code, what, goal }] }: a number sets it, null clears it, "suggested" takes the suggestion on file. All of them or none
create or replace function public.dunkin_goal_save(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare no constant jsonb := '{"allowed":true,"saved":false}'; ms date; v_now date := date_trunc('month', now() at time zone 'America/Chicago')::date; v_name text; k jsonb; e jsonb; r jsonb; v_goal numeric; v_sug numeric; v_take boolean; o store_goals; n int := 0; v_list jsonb := '[]';
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if not exists (select 1 from members m where m.user_id = auth.uid() and m.role = 'owner') then return no || '{"why":"owner"}'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 60000 or jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') not between 1 and 600 then return no || '{"why":"shape"}'; end if;
  begin ms := (p->>'month')::date; exception when others then return no || '{"why":"month"}'; end;
  if ms is null or extract(day from ms) <> 1 or ms < v_now or ms > v_now + interval '1 month' then return no || '{"why":"month"}'; end if;
  v_name := left(nullif(btrim(p->>'name'), ''), 60);
  select a.answer into k from kept_answers a where a.k = 'goals_' || to_char(ms, 'YYYY-MM');
  for e in select * from jsonb_array_elements(p->'items') loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'what', '') not in ('sales', 'visits', 'labor', 'food') or not exists (select 1 from ct_locations l where l.code = e->>'code' and l.code <> '000000') then return no || '{"why":"shape"}'; end if;
    select z into r from jsonb_array_elements(k->'stores') z where z->>0 = e->>'code';
    v_sug := case e->>'what' when 'sales' then (r->>19)::numeric when 'visits' then (r->>20)::numeric when 'labor' then (r->>21)::numeric else 28 end; v_take := e->>'goal' = 'suggested';
    if v_take then v_goal := v_sug; if v_goal is null then return no || jsonb_build_object('why', 'nothing', 'code', e->>'code'); end if;
    elsif jsonb_typeof(e->'goal') = 'number' then v_goal := round((e->>'goal')::numeric, case when e->>'what' in ('labor', 'food') then 1 else 0 end);
      if e->>'what' in ('labor', 'food') and v_goal not between 1 and 80 or e->>'what' = 'sales' and v_goal not between 1000 and 2000000 or e->>'what' = 'visits' and v_goal not between 100 and 200000 then return no || jsonb_build_object('why', 'range', 'code', e->>'code'); end if;
    elsif jsonb_typeof(e->'goal') = 'null' then v_goal := null; else return no || '{"why":"shape"}'; end if;
    v_list := v_list || jsonb_build_array(jsonb_build_object('code', e->>'code', 'what', e->>'what', 'goal', v_goal, 'sug', v_sug, 'take', v_take or v_goal = v_sug));
  end loop;
  for e in select * from jsonb_array_elements(v_list) loop
    v_goal := (e->>'goal')::numeric; select * into o from store_goals s where s.code = e->>'code' and s.month = ms and s.what = e->>'what' for update;
    continue when v_goal is not distinct from (case when o.cleared_at is null then o.goal end);
    if v_goal is null then update store_goals s set cleared_at = now(), set_by = auth.uid(), set_name = v_name where s.code = o.code and s.month = ms and s.what = o.what;
    else insert into store_goals (code, month, what, goal, suggested, accepted, set_by, set_name) values (e->>'code', ms, e->>'what', v_goal, (e->>'sug')::numeric, coalesce((e->>'take')::boolean, false), auth.uid(), v_name)
      on conflict (code, month, what) do update set goal = excluded.goal, suggested = excluded.suggested, accepted = excluded.accepted, set_at = now(), set_by = excluded.set_by, set_name = excluded.set_name, cleared_at = null; end if;
    insert into store_goal_changes (by, by_name, code, month, what, was, became, accepted) values (auth.uid(), v_name, e->>'code', ms, e->>'what', case when o.cleared_at is null then o.goal end, v_goal, v_goal is not null and coalesce((e->>'take')::boolean, false));
    n := n + 1;
  end loop;
  return jsonb_build_object('allowed', true, 'saved', true, 'changed', n);
end $$;
revoke all on function public.goals_make(date), public.keep_goals(), public.dunkin_goals(date, boolean), public.dunkin_goal_save(jsonb) from public, anon, authenticated;
grant execute on function public.dunkin_goals(date, boolean), public.dunkin_goal_save(jsonb) to authenticated;
