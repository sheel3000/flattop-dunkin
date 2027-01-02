-- Find money says what held when an independent checker tested every finding. Each function is changed from the one that is live, line by line, and the file stops if a line isn't there.
-- visits    what was measured on the days on file, never a year: the same weekdays' sales were up in other months (the block now carries them by month)
-- labor     24-hour stores and stores under 78 weeks are out, as listed and as comparisons
-- hour      one count: the stores the dollars cover, with the smaller crew sent home
-- opened    the percent is the later test (weeks 26 to 44), not the opening weeks; a sister within 5% of its year before then has "come back"; a sister still settling isn't judged
-- broke     from the smaller of its last two quarters
-- use       less what chance alone would put on the list (use_luck)
-- fees      the surcharge and the fuel charge as two lines
-- orders    no dollars until the live test is read
-- prices    a state needs 10 stores before one of them can be called low
create or replace function public.insight_span(a date, b date) returns text language sql immutable set search_path to 'public' as $$
  select case when date_trunc('month', a) = date_trunc('month', b) then to_char(a, 'FMMonth') when date_trunc('month', a) + interval '1 month' = date_trunc('month', b) then to_char(a, 'FMMonth') || ' and ' || to_char(b, 'FMMonth') else to_char(a, 'FMMonth') || ' to ' || to_char(b, 'FMMonth') end $$;
-- What the list would hold if a store over in the first half had any other store's second half: the halves are dealt out again p_rounds times, by a fixed shuffle, and averaged
create or replace function public.use_luck(p_over numeric, p_min numeric, p_rounds integer default 60) returns table(product text, usd numeric) language sql stable set search_path to 'public' set jit to 'off' set work_mem to '32MB' as $$
  with r as materialized (select w.code, w.product, w.gap1, w.gap2, w.paid, w.orders, w.ran_out, w.days from use_rows(p_over) w join use_products p on p.product = w.product where p.mode = 'judge'),
  m as (select r.product, greatest(percentile_cont(0.5) within group (order by r.gap1), 0) m1, greatest(percentile_cont(0.5) within group (order by r.gap2), 0) m2 from r group by 1),
  a as materialized (select q.*, m.m1, m.m2 from (select r.*, row_number() over (partition by r.product order by r.code) i from r) q join m using (product) where not q.ran_out and q.gap1 - m.m1 >= p_over),
  b as materialized (select k, r.product, r.gap2, row_number() over (partition by k, r.product order by md5(r.code || r.product || k)) i from r cross join generate_series(1, p_rounds) k),
  u as (select b.k, a.code, a.product, least(a.gap1 - a.m1, b.gap2 - a.m2) * a.paid * 365 / a.days v from a join b using (product, i) where least(a.gap1 - a.m1, b.gap2 - a.m2) >= p_over and least(a.gap1 - a.m1, b.gap2 - a.m2) > 1.0 / a.orders),
  s as (select u.*, sum(u.v) over (partition by u.k, u.code) t from u)
  select s.product, (sum(s.v) / p_rounds)::numeric from s where s.t >= p_min group by 1 $$;
revoke all on function public.insight_span(date, date), public.use_luck(numeric, numeric, integer) from public, anon, authenticated;

