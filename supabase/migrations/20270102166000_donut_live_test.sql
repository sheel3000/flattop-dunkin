-- Donut orders: the live test (exam 3 in docs/donut_test_plan.md). Every morning each rule's order is saved before the day, and can't be changed after. NOTHING HERE PLACES, CHANGES OR SENDS AN ORDER.
--   donut_live_rule    the rule being tested, its fingerprints and settings, when it started and the one day it may be read
--   donut_live_test    one row a store, day, days ahead, group and rule
--   donut_live_log     one row a run that saved something or was stopped: rows, a fingerprint over them, and the one before it, so the mornings form a chain
--   donut_live_scores  for the one read: what came and what was rung up as they stood then. A later reading is a second row
-- All four take new rows only: UPDATE, DELETE and TRUNCATE are refused by triggers, and nobody but the owner of the database has the right to write. An owner can still drop a trigger; the chain is there to show it.
create table if not exists public.donut_live_rule (version text primary key, started date not null, first_read date not null, prints jsonb not null, settings jsonb not null, spare jsonb not null, says text, made_at timestamptz not null default clock_timestamp());
create table if not exists public.donut_live_test (
  version text not null, day date not null, lead int not null, location_code text not null, grp text not null, rule text not null, how text not null check (how in ('order', 'off the order that comes', 'share of the order that comes')),
  pieces numeric, share numeric, known jsonb not null, price numeric, cost numeric, lines jsonb, made_day date not null, made_at timestamptz not null, primary key (version, day, lead, location_code, grp, rule));
create table if not exists public.donut_live_log (n bigint generated always as identity primary key, version text not null, made_day date not null, rows int not null, print text, before_ text, register_to date, orders_to date, settings jsonb, note text, made_at timestamptz not null default clock_timestamp());
create table if not exists public.donut_live_scores (version text not null, day date not null, lead int not null, location_code text not null, grp text not null, rule text not null, reading int not null, took numeric, came numeric, rung numeric, cost numeric, price numeric, gain numeric, made_at timestamptz not null default clock_timestamp(), primary key (version, day, lead, location_code, grp, rule, reading));
create or replace function public.donut_live_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if tg_op <> 'INSERT' then raise exception '% takes new rows only: % refused', tg_table_name, tg_op; end if;
  if tg_table_name = 'donut_live_test' then
    new.made_at := clock_timestamp(); new.made_day := (new.made_at at time zone 'America/Chicago')::date;
    if new.day <= new.made_day then raise exception 'too late: % had begun when its row came in', new.day; end if;
  elsif tg_table_name = 'donut_live_scores' then
    new.made_at := clock_timestamp();
    if (new.made_at at time zone 'America/Chicago')::date < (select first_read from donut_live_rule r where r.version = new.version) then raise exception 'not before the day it may be read'; end if;
  else new.made_at := clock_timestamp(); end if;
  return new;
