-- The donut pilot: a few stores count, then order from the suggestion; each has a matched store that carries on as usual. Additive: two tables and new functions.
-- Nobody is enrolled by this file. An owner picks the stores and presses start (dunkin_donut_pilot_start); the verdict rule is written down in that moment and never changes.
--   Before: the 14 days before the start. Count: 14 days of counting only. Order: 28 days with the suggested order. Then a week to look at it and decide: seven weeks
--   dunkin_donut_pilot()              members: the suggested stores and matches, the pilot if there is one, and its numbers
--   dunkin_donut_pilot_start(p)       owners: { start, stores: [{ code, match }] }
--   dunkin_donut_pilot_stop(id, why)  owners: marks it ended. Nothing is removed
create table if not exists public.donut_pilots (
  id bigint generated always as identity primary key, start_day date not null, count_days integer not null default 14, order_days integer not null default 28, rule jsonb not null,
  started_by uuid not null, started_at timestamptz not null default now(), ended_at timestamptz, ended_by uuid, ended_why text);
create table if not exists public.donut_pilot_stores (pilot_id bigint not null references public.donut_pilots (id), location_code text not null, match_code text not null, at_start jsonb not null, primary key (pilot_id, location_code), check (location_code <> match_code));
create unique index if not exists donut_pilots_one on public.donut_pilots ((true)) where ended_at is null;
alter table public.donut_pilots enable row level security;
alter table public.donut_pilot_stores enable row level security;
revoke all on table public.donut_pilots, public.donut_pilot_stores from public, anon, authenticated;

-- Every store on the donut kitchen's list as the pilot sees it. ok: closes at night, 14 days or more with both numbers, changes its order on under half its days, and no part of its order is worked out by Supplyit's own forecast
create or replace function public.donut_pilot_stores_make() returns table (code text, state text, came numeric, share numeric, changed numeric, all_night boolean, ok boolean, lat numeric, lng numeric) language sql stable security definer set search_path to 'public' as $fn$
  with g as (select u.location_code c, avg(u.usual_delivered) q, greatest(sum(u.usual_left), 0) / nullif(sum(u.usual_delivered) filter (where u.usual_left is not null), 0) p, sum(u.days_both) n from donut_usual_groups u where u.grp = 'Donuts' and u.made_at = (select max(made_at) from donut_usual_groups) group by 1),
  h as (select e->>'code' c, (e->>'c90')::numeric / nullif((e->>'d90')::numeric, 0) chg, coalesce((e->>'forecast')::int, 0) fc from kept_answers a, jsonb_array_elements(a.answer->'stores') e where a.k = 'donut_order_habits'),
  m as (select e->>'code' c, e->>'night' = 'true' nt from kept_answers a, jsonb_array_elements(a.answer->'stores') e where a.k = 'moneyback')
  select g.c, l.state, round(g.q), round(100 * g.p), round(100 * h.chg), coalesce(m.nt, false), coalesce(not coalesce(m.nt, false) and g.n >= 14 and g.p is not null and coalesce(h.chg, 0) < 0.5 and coalesce(h.fc, 0) = 0, false), p.lat, p.lng
  from g join ct_locations l on l.code = g.c and l.active left join h on h.c = g.c left join m on m.c = g.c left join store_places p on p.code = g.c $fn$;
revoke all on function public.donut_pilot_stores_make() from public, anon, authenticated;

-- Five stores that are different on purpose: one that sells out, then, within 20 km of it so one person can visit them all, the one with the most left, the biggest, the
-- smallest and the one in the middle. Each with the store most like it in size and share left, in the same state, that isn't in the pilot
create or replace function public.donut_count_picks() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare s jsonb; r jsonb := '[]'; taken text[] := '{}'; why text; x record; a record; y record; mq numeric; mp numeric; i int;
begin
  select jsonb_agg(to_jsonb(q)) into s from donut_pilot_stores_make() q where q.ok; if s is null then return r; end if;
  select percentile_cont(0.5) within group (order by q.came), percentile_cont(0.5) within group (order by q.share) into mq, mp from jsonb_to_recordset(s) q(came numeric, share numeric);
  select * into a from jsonb_to_recordset(s) q(code text, state text, came numeric, share numeric, lat numeric, lng numeric) where q.lat is not null order by q.share, q.code limit 1; if a.code is null then return r; end if;
  foreach why in array array['out', 'most', 'big', 'small', 'middle'] loop
    select * into x from jsonb_to_recordset(s) q(code text, state text, came numeric, share numeric, lat numeric, lng numeric)
      where not q.code = any (taken) and q.lat is not null and sqrt(power((q.lat - a.lat)::float8 * 111.2, 2) + power((q.lng - a.lng)::float8 * 111.2 * cos(radians(a.lat::float8)), 2)) <= 20 and q.state is not distinct from a.state
      order by (case why when 'out' then q.share when 'most' then -q.share when 'big' then -q.came when 'small' then q.came else abs(q.came - mq) / nullif(mq, 0) + abs(q.share - mp) / nullif(mp, 0) end), q.code limit 1;
    continue when x.code is null; taken := taken || x.code; r := r || jsonb_build_object('code', x.code, 'why', why, 'came', x.came, 'share', x.share);
  end loop;
  for i in 0 .. jsonb_array_length(r) - 1 loop
    select * into y from jsonb_to_recordset(s) q(code text, state text, came numeric, share numeric) where not q.code = any (taken) and q.state is not distinct from a.state
      order by abs(ln(greatest(q.came, 1) / greatest((r->i->>'came')::numeric, 1))) + 2 * abs(q.share - (r->i->>'share')::numeric) / 100, q.code limit 1;
    if y.code is not null then taken := taken || y.code; r := jsonb_set(r, array[i::text], (r->i) || jsonb_build_object('match', y.code, 'match_came', y.came, 'match_share', y.share)); end if;
  end loop;
  return r;
