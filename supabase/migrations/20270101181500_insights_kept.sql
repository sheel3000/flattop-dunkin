-- The findings, kept ready. insight_answers holds one answer for each picture; insight_rows holds the short rows: one for the group (code '') and one for each store a finding applies to.
-- Both are worked out by insights_refresh(), which the daily read calls once the day's sales, labor, hours, items and bills are in (about ten seconds in all).
-- A finding that fails to work out keeps its last answer, and the refresh says so. Nothing else writes here, and only the two member functions read it.
create table if not exists public.insight_answers (what text primary key, answer jsonb not null, refreshed_at timestamptz not null default now(), ms int);
create table if not exists public.insight_rows (kind text not null, code text not null default '', tag text not null, usd numeric, usd_high numeric, n int, claim text not null, x jsonb, primary key (kind, code));
create index if not exists insight_rows_code on public.insight_rows (code);
alter table public.insight_answers enable row level security;
alter table public.insight_rows enable row level security;
revoke all on public.insight_answers, public.insight_rows from public, anon, authenticated;

-- "14 N Main St" out of "300001 - 14 N Main St"
create or replace function public.insight_name(p_code text) returns text language sql stable set search_path = public as $$
  select coalesce((select coalesce(nullif(regexp_replace(l.name, '^\s*\d+\s*-\s*', ''), ''), l.code) from ct_locations l where l.code = p_code), p_code) $$;
create or replace function public.insight_clock(h int) returns text language sql immutable as $$ select (case when h % 12 = 0 then 12 else h % 12 end) || case when h % 24 < 12 then ' AM' else ' PM' end $$;
create or replace function public.insight_usd(v numeric) returns text language sql immutable as $$ select '$' || to_char(round(v), 'FM999,999,999') $$;
revoke all on function public.insight_name(text) from public, anon, authenticated;
revoke all on function public.insight_clock(int) from public, anon, authenticated;
revoke all on function public.insight_usd(numeric) from public, anon, authenticated;

