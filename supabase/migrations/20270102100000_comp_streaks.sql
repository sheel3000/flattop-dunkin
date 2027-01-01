-- Comp streaks: how many weeks in a row a store sells more, or less, than it did a year before. Additive and read-only. Members only.
--
--   comp_holiday(d)     the holidays that move a week's comp: sched_holiday()'s, with the two Christmas days as one, and Easter
--   comp_periods(...)   EVERY STORE'S COMP BY WEEK OR BY MONTH. The one place it is worked out: use this, not a copy. Service only
--   streaks_make(p_day) the whole answer, as it stood on a day (the latest day on file when left out). Service only, for the emails
--   keep_streaks()      keeps the latest answer in kept_answers ('comp_streaks'), each morning after the sales are in. Working it out takes over a second
--   dunkin_streaks(...) what the app reads
--
-- The rules
--   * A comp: a store's sales against its own sales a year before. Weeks: the same weekdays, 364 days back. Months: the same dates, as on Stores > Years.
--     A day counts at $100 or more on both sides (dunkin_years' and dunkin_worth's rule). Checks the same way; the average check is sales over checks.
--   * Weeks run Monday to Sunday, as on Labor, Reviews and in the weekly email. A store is called up or down on a week from 5 matched days, on a month from 20.
--     The group's own change adds up every matched day, so it is the same figure as everywhere else. Only whole weeks and months make or break a streak.
--   * Flat: within 0.5% either way. It doesn't add to a streak and doesn't end one, and it is counted beside it ("flat"). In 2026 that was 3 in 100 store weeks.
--     Held against 0% and 1%: the stores down 4 weeks or more on Dec 27 were 22 (0%), 21 (0.5%) and 21 (1%), and one-week turns in the year 476, 406 and 345.
--     At 1%, 12 of the group's own 49 weeks would have gone blank (8 at 0.5%), and the group moves far less by luck than one store does.
--   * Holidays. What matters is whether the holiday is in the week in both years.
--       in both weeks (Thanksgiving, July 4, Christmas and New Year's in most years): the week counts, and is marked ("mark"; "moved" when it was on another weekday)
--       in only one of them (Easter nearly always; the others in the years they slip into another week): the week is shown and held out ("holiday"). It neither makes nor breaks a streak.
--     In 2026 only the two Easter weeks, from Mar 30 and from Apr 13, are held out. Months hold their holidays on both sides.
--   * Streaks look back 52 whole weeks, or to the first week that has a comp. "open": the streak reaches the first of them, so it may be longer than it says.
--   * What drives it: sales change = checks times average check. The side behind two thirds or more of the change is named, otherwise both.
create or replace function public.comp_holiday(d date) returns text language plpgsql immutable set search_path to 'public' as $fn$
declare y int := extract(year from d); a int; b int; e int; h int; l int; q int;
begin
  if extract(month from d) in (1, 7, 11, 12) then
    return case sched_holiday(d) when 'New Year''s Day' then 'New Year''s' when 'Christmas Eve' then 'Christmas' when 'Christmas Day' then 'Christmas' else sched_holiday(d) end;
  end if;
  if extract(month from d) not in (3, 4) or extract(dow from d) <> 0 then return null; end if;
  a := y % 19; b := y / 100; e := y % 100; h := (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30; l := (32 + 2 * (b % 4) + 2 * (e / 4) - h - e % 4) % 7; q := h + l - 7 * ((a + 11 * h + 22 * l) / 451) + 114;
  return case when d = make_date(y, q / 31, q % 31 + 1) then 'Easter' end;
end $fn$;
revoke all on function public.comp_holiday(date) from public, anon, authenticated;
grant execute on function public.comp_holiday(date) to service_role;

-- One row a store and week (p_by 'week') or calendar month ('month'), for the periods that touch p_from to p_to. Days after p_to are left out, so the last one can be part way through ("whole" says).
--   days      matched days behind it        comp, checks_pct, avg_pct   percent on a year before
--   holiday   the holiday that is in this week in only one of the two years (weeks only), or null     mark   any holiday in the week, either year     moved   in both, on another weekday
--   counts    enough matched days to call the store up or down
create or replace function public.comp_periods(p_by text, p_from date, p_to date, p_store text default null)
returns table (code text, start date, days integer, net numeric, ly_net numeric, checks bigint, ly_checks bigint, comp numeric, checks_pct numeric, avg_pct numeric, holiday text, mark text, moved boolean, whole boolean, counts boolean)
language sql stable set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' as $fn$
  with r as (select case when p_by = 'month' then date_trunc('month', p_from)::date else p_from - (extract(isodow from p_from)::int - 1) end a),
  d as materialized (select x.day::date "day", case when p_by = 'month' then date_trunc('month', x.day)::date else x.day::date - (extract(isodow from x.day)::int - 1) end s
        from r, generate_series(r.a::timestamp, (p_to + 6)::timestamp, interval '1 day') x(day)),
  h as materialized (select w.s, (select min(v) from ((select unnest(w.a) except select unnest(w.b)) union (select unnest(w.b) except select unnest(w.a))) x(v)) holiday, w.mark, w.moved
        from (select q.s, coalesce(array_agg(distinct q.now) filter (where q.now is not null), '{}') a, coalesce(array_agg(distinct q.was) filter (where q.was is not null), '{}') b, min(coalesce(q.now, q.was)) mark, bool_or(q.now is distinct from q.was) moved
              from (select d.s, case when p_by <> 'month' then comp_holiday(d.day) end now, case when p_by <> 'month' then comp_holiday(d.day - 364) end was from d) q group by 1) w),
  p as (select n.location_code c, d.s, count(*)::int days, sum(n.net) net, sum(y.net) ly, sum(n.checks) filter (where n.checks > 0 and y.checks > 0) ck, sum(y.checks) filter (where n.checks > 0 and y.checks > 0) lck,
          sum(n.net) filter (where n.checks > 0 and y.checks > 0) net_c, sum(y.net) filter (where n.checks > 0 and y.checks > 0) ly_c
        from d join ct_sales_day n on n.day = d.day and n.day <= p_to join ct_locations l on l.code = n.location_code join ct_sales_day y on y.location_code = n.location_code and y.day = case when p_by = 'month' then (n.day - interval '1 year')::date else n.day - 364 end
        where l.code <> '000000' and n.net >= 100 and y.net >= 100 and (p_store is null or n.location_code = p_store) and not (p_by = 'month' and to_char(n.day, 'MMDD') = '0229') group by 1, 2)
  select p.c, p.s, p.days, round(p.net, 2), round(p.ly, 2), p.ck, p.lck, round(100 * (p.net / p.ly - 1), 2), round(100 * (p.ck::numeric / nullif(p.lck, 0) - 1), 2),
    round(100 * ((p.net_c / nullif(p.ck, 0)) / nullif(p.ly_c / nullif(p.lck, 0), 0) - 1), 2), h.holiday, h.mark, h.moved and h.holiday is null,
    p_to >= case when p_by = 'month' then (p.s + interval '1 month' - interval '1 day')::date else p.s + 6 end, p.days >= case when p_by = 'month' then 20 else 5 end
  from p join h using (s)
$fn$;
revoke all on function public.comp_periods(text, date, date, text) from public, anon, authenticated;
grant execute on function public.comp_periods(text, date, date, text) to service_role;

-- The answer. Stores come first by code; a percent has one decimal, dollars have none.
--   weeks      the first day of each week, oldest first. months the same. holidays: {"<week>": "Easter"}, the weeks held out
--   marks      {"<week>": ["Christmas", true]}: weeks that count with a holiday in both years, true when it was on another weekday
--   now        the week still going: {start, days (on file), holiday}, or null
--   groups     one for 'all' and one for each state: {key, weeks: [[comp, checks, average check, stores, up, flat, down, sales, sales a year before], ...], months: the same,
--              week: streak, month: streak, half: {s: 1 half or more of the stores up, -1 fewer than half, n weeks in a row, from}, now: {comp, checks, avg, up, flat, down, stores}}
--   ws, ms     one letter a week or month, next to weeks and months (or w and m): u up, d down, f flat, h a holiday that doesn't line up, . nothing to compare
--   streak     {cur, prev, up, down}, each {s: 1 up or -1 down, n, from, to, flat (flat weeks inside it or since), usd: dollars over the year before, comp, checks, avg, by: 'checks' | 'avg' | 'both', open}. up and down are the longest
--   stores     [{code, state, opened (when it opened after the history starts), near: on a down streak, the newly opened store within reach whose first year covers half or more of it, and what Find money says (both | one | early),
--              week: streak, month: streak, up13 and of13: weeks up of the last 13 that count, best: [week, comp], top: the best week of sales on file [week, dollars], now: {days, comp, checks, avg}, w: comps by week, m: by month}]
--   odds       what came after a streak that had already run so long: [[weeks, 1 up or -1 down, how many times, went on, flat, ended], ...], over every store's weeks here
--   waiting    stores with no comp yet: {code, state, opened, first: the first week that can have one}
create or replace function public.streaks_make(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' set work_mem to '32MB' as $fn$
declare v_first date; v_last date; v_w1 date; v_w0 date; v_m1 date; v_m0 date; v_out jsonb; v_band constant numeric := 0.5;
begin
  select min(s.day), max(s.day) into v_first, v_last from ct_sales_day s join ct_locations l on l.code = s.location_code where l.code <> '000000' and s.net >= 100 and (p_day is null or s.day <= p_day);
  if v_last is null or v_last < v_first + 378 then return jsonb_build_object('allowed', true, 'none', true); end if;
  v_w1 := v_last + 1 - (extract(isodow from v_last + 1)::int - 1) - 7;                              -- the last whole week
  v_w0 := greatest(v_w1 - 51 * 7, v_first + 364 + (8 - extract(isodow from v_first + 364)::int) % 7); -- the first week whose every day has a year before
  v_m1 := (date_trunc('month', v_last + 1) - interval '1 month')::date;
  v_m0 := greatest((v_m1 - interval '11 months')::date, date_trunc('month', v_first + interval '1 year' + interval '10 days')::date);
  with cl as materialized (select l.code c, coalesce(l.state, 'No state') st, f.a, f.z from ct_locations l join (select location_code c, min(day) a, max(day) z from ct_sales_day where net >= 100 and day <= v_last group by 1) f on f.c = l.code where l.code <> '000000' and l.active and f.z > v_last - 28),
  raw as materialized (select 'w' k, p.* from comp_periods('week', v_w0, v_last) p join cl on cl.c = p.code union all select 'm', p.* from comp_periods('month', v_m0, v_last) p join cl on cl.c = p.code where p.whole),
  sc as materialized (select distinct 'all' g, null::text st from cl union all select distinct st, st from cl),
  -- en: a store (t s), a group (g) or its share of stores up (h) is an entity e with a row for each period that can make or break a streak. s is 1 up, -1 down, 0 flat
  gr as materialized (select sc.g, r.k, r.start, r.whole, r.holiday, count(*) filter (where q.ok)::int n, count(*) filter (where q.ok and r.comp > v_band)::int up, count(*) filter (where q.ok and abs(r.comp) <= v_band)::int flat, count(*) filter (where q.ok and r.comp < -v_band)::int down,
           sum(r.net) net, sum(r.ly_net) ly, sum(r.checks) ck, sum(r.ly_checks) lck from sc join cl on sc.st is null or cl.st = sc.st join raw r on r.code = cl.c cross join lateral (select r.counts or not r.whole ok) q group by 1, 2, 3, 4, 5),
  en as materialized (
    select 's' t, code e, k, start, net, ly_net ly, checks ck, ly_checks lck, case when comp > v_band then 1 when comp < -v_band then -1 else 0 end s from raw where whole and counts and holiday is null
    union all select 'g', g, k, start, net, ly, ck, lck, case when net / ly - 1 > v_band / 100 then 1 when net / ly - 1 < -v_band / 100 then -1 else 0 end from gr where whole and holiday is null
    union all select 'h', g, k, start, null, null, null, null, case when 2 * up >= n then 1 else -1 end from gr where whole and holiday is null and n > 0),
  i0 as (select *, row_number() over (partition by t, e, k order by start) - row_number() over (partition by t, e, k, s order by start) i from en where s <> 0),
  rn as (select t, e, k, s, i, count(*)::int n, min(start) a, max(start) z from i0 group by 1, 2, 3, 4, 5),
  ro as materialized (select rn.*, row_number() over (partition by t, e, k order by z desc) r, row_number() over (partition by t, e, k, s order by n desc, z desc) rs, lead(a) over (partition by t, e, k order by z) nx from rn),
  x as materialized (select ro.t, ro.e, ro.k, ro.s, ro.r, ro.rs, ro.n, ro.a, ro.z, count(*) filter (where en.s = 0 and en.start > ro.a and en.start < coalesce(ro.nx, 'infinity'::date))::int flat, coalesce(bool_or(en.start < ro.a and en.s = -ro.s), false) before, min(en.start) fst,
             sum(en.net) filter (where en.start between ro.a and ro.z) net, sum(en.ly) filter (where en.start between ro.a and ro.z) ly, sum(en.ck) filter (where en.start between ro.a and ro.z) ck, sum(en.lck) filter (where en.start between ro.a and ro.z) lck
         from ro join en using (t, e, k) where ro.r <= 2 or ro.rs = 1 group by 1, 2, 3, 4, 5, 6, 7, 8, 9),
  rj as materialized (select t, e, k, s, r, rs, jsonb_build_object('s', s, 'n', n, 'from', a, 'to', z, 'flat', flat, 'open', not before and fst <= case when k = 'm' then v_m0 else v_w0 + 13 end,
           'usd', round(net - ly), 'comp', round(100 * (net / ly - 1), 1), 'checks', round(100 * (ck / nullif(lck, 0) - 1), 1), 'avg', round(100 * ((net / nullif(ck, 0)) / (ly / nullif(lck, 0)) - 1), 1),
           'by', case when net > 0 and ck > 0 and lck > 0 and net <> ly then case when ln(ck / lck) / ln(net / ly) >= 2.0 / 3 then 'checks' when ln(ck / lck) / ln(net / ly) <= 1.0 / 3 then 'avg' else 'both' end end) j from x),
  sj as materialized (select t, e, k, jsonb_build_object('cur', max(j::text) filter (where r = 1)::jsonb, 'prev', max(j::text) filter (where r = 2)::jsonb, 'up', max(j::text) filter (where s = 1 and rs = 1)::jsonb, 'down', max(j::text) filter (where s = -1 and rs = 1)::jsonb) j from rj group by 1, 2, 3),
  ps as materialized (select 'w' k, x::date p from generate_series(v_w0::timestamp, v_w1::timestamp, interval '7 days') x union all select 'm', x::date from generate_series(v_m0::timestamp, v_m1::timestamp, interval '1 month') x),
  sa as materialized (select cl.c, ps.k, jsonb_agg(case when r.counts then round(r.comp, 1) end order by ps.p) j, string_agg(case when not coalesce(r.counts, false) then '.' when r.holiday is not null then 'h' when r.comp > v_band then 'u' when r.comp < -v_band then 'd' else 'f' end, '' order by ps.p) g from cl cross join ps left join raw r on r.code = cl.c and r.k = ps.k and r.start = ps.p group by 1, 2),
  ga as materialized (select sc.g, ps.k, jsonb_agg(case when q.n is null then null else jsonb_build_array(round(100 * (q.net / q.ly - 1), 1), round(100 * (q.ck / nullif(q.lck, 0) - 1), 1), round(100 * ((q.net / nullif(q.ck, 0)) / (q.ly / nullif(q.lck, 0)) - 1), 1), q.n, q.up, q.flat, q.down, round(q.net), round(q.ly)) end order by ps.p) j,
           string_agg(case when q.n is null then '.' when q.holiday is not null then 'h' when q.net / q.ly - 1 > v_band / 100 then 'u' when q.net / q.ly - 1 < -v_band / 100 then 'd' else 'f' end, '' order by ps.p) s
         from sc cross join ps left join gr q on q.g = sc.g and q.k = ps.k and q.start = ps.p and q.whole group by 1, 2),
  op as materialized (select distinct on (nb.v->>'code') nb.v->>'code' c, jsonb_build_object('code', nw.v->>'code', 'miles', (nb.v->>'miles')::numeric, 'opened', nw.v->>'opened', 'state', nb.v->>'state') j
         from insight_answers a, jsonb_array_elements(a.answer->'new') nw(v), jsonb_array_elements(nw.v->'near') nb(v), x
         where a.what = 'opened' and nb.v->>'state' in ('both', 'one', 'early') and x.t = 's' and x.k = 'w' and x.r = 1 and x.s = -1 and x.e = nb.v->>'code'
           and 2 * (least(x.z + 6, (nw.v->>'opened')::date + 363) - greatest(x.a, (nw.v->>'opened')::date) + 1) >= x.z + 7 - x.a order by nb.v->>'code', (nb.v->>'miles')::numeric),
  od as (select b.s, v.m, count(*)::int n, count(*) filter (where q.s = b.s)::int on_, count(*) filter (where q.s = 0)::int flat, count(*) filter (where q.s = -b.s)::int ends
         from (select e, start, s, count(*) filter (where s <> 0) over (partition by e order by start rows between unbounded preceding and 1 preceding) g from en where t = 's' and k = 'w') q
         join (select e, s, row_number() over (partition by e order by start) g, row_number() over (partition by e, s, i order by start) l from i0 where t = 's' and k = 'w') b on b.e = q.e and b.g = q.g cross join (values (4), (6), (8)) v(m) where b.l >= v.m group by 1, 2),
  lw as materialized (select e, count(*) filter (where s = 1)::int up, count(*)::int n from en where t = 's' and k = 'w' and start > v_w1 - 91 group by 1),
  bw as materialized (select distinct on (code) code, jsonb_build_array(start, round(comp, 1)) j from raw where k = 'w' and whole and counts and holiday is null order by code, comp desc),
  -- the best week of sales a store with a year or more behind it has had, over every whole week on file
  tw as materialized (select distinct on (q.c) q.c, jsonb_build_array(q.k, round(q.net)) j from (select s.location_code c, s.day - (extract(isodow from s.day)::int - 1) k, sum(s.net) net from ct_sales_day s join cl on cl.c = s.location_code where s.net >= 100 and s.day <= v_w1 + 6 and cl.a <= v_last - 364 group by 1, 2 having count(*) = 7) q order by q.c, q.net desc)
  select jsonb_build_object('allowed', true, 'first', v_first, 'last', v_last, 'band', v_band, 'week', v_w1, 'month', v_m1,
    'weeks', (select jsonb_agg(p order by p) from ps where k = 'w'), 'months', (select jsonb_agg(p order by p) from ps where k = 'm'),
    'holidays', (select coalesce(jsonb_object_agg(start, holiday), '{}'::jsonb) from (select distinct start, holiday from raw where k = 'w' and holiday is not null) q),
    'marks', (select coalesce(jsonb_object_agg(start, jsonb_build_array(mark, moved)), '{}'::jsonb) from (select distinct start, mark, moved from raw where k = 'w' and holiday is null and mark is not null) q),
    'now', case when v_last > v_w1 + 6 then jsonb_build_object('start', v_w1 + 7, 'days', v_last - v_w1 - 6, 'holiday', (select min(coalesce(comp_holiday(x::date), comp_holiday(x::date - 364))) from generate_series((v_w1 + 7)::timestamp, (v_w1 + 13)::timestamp, interval '1 day') x where comp_holiday(x::date) is distinct from comp_holiday(x::date - 364))) end,
    'groups', (select jsonb_agg(jsonb_build_object('key', sc.g, 'weeks', w.j, 'months', m.j, 'ws', w.s, 'ms', m.s, 'week', s1.j, 'month', s2.j, 'half', h.j->'cur',
        'now', (select jsonb_build_object('comp', round(100 * (q.net / q.ly - 1), 1), 'checks', round(100 * (q.ck / nullif(q.lck, 0) - 1), 1), 'avg', round(100 * ((q.net / nullif(q.ck, 0)) / (q.ly / nullif(q.lck, 0)) - 1), 1), 'stores', q.n, 'up', q.up, 'flat', q.flat, 'down', q.down) from gr q where q.g = sc.g and q.k = 'w' and not q.whole)) order by sc.g <> 'all', sc.g)
      from sc left join ga w on w.g = sc.g and w.k = 'w' left join ga m on m.g = sc.g and m.k = 'm' left join sj s1 on s1.t = 'g' and s1.e = sc.g and s1.k = 'w' left join sj s2 on s2.t = 'g' and s2.e = sc.g and s2.k = 'm' left join sj h on h.t = 'h' and h.e = sc.g and h.k = 'w'),
    'stores', (select jsonb_agg(jsonb_build_object('code', cl.c, 'state', cl.st, 'opened', case when cl.a > v_first + 13 then cl.a end, 'near', op.j, 'week', s1.j, 'month', s2.j, 'up13', lw.up, 'of13', lw.n, 'best', bw.j, 'top', tw.j,
        'now', (select jsonb_build_object('days', r.days, 'comp', round(r.comp, 1), 'checks', round(r.checks_pct, 1), 'avg', round(r.avg_pct, 1)) from raw r where r.code = cl.c and r.k = 'w' and not r.whole), 'w', w.j, 'm', m.j, 'ws', w.g, 'ms', m.g) order by cl.c)
      from cl join bw on bw.code = cl.c left join sa w on w.c = cl.c and w.k = 'w' left join sa m on m.c = cl.c and m.k = 'm' left join sj s1 on s1.t = 's' and s1.e = cl.c and s1.k = 'w' left join sj s2 on s2.t = 's' and s2.e = cl.c and s2.k = 'm'
        left join lw on lw.e = cl.c left join op on op.c = cl.c left join tw on tw.c = cl.c),
    'odds', (select coalesce(jsonb_agg(jsonb_build_array(m, s, n, on_, flat, ends) order by m, s desc), '[]'::jsonb) from od),
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('code', cl.c, 'state', cl.st, 'opened', cl.a, 'first', f.w + case when extract(isodow from cl.a)::int > 3 then 7 else 0 end) order by cl.a, cl.c), '[]'::jsonb)
      from cl cross join lateral (select cl.a + 364 - (extract(isodow from cl.a)::int - 1) w) f where not exists (select 1 from bw where bw.code = cl.c)))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.streaks_make(date) from public, anon, authenticated;
