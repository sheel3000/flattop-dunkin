-- SELLING MORE, part 3: puts the pieces together once a morning, one answer a store, and the same in plain fields for the store plans. New functions only.
--   Ladder    the add-ons at the window and counter in the days Sales > Add-ons counts (addons_days), worst first by dollars. usd: kept a year if half the gap closed. Food at the owner's 28% line and a donut at the kitchen's price,
--             as addons.ts does it. A bigger cup at what a large brings over a medium, less what it costs more (the kept answer of Profit > By menu item). Items a check holds the others, so it gets no dollars
--   Groups    the ten that bring this store the most in 28 days, pieces for every 100 visits, against the middle of the 12 stores like it. usd: half the gap, at what is left of one after offers and what goes in it.
--             Drinks get no dollars: a guest who takes a latte leaves the hot coffee, so it isn't extra money
--   Lines     this store, and the middle of the 12 stores like it that have the same weeks (or months) on file, moved up or down by one number so that it meets the gap above: the ladder is fair to the store's hours and ways of ordering, a plain
--             middle isn't. A week needs 6 days on file, a month 14. was: the same store a year before, where it is on file
--   Trend     better or worse when the last four weeks moved more than 3.3 wobbles against the other stores, or more than that against three months ago. Else flat.
--             At 2.5 it named 10 of 644 numbers on January 2, when luck alone would name 8. At 3.3 luck names 1 in 1,000
--   Cause     menu: under a fifth of what they sell. near: the own stores within 8 miles are at least half as far behind. app: guests who order in the app, whom nobody asks, are behind too. taste: a drink, which guests mostly choose themselves
create or replace function public.sellmore_hours(h integer) returns text language sql immutable set search_path to '' as $$
  select case when h is null then null else (case when h % 12 = 0 then 12 else h % 12 end)::text || case when (h % 24 < 12) <> ((h + 3) % 24 < 12) then case when h % 24 < 12 then ' AM' else ' PM' end else '' end || ' to ' || (case when (h + 3) % 12 = 0 then 12 else (h + 3) % 12 end)::text || case when (h + 3) % 24 < 12 then ' AM' else ' PM' end end $$;
-- What a topic is called, what it is counted in, and what to say at the window. Drinks have nothing to say: guests choose those
create or replace function public.sellmore_topic(k text) returns table (name text, unit text, say text) language sql immutable set search_path to '' as $$
  select case k when 'food' then 'Food with a drink' when 'donut' then 'A donut with a drink' when 'cup' then 'Bigger cups' when 'items' then 'Items a check' else k end,
    case k when 'food' then 'of 100 drinks' when 'donut' then 'of 100 drinks' when 'cup' then 'of 100 cups' when 'items' then 'a check' else 'for every 100 visits' end,
    case k when 'food' then 'Hash browns or a sandwich with that?' when 'donut' then 'Want a donut with that?' when 'cup' then 'Make it a large?' when 'items' then 'Anything for later, or for the office?' when 'Sandwiches' then 'Bacon, egg and cheese with that?' when 'Wake-Up Wraps' then 'A Wake-Up Wrap for the road?'
      when 'Hash browns' then 'Hash browns with that?' when 'Snacking bacon' then 'Want to add snacking bacon?' when 'Toasts and stuffers' then 'Have you tried the avocado toast?' when 'Bagels' then 'A toasted bagel with cream cheese?' when 'Muffins and croissants' then 'A muffin or a croissant for later?'
      when 'Donuts' then 'A donut with that, or six for the office?' when 'Coffee rolls and fritters' then 'A coffee roll or an apple fritter?' when 'Munchkins' then 'Munchkins for the kids?' end $$;
create or replace function public.sellmore_nearby(st jsonb) returns table (code text, peer text) language sql stable security definer set search_path to 'public' as $$
  with p as (select s.code c, s.lat, s.lng from store_places s where s.lat is not null and st ? s.code)
  select a.c, b.c from p a cross join lateral (select q.c from p q where q.c <> a.c and 3959 * acos(least(1, sin(radians(a.lat)) * sin(radians(q.lat)) + cos(radians(a.lat)) * cos(radians(q.lat)) * cos(radians(a.lng - q.lng)))) <= 8 order by (q.lat - a.lat) ^ 2 + ((q.lng - a.lng) * cos(radians(a.lat))) ^ 2, q.c limit 5) b $$;