-- The rows of one finding, from its kept answer. tag: cost (could come out), sales (lost, not profit), ask (ask about it). usd is the low end of its range, a year.
create or replace function public.insight_rows_of(p_what text, j jsonb) returns setof public.insight_rows
language plpgsql stable set search_path = public as $fn$
declare z jsonb := insight_assume(); keep float8 := (z->>'keep')::float8; lo float8 := (z->'crew'->>0)::float8; hi float8 := (z->'crew'->>1)::float8;
begin
  if p_what = 'labor' then
    return query with s as (select e->>'code' c, (e->>'least')::numeric g, e from jsonb_array_elements(j->'stores') e where (e->>'least')::numeric >= (z->>'labor_gap')::numeric)
      select 'labor', s.c, 'cost', round(s.g * 365), null::numeric, null::int, 'Labor runs ' || insight_usd(s.g) || ' a day over stores with the same visits', jsonb_build_object('least', s.g, 'pct', round(100 * (e->>'cost')::numeric / (e->>'net')::numeric, 1)) from s
      union all select 'labor', '', 'cost', round(sum(s.g) * 365), null, count(*)::int, count(*) || ' stores spend more on labor than stores with the same visits', null from s having count(*) > 0;
  elsif p_what = 'hour' then
    return query with s as (select e->>'code' c, (e->'last'->>'hour')::int h, (e->'last'->>'sales')::float8 v, (e->'last'->>'a')::float8 a, (e->'last'->>'b')::float8 b, (e->'last'->>'year')::float8 y, greatest((z->>'wage_floor')::float8, (e->>'rate')::float8) r
          from jsonb_array_elements(j->'stores') e where not (e->>'night')::boolean and e->'last'->>'a' is not null and e->'last'->>'b' is not null and e->>'rate' is not null),
      t as (select s.*, greatest(keep * v, keep * a, keep * b, keep * coalesce(y, 0)) top from s), u as (select t.*, case when top < lo * r then (lo * r - keep * v) * 365 end u1, case when top < hi * r then (hi * r - keep * v) * 365 end u2 from t)
      select 'hour', u.c, 'cost', round(u.u1::numeric), round(u.u2::numeric), null::int, 'The last hour, ' || insight_clock(u.h) || ' to ' || insight_clock(u.h + 1) || ', rings ' || insight_usd(u.v::numeric), jsonb_build_object('hour', u.h, 'sales', round(u.v::numeric, 2)) from u where u.u1 is not null
      union all select 'hour', '', 'cost', round(sum(u1)::numeric), round(sum(u2)::numeric), count(u2)::int, 'The last hour open does not pay at ' || count(u2) || ' stores', jsonb_build_object('low', count(u1), 'start', count(*) filter (where u2 is not null and v < (z->>'low_hour')::float8)) from u having count(u2) > 0;
  elsif p_what = 'visits' and j->'block' is not null and (j->'block'->>'usd_year')::numeric < 0 then
    return query with b as (select j->'block' b), w as (select (case b->>'state' when 'IL' then 'Illinois' when 'IN' then 'Indiana' when 'MI' then 'Michigan' else b->>'state' end) st, (case when (b->>'weekend')::boolean then 'weekends' else 'weekdays' end) || ', ' || insight_clock((b->>'lo')::int) || ' to ' || insight_clock((b->>'hi')::int) t from b)
      select 'visits', '', 'sales', -(b->>'usd_year')::numeric, null::numeric, (b->>'stores')::int, w.st || ' loses its visits on ' || w.t, jsonb_build_object('pct', round(100 * ((b->>'visits')::numeric / (b->>'visits0')::numeric - 1), 1)) from b, w
      union all select 'visits', e->>'code', 'sales', -(e->>'usd_year')::numeric, null, null, 'Visits down ' || round(100 * (1 - (e->>'visits')::numeric / nullif((e->>'visits0')::numeric, 0))) || '% on ' || w.t, null
        from b, w, jsonb_array_elements(b->'by_store') e where (e->>'visits')::numeric <= (1 - (z->>'visit_drop')::numeric) * (e->>'visits0')::numeric and -(e->>'usd_year')::numeric >= (z->>'visit_usd')::numeric;
  elsif p_what = 'opened' then
    return query with q as (select n->>'code' o, e->>'code' c, (e->>'miles')::numeric mi, e->>'state' s, -(e->>'usd_step')::numeric a, -(e->>'usd_year')::numeric b, -(e->>'step')::numeric p from jsonb_array_elements(j->'new') n, jsonb_array_elements(n->'near') e where e->>'state' = 'both'),
      o1 as (select distinct on (q.c) q.* from q order by q.c, least(q.a, q.b) desc), m as (select sum(q.a) a, sum(q.b) b, count(distinct q.o) o from q)
      select 'opened', o1.c, 'ask', round(365 * least(o1.a, o1.b)), round(365 * greatest(o1.a, o1.b)), null::int, 'Sales fell ' || round(o1.p) || '% when ' || insight_name(o1.o) || ' opened ' || o1.mi || ' miles away', jsonb_build_object('new', o1.o, 'miles', o1.mi) from o1
      union all select 'opened', q.o, 'ask', round(365 * least(sum(q.a), sum(q.b))), round(365 * greatest(sum(q.a), sum(q.b))), count(*)::int, 'Took sales from ' || case when count(*) = 1 then insight_name(min(q.c)) else count(*) || ' sister stores nearby' end, jsonb_build_object('near', jsonb_agg(q.c)) from q where not exists (select 1 from o1 where o1.c = q.o) group by q.o
      union all select 'opened', '', 'ask', round(365 * least(m.a, m.b)), round(365 * greatest(m.a, m.b)), m.o::int, m.o || case when m.o = 1 then ' new store' else ' new stores' end || ' took sales from sister stores nearby', null from m where m.o > 0;
  elsif p_what = 'broke' then
    return query with s as (select e->>'code' c, -(e->>'usd_year')::numeric u, -(e->>'recent')::numeric p from jsonb_array_elements(j->'stores') e)
      select 'broke', s.c, 'sales', s.u, null::numeric, null::int, 'Sales are ' || round(s.p) || '% below where the middle store''s path would put them', null::jsonb from s
      union all select 'broke', '', 'sales', sum(s.u), null, count(*)::int, count(*) || case when count(*) = 1 then ' store broke' else ' stores broke' end || ' away from all the others', jsonb_build_object('codes', jsonb_agg(s.c order by s.u desc)) from s having count(*) > 0;
  elsif p_what = 'fees' then
    return query with k as (select * from jsonb_array_elements(j->'kinds') e where e->>'kind' in ('temp', 'fuel') and (e->>'week')::numeric > 0)
      select 'fees', '', 'ask', sum((e->>'year')::numeric), null::numeric, max((e->>'stores')::int), case when bool_or(e->>'kind' = 'temp') then 'The donut kitchen''s "temporary" surcharge is ' || greatest(1, round(((j->>'last')::date - min((e->>'first')::date) filter (where e->>'kind' = 'temp')) / 30.44)) || ' months old' else 'The donut kitchen adds a fuel surcharge' end, null::jsonb from k k(e) having count(*) > 0;
  elsif p_what = 'bacon' then
    return query with s as (select e->>'code' c, (e->>'least')::numeric p, (e->>'usd_year')::numeric u from jsonb_array_elements(j->'stores') e where (e->>'least')::numeric >= 100 * (z->>'bacon_over')::numeric)
      select 'bacon', s.c, 'cost', s.u, null::numeric, null::int, 'Buys ' || round(s.p) || '% more bacon than stores that ring up the same', null::jsonb from s
      union all select 'bacon', '', 'cost', sum(s.u), null, count(*)::int, count(*) || ' stores buy more bacon than stores that ring up the same', null from s having count(*) > 0;
  elsif p_what = 'prices' then
    return query with s as (select e->>'code' c, -(e->>'index')::numeric p, -(e->>'usd_year')::numeric u from jsonb_array_elements(j->'stores') e where (e->>'index')::numeric <= -100 * (z->>'price_under')::numeric and (e->>'usd_year')::numeric < 0)
      select 'prices', s.c, 'sales', s.u, null::numeric, null::int, 'Menu prices sit ' || s.p || '% below other stores in the state', null::jsonb from s
      union all select 'prices', '', 'sales', sum(s.u), null, count(*)::int, count(*) || ' stores charge less than others in their state', null from s having count(*) > 0;
  elsif p_what = 'munchkins' and (j->>'usd_low')::numeric > 0 then
    return query select 'munchkins', '', 'cost', (j->>'usd_low')::numeric, (j->>'usd_high')::numeric, (j->>'stores')::int, 'A second limited-time Munchkin costs more than it sells', jsonb_build_object('weeks', j->'weeks_two');
  elsif p_what = 'cash' then
    return query with q as (select e->>'code' c, r, row_number() over (partition by e->>'code' order by r->>0 desc) k from jsonb_array_elements(j->'stores') e, jsonb_array_elements(e->'quarters') r),
      s as (select q.c, max((r->>1)::numeric) filter (where k = 1) days, max((r->>2)::numeric) filter (where k = 1) keyed, sum((r->>3)::numeric) n, sum((r->>4)::numeric) dep, sum((r->>5)::numeric) ex from q where k <= 4 and r->>0 is not null group by q.c),
      t as (select s.*, days >= 30 and keyed < (z->>'keyed_days')::numeric * days few, n >= 60 and ex > 0 and dep <= (z->>'keyed_share')::numeric * ex under from s)
      select 'cash', t.c, 'ask', null::numeric, null::numeric, null::int, case when under then 'Deposits keyed come to ' || round(100 * dep / ex) || '% of the cash expected' else 'A deposit was keyed on ' || keyed || ' of ' || days || ' days' end, jsonb_build_object('days', days, 'keyed', keyed, 'few', few, 'under', under, 'pct', round(100 * dep / nullif(ex, 0), 1)) from t where few or under
      union all select 'cash', '', 'ask', null, null, count(*) filter (where few)::int, count(*) filter (where few) || ' stores keyed a deposit on fewer than half their days', jsonb_build_object('under', count(*) filter (where under)) from t having count(*) filter (where few) > 0;
  end if;