end $$;
do $do$
declare t text;
begin
  foreach t in array array['donut_live_rule', 'donut_live_test', 'donut_live_log', 'donut_live_scores'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on table public.%I to service_role', t);
    if not exists (select 1 from pg_trigger where tgrelid = ('public.' || t)::regclass and tgname = 'only_new_rows') then
      execute format('create trigger only_new_rows before insert on public.%I for each row execute function public.donut_live_guard()', t);
      execute format('create trigger never_changed before update or delete or truncate on public.%I for each statement execute function public.donut_live_guard()', t);
    end if;
  end loop;
end $do$;

-- what the rules are made of, as it stands now: the functions word for word, the settings they read, the packs
create or replace function public.donut_live_prints() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  select (select jsonb_object_agg(proname, left(md5(pg_get_functiondef(p.oid)), 12)) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('donut_trim', 'donut_mix', 'donut_special', 'donut_group', 'donut_kinds', 'donut_kind_sold', 'donut_short', 'donut_split', 'donut_expect', 'donut_order_rows', 'donut_counted', 'donut_stopped', 'donut_money', 'donut_flavor'))
    || jsonb_build_object('settings', (select left(md5(string_agg(k || '=' || v, ';' order by k)), 12) from donut_suggest_set where k not in ('retest', 'score_from', 'score_clean', 'score_another')), 'packs', (select left(md5(answer::text), 12) from kept_answers where k = 'donut_packs')) $fn$;

create or replace function public.donut_live_keep() returns jsonb language plpgsql security definer set search_path to 'public' set jit to off as $$
declare t date := (now() at time zone 'America/Chicago')::date; r donut_live_rule; n int := 0; k int; l int; d date; pf jsonb := donut_live_prints(); reg date; ord date; kn jsonb; note text := ''; h text; b text; v_sets jsonb; bad text; rest text;
begin
  select * into r from donut_live_rule order by made_at desc limit 1;
  if r.version is null or t < r.started - 2 then return jsonb_build_object('rows', 0, 'why', 'not started'); end if;
  select max(day) into reg from (select day from donut_register_days group by 1 having count(*) >= 20) x; select max(day) into ord from donut_group_days where delivered > 0;
  select jsonb_object_agg(s.k, s.v) || jsonb_build_object('prints', pf) into v_sets from donut_suggest_set s;
  -- what version 3 is made of must be word for word what was frozen, or nothing is saved. If only something the rivals use moved, version 3 is saved and they are not
  select string_agg(x.key, ', ') filter (where x.key in ('donut_trim', 'donut_special', 'donut_group', 'packs')), string_agg(x.key, ', ') into bad, rest from jsonb_each_text(pf) x where r.prints->>x.key is distinct from x.value;
  if bad is not null then
    insert into donut_live_log (version, made_day, rows, register_to, orders_to, settings, note) select r.version, t, 0, reg, ord, v_sets, 'STOPPED, not the frozen rule: ' || bad
      where not exists (select 1 from donut_live_log g where g.made_day = t and g.note like 'STOPPED%');
    return jsonb_build_object('rows', 0, 'why', 'a fingerprint changed');
  end if;
  if rest is not null then note := 'rivals not saved, changed: ' || rest || '. '; end if;
  kn := jsonb_build_object('register_to', reg, 'orders_to', ord);
  for l in 1..2 loop
    d := t + l; if d < r.started then continue; end if;
    -- version 3, and its bolder one for Munchkins: packs off (or on) whatever the store's order turns out to be
    begin
      insert into donut_live_test (version, day, lead, location_code, grp, rule, how, known, price, cost, lines, made_day, made_at)
      select r.version, d, l, x.c, x.grp, v.rule, 'off the order that comes', kn || jsonb_build_object('days', x.days, 'sheet_day', x.sheet_day), m.price, m.cost, jsonb_build_object('base', x.base, 'share', x.share, 'most', x.most, 'why', x.why, 'packs', case when v.rule = 'v3' then x.less else x.full_ end, 'more', x.more, 'weeks', x.weeks, 'kinds', x.kinds), t, now()
      from donut_trim(t - 1, d) x left join donut_money(null, 28) m on m.location_code = x.c and m.grp = x.grp cross join lateral (values ('v3'), ('v3_one_pack')) v(rule) where v.rule = 'v3' or x.grp = 'Munchkins' on conflict do nothing;
      get diagnostics k = row_count; n := n + k;
    exception when others then note := note || 'version 3: ' || sqlerrm || '. '; end;
    if rest is not null then continue; end if;
    -- the simple rules, and the store's usual order
    begin
      insert into donut_live_test (version, day, lead, location_code, grp, rule, how, pieces, share, known, price, cost, lines, made_day, made_at)
      select r.version, d, l, e.location_code, e.grp, v.rule, v.how, v.pieces, v.share, kn || jsonb_build_object('weeks', e.same_days, 'sheet_day', e.usual_day), m.price, m.cost, jsonb_build_object('small', e.smallest, 'pack', p.pk, 'mid', e.mid_sold), t, now()
      from donut_expects e cross join lateral (select case e.grp when 'Donuts' then 12 else 120 end pk) p left join donut_money(null, 28) m on m.location_code = e.location_code and m.grp = e.grp
        left join lateral (select g.delivered from donut_group_days g where g.location_code = e.location_code and g.grp = e.grp and g.day in (d - 7, d - 14) and g.delivered > 0 and donut_special(g.day) is null order by g.day desc limit 1) w on true
        left join lateral (select percentile_cont(((m.price - m.cost) / m.price)::float8) within group (order by least(1, (case e.grp when 'Donuts' then q.donuts else q.munchkins end) / g.delivered))::numeric s from donut_register_days q join donut_group_days g on g.location_code = q.location_code and g.day = q.day and g.grp = e.grp and g.delivered > 0 where q.location_code = e.location_code and q.day < t and (case e.grp when 'Donuts' then q.donuts else q.munchkins end) > 0) s on true
        cross join lateral (values ('usual', 'order', e.usual, null::numeric), ('last_week', 'order', w.delivered, null), ('last8_spare', 'order', e.smallest + greatest(0, ceil((e.mid_sold * (1 + (r.spare->>e.grp)::numeric) - e.smallest) / p.pk - 0.000001)) * p.pk, null),
          ('last8_20', 'order', e.smallest + greatest(0, ceil((e.mid_sold * 1.2 - e.smallest) / p.pk - 0.000001)) * p.pk, null), ('own_share', 'share of the order that comes', null, round(s.s, 5))) v(rule, how, pieces, share)
      where e.live and e.day = d and e.lead = l and coalesce(v.pieces, v.share) is not null on conflict do nothing;
      get diagnostics k = row_count; n := n + k;
    exception when others then note := note || 'simple rules: ' || sqlerrm || '. '; end;
    -- version 2 as on the page
    begin
      insert into donut_live_test (version, day, lead, location_code, grp, rule, how, pieces, known, price, cost, lines, made_day, made_at)
      select r.version, d, l, s.location_code, s.grp, 'v2_page', 'order', s.suggested, kn || jsonb_build_object('weeks', s.same_days), m.price, m.cost, jsonb_build_object('usual', s.usual, 'small', s.smallest, 'expect', s.expect, 'ks', (select jsonb_object_agg(p, q) from (select x->>'product' p, sum((x->>'suggested')::numeric) q from jsonb_array_elements(s.lines) x group by 1) z)), t, now()
      from donut_suggestions s left join donut_money(null, 28) m on m.location_code = s.location_code and m.grp = s.grp where s.day = d and s.lead = l and s.times = 1 and s.made_day = t on conflict do nothing;
      get diagnostics k = row_count; n := n + k;
    exception when others then note := note || 'version 2, page: ' || sqlerrm || '. '; end;
    -- version 2 with the store's own money: what one short loses is its net price less its cost
    begin
      insert into donut_live_test (version, day, lead, location_code, grp, rule, how, pieces, known, price, cost, lines, made_day, made_at)
      with o as materialized (select q.*, e.usual_day ud, e.usual, e.move, e.same_days, e.smallest small, e.counts, e.sold_out_same > 0 or e.sold_out_days >= donut_set('sold_out_often') * least(28, greatest(e.days_known, 1)) keep_, row_number() over (partition by q.grp order by q.c)::int i
          from donut_order_rows(d, d, (select (sum(keep * came) filter (where basis = 'store' and grp = 'Munchkins') / sum(came) filter (where basis = 'store' and grp = 'Munchkins')) / 0.44 from donut_money(null, 28) where location_code in (select code from sup_stores)), donut_set('step_down')) q join donut_expects e on e.location_code = q.c and e.day = q.day and e.grp = q.grp and e.lead = q.lead and e.live where q.live and q.lead = l),
        m as materialized (select * from donut_money(null, 28)),
        kd as materialized (select * from donut_kinds((select jsonb_agg(jsonb_build_object('i', o.i, 'c', o.c, 'ud', o.ud, 'day', o.day, 'mean', o.expect, 'spread', o.spread, 'cs', m.keep, 'floor', case when o.keep_ or (donut_special(o.day) is not null and coalesce(o.move, 0) > -20) then o.usual when o.counts >= donut_set('counts_needed') then 0 else o.usual * (1 - donut_set('step_down')) end)) from o join m on m.location_code = o.c and m.grp = 'Donuts' where o.grp = 'Donuts'), t - 1)),
        ks as materialized (select * from donut_split((select jsonb_agg(jsonb_build_object('c', o.c, 'g', o.grp, 'ud', o.ud, 't', case when donut_special(o.day) is not null and coalesce(o.move, 0) > -20 then greatest(o.need, o.usual) else o.need end, 'day', o.day) order by o.i) from o where o.grp = 'Munchkins'), t - 1)),
        z as (select 'Donuts' g, i, pieces, lines from kd union all select 'Munchkins', i, pieces, lines from ks)
      select r.version, d, l, o.c, o.grp, 'v2_money', 'order', z.pieces, kn || jsonb_build_object('weeks', o.same_days, 'sheet_day', o.ud), m.price, m.cost, jsonb_build_object('usual', o.usual, 'small', o.small, 'expect', o.expect, 'ks', (select jsonb_object_agg(p, q) from (select x->>'product' p, sum((x->>'suggested')::numeric) q from jsonb_array_elements(z.lines) x group by 1) y)), t, now()
      from o join z on z.g = o.grp and z.i = o.i left join m on m.location_code = o.c and m.grp = o.grp on conflict do nothing;
      get diagnostics k = row_count; n := n + k;
    exception when others then note := note || 'version 2, money: ' || sqlerrm || '. '; end;
  end loop;
  if n > 0 or note <> '' then
    select g.print into b from donut_live_log g where g.print is not null order by g.n desc limit 1;
    select md5(coalesce(b, '') || coalesce(string_agg(md5(x::text), '' order by x.day, x.lead, x.location_code, x.grp, x.rule), '')) into h from donut_live_test x where x.version = r.version and x.made_day = t;
    insert into donut_live_log (version, made_day, rows, print, before_, register_to, orders_to, settings, note) values (r.version, t, n, h, b, reg, ord, v_sets, nullif(note, ''));
  end if;
  return jsonb_build_object('rows', n, 'print', h, 'note', nullif(note, ''));
end $$;
revoke all on function public.donut_live_guard(), public.donut_live_prints(), public.donut_live_keep() from public, anon, authenticated;
grant execute on function public.donut_live_prints(), public.donut_live_keep() to service_role;

-- while the test is done again (retest = 1) the morning job scores nothing by itself: the exam days are never scored before the exam. It still works out its own past misses for the newest two weeks, as before
do $do$
declare f text := pg_get_functiondef('public.keep_donut_suggestions()'::regprocedure); a text; b text;
begin
  if position('retest' in f) > 0 then return; end if;
  a := $a$'test', donut_test(case when a is null then (select max(day) - 14 from donut_register_days) end)$a$; b := $b$'test', donut_test(case when a is null or donut_set('retest') = 1 then (select max(day) - 14 from donut_register_days) end)$b$;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'keep_donut_suggestions is not the one this file was written for (1)'; end if; f := replace(f, a, b);
  a := $a$  if a is null then r := r || jsonb_build_object('types'$a$; b := $b$  if a is null and donut_set('retest') <> 1 then r := r || jsonb_build_object('types'$b$;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'keep_donut_suggestions is not the one this file was written for (2)'; end if; f := replace(f, a, b);
  a := $a$  j := donut_test_make();$a$; b := $b$  if donut_set('retest') = 1 then return r || jsonb_build_object('ms', round(extract(epoch from clock_timestamp() - t) * 1000)); end if;
  j := donut_test_make();$b$;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'keep_donut_suggestions is not the one this file was written for (3)'; end if; f := replace(f, a, b);
  execute f;
end $do$;

-- 8:05 in the morning, Central, after the suggestions (7:52), and again at 10:05 in case the first run failed: a second run adds only what is missing. A morning with neither stays missing
select cron.schedule('kept-donut-live', '5 13-16 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') in (8, 10) then public.donut_live_keep() end $$);