revoke all on function public.sellmore_hours(integer), public.sellmore_topic(text), public.sellmore_nearby(jsonb) from public, anon, authenticated;

create or replace function public.sellmore_make() returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '32MB' as $fn$
declare v_t timestamptz := clock_timestamp(); v_now timestamptz := now(); v_d date[] := addons_days(null, null); v_z date := (select max(day) from sellmore_days where src = 'ct'); v_wk date; v_lad jsonb; v_st jsonb; v_mv jsonb; v_al jsonb; v_miss jsonb; v_ip jsonb; v_pr jsonb; v_up float8; v_n integer;
begin
  if v_z is null or coalesce(cardinality(v_d), 0) = 0 then return jsonb_build_object('none', true); end if;
  v_wk := date_trunc('week', v_z + 1)::date - 7;
  select jsonb_agg(to_jsonb(l)) into v_lad from sellmore_ladder(v_d) l;
  select jsonb_object_agg(e->>'code', jsonb_build_array(e->'dt', e->'visits')) into v_st from jsonb_array_elements(v_lad) e where e->>'k' = 'food';
  select jsonb_agg(to_jsonb(m)) into v_mv from sellmore_moves(v_wk) m;
  select answer->'price' into v_pr from kept_answers where k = 'addons';
  select answer into v_ip from kept_answers where k like 'itemprofit:2%' and (answer->>'to')::date - (answer->>'from')::date between 20 and 27 and jsonb_array_length(answer->'rows') > 0 order by answer->>'to' desc, (answer->>'days')::int desc limit 1;
  -- what a large keeps over a medium of the same drink, before offers
  select sum(least(m.q, l.q) * ((l.g - l.c) / l.q - (m.g - m.c) / m.q)) / nullif(sum(least(m.q, l.q)), 0) into v_up from (select e->>0 f, e->>1 cat, (e->>5)::float8 q, (e->>6)::float8 g, (select sum(x::text::float8) from jsonb_array_elements(e->8) x) c from jsonb_array_elements(v_ip->'rows') e where e->>2 = 'Medium') m
    join (select e->>0 f, e->>1 cat, (e->>5)::float8 q, (e->>6)::float8 g, (select sum(x::text::float8) from jsonb_array_elements(e->8) x) c from jsonb_array_elements(v_ip->'rows') e where e->>2 = 'Large') l using (f, cat) where m.q > 0 and l.q > 0;
  select jsonb_agg(to_jsonb(q)) into v_al from (select 'stopped' kind, code, name, since, usual a, sold b, null::int c from sellmore_stopped(v_z) union all select 'new', code, name, since, expected, sold, sellers from sellmore_new(v_z, v_st)) q;
  select jsonb_object_agg(code, j) into v_miss from (select code, jsonb_agg(jsonb_build_array(name, round(a_week)) order by a_week desc) j from sellmore_missing(v_z, v_st) group by 1) q;

  insert into sellmore_kept as kk (code, answer, took_ms, made_at)
  with keep as (select g, sum(net - c) / nullif(sum(pc), 0) each from (select sellmore_group(e->>1, e->>0) g, (e->>5)::float8 * (e->>4)::float8 pc, (e->>6)::float8 - (e->>7)::float8 net, (select sum(x::text::float8) from jsonb_array_elements(e->8) x) c from jsonb_array_elements(v_ip->'rows') e) q where g is not null group by 1),
  s as materialized (select e.key code, (e.value->>0)::boolean dt from jsonb_each(v_st) e),
  ak as materialized (select * from sellmore_alike(v_st)),
  -- one stretch of 28 days: every date in it falls in the same thousand years
  g0 as materialized (select q.*, 100 * q.x / q.n r from sellmore_sums('millennium', v_z - 27, v_z) q join s using (code) where q.n > 0 and q.d >= 14 and q.k not in ('food', 'donut', 'cup', 'items')),
  gm as materialized (select ak.code, g0.k, percentile_cont(0.5) within group (order by g0.r) m from ak join g0 on g0.code = ak.peer where ak.rk <= 12 group by 1, 2 having count(*) >= 8),
  gn as materialized (select nb.code, g0.k, percentile_cont(0.5) within group (order by g0.r) m from sellmore_nearby(v_st) nb join g0 on g0.code = nb.peer group by 1, 2 having count(*) >= 3),
  gr as (select g0.*, row_number() over (partition by g0.code order by g0.a desc) rk from g0 where g0.k <> 'per100' and g0.a > 0),
  l as materialized (select (e->>'code') code, e->>'k' k, (e->>'rate')::float8 rate, (e->>'like_rate')::float8 lk, (e->>'gap')::float8 gap, (e->>'n')::float8 / (e->>'days')::float8 nd, (e->>'hour_from')::int h, (e->>'hour_rate')::float8 hr, (e->>'hour_like')::float8 hl, (e->>'app')::boolean app, (e->>'near')::boolean near, (e->>'alike')::int alike from jsonb_array_elements(v_lad) e),
  tp as materialized (
    select l.code, l.k, 'add-on' kind, l.rate, l.lk, l.gap, case l.k when 'food' then (v_pr->>'food')::float8 * 0.72 when 'donut' then (v_pr->>'donut')::float8 - (v_pr->>'donut_cost')::float8 when 'cup' then v_up end each, l.nd, l.h, l.hr, l.hl, l.near, l.app, case when l.k = 'items' then 0.05 else 1 end tol, 0::bigint rk from l
    union all select gr.code, gr.k, 'group', gr.r, gm.m, gr.r - gm.m, keep.each, gr.n / gr.d, null, null, null, coalesce(gr.r < gm.m and gn.m - gm.m <= (gr.r - gm.m) / 2, false), false, greatest(0.05 * gm.m, 1.5 * sellmore_wobble(gr.k, gm.m, gr.n)), gr.rk from gr left join gm using (code, k) left join gn using (code, k) left join keep on keep.g = gr.k where gr.rk <= 10),
  m as materialized (select e->>'code' code, e->>'k' k, (e->>'weeks')::int weeks, (e->>'z4')::float8 z4, (e->>'d4')::float8 d4, (e->>'was4')::float8 was4, (e->>'now4')::float8 now4, (e->>'span4')::int span4, (e->>'z12')::float8 z12, (e->>'d12')::float8 d12, (e->>'slide')::boolean slide, (e->>'climb')::boolean climb, (e->>'base')::float8 base, (e->>'exp1')::float8 exp1, (e->>'exp0')::float8 exp0, (e->>'r0')::float8 r0, (e->>'r1')::float8 r1, (e->>'wobble')::float8 wob from jsonb_array_elements(v_mv) e),
  t2 as materialized (select tp.*, m.weeks, m.z4, m.d4, m.was4, m.now4, m.span4, m.z12, m.d12, coalesce(m.slide, false) slide, coalesce(m.climb, false) climb, m.exp0, m.exp1, m.base, m.r0, m.r1, m.wob, case when m.z4 <= -3.3 or (m.z12 <= -3.3 and m.z4 < 3.3) then 'worse' when m.z4 >= 3.3 or m.z12 >= 3.3 then 'better' when m.z4 is null then 'too short' else 'flat' end trend,
      case when tp.lk is null then null when tp.gap <= -tp.tol then 'below' when tp.gap >= tp.tol then 'ahead' else 'level' end state, case when tp.gap < 0 and not (tp.kind = 'group' and sellmore_is_drink(tp.k)) then -tp.gap / 200 * tp.nd * 365 * tp.each end usd from tp left join m using (code, k)),
  t3 as materialized (select t2.*, case when state = 'below' then case when rate < 0.2 * lk then 'menu' when sellmore_is_drink(k) then 'taste' when near then 'near' when app then 'app' end end cause from t2),
  -- the lines. Who a store is held against has to have the same weeks or months on file, so the line has no jump on the day 57 more stores come in
  sm as materialized (select 'w' sp, q.code, q.s, q.k, case when q.k = 'items' then 1 else 100 end * q.x / q.n r from sellmore_sums('week', v_wk - 175, v_wk + 6) q join s using (code) where q.d >= 6 and q.n > 0
      union all select 'm', q.code, q.s, q.k, case when q.k = 'items' then 1 else 100 end * q.x / q.n from sellmore_sums('month', (date_trunc('month', v_z) - interval '13 months')::date, v_z) q join s using (code) where q.d >= 14 and q.n > 0),
  sc as materialized (select sp, code, k, count(*) c, min(s) a from sm group by 1, 2, 3),
  kc as (select k, case when k in ('food', 'donut', 'cup', 'items') then 'ask' when k in ('Donuts', 'Munchkins', 'Bagels') then 'long' else 'rest' end cl from (select distinct k from sm) q),
  cc as materialized (select sc.sp, sc.code, kc.cl, max(sc.c) c, min(sc.a) a from sc join kc using (k) group by 1, 2, 3),
  lp as materialized (select * from (select a.sp, a.cl, ak.code, ak.peer, row_number() over (partition by a.sp, a.cl, ak.code order by ak.rk) rn, count(*) over (partition by a.sp, a.cl, ak.code) np from ak join cc a on a.code = ak.code join cc b on b.code = ak.peer and b.sp = a.sp and b.cl = a.cl and b.a <= a.a and b.c >= a.c) q where rn <= 12 and np >= 8),
  ln as materialized (select lp.sp, lp.code, sm.k, sm.s, percentile_cont(0.5) within group (order by sm.r) r from lp join kc using (cl) join sm on sm.sp = lp.sp and sm.code = lp.peer and sm.k = kc.k group by 1, 2, 3, 4),
  sh as materialized (select j.*, row_number() over (partition by j.sp, j.code, j.k order by j.s desc) rn from (select sm.sp, sm.code, sm.k, sm.s, sm.r, ln.r lr, y.r yr from sm left join ln on ln.sp = sm.sp and ln.code = sm.code and ln.k = sm.k and ln.s = sm.s left join sm y on y.sp = sm.sp and y.code = sm.code and y.k = sm.k and y.s = case when sm.sp = 'w' then sm.s - 364 else (sm.s - interval '1 year')::date end where exists (select 1 from t3 where t3.code = sm.code and t3.k = sm.k)) j),
  off as (select sh.sp, sh.code, sh.k, max(t3.lk) - avg(sh.lr) o from sh join t3 using (code, k) where sh.rn <= case when sh.sp = 'w' then 4 else 1 end group by 1, 2, 3),
  se as materialized (select sh.code, sh.k, sh.sp, jsonb_agg(jsonb_build_array(sh.s, round(sh.r::numeric, 2), round((sh.lr + off.o)::numeric, 2), round(sh.yr::numeric, 2)) order by sh.s) j from sh left join off using (sp, code, k) group by 1, 2, 3),
  rows_ as materialized (select t3.code, t3.kind, t3.k, t3.rk, t3.usd, t3.state, t3.gap, t3.trend, t3.slide, jsonb_strip_nulls(jsonb_build_object('k', t3.k, 'name', w.name, 'unit', w.unit, 'say', case when t3.state = 'below' or t3.kind = 'add-on' then w.say end, 'rate', round(t3.rate::numeric, 2), 'like', round(t3.lk::numeric, 2), 'gap', round(t3.gap::numeric, 2), 'state', t3.state, 'usd', case when t3.state = 'below' then round(t3.usd::numeric) end, 'cause', t3.cause,
        'from', case when t3.state = 'below' then t3.h end, 'hrate', round(t3.hr::numeric, 1), 'hlike', round(t3.hl::numeric, 1), 'trend', t3.trend, 'was', round(t3.was4::numeric, 2), 'now', round(t3.now4::numeric, 2), 'moved', round(t3.d4::numeric, 2), 'span', t3.span4, 'z', round(t3.z4::numeric, 1), 'moved12', round(t3.d12::numeric, 2), 'z12', round(t3.z12::numeric, 1), 'wobble', round(t3.wob::numeric, 2),
        'steps', case when t3.state = 'below' then case when t3.cause = 'menu' then jsonb_build_array('Check first: is it on the menu here, does the equipment work, and is it rung up under its own button?', 'If it can be sold, put it where guests see it and ask with every drink for a week.', 'Look again in four weeks.')
          when t3.k = 'cup' then jsonb_build_array('Listen at the window for ten minutes' || coalesce(', ' || sellmore_hours(t3.h), '') || '. Does anyone name a size?', 'When a guest says no size, ask: "' || w.say || '"', 'Look again in four weeks. Halfway there is ' || round((t3.rate + t3.lk) / 2) || ' of 100 cups.')
          when t3.k = 'items' then jsonb_build_array('Work on the add-ons above first. This number follows them.', 'At the end of each order, ask: "' || w.say || '"', 'Look again in four weeks. Halfway there is ' || round(((t3.rate + t3.lk) / 2)::numeric, 2) || ' a check.')
          when t3.kind = 'add-on' then jsonb_build_array(case when t3.rate < 0.5 * t3.lk then 'Check first: is the oven working, is the whole menu on, and is it rung up under its own button?' else 'Listen at the window for ten minutes' || coalesce(', ' || sellmore_hours(t3.h), '') || '. Does anyone ask?' end, 'Ask one thing with every drink: "' || w.say || '"', 'Look again in four weeks. Halfway there is ' || round((t3.rate + t3.lk) / 2) || ' of 100 drinks.')
          when sellmore_is_drink(t3.k) then jsonb_build_array('See that it is on the board, and that the crew can make it all day.', 'Guests mostly choose their own drink, so don''t push the crew on this one.')
          else jsonb_build_array('See that it is ready and in sight when it is busiest.', 'Ask: "' || w.say || '"', 'Look again in four weeks. Halfway there is ' || round(((t3.rate + t3.lk) / 2)::numeric, case when t3.lk < 10 then 1 else 0 end) || ' for every 100 visits.') end end,
        'w', sw.j, 'm', sm_.j)) j from t3 cross join lateral sellmore_topic(t3.k) w left join se sw on sw.code = t3.code and sw.k = t3.k and sw.sp = 'w' left join se sm_ on sm_.code = t3.code and sm_.k = t3.k and sm_.sp = 'm'),
  al0 as (select e->>'code' code, e->>'kind' kind, e->>'name' k, (e->>'since')::date since, (e->>'a')::float8 a, (e->>'b')::float8 b, (e->>'c')::int c from jsonb_array_elements(coalesce(v_al, '[]')) e),
  al1 as materialized (
    select al0.code, kind, k, since, 1 o, case kind when 'stopped' then 'Stopped selling ' || case when sellmore_is_drink(k) then lower(k) else k end else 'Not selling the ' || k end ttl,
      case kind when 'stopped' then case when b = 0 then 'None since ' else 'Only ' || b || ' since ' end || to_char(since, 'Mon FMDD') || '. It usually sells about ' || round(a) || ' a day, and other stores still do.' else 'It came out ' || to_char(since, 'Mon FMDD') || '. ' || c || ' of the 12 stores like it sell it, about ' || round(a) || ' a week for a store this size.' end says,
      case when kind = 'new' then jsonb_build_array('Did it come on the truck? If not, order it.', 'Is it on the register, the app and the board?', 'Has the crew made one?') when k in ('Donuts', 'Munchkins', 'Coffee roll', 'Apple fritter') then jsonb_build_array('Did the donut truck come, and with the whole order?', 'Is it in the case where guests can see it?', 'Is it rung up under its own button?')
        when sellmore_is_drink(k) then jsonb_build_array('Does the machine work?', 'Is the mix, the syrup and the cup here?', 'Is it switched off on the register, the app or the kiosk?') else jsonb_build_array('Is it in the freezer or the case? If not, order it.', 'If it is, does the oven work?', 'Is it switched off on the register, the app or the kiosk?') end checks from al0
    union all select t3.code, 'slide', t3.k, v_wk - 7, 2, w.name || case when t3.k in ('food', 'donut', 'items') then ' slid' else ': fewer sold' end, case when t3.k = 'items' then round(((t3.r0 + t3.r1) / 2)::numeric, 2)::text else round(((t3.r0 + t3.r1) / 2)::numeric, case when t3.base < 10 then 1 else 0 end)::text end || ' ' || w.unit || ' in the last two full weeks. ' || case when t3.k = 'items' then round(((t3.exp0 + t3.exp1) / 2)::numeric, 2)::text else round(((t3.exp0 + t3.exp1) / 2)::numeric, case when t3.base < 10 then 1 else 0 end)::text end || ' would be usual here, after what moved at every store.',
      case when t3.k = 'cup' then jsonb_build_array('Is a cup size out?', 'Did a button move on the register?', 'Is an offer making the medium the better deal?') when sellmore_is_drink(t3.k) then jsonb_build_array('Is anything for it out, or the machine down for part of the day?', 'Is it switched off on the register, the app or the kiosk?') else jsonb_build_array('Was something out, or the oven down for part of the day?', 'Who works the window now that didn''t three weeks ago?', 'Is anything switched off on the register, the app or the kiosk?') end
      from t3 cross join lateral sellmore_topic(t3.k) w where t3.slide and v_wk >= v_z - 14),
  aj as (select code, jsonb_agg(jsonb_build_object('kind', kind, 'topic', k, 'since', since, 't', ttl, 'says', says, 'checks', checks) order by o, since desc, k) j from al1 join s using (code) group by 1),
  st_ as (select s.code, jsonb_build_object('code', s.code, 'dt', s.dt, 'alike', (select max(l.alike) from l where l.code = s.code), 'ladder', (select jsonb_agg(r.j order by case when r.state = 'below' then 0 else 1 end, case when r.state = 'below' then coalesce(r.usd, 0) else 0 end desc, r.gap nulls last, r.k) from rows_ r where r.code = s.code and r.kind = 'add-on'),
      'groups', (select jsonb_agg(r.j order by case when r.state = 'below' then 0 else 1 end, case when r.state = 'below' then coalesce(r.usd, 0) else 0 end desc, r.rk) from rows_ r where r.code = s.code and r.kind = 'group'), 'alerts', coalesce(aj.j, '[]'), 'missing', coalesce(v_miss->s.code, '[]'),
      'per100', (select jsonb_build_array(round(g0.r::numeric, 1), round(gm.m::numeric, 1)) from g0 left join gm using (code, k) where g0.code = s.code and g0.k = 'per100')) j from s left join aj using (code)),
  hd as (select jsonb_build_object('asks', jsonb_build_object('from', v_d[1], 'to', v_d[cardinality(v_d)], 'days', cardinality(v_d)), 'items', jsonb_build_object('from', v_z - 27, 'to', v_z), 'week', v_wk) j)
  select st_.code, st_.j || hd.j, null::int, v_now from st_, hd
  union all select '*', hd.j || jsonb_build_object('stores', (select count(*) from s), 'judged', (select count(distinct code) from t3 where z4 is not null), 'tests', (select count(*) from t3 where z4 is not null),
      'moves', coalesce((select jsonb_agg(jsonb_build_array(t3.code, t3.k, w.name, w.unit, round(t3.was4::numeric, 2), round(t3.now4::numeric, 2), round(t3.d4::numeric, 2), round(t3.z4::numeric, 1), t3.span4) order by t3.z4) from t3 cross join lateral sellmore_topic(t3.k) w where abs(t3.z4) >= 3.3 and abs(t3.d4) >= 0.05 * t3.was4), '[]'),
      'alerts', coalesce((select jsonb_agg(jsonb_build_array(code, kind, k, since, ttl, says) order by o, since desc, code) from al1 join s using (code)), '[]')), null, v_now from hd
  on conflict (code) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  get diagnostics v_n = row_count;
  update sellmore_kept set took_ms = round(extract(epoch from clock_timestamp() - v_t) * 1000) where code = '*';

  insert into sellmore_topics as tt (code, topic, name, kind, unit, rate, like_rate, gap, usd_half, hour_from, hour_to, hour_rate, hour_like, trend, cause, say, alert, steps, ord, made_at)
    select k.code, e.v->>'k', e.v->>'name', e.kind, e.v->>'unit', (e.v->>'rate')::numeric, (e.v->>'like')::numeric, (e.v->>'gap')::numeric, (e.v->>'usd')::int, (e.v->>'from')::smallint, (e.v->>'from')::smallint + 3, case when e.v ? 'from' then (e.v->>'hrate')::numeric end, case when e.v ? 'from' then (e.v->>'hlike')::numeric end, e.v->>'trend', e.v->>'cause', e.v->>'say',
      (select a->>'says' from jsonb_array_elements(k.answer->'alerts') a where a->>'kind' = 'slide' and a->>'topic' = e.v->>'k' limit 1), coalesce(e.v->'steps', '[]'), e.o, v_now
    from sellmore_kept k cross join lateral (select 'add-on' kind, v, o from jsonb_array_elements(k.answer->'ladder') with ordinality x(v, o) union all select 'group', v, 100 + o from jsonb_array_elements(k.answer->'groups') with ordinality x(v, o)) e where k.code <> '*' and k.made_at = v_now
    on conflict (code, topic) do update set name = excluded.name, kind = excluded.kind, unit = excluded.unit, rate = excluded.rate, like_rate = excluded.like_rate, gap = excluded.gap, usd_half = excluded.usd_half, hour_from = excluded.hour_from, hour_to = excluded.hour_to, hour_rate = excluded.hour_rate, hour_like = excluded.hour_like, trend = excluded.trend, cause = excluded.cause, say = excluded.say, alert = excluded.alert, steps = excluded.steps, ord = excluded.ord, made_at = excluded.made_at;
  insert into sellmore_alerts as a (code, kind, topic, since, says, first_seen, last_seen) select k.code, e->>'kind', e->>'topic', (e->>'since')::date, e->>'says', v_now, v_now from sellmore_kept k cross join lateral jsonb_array_elements(k.answer->'alerts') e where k.code <> '*' and k.made_at = v_now
    on conflict (code, kind, topic, since) do update set says = excluded.says, last_seen = excluded.last_seen;
  return jsonb_build_object('rows', v_n, 'to', v_z, 'week', v_wk, 'ms', round(extract(epoch from clock_timestamp() - v_t) * 1000));