end $$;

-- The first Monday from tomorrow on whose two weeks before hold no holiday, so "before" is an ordinary two weeks
create or replace function public.donut_pilot_monday() returns date language sql stable security definer set search_path to 'public' as $fn$
  select d::date from generate_series(donut_night() + 1, donut_night() + 90, interval '1 day') d where extract(isodow from d) = 1 and not exists (select 1 from generate_series(d - interval '14 days', d - interval '1 day', interval '1 day') b where sched_holiday(b::date) is not null) order by d limit 1 $fn$;
revoke all on function public.donut_pilot_monday() from public, anon, authenticated;

create or replace function public.donut_pilot_rule() returns jsonb language sql immutable set search_path to '' as $fn$ select '{"left_down": 20, "sold_out_up": 0, "sales_slack": 2, "nights": 80}'::jsonb $fn$;
comment on function public.donut_pilot_rule() is 'left_down: percent the leftover has to fall, after the matched stores'' own change. sold_out_up: kinds sold out a night may not go up by more than this. sales_slack: percent points donut sales may trail the matched stores. nights: percent of the nights that have to be counted for a verdict.';
revoke all on function public.donut_pilot_rule() from public, anon, authenticated;

-- rows: [store, part (before | count | order), days with both numbers, delivered, rung up, cost of the gap, donut and Munchkin sales, all sales, visits]. Donuts and Munchkins together, holidays left out. The gap is delivered minus rung up, the one
-- measure every store has in every part. counts: [store, part, nights counted, left, cost of it, kinds sold out (nights counted by kind), nights counted by kind]
create or replace function public.dunkin_donut_pilot() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $$
declare st text[] := donut_count_stores(); own boolean; p record; t date := donut_night(); r jsonb; z date;
begin
  if st is null then return jsonb_build_object('allowed', false); end if;
  own := exists (select 1 from members m where m.user_id = auth.uid() and m.role = 'owner');
  r := jsonb_build_object('allowed', true, 'owner', own, 'tonight', t, 'rule', donut_pilot_rule());
  select * into p from donut_pilots order by ended_at is null desc, id desc limit 1;
  if p.id is null or p.ended_at is not null then r := r || jsonb_build_object('picks', donut_count_picks(), 'start', donut_pilot_monday(), 'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', q.code, 'came', q.came, 'share', q.share, 'changed', q.changed, 'night', q.all_night, 'ok', q.ok) order by q.code), '[]') from donut_pilot_stores_make() q)); end if;
  if p.id is null then return r; end if;
  z := least(p.start_day + p.count_days + p.order_days - 1, t, coalesce((p.ended_at at time zone 'America/Chicago')::date, t));
  return r || jsonb_build_object('pilot', jsonb_build_object('id', p.id, 'start', p.start_day, 'order_from', p.start_day + p.count_days, 'to', p.start_day + p.count_days + p.order_days - 1, 'rule', p.rule, 'started_at', p.started_at, 'ended_at', p.ended_at, 'why', p.ended_why,
      'stores', (select jsonb_agg(jsonb_build_object('code', s.location_code, 'match', s.match_code) || s.at_start order by s.location_code) from donut_pilot_stores s where s.pilot_id = p.id)),
    'rows', (with s as (select location_code c from donut_pilot_stores where pilot_id = p.id union select match_code from donut_pilot_stores where pilot_id = p.id),
      d as (select s.c, k.day, case when k.day < p.start_day then 'before' when k.day < p.start_day + p.count_days then 'count' else 'order' end part, coalesce(k.dd, 0) + coalesce(k.md, 0) q, coalesce(g.donuts, 0) + coalesce(g.munchkins, 0) rg,
          coalesce((k.dd - g.donuts) * k.dc / nullif(k.dd, 0), 0) + coalesce((k.md - g.munchkins) * k.mc / nullif(k.md, 0), 0) cost, x.da + x.doa + x.fa - x.dofa + x.ma + x.moa - x.mofa sales, n.net, n.checks
        from s join donut_kitchen_days k on k.location_code = s.c and k.day between p.start_day - 14 and z join donut_register_days g on g.location_code = s.c and g.day = k.day left join donut_sell_days x on x.location_code = s.c and x.day = k.day left join ct_sales_day n on n.location_code = s.c and n.day = k.day where sched_holiday(k.day) is null)
      select coalesce(jsonb_agg(jsonb_build_array(c, part, n, q, rg, cost, sales, net, visits) order by c, part), '[]') from (select c, part, count(*) n, round(sum(q)) q, round(sum(rg)) rg, round(sum(cost), 2) cost, round(sum(sales), 2) sales, round(sum(net), 2) net, sum(checks) visits from d group by 1, 2) y),
    'counts', (select coalesce(jsonb_agg(jsonb_build_array(c, part, n, lft, cost, outs, bykind) order by c, part), '[]') from (
      select c.location_code c, case when c.day < p.start_day + p.count_days then 'count' else 'order' end part, count(distinct c.day) n, sum(c.pieces_left) lft, round(sum(c.left_cost), 2) cost, sum(o.outs) filter (where c.grp = 'Donuts') outs, count(o.outs) filter (where c.grp = 'Donuts') bykind
      from donut_sold_check(p.start_day, z, null) c left join (select location_code, day, count(*) filter (where sold_out) outs from donut_sold_days(p.start_day, z, null) group by 1, 2) o on o.location_code = c.location_code and o.day = c.day
      where c.location_code in (select location_code from donut_pilot_stores where pilot_id = p.id) group by 1, 2) y));
