-- Donut orders: the main rule, and the live test again (docs/donut_test_plan.md). NOTHING HERE PLACES, CHANGES OR SENDS AN ORDER.
-- THE RULE, for Munchkins: the middle of what was rung up on the last 8 same weekdays plus 5%; packs come off an order while it stays at or above that. Whole packs, never more than a fifth, never the last pack of a kind, first from the kind with the most packs.
-- DONUTS: no general cut, nobody can tell which flavors run out. A tenth off where a store never rang up 70% of its order on any of 14 days or more; a dozen more where 2 of the last 4 same weekdays rang up 95% or more.
-- All numbers stand in donut_trim_off() and donut_trim(). No setting and no kept answer is read. It takes the place of two drafts from the same evening, which no page ever used.
-- THE LIVE TEST was tried by the independent checker in its first form (20270102166000, never switched on, no row ever saved) and is mended here: no list of packs that moves, a read day that can't be passed, scoring written before the first day,
-- the functions that feed the rule watched, prints that don't depend on the session, rule and log in the chain, guards that stay on in replica mode. Every helper works as the owner of the database: the lock that counts is the copy of each day's print kept outside it.
-- p_kinds: [{ code, pack, q }], an order. Which packs come off, in pieces by code, when p_keep pieces should stay and never less than the share p_least of the order. Whole packs, never past either limit, never the last pack of a kind, first from the kind that has the most packs
create or replace function public.donut_trim_off(p_kinds jsonb, p_keep numeric, p_least numeric) returns jsonb language sql immutable set search_path to 'public' as $fn$
  with k as (select x->>'code' code, (x->>'pack')::numeric pack, (x->>'q')::numeric q from jsonb_array_elements(p_kinds) x), t as (select sum(q) q from k),
  p as (select k.code, k.pack, sum(k.pack) over (order by i desc, k.q desc, k.code collate "C" rows unbounded preceding) cum from k cross join lateral generate_series(2, floor(k.q / k.pack)::int) i)
  select coalesce(jsonb_object_agg(code, o), '{}') from (select p.code, sum(p.pack) o from p, t where p.cum <= t.q - greatest(p_keep, p_least * t.q) + 0.001 group by 1) z $fn$;