do $do$
declare r record; f text; n int;
begin
  for r in select * from (values
    (1, 'insight_assume()', '"visit_usd":20000', '"visit_day":75,"back":0.05,"price_stores":10', 1),
    -- visits
    (10, 'insight_visits(date, integer)', $t$  yr as (select extract(isodow from g) >= 6 we, count(*) n from generate_series((v_to - 363)::timestamp, v_to::timestamp, interval '1 day') g where sched_holiday(g::date) is null group by 1),
$t$, '', 1),
    (11, 'insight_visits(date, integer)', $t$q.n store_days, q.stores, yr.n year_days, (sum(s1) - sum(s0)) / q.n * q.stores * yr.n usd$t$, $t$q.n store_days, q.stores, sum(s1) - sum(s0) usd$t$, 1),
    (12, 'insight_visits(date, integer)', $t$ using (st, we) join yr using (we) group by js.st, js.we, js.part, js.lo, js.hi, q.n, q.stores, yr.n)$t$, $t$ using (st, we) group by js.st, js.we, js.part, js.lo, js.hi, q.n, q.stores)$t$, 1),
    (13, 'insight_visits(date, integer)', $t$'year_days', w.year_days, 'usd_year', round(w.usd),$t$, $t$'days', (select sum(n.days) from n where n.st = w.st and (n.dw >= 6) = w.we), 'usd', round(w.usd),
        -- the same kind of day over the whole year, all hours: why the dollars stay with the days they were measured on
        'months', (select jsonb_agg(jsonb_build_array(q.m, q.d, q.s, q.v) order by q.m) from (select to_char(x.day, 'YYYY-MM') m, count(distinct x.day) d, round(100 * (sum(x.net) / sum(y.net) - 1), 1) s, round(100 * (sum(x.checks)::numeric / nullif(sum(y.checks), 0) - 1), 1) v
            from ct_locations l join same_store_from() sf on sf.code = l.code join sales_day x on x.location_code = l.code and x.day between v_to - 363 and v_to and x.day >= sf.from_day and x.net >= 100 join sales_day y on y.location_code = l.code and y.day = x.day - 364 and y.net >= 100
            where l.state = w.st and l.active and l.code <> '000000' and (extract(isodow from x.day) >= 6) = w.we and sched_holiday(x.day) is null and sched_holiday(y.day) is null group by 1) q),$t$, 1),
    (14, 'insight_visits(date, integer)', $t$'usd_year', round((js.s1 - js.s0) / ns.n * w.year_days))$t$, $t$'usd', round(js.s1 - js.s0), 'usd_day', round((js.s1 - js.s0) / ns.n, 2))$t$, 1),
    (15, 'insight_visits(date, integer)', $t$'stores', stores, 'usd_year', round(usd))$t$, $t$'stores', stores, 'usd', round(usd))$t$, 1),
    (16, 'insight_rows_of(text, jsonb)', $t$(j->'block'->>'usd_year')::numeric < 0 then$t$, $t$(j->'block'->>'usd')::numeric < 0 then$t$, 1),
    (17, 'insight_rows_of(text, jsonb)', $t$select 'visits', '', 'sales', -(b->>'usd_year')::numeric, null::numeric, (b->>'stores')::int, w.st || ' loses its visits on ' || w.t, jsonb_build_object('pct', round(100 * ((b->>'visits')::numeric / (b->>'visits0')::numeric - 1), 1)) from b, w$t$,
        $t$select 'visits', '', 'sales', null::numeric, null::numeric, (b->>'stores')::int, w.st || ' lost visits on ' || w.t || ', in ' || insight_span((j->>'from')::date, (j->>'to')::date), jsonb_build_object('pct', round(100 * ((b->>'visits')::numeric / (b->>'visits0')::numeric - 1), 1), 'seen', -(b->>'usd')::numeric, 'days', (b->>'days')::int, 'weekend', (b->>'weekend')::boolean) from b, w$t$, 1),
    (18, 'insight_rows_of(text, jsonb)', $t$'sales', -(e->>'usd_year')::numeric, null, null, 'Visits down ' || round(100 * (1 - (e->>'visits')::numeric / nullif((e->>'visits0')::numeric, 0))) || '% on ' || w.t, null$t$,
        $t$'sales', null, null, null, 'Visits down ' || round(100 * (1 - (e->>'visits')::numeric / nullif((e->>'visits0')::numeric, 0))) || '% on ' || w.t || ': ' || insight_usd(-(e->>'usd')::numeric) || ' less over ' || (e->>'days') || case when (b->>'weekend')::boolean then ' weekend days' else ' weekdays' end, jsonb_build_object('seen', -(e->>'usd')::numeric, 'days', (e->>'days')::int, 'usd_day', -(e->>'usd_day')::numeric)$t$, 1),
    (19, 'insight_rows_of(text, jsonb)', $t$-(e->>'usd_year')::numeric >= (z->>'visit_usd')::numeric$t$, $t$-(e->>'usd_day')::numeric >= (z->>'visit_day')::numeric$t$, 1),
    -- labor, and the same list on what is on file
    (20, 'insight_labor(date)', $t$join ct_locations l on l.code = s.location_code
    where l.active$t$, $t$join ct_locations l on l.code = s.location_code join same_store_from() sf on sf.code = s.location_code and sf.from_day <= v_to
    where not exists (select 1 from store_hours h where h.code = s.location_code having bool_and(h.all_day)) and l.active$t$, 1),
    (21, 'insight_labor_file(date)', $t$join ct_locations l on l.code = s.location_code
    where l.active$t$, $t$join ct_locations l on l.code = s.location_code join same_store_from() sf on sf.code = s.location_code and sf.from_day <= v_to
    where not exists (select 1 from store_hours h where h.code = s.location_code having bool_and(h.all_day)) and l.active$t$, 1),
    (22, 'insight_labor(date)', $t$'early_from', v_to - 364,$t$, $t$'early_from', v_to - 364, 'left', jsonb_build_object('all_day', (select coalesce(jsonb_agg(x.code order by x.code), '[]') from (select h.code from store_hours h group by 1 having bool_and(h.all_day)) x), 'new', (select coalesce(jsonb_agg(sf.code order by sf.code), '[]') from same_store_from() sf join ct_locations l on l.code = sf.code where l.active and sf.from_day > v_to)),$t$, 1),
    -- the last hour
    (30, 'insight_rows_of(text, jsonb)', $t$round(sum(u2)::numeric), count(u2)::int, 'The last hour open does not pay at ' || count(u2) || ' stores', jsonb_build_object('low', count(u1), 'start', count(*) filter (where u2 is not null and v < (z->>'low_hour')::float8)) from u having count(u2) > 0$t$,
        $t$round((sum(u2) filter (where u1 is not null))::numeric), count(u1)::int, 'The last hour open does not pay at ' || count(u1) || ' stores', jsonb_build_object('two', count(u2), 'crew', z->'crew'->0, 'start', count(*) filter (where u1 is not null and v < (z->>'low_hour')::float8)) from u having count(u1) > 0$t$, 1),
    -- new stores
    (40, 'insight_new_stores(numeric, numeric)', $t$join store_places b on b.code = st.c
$t$, $t$join store_places b on b.code = st.c join same_store_from() sf on sf.code = st.c and sf.from_day <= op.a
$t$, 1),
    (41, 'insight_new_stores(numeric, numeric)', $t$when y < 0 then 'both' else 'none' end state$t$, $t$when y < ln(1 - (insight_assume()->>'back')::float8) then 'both' when y < 0 then 'back' else 'none' end state$t$, 1),
    (42, 'insight_new_stores(numeric, numeric)', $t$state in ('both', 'one')$t$, $t$state in ('both', 'one', 'back')$t$, 3),
    (43, 'insight_new_stores(numeric, numeric)', $t$s.day >= op.a + 28)$t$, $t$s.day >= op.a + case when op.age >= 30 then 182 else 28 end)$t$, 1),
    (44, 'insight_rows_of(text, jsonb)', $t$-(e->>'step')::numeric p from$t$, $t$-(e->>'year')::numeric p from$t$, 1),
    (45, 'insight_rows_of(text, jsonb)', $t$count(distinct q.o) o from q)$t$, $t$count(distinct q.o) o, count(distinct q.c) s, (select count(*) from jsonb_array_elements(j->'new') n, jsonb_array_elements(n->'near') e where e->>'state' = 'back') back from q)$t$, 1),
    (46, 'insight_rows_of(text, jsonb)', $t$'Sales fell ' || round(o1.p) || '% when ' || insight_name(o1.o) || ' opened '$t$, $t$'Sales are ' || round(o1.p) || '% lower since ' || insight_name(o1.o) || ' opened '$t$, 1),
    (47, 'insight_rows_of(text, jsonb)', $t$case when m.o = 1 then ' new store' else ' new stores' end || ' took sales from sister stores nearby', null from m$t$, $t$case when m.o = 1 then ' new store still takes' else ' new stores still take' end || ' sales from ' || m.s || case when m.s = 1 then ' sister store' else ' sister stores' end || ' nearby', jsonb_build_object('sisters', m.s, 'back', m.back) from m$t$, 1),
    (48, 'streaks_make(date)', $t$in ('both', 'one', 'early')$t$, $t$in ('both', 'one', 'early', 'back')$t$, 1),
    -- broke away
    (50, 'insight_broke(text[], numeric)', $t$'usd_year', round((h.d1 * h.p1 * 362)::numeric),$t$, $t$'usd_year', round((h.d1 * h.p1 * 362)::numeric), 'usd_low', round((greatest(h.d1 * h.p1, h.d2 * h.p2) * 362)::numeric),$t$, 1),
    (51, 'insight_rows_of(text, jsonb)', $t$select e->>'code' c, -(e->>'usd_year')::numeric u, -(e->>'recent')::numeric p from$t$, $t$select e->>'code' c, -(e->>'usd_low')::numeric u, -(e->>'usd_year')::numeric h, -(e->>'recent')::numeric p from$t$, 1),
    (52, 'insight_rows_of(text, jsonb)', $t$select 'broke', s.c, 'sales', s.u, null::numeric,$t$, $t$select 'broke', s.c, 'sales', s.u, greatest(s.u, s.h),$t$, 1),
    (53, 'insight_rows_of(text, jsonb)', $t$select 'broke', '', 'sales', sum(s.u), null,$t$, $t$select 'broke', '', 'sales', sum(s.u), sum(greatest(s.u, s.h)),$t$, 1),
    -- bought, never rung up
    (60, 'insight_use()', $t$declare o numeric := (insight_assume()->>'use_over')::numeric; v jsonb;$t$, $t$declare o numeric := (insight_assume()->>'use_over')::numeric; v jsonb; k jsonb := (select coalesce(jsonb_object_agg(q.product, round(q.usd)), '{}') from use_luck((insight_assume()->>'use_over')::numeric, (insight_assume()->>'use_usd')::numeric) q);$t$, 1),
    (61, 'insight_use()', $t$select jsonb_build_object('allowed', true, 'from',$t$, $t$select jsonb_build_object('allowed', true, 'luck', k, 'from',$t$, 1),
    (62, 'insight_rows_of(text, jsonb)', $t$select 'use', '', 'cost', sum(s.u), sum(greatest(s.u, s.h)), count(*)::int, 'Food and drink bought but never rung up at ' || count(*) || ' stores', null from s having count(*) > 0$t$,
        $t$select 'use', '', 'cost', sum(s.u) - lk.v, null, count(*)::int, 'Food and drink bought but never rung up at ' || count(*) || ' stores', jsonb_build_object('seen', sum(s.u), 'luck', lk.v) from s, (select coalesce(sum(q.value::numeric), 0) v from jsonb_each_text(coalesce(j->'luck', '{}')) q) lk group by lk.v having sum(s.u) > lk.v$t$, 1),
    -- the kitchen's fees
    (70, 'insight_rows_of(text, jsonb)', $t$case when bool_or(e->>'kind' = 'temp') then 'The donut kitchen''s "temporary" surcharge is ' || greatest(1, round(((j->>'last')::date - min((e->>'first')::date) filter (where e->>'kind' = 'temp')) / 30.44)) || ' months old' else 'The donut kitchen adds a fuel surcharge' end, null::jsonb from k k(e)$t$,
        $t$case when count(*) = 2 then 'The donut kitchen adds a "temporary" surcharge and a fuel charge' when bool_or(e->>'kind' = 'temp') then 'The donut kitchen adds a "temporary" surcharge' else 'The donut kitchen adds a fuel charge' end,
          jsonb_build_object('lines', jsonb_agg(jsonb_build_object('kind', e->'kind', 'usd', e->'year', 'claim', case e->>'kind' when 'temp' then 'The donut kitchen''s "temporary" surcharge is ' || case when (e->>'first')::date <= (j->>'first')::date then 'at least ' else '' end || greatest(1, round(((j->>'last')::date - (e->>'first')::date) / 30.44)) || ' months old' else 'The donut kitchen''s fuel charge, new in ' || to_char((e->>'first')::date, 'FMMonth YYYY') end,
            'sub', insight_usd((e->>'each')::numeric) || ' a week at ' || (e->>'stores') || ' stores' || case when e->>'kind' = 'temp' and (e->>'first')::date <= (j->>'first')::date then '. As far back as the bills go' else '' end) order by (e->>'year')::numeric desc)) from k k(e)$t$, 1),
    -- donut orders
    (80, 'insight_rows_of(text, jsonb)', $t$select 'orders', s.c, 'cost', s.u, null::numeric,$t$, $t$select 'orders', s.c, 'cost', null::numeric, null::numeric,$t$, 1),
    (81, 'insight_rows_of(text, jsonb)', $t$'changed', s.e->'changed') from s join d$t$, $t$'changed', s.e->'changed', 'usd_day', round(s.u / 365, 2)) from s join d$t$, 1),
    (82, 'insight_rows_of(text, jsonb)', $t$select 'orders', '', 'cost', sum(s.u), null,$t$, $t$select 'orders', '', 'cost', null, null,$t$, 1),
    -- prices
    (90, 'insight_prices(numeric)', $t$from u group by 1, 2 having count(*) >= 15)$t$, $t$from u where st in (select q.st from a q group by 1 having count(distinct q.c) >= (insight_assume()->>'price_stores')::int) group by 1, 2 having count(*) >= 15)$t$, 1),
    (91, 'insight_prices(numeric)', $t$'items', (select jsonb_agg(item order by a desc) from t),$t$, $t$'items', (select jsonb_agg(item order by a desc) from t), 'few', (select coalesce(jsonb_object_agg(q.st, q.n), '{}') from (select st, count(distinct c) n from a group by 1 having count(distinct c) < (insight_assume()->>'price_stores')::int) q),$t$, 1)
  ) v(i, fn, was, now, times) order by i loop
    f := pg_get_functiondef(('public.' || r.fn)::regprocedure); n := (length(f) - length(replace(f, r.was, ''))) / length(r.was);
    if n <> r.times then raise exception '% step %: the line is there % times', r.fn, r.i, n; end if;
    execute replace(f, r.was, r.now);
  end loop;
end $do$;