end $fn$;
revoke all on function public.insight_rows_of(text, jsonb) from public, anon, authenticated;

create or replace function public.insights_refresh(p_what text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $fn$
declare z jsonb := insight_assume(); w text; j jsonb; t timestamptz; v_out jsonb := '{}'::jsonb; v_near text[];
begin
  foreach w in array array['places', 'labor', 'hour', 'visits', 'opened', 'broke', 'fees', 'bacon', 'prices', 'munchkins', 'cash'] loop
    continue when p_what is not null and p_what <> w;
    t := clock_timestamp();
    begin
      case w
        when 'places' then j := insight_places();
        when 'labor' then j := insight_labor();
        when 'hour' then j := insight_hour();
        when 'visits' then j := insight_visits();
        when 'opened' then j := insight_new_stores((z->>'near_miles')::numeric, (z->>'far_miles')::numeric);
        when 'broke' then -- stores near a new one have their own finding
          select coalesce(array_agg(distinct e->>'code'), '{}') into v_near from insight_answers a, jsonb_array_elements(a.answer->'new') n, jsonb_array_elements(n->'near') e where a.what = 'opened' and e->>'state' in ('both', 'one', 'early');
          j := insight_broke(v_near, (z->>'broke')::numeric);
        when 'fees' then j := insight_fees();
        when 'bacon' then j := insight_bacon();
        when 'prices' then j := insight_prices((z->>'odd_price')::numeric);
        when 'munchkins' then j := insight_munchkins();
        when 'cash' then j := insight_cash();
      end case;
      insert into insight_answers(what, answer, refreshed_at, ms) values (w, j, now(), (1000 * extract(epoch from clock_timestamp() - t))::int)
        on conflict (what) do update set answer = excluded.answer, refreshed_at = excluded.refreshed_at, ms = excluded.ms;
      delete from insight_rows r where r.kind = w;
      insert into insight_rows select * from insight_rows_of(w, j);
      v_out := v_out || jsonb_build_object(w, (1000 * extract(epoch from clock_timestamp() - t))::int);
    exception when others then
      v_out := v_out || jsonb_build_object(w, 'kept the last answer: ' || sqlerrm);
    end;
  end loop;
  return v_out;
end $fn$;
revoke all on function public.insights_refresh(text) from public, anon, authenticated;
grant execute on function public.insights_refresh(text) to service_role;

-- What the page reads. 'list': the group's rows, most dollars first, the assumptions, and when it was worked out. Any other word: that finding's whole answer. Members only.
create or replace function public.dunkin_insights(p_what text default 'list') returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if coalesce(p_what, 'list') = 'list' then
    return jsonb_build_object('allowed', true, 'refreshed', (select max(refreshed_at) from insight_answers), 'assume', insight_assume(),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('kind', r.kind, 'tag', r.tag, 'usd', r.usd, 'usd_high', r.usd_high, 'n', r.n, 'claim', r.claim, 'x', r.x, 'link', '#/money/' || r.kind) order by r.usd desc nulls last, r.kind), '[]'::jsonb) from insight_rows r where r.code = ''));
  end if;
  return coalesce((select a.answer || jsonb_build_object('allowed', true, 'refreshed', a.refreshed_at, 'assume', insight_assume(), 'listed', (select coalesce(jsonb_object_agg(r.code, jsonb_build_object('usd', r.usd, 'usd_high', r.usd_high, 'claim', r.claim, 'x', r.x)), '{}'::jsonb) from insight_rows r where r.kind = a.what and r.code <> ''))
                   from insight_answers a where a.what = p_what), jsonb_build_object('allowed', true, 'none', true));
end $fn$;
revoke all on function public.dunkin_insights(text) from public, anon;
grant execute on function public.dunkin_insights(text) to authenticated, service_role;

-- The findings that apply to one store, most dollars first, and its nearest sister stores in straight-line miles. Members only.
create or replace function public.dunkin_store_insights(p_store text) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true, 'store', p_store, 'refreshed', (select max(refreshed_at) from insight_answers),
    'near', (select coalesce(e->'near', '[]'::jsonb) from insight_answers a, jsonb_array_elements(a.answer->'stores') e where a.what = 'places' and e->>'code' = p_store),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('kind', r.kind, 'tag', r.tag, 'usd', r.usd, 'usd_high', r.usd_high, 'claim', r.claim, 'x', r.x, 'link', '#/money/' || r.kind) order by r.usd desc nulls last, r.kind), '[]'::jsonb) from insight_rows r where r.code = p_store and p_store <> ''));
end $fn$;
revoke all on function public.dunkin_store_insights(text) from public, anon;
grant execute on function public.dunkin_store_insights(text) to authenticated, service_role;