end $fn$;
revoke all on function public.sellmore_make() from public, anon, authenticated; grant execute on function public.sellmore_make() to service_role;

-- Each morning: the new days, then the answers
create or replace function public.keep_sellmore() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a jsonb := sellmore_fill(14); begin return jsonb_build_object('fill', a, 'make', sellmore_make()); end $$;
revoke all on function public.keep_sellmore() from public, anon, authenticated; grant execute on function public.keep_sellmore() to service_role;

-- For the store plans and anyone who builds on this: this morning's rows only, worst first. Alerts about one item (stopped, new) belong to no topic: they are in the second function
create or replace function public.sellmore_fields(p_code text default null) returns setof public.sellmore_topics language sql stable security definer set search_path to 'public' as $$
  select t.* from sellmore_topics t where t.made_at = (select made_at from sellmore_kept where code = '*') and (p_code is null or t.code = p_code) order by t.code, t.ord $$;
create or replace function public.sellmore_alerts_now(p_code text default null) returns table (code text, kind text, topic text, since date, title text, says text, checks jsonb) language sql stable security definer set search_path to 'public' as $$
  select k.code, e->>'kind', e->>'topic', (e->>'since')::date, e->>'t', e->>'says', e->'checks' from sellmore_kept k cross join lateral jsonb_array_elements(k.answer->'alerts') e where k.code <> '*' and k.made_at = (select made_at from sellmore_kept where code = '*') and (p_code is null or k.code = p_code) $$;
revoke all on function public.sellmore_fields(text), public.sellmore_alerts_now(text) from public, anon, authenticated; grant execute on function public.sellmore_fields(text), public.sellmore_alerts_now(text) to service_role;

-- What the pages read, members only. A store: its own answer. None: every store together
create or replace function public.dunkin_sellmore(p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r record;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer, made_at into r from sellmore_kept where code = coalesce(p_store, '*');
  if r.answer is null then return '{"allowed":true,"none":true}'::jsonb; end if;
  return r.answer || jsonb_build_object('allowed', true, 'made_at', r.made_at);
end $$;
revoke all on function public.dunkin_sellmore(text) from public, anon; grant execute on function public.dunkin_sellmore(text) to authenticated, service_role;