drop function if exists public.donut_trim(date, date);
create or replace function public.donut_trim(p_to date, p_day date default null)
returns table (c text, w int, day date, grp text, days int, same int, mid numeric, share numeric, most numeric, usual_share numeric, base numeric, weeks jsonb, raised int, sheet_day date, kinds jsonb, less numeric, full_ numeric, more numeric, why text)
language sql stable security definer set search_path to 'public' set jit to off set enable_nestloop to off as $fn$
  with dy as materialized (select g::date d, extract(isodow from g)::int w from generate_series(coalesce(p_day, p_to + 2), coalesce(p_day, p_to + 8), interval '1 day') g),
  h as materialized (select g.location_code c, g.day, g.grp, extract(isodow from g.day)::int w, g.delivered q, v.x, coalesce(g.changed >= 0.1 * nullif(g.standing, 0), false) up
    from donut_group_days g join donut_register_days r on r.location_code = g.location_code and r.day = g.day cross join lateral (select case g.grp when 'Donuts' then r.donuts else r.munchkins end x) v
    where g.day <= p_to and g.day > p_to - 70 and g.delivered > 0 and v.x > 0 and donut_special(g.day) is null),
  s as materialized (select c, grp, count(*)::int n, percentile_cont(0.79) within group (order by least(1, x / q))::numeric sh, max(x / q) mx, sum(least(x, q)) / sum(q) us from h where day > p_to - 56 group by 1, 2),
  hd as materialized (select h.*, dy.d, row_number() over (partition by c, grp, h.w order by day desc) rn from h join dy using (w)),
  al as materialized (select c, grp, w, count(*)::int same, percentile_cont(0.5) within group (order by x)::numeric mid, jsonb_agg(jsonb_build_array(day, q, round(x), up) order by day desc) filter (where rn <= 4) weeks from hd where rn <= 8 group by 1, 2, 3),
  wk as materialized (select c, grp, w, max(d) d, count(*) filter (where not up and rk <= 4 and x >= 0.95 * q) hot, coalesce(max(day) filter (where not up), max(day)) ud from (select hd.*, row_number() over (partition by c, grp, w, up order by day desc) rk from hd) z group by 1, 2, 3),
  ra as (select c, grp, w, count(*)::int k from hd where up and day > p_to - 28 group by 1, 2, 3),
  ln as materialized (select wk.c, wk.grp, wk.w, wk.d, wk.ud, o.product_code pc, max(o.product) p, sum(o.invoiced) q, max(o.unit_price) price, case when max(o.category) = 'Munchkins' then 120 when max(o.category) = 'Fancies' then 6 when o.product_code = '44-8963' then 24 else 12 end::numeric pack
    from wk join sup_order_lines o on o.location_code = wk.c and o.day = wk.ud and donut_group(o.category) = wk.grp where o.invoiced > 0 group by 1, 2, 3, 4, 5, 6),
  pr as materialized (select product_code pc, max(unit_price) price from sup_order_lines where day > p_to - 21 and day <= p_to group by 1),
  tp as materialized (select location_code c, donut_group(category) grp, product_code pc, max(product) p, max(category) cat, max(start_day) a, max(coalesce(end_day, 'infinity'::date)) z, array[max(mon), max(tue), max(wed), max(thu), max(fri), max(sat), max(sun)] q from sup_order_templates where donut_group(category) is not null group by 1, 2, 3),
  sh as materialized (
    select ln.c, ln.grp, ln.w, ln.pc, ln.p, ln.q, ln.price, ln.pack, false new_ from ln left join tp on tp.c = ln.c and tp.pc = ln.pc where coalesce(tp.z, 'infinity'::date) >= ln.d
    union all select wk.c, wk.grp, wk.w, tp.pc, tp.p, ceil(tp.q[wk.w] / k.pack) * k.pack, pr.price, k.pack, true from wk join tp on tp.c = wk.c and tp.grp = wk.grp left join pr on pr.pc = tp.pc cross join lateral (select case when tp.cat = 'Munchkins' then 120 when tp.cat = 'Fancies' then 6 when tp.pc = '44-8963' then 24 else 12 end::numeric pack) k
      where tp.a > wk.ud and tp.a <= wk.d and tp.z >= wk.d and tp.q[wk.w] > 0 and not exists (select 1 from ln where ln.c = wk.c and ln.grp = wk.grp and ln.w = wk.w and ln.pc = tp.pc)),
  b as materialized (select c, grp, w, sum(q) base, jsonb_agg(jsonb_build_object('code', pc, 'pack', pack, 'q', q)) k from sh group by 1, 2, 3),
  o as materialized (select b.*, case when b.grp = 'Munchkins' and s.n >= 10 and al.same >= 2 then donut_trim_off(b.k, 1.05 * al.mid, 0.8) when b.grp = 'Donuts' and s.n >= 14 and s.mx < 0.7 then donut_trim_off(b.k, 0, 0.9) else '{}' end l,
      case when b.grp = 'Munchkins' and s.n >= 10 and al.same >= 2 then donut_trim_off(b.k, 1.05 * al.mid, 0) else '{}' end f from b join s using (c, grp) join al using (c, grp, w)),
  z as (select o.c, o.grp, o.w, o.base, (select coalesce(sum(v::numeric), 0) from jsonb_each_text(o.l) e(k, v)) l, (select coalesce(sum(v::numeric), 0) from jsonb_each_text(o.f) e(k, v)) f,
      (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code', sh.pc, 'product', sh.p, 'pack', sh.pack, 'price', sh.price, 'now', sh.q, 'less', (o.l->>sh.pc)::numeric, 'full', (o.f->>sh.pc)::numeric, 'new', nullif(sh.new_, false))) order by sh.q desc, sh.p) from sh where sh.c = o.c and sh.grp = o.grp and sh.w = o.w) kinds from o)
  select z.c, z.w, wk.d, z.grp, s.n, al.same, round(al.mid, 1), round(s.sh, 4), round(s.mx, 4), round(s.us, 4), z.base, al.weeks, coalesce(ra.k, 0), wk.ud, z.kinds, z.l, z.f, a.a,
    case when a.a > 0 then 'sells out' when z.l > 0 then 'room' when s.n < case z.grp when 'Munchkins' then 10 else 14 end or al.same < 2 then 'few days' when z.grp = 'Donuts' then 'leave it' when 1.05 * al.mid > z.base - 120 then 'sells enough' when z.f > 0 then 'a fifth' else 'one pack a kind' end
  from z join wk using (c, grp, w) join s using (c, grp) join al using (c, grp, w) left join ra using (c, grp, w) cross join lateral (select case when z.grp = 'Donuts' and wk.hot >= 2 and z.l = 0 then 12 else 0 end::numeric a) a $fn$;
revoke all on function public.donut_trim(date, date), public.donut_trim_off(jsonb, numeric, numeric) from public, anon, authenticated;
grant execute on function public.donut_trim(date, date), public.donut_trim_off(jsonb, numeric, numeric) to service_role;

do $do$ begin
  if to_regclass('public.donut_live_test') is not null then if exists (select 1 from donut_live_test) or exists (select 1 from donut_live_rule) or exists (select 1 from donut_live_log) then raise exception 'the live test has rows: this file is for the empty one'; end if; end if;
end $do$;
drop table if exists public.donut_live_scores, public.donut_live_test, public.donut_live_log, public.donut_live_rule;
drop function if exists public.donut_live_keep();
create table public.donut_live_rule (version text primary key, started date not null, last_day date not null, first_read date not null, prints jsonb not null, settings jsonb not null, spare jsonb not null, says text not null, made_at timestamptz not null);
create table public.donut_live_log (n bigint primary key, version text not null references public.donut_live_rule, made_day date not null, lead int not null, rows int not null, register_to date, orders_to date, settings jsonb not null, note text, before_ text not null, print text not null, made_at timestamptz not null);
create table public.donut_live_test (version text not null references public.donut_live_rule, day date not null, lead int not null, location_code text not null, grp text not null, rule text not null, how text not null check (how in ('order', 'off the order that comes', 'share of the order that comes')),
  pieces numeric, share numeric, known jsonb not null, price numeric, cost numeric, lines jsonb, run bigint not null, made_day date not null, made_at timestamptz not null, primary key (version, day, lead, location_code, grp, rule), check (day = made_day + lead));
create table public.donut_live_scores (version text not null references public.donut_live_rule, day date not null, lead int not null, location_code text not null, grp text not null, rule text not null, reading int not null, named_day text, took numeric not null, came numeric not null, rung numeric not null, cost numeric not null, price numeric not null, gain numeric not null, made_at timestamptz not null, primary key (version, day, lead, location_code, grp, rule, reading));
create or replace function public.donut_live_guard() returns trigger language plpgsql set search_path to 'public' as $$
declare r donut_live_rule; d date := (clock_timestamp() at time zone 'America/Chicago')::date;
begin
  if tg_op <> 'INSERT' then raise exception '% takes new rows only: % refused', tg_table_name, tg_op; end if;
  new.made_at := clock_timestamp();
  if tg_table_name = 'donut_live_rule' then
    if new.started <= d or new.last_day < new.started + 27 or new.first_read <= new.last_day then raise exception 'a rule starts after today, runs 28 days or more, and is read after its last day'; end if;
    if new.prints <> donut_live_prints() then raise exception 'those are not the prints of what is in the database now'; end if;
    return new;
  end if;
  select * into r from donut_live_rule x where x.version = new.version;
  if r.version is null then raise exception 'no such version: %', new.version; end if;
  if tg_table_name = 'donut_live_test' then
    new.made_day := d;
    if new.day <= d then raise exception 'too late: % had begun when its row came in', new.day; end if;
    if new.day not between r.started and r.last_day then raise exception '% is outside the test', new.day; end if;
  elsif tg_table_name = 'donut_live_scores' then
    if d < r.first_read then raise exception 'not before %, the day it may be read', r.first_read; end if;
    if new.day not between r.started and r.last_day then raise exception '% is outside the test', new.day; end if;
  else new.made_day := d; end if;
  return new;
end $$;
do $do$
declare t text;
begin
  foreach t in array array['donut_live_rule', 'donut_live_test', 'donut_live_log', 'donut_live_scores'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t); execute format('grant select on table public.%I to service_role', t);
    execute format('create trigger only_new_rows before insert on public.%I for each row execute function public.donut_live_guard()', t); execute format('create trigger never_changed before update or delete or truncate on public.%I for each statement execute function public.donut_live_guard()', t);
    execute format('alter table public.%I enable always trigger only_new_rows', t); execute format('alter table public.%I enable always trigger never_changed', t);
  end loop;
end $do$;
-- word for word, what the rules and the scoring are made of, and what feeds them
create or replace function public.donut_live_prints() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  select jsonb_object_agg(p.proname, left(md5(pg_get_functiondef(p.oid)), 12)) || jsonb_build_object('settings', (select left(md5(string_agg(k || '=' || v, ';' order by k collate "C")), 12) from donut_suggest_set where k not in ('retest', 'score_from', 'score_clean', 'score_another')))
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('donut_trim', 'donut_trim_off', 'donut_special', 'donut_group', 'holiday_on', 'donut_live_score', 'register_pieces', 'donut_register_refresh', 'donut_group_refresh', 'donut_flavor', 'donut_money', 'donut_money_refresh',
    'donut_mix', 'donut_kinds', 'donut_kind_sold', 'donut_short', 'donut_split', 'donut_expect', 'donut_order_rows', 'donut_counted', 'donut_stopped', 'donut_suggest_make', 'forecast_days') $fn$;
-- a row as text, the same in every session and after a column is added
create or replace function public.donut_live_text(x donut_live_test) returns text language sql immutable set search_path to 'public' as $fn$
  select concat_ws('|', x.version, to_char(x.day, 'YYYY-MM-DD'), x.lead, x.location_code, x.grp, x.rule, x.how, coalesce(x.pieces::text, '-'), coalesce(x.share::text, '-'), x.known::text, coalesce(x.price::text, '-'), coalesce(x.cost::text, '-'), coalesce(x.lines::text, '-'), x.run, to_char(x.made_day, 'YYYY-MM-DD'), to_char(x.made_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS.US')) $fn$;
-- the print of one run: the one before it, the rule, the log row, and every row it saved
create or replace function public.donut_live_print(p_n bigint, p_version text, p_day date, p_lead int, p_rows int, p_reg date, p_ord date, p_settings jsonb, p_note text, p_before text) returns text language sql stable security definer set search_path to 'public' as $fn$
  select md5(concat_ws('|', p_before, (select concat_ws('|', r.version, to_char(r.started, 'YYYY-MM-DD'), to_char(r.last_day, 'YYYY-MM-DD'), to_char(r.first_read, 'YYYY-MM-DD'), r.prints::text, r.settings::text, r.spare::text, r.says, to_char(r.made_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS.US')) from donut_live_rule r where r.version = p_version),
    p_n, to_char(p_day, 'YYYY-MM-DD'), p_lead, p_rows, coalesce(to_char(p_reg, 'YYYY-MM-DD'), '-'), coalesce(to_char(p_ord, 'YYYY-MM-DD'), '-'), p_settings::text, coalesce(p_note, '-'),
    (select md5(coalesce(string_agg(md5(donut_live_text(x)), '' order by x.day, x.lead, x.location_code collate "C", x.grp collate "C", x.rule collate "C"), '')) from donut_live_test x where x.run = p_n))) $fn$;
-- works the whole chain out again. ok only if every print comes out the same, each run follows the one before, and no row is outside a run. last is the line to copy out of the database
create or replace function public.donut_live_check() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  with l as materialized (select g.*, lag(g.print, 1, 'start') over (order by g.n) was, g.n - lag(g.n, 1, 0::bigint) over (order by g.n) step, donut_live_print(g.n, g.version, g.made_day, g.lead, g.rows, g.register_to, g.orders_to, g.settings, g.note, g.before_) again, (select count(*) from donut_live_test x where x.run = g.n) has from donut_live_log g),
  o as materialized (select x.day, x.location_code, x.grp, x.rule, x.run from donut_live_test x where not exists (select 1 from donut_live_log g where g.n = x.run)), bad as (select n from l where print <> again or before_ <> was or step <> 1 or has <> rows)
  select jsonb_build_object('ok', not exists (select 1 from bad) and not exists (select 1 from o), 'runs', (select count(*) from l), 'rows', (select count(*) from donut_live_test), 'last', (select concat_ws(' ', 'run', n, 'made', made_day, 'for', lead, 'ahead, rows', rows, 'print', print) from l order by n desc limit 1),
    'broken_runs', (select jsonb_agg(n) from bad), 'rows_in_no_run', (select jsonb_agg(to_jsonb(o)) from o),
    'mornings_missed', (select jsonb_agg(jsonb_build_array(d::date, k.lead) order by d) from donut_live_rule r cross join generate_series(1, 2) k(lead) cross join lateral generate_series(r.started - k.lead, least(r.last_day - k.lead, (now() at time zone 'America/Chicago')::date - 1), interval '1 day') d where not exists (select 1 from donut_live_test x where x.version = r.version and x.lead = k.lead and x.made_day = d::date and x.rule = 'main'))) $fn$;

create or replace function public.donut_live_keep(p_lead int) returns jsonb language plpgsql security definer set search_path to 'public' set jit to off set timezone to 'UTC' as $$
declare t date := (now() at time zone 'America/Chicago')::date; r donut_live_rule; q bigint; n int := 0; k int; l int := p_lead; d date := t + p_lead; pf jsonb := donut_live_prints(); reg date; ord date; kn jsonb; note text := ''; b text; v_sets jsonb; bad text; feed text; rest text;
  c_rule text[] := array['donut_trim', 'donut_trim_off', 'donut_special', 'donut_group', 'holiday_on', 'donut_live_score']; c_feed text[] := array['register_pieces', 'donut_register_refresh', 'donut_group_refresh', 'donut_money', 'donut_money_refresh'];
begin
  if p_lead not in (1, 2) then raise exception 'one or two days ahead'; end if;
  perform pg_advisory_xact_lock(hashtext('donut_live_keep'));
  select * into r from donut_live_rule x order by x.made_at desc limit 1;
  if r.version is null or d not between r.started and r.last_day then return jsonb_build_object('rows', 0, 'why', 'no test on that day'); end if;
  if (now() at time zone 'America/Chicago')::time < time '07:50' then return jsonb_build_object('rows', 0, 'why', 'not before 7:50: the morning''s numbers aren''t in'); end if;
  select max(day) into reg from (select day from donut_register_days group by 1 having count(*) >= 20) x; select max(day) into ord from donut_group_days where delivered > 0;
  select jsonb_object_agg(s.k, s.v) || jsonb_build_object('prints', pf) into v_sets from donut_suggest_set s;
  select string_agg(key, ', ' order by key) filter (where key = any (c_rule)), string_agg(key, ', ' order by key) filter (where key = any (c_feed)), string_agg(key, ', ' order by key) filter (where key <> all (c_rule || c_feed)) into bad, feed, rest
    from (select coalesce(a.key, c.key) key from jsonb_each_text(pf) a full join jsonb_each_text(r.prints) c using (key) where a.value is distinct from c.value) z;
  select coalesce(max(g.n), 0) + 1 into q from donut_live_log g; select coalesce((select g.print from donut_live_log g order by g.n desc limit 1), 'start') into b;
  kn := jsonb_build_object('register_to', reg, 'orders_to', ord);
  if bad is not null then   -- the rule or its scoring isn't the frozen one: nothing is saved, and the log says so once a morning
    note := 'STOPPED, not the frozen rule: ' || bad;
    if exists (select 1 from donut_live_log g where g.made_day = t and g.lead = l and g.note = note) then return jsonb_build_object('rows', 0, 'why', note); end if;
  else
    if feed is not null then note := note || 'what feeds the rules changed: ' || feed || '. '; end if;
    if rest is not null then note := note || 'version 2 and the simple rules not saved, changed: ' || rest || '. '; end if;
    begin   -- the main rule's numbers. Its rivals under the same limits come from the same row when it is scored
      insert into donut_live_test (version, day, lead, location_code, grp, rule, how, known, price, cost, lines, run, made_day, made_at)
      select r.version, d, l, x.c, x.grp, 'main', 'off the order that comes', kn || jsonb_build_object('days', x.days, 'same', x.same, 'sheet_day', x.sheet_day), m.price, m.cost, jsonb_build_object('mid', x.mid, 'share', x.share, 'most', x.most, 'days', x.days, 'same', x.same, 'more', x.more, 'base', x.base, 'sheet_off', x.less, 'why', x.why, 'weeks', x.weeks, 'kinds', x.kinds), q, t, now()
      from donut_trim(t - 1, d) x left join donut_money(null, 28) m on m.location_code = x.c and m.grp = x.grp on conflict do nothing;
      get diagnostics k = row_count; n := n + k;
    exception when others then note := note || 'main rule: ' || sqlerrm || '. '; end;
    if rest is null then
      begin   -- the simple rules, and the store's usual order
        insert into donut_live_test (version, day, lead, location_code, grp, rule, how, pieces, share, known, price, cost, lines, run, made_day, made_at)
        select r.version, d, l, e.location_code, e.grp, v.rule, v.how, v.pieces, v.share, kn || jsonb_build_object('weeks', e.same_days, 'sheet_day', e.usual_day), m.price, m.cost, jsonb_build_object('small', e.smallest, 'pack', p.pk, 'mid', e.mid_sold), q, t, now()
        from donut_expects e cross join lateral (select case e.grp when 'Donuts' then 12 else 120 end pk) p left join donut_money(null, 28) m on m.location_code = e.location_code and m.grp = e.grp
          left join lateral (select g.delivered from donut_group_days g where g.location_code = e.location_code and g.grp = e.grp and g.day in (d - 7, d - 14) and g.delivered > 0 and donut_special(g.day) is null order by g.day desc limit 1) w on true
          left join lateral (select percentile_cont(((m.price - m.cost) / m.price)::float8) within group (order by least(1, (case e.grp when 'Donuts' then o.donuts else o.munchkins end) / g.delivered))::numeric s from donut_register_days o join donut_group_days g on g.location_code = o.location_code and g.day = o.day and g.grp = e.grp and g.delivered > 0 where o.location_code = e.location_code and o.day < t and (case e.grp when 'Donuts' then o.donuts else o.munchkins end) > 0) s on true
          cross join lateral (values ('usual', 'order', e.usual, null::numeric), ('last_week', 'order', w.delivered, null), ('last8_spare', 'order', e.smallest + greatest(0, ceil((e.mid_sold * (1 + (r.spare->>e.grp)::numeric) - e.smallest) / p.pk - 0.000001)) * p.pk, null),
            ('last8_20', 'order', e.smallest + greatest(0, ceil((e.mid_sold * 1.2 - e.smallest) / p.pk - 0.000001)) * p.pk, null), ('own_share', 'share of the order that comes', null, round(s.s, 5))) v(rule, how, pieces, share)
        where e.live and e.day = d and e.lead = l and coalesce(v.pieces, v.share) is not null on conflict do nothing;
        get diagnostics k = row_count; n := n + k;
      exception when others then note := note || 'simple rules: ' || sqlerrm || '. '; end;
      begin   -- version 2, the old forecast, as it stood this morning
        insert into donut_live_test (version, day, lead, location_code, grp, rule, how, pieces, known, price, cost, lines, run, made_day, made_at)
        select r.version, d, l, s.location_code, s.grp, 'v2', 'order', s.suggested, kn || jsonb_build_object('weeks', s.same_days), m.price, m.cost, jsonb_build_object('usual', s.usual, 'small', s.smallest, 'expect', s.expect), q, t, now()
        from donut_suggestions s left join donut_money(null, 28) m on m.location_code = s.location_code and m.grp = s.grp where s.day = d and s.lead = l and s.times = 1 and s.made_day = t on conflict do nothing;
        get diagnostics k = row_count; n := n + k;
      exception when others then note := note || 'version 2: ' || sqlerrm || '. '; end;
    end if;
  end if;
  if n > 0 or note <> '' then
    insert into donut_live_log (n, version, made_day, lead, rows, register_to, orders_to, settings, note, before_, print, made_at) values (q, r.version, t, l, n, reg, ord, v_sets, nullif(note, ''), b, donut_live_print(q, r.version, t, l, n, reg, ord, v_sets, nullif(note, ''), b), now());
  end if;
  return jsonb_build_object('rows', n, 'run', q, 'print', (select g.print from donut_live_log g where g.n = q), 'note', nullif(note, ''));
end $$;

-- The one read. Written and frozen before the first day. It works out what each rule would have taken of the order that really came, and what that would have made.
--   a store-day counts if the kitchen delivered, the register has items, and its main row has a price and a cost. The other rules are scored where they have a row; a comparison uses only the store-days both have
--   main           donut_trim_off() on the kinds that came. Munchkins: the middle of the last 8 plus 5%, a fifth at most. Under 10 days or 2 same weekdays: no change. Donuts: a tenth at stores never over 70%, or the dozen more, or no change
--   no_limit       Munchkins without the fifth. share_limited, all_allowed: the share rule and every pack, under the same limits and the same need for history
--   own_share      the order that came times the share, up to a full pack, never above what came, a pack of each kind kept. usual, last_week, last8_*, v2: the pieces saved that morning
--   came           the order as it came: always 0
--   gain           cost x (what came - what it took) - price x the sales it would have lost. Sold is never counted over what came. Taking more than came earns nothing. Price and cost are the ones saved that morning
-- Named days are marked and reported apart: January 18 is one. Days: started to last_day, whatever comes later. A second reading is a second set of rows; the first one is the result
create or replace function public.donut_live_score(p_version text) returns jsonb language plpgsql security definer set search_path to 'public' set jit to off set timezone to 'UTC' as $$
declare r donut_live_rule; v int; n int;
begin
  select * into r from donut_live_rule where version = p_version; if r.version is null or (now() at time zone 'America/Chicago')::date < r.first_read then raise exception 'not before the day it may be read'; end if;
  select coalesce(max(reading), 0) + 1 into v from donut_live_scores where version = p_version;
  insert into donut_live_scores (version, day, lead, location_code, grp, rule, reading, named_day, took, came, rung, cost, price, gain, made_at)
  with t as materialized (select x.*, g.delivered::numeric came, case x.grp when 'Donuts' then o.donuts else o.munchkins end rung, case x.grp when 'Donuts' then 12 else 120 end pk
      from donut_live_test x join donut_group_days g on g.location_code = x.location_code and g.day = x.day and g.grp = x.grp join donut_register_days o on o.location_code = x.location_code and o.day = x.day where x.version = p_version and g.delivered > 0 and (case x.grp when 'Donuts' then o.donuts else o.munchkins end) > 0 and x.price > 0 and x.cost > 0),
  li as materialized (select z.location_code, z.day, z.grp, sum(z.pack) small, jsonb_agg(jsonb_build_object('code', z.pc, 'pack', z.pack, 'q', z.q)) k from (select d.location_code, d.day, d.grp, o.product_code pc, sum(o.invoiced) q, case when max(o.category) = 'Munchkins' then 120 when max(o.category) = 'Fancies' then 6 when o.product_code = '44-8963' then 24 else 12 end::numeric pack
      from (select distinct location_code, day, grp from t where rule = 'main') d join sup_order_lines o on o.location_code = d.location_code and o.day = d.day and donut_group(o.category) = d.grp where o.invoiced > 0 group by 1, 2, 3, 4) z group by 1, 2, 3),
  m as materialized (select t.*, li.k, li.small, (t.lines->>'mid')::numeric mid, (t.lines->>'share')::numeric sh, (t.lines->>'most')::numeric most, (t.lines->>'days')::int days, (t.lines->>'days')::int >= 10 and (t.lines->>'same')::int >= 2 hist from t join li using (location_code, day, grp) where t.rule = 'main'),
  a as (select m.day, m.lead, m.location_code, m.grp, w.rule, m.came - coalesce((select sum(e.v::numeric) from jsonb_each_text(w.off_) e(k, v)), 0) + case when w.rule = 'main' and w.off_ = '{}' then (m.lines->>'more')::numeric else 0 end took, m.came, m.rung, m.cost, m.price
      from m cross join lateral (values ('came', '{}'::jsonb), ('main', case when m.grp = 'Munchkins' and m.hist then donut_trim_off(m.k, 1.05 * m.mid, 0.8) when m.grp = 'Donuts' and m.days >= 14 and m.most < 0.7 then donut_trim_off(m.k, 0, 0.9) else '{}' end), ('no_limit', case when m.grp = 'Munchkins' and m.hist then donut_trim_off(m.k, 1.05 * m.mid, 0) else '{}' end),
        ('share_limited', case when m.hist then donut_trim_off(m.k, m.sh * m.came, 0.8) else '{}' end), ('all_allowed', case when m.hist then donut_trim_off(m.k, 0, 0.8) else '{}' end)) w(rule, off_)
    union all select t.day, t.lead, t.location_code, t.grp, t.rule, case t.rule when 'own_share' then least(t.came, li.small + greatest(0, ceil((t.came * t.share - li.small) / t.pk - 0.000001)) * t.pk) else t.pieces end, t.came, t.rung, t.cost, t.price from t join li using (location_code, day, grp) where t.rule <> 'main')
  select p_version, a.day, a.lead, a.location_code, a.grp, a.rule, v, donut_special(a.day), a.took, a.came, a.rung, a.cost, a.price, a.cost * (a.came - a.took) - a.price * greatest(0, least(a.rung, a.came) - a.took), now() from a;
  get diagnostics n = row_count; return jsonb_build_object('reading', v, 'rows', n);
end $$;
revoke all on function public.donut_live_guard(), public.donut_live_prints(), public.donut_live_text(donut_live_test), public.donut_live_print(bigint, text, date, int, int, date, date, jsonb, text, text), public.donut_live_check(), public.donut_live_keep(int), public.donut_live_score(text) from public, anon, authenticated, service_role;
grant execute on function public.donut_live_prints(), public.donut_live_check() to service_role;

-- version 2's own daily score stops too while the test is on: nobody reads a running result
do $do$
declare f text := pg_get_functiondef('public.keep_donut_suggestions()'::regprocedure); a text := $a$'scored', donut_suggest_score()$a$;
begin
  if position('then 0 else donut_suggest_score()' in f) > 0 then return; end if;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'keep_donut_suggestions is not the one this file was written for'; end if;
  execute replace(f, a, $b$'scored', case when donut_set('retest') = 1 then 0 else donut_suggest_score() end$b$);
end $do$;
-- 8:05 Central one day ahead, 8:10 two days ahead, and both again two hours later in case the first try failed: a second run adds only what is missing. Nothing is saved until a row stands in donut_live_rule
select cron.unschedule('kept-donut-live');
select cron.schedule('kept-donut-live-1', '5 13-16 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') in (8, 10) then public.donut_live_keep(1) end $$);
select cron.schedule('kept-donut-live-2', '10 13-16 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') in (8, 10) then public.donut_live_keep(2) end $$);