end $$;
revoke all on function public.dunkin_donut_pilot() from public, anon;
grant execute on function public.dunkin_donut_pilot() to authenticated;

-- why: owner, shape, start, count (2 to 6 stores), store, match, running
create or replace function public.dunkin_donut_pilot_start(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare d date; e jsonb; seen text[] := '{}'; v_id bigint; t date := donut_night(); known text[]; no_ constant jsonb := '{"allowed": true, "saved": false}';
begin
  if donut_count_stores() is null then return jsonb_build_object('allowed', false); end if;
  if not exists (select 1 from members m where m.user_id = auth.uid() and m.role = 'owner') then return no_ || '{"why": "owner"}'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'stores') is distinct from 'array' or length(p::text) > 5000 then return no_ || '{"why": "shape"}'; end if;
  if exists (select 1 from donut_pilots where ended_at is null) then return no_ || '{"why": "running"}'; end if;
  if jsonb_array_length(p->'stores') not between 2 and 6 then return no_ || '{"why": "count"}'; end if;
  begin d := (p->>'start')::date; exception when others then return no_ || '{"why": "start"}'; end; if d is null or d < t or d > t + 90 then return no_ || '{"why": "start"}'; end if;
  select array_agg(q.code) into known from donut_pilot_stores_make() q;
  for e in select x from jsonb_array_elements(p->'stores') x loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'code', '') <> all (known) or e->>'code' = any (seen) then return no_ || jsonb_build_object('why', 'store', 'which', left(e->>'code', 12)); end if; seen := seen || (e->>'code');
  end loop;
  for e in select x from jsonb_array_elements(p->'stores') x loop
    if coalesce(e->>'match', '') <> all (known) or e->>'match' = any (seen) then return no_ || jsonb_build_object('why', 'match', 'which', left(e->>'code', 12)); end if; seen := seen || (e->>'match');
  end loop;
  insert into donut_pilots (start_day, rule, started_by) values (d, donut_pilot_rule(), auth.uid()) returning id into v_id;
  insert into donut_pilot_stores (pilot_id, location_code, match_code, at_start) select v_id, x->>'code', x->>'match', jsonb_build_object('came', a.came, 'share', a.share, 'match_came', b.came, 'match_share', b.share)
    from jsonb_array_elements(p->'stores') x join donut_pilot_stores_make() a on a.code = x->>'code' join donut_pilot_stores_make() b on b.code = x->>'match';
  return jsonb_build_object('allowed', true, 'saved', true, 'id', v_id);
exception when unique_violation then return no_ || '{"why": "running"}';
end $$;
revoke all on function public.dunkin_donut_pilot_start(jsonb) from public, anon;
grant execute on function public.dunkin_donut_pilot_start(jsonb) to authenticated;

create or replace function public.dunkin_donut_pilot_stop(p_id bigint, p_why text default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if donut_count_stores() is null then return jsonb_build_object('allowed', false); end if;
  if not exists (select 1 from members m where m.user_id = auth.uid() and m.role = 'owner') then return '{"allowed": true, "saved": false, "why": "owner"}'::jsonb; end if;
  update donut_pilots set ended_at = now(), ended_by = auth.uid(), ended_why = left(nullif(btrim(coalesce(p_why, '')), ''), 300) where id = p_id and ended_at is null; get diagnostics n = row_count;
  return jsonb_build_object('allowed', true, 'saved', n = 1);
end $$;
revoke all on function public.dunkin_donut_pilot_stop(bigint, text) from public, anon;
grant execute on function public.dunkin_donut_pilot_stop(bigint, text) to authenticated;