grant execute on function public.streaks_make(date) to service_role;

create or replace function public.keep_streaks() returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare t timestamptz := clock_timestamp(); a jsonb := streaks_make(); ms int := extract(epoch from clock_timestamp() - t) * 1000;
begin
  insert into kept_answers (k, answer, took_ms, made_at) values ('comp_streaks', a, ms, now())
    on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return ms;
end $fn$;
revoke all on function public.keep_streaks() from public, anon, authenticated;
grant execute on function public.keep_streaks() to service_role;
select public.keep_streaks();

-- What the app asks. The latest answer is the kept one; a day further back is worked out on the spot.
--   'all'     everything
--   'card'    the same with only each store's streak (Home)
--   'store'   one store's row and the groups, and the store's own weeks and months: store: {weeks: [[week, days, sales, a year before, checks, a year before, comp, checks %, average check %], ...], months: the same}
create or replace function public.dunkin_streaks(p_what text default 'all', p_store text default null, p_day date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $fn$
declare j jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_day is null then select answer into j from kept_answers where k = 'comp_streaks'; end if;
  if j is null then j := streaks_make(p_day); end if;
  if j ? 'none' then return j; end if;
  if p_what = 'card' then
    return j || jsonb_build_object('stores', (select coalesce(jsonb_agg(jsonb_build_object('code', e->'code', 'state', e->'state', 'near', e->'near', 'now', e->'now', 'week', jsonb_build_object('cur', e->'week'->'cur', 'prev', e->'week'->'prev'))), '[]'::jsonb) from jsonb_array_elements(j->'stores') e));
  end if;
  if p_what = 'store' then
    return j || jsonb_build_object('stores', (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(j->'stores') e where e->>'code' = p_store), 'waiting', (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(j->'waiting') e where e->>'code' = p_store),
      'store', jsonb_build_object('code', p_store,
        'weeks', (select coalesce(jsonb_agg(jsonb_build_array(c.start, c.days, round(c.net), round(c.ly_net), c.checks, c.ly_checks, c.comp, c.checks_pct, c.avg_pct) order by c.start), '[]'::jsonb) from comp_periods('week', (j->'weeks'->>0)::date, (j->>'last')::date, p_store) c),
        'months', (select coalesce(jsonb_agg(jsonb_build_array(c.start, c.days, round(c.net), round(c.ly_net), c.checks, c.ly_checks, c.comp, c.checks_pct, c.avg_pct) order by c.start), '[]'::jsonb) from comp_periods('month', (j->'months'->>0)::date, (j->>'last')::date, p_store) c where c.whole)));
  end if;
  return j;
end $fn$;
revoke all on function public.dunkin_streaks(text, text, date) from public, anon;
grant execute on function public.dunkin_streaks(text, text, date) to authenticated, service_role;
