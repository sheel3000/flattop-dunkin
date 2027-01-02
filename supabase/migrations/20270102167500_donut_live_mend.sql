-- Donut orders: the live save, mended after the checker's second attack (docs/donut_test_plan.md). The rule is not touched. NOTHING HERE PLACES, CHANGES OR SENDS AN ORDER.
-- A changed rule is logged as STOPPED (it crashed before). The version tested is the one whose days cover the day, and two versions can't share a day. The saver and its guards are watched too. Every store has a row, also with nothing on file.
-- The scoring says how many store-days were expected, scored and left out and why, and gives a print of the scores to copy out of the database.
create or replace function public.donut_live_guard() returns trigger language plpgsql set search_path to 'public' as $$
declare r donut_live_rule; d date := (clock_timestamp() at time zone 'America/Chicago')::date;
begin
  if tg_op <> 'INSERT' then raise exception '% takes new rows only: % refused', tg_table_name, tg_op; end if;
  new.made_at := clock_timestamp();
  if tg_table_name = 'donut_live_rule' then
    if new.started <= d or new.last_day < new.started + 27 or new.first_read <= new.last_day then raise exception 'a rule starts after today, runs 28 days or more, and is read after its last day'; end if;
    if exists (select 1 from donut_live_rule x where x.started <= new.last_day and x.last_day >= new.started) then raise exception 'another version is being tested on some of those days'; end if;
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
create or replace function public.donut_live_prints() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  select jsonb_object_agg(p.proname, left(md5(pg_get_functiondef(p.oid)), 12)) || jsonb_build_object('settings', (select left(md5(string_agg(k || '=' || v, ';' order by k collate "C")), 12) from donut_suggest_set where k not in ('retest', 'score_from', 'score_clean', 'score_another')))
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('donut_trim', 'donut_trim_off', 'donut_special', 'donut_group', 'holiday_on', 'donut_live_score', 'donut_live_keep', 'donut_live_guard', 'donut_live_print', 'donut_live_prints', 'donut_live_text', 'donut_live_check', 'register_pieces', 'donut_register_refresh', 'donut_group_refresh', 'donut_flavor', 'donut_money', 'donut_money_refresh',
    'donut_mix', 'donut_kinds', 'donut_kind_sold', 'donut_short', 'donut_split', 'donut_expect', 'donut_order_rows', 'donut_counted', 'donut_stopped', 'donut_suggest_make', 'forecast_days') $fn$;
create or replace function public.donut_live_keep(p_lead int) returns jsonb language plpgsql security definer set search_path to 'public' set jit to off set timezone to 'UTC' as $$
declare t date := (now() at time zone 'America/Chicago')::date; r donut_live_rule; q bigint; n int := 0; k int; l int := p_lead; d date := t + p_lead; pf jsonb := donut_live_prints(); reg date; ord date; kn jsonb; v_note text := ''; b text; v_sets jsonb; bad text; feed text; rest text;
  c_rule text[] := array['donut_trim', 'donut_trim_off', 'donut_special', 'donut_group', 'holiday_on', 'donut_live_score', 'donut_live_keep', 'donut_live_guard', 'donut_live_print', 'donut_live_prints', 'donut_live_text', 'donut_live_check']; c_feed text[] := array['register_pieces', 'donut_register_refresh', 'donut_group_refresh', 'donut_money', 'donut_money_refresh'];
begin
  if p_lead not in (1, 2) then raise exception 'one or two days ahead'; end if;
  perform pg_advisory_xact_lock(hashtext('donut_live_keep'));
  select * into r from donut_live_rule x where d between x.started and x.last_day;
  if r.version is null then return jsonb_build_object('rows', 0, 'why', 'no test on that day'); end if;
  if (now() at time zone 'America/Chicago')::time < time '07:50' then return jsonb_build_object('rows', 0, 'why', 'not before 7:50: the morning''s numbers aren''t in'); end if;
  select max(day) into reg from (select day from donut_register_days group by 1 having count(*) >= 20) x; select max(day) into ord from donut_group_days where delivered > 0;
  select jsonb_object_agg(s.k, s.v) || jsonb_build_object('prints', pf) into v_sets from donut_suggest_set s;
  select string_agg(key, ', ' order by key) filter (where key = any (c_rule)), string_agg(key, ', ' order by key) filter (where key = any (c_feed)), string_agg(key, ', ' order by key) filter (where key <> all (c_rule || c_feed)) into bad, feed, rest
    from (select coalesce(a.key, c.key) key from jsonb_each_text(pf) a full join jsonb_each_text(r.prints) c using (key) where a.value is distinct from c.value) z;
  select coalesce(max(g.n), 0) + 1 into q from donut_live_log g; select coalesce((select g.print from donut_live_log g order by g.n desc limit 1), 'start') into b;
  kn := jsonb_build_object('register_to', reg, 'orders_to', ord);
  if bad is not null then   -- the rule or its scoring isn't the frozen one: nothing is saved, and the log says so once a morning
    v_note := 'STOPPED, not the frozen rule: ' || bad;
    if exists (select 1 from donut_live_log g where g.made_day = t and g.lead = l and g.note = v_note) then return jsonb_build_object('rows', 0, 'why', v_note); end if;
  else
    if feed is not null then v_note := v_note || 'what feeds the rules changed: ' || feed || '. '; end if;
    if rest is not null then v_note := v_note || 'version 2 and the simple rules not saved, changed: ' || rest || '. '; end if;
    begin   -- the main rule's numbers. Its rivals under the same limits come from the same row when it is scored
      insert into donut_live_test (version, day, lead, location_code, grp, rule, how, known, price, cost, lines, run, made_day, made_at)
      select r.version, d, l, x.c, x.grp, 'main', 'off the order that comes', kn || jsonb_build_object('days', x.days, 'same', x.same, 'sheet_day', x.sheet_day), m.price, m.cost, jsonb_build_object('mid', x.mid, 'share', x.share, 'most', x.most, 'days', x.days, 'same', x.same, 'more', x.more, 'base', x.base, 'sheet_off', x.less, 'why', x.why, 'weeks', x.weeks, 'kinds', x.kinds), q, t, now()
      from donut_trim(t - 1, d) x left join donut_money(null, 28) m on m.location_code = x.c and m.grp = x.grp on conflict do nothing;
      get diagnostics k = row_count; n := n + k;
      -- a store the rule can say nothing about yet (no earlier same weekday on file) has a row too: no change
      insert into donut_live_test (version, day, lead, location_code, grp, rule, how, known, price, cost, lines, run, made_day, made_at)
      select r.version, d, l, s.code, g.grp, 'main', 'off the order that comes', kn || jsonb_build_object('days', 0, 'same', 0), m.price, m.cost, jsonb_build_object('mid', 0, 'share', 0, 'most', 0, 'days', 0, 'same', 0, 'more', 0, 'why', 'nothing on file'), q, t, now()
      from sup_stores s cross join (values ('Donuts'), ('Munchkins')) g(grp) left join donut_money(null, 28) m on m.location_code = s.code and m.grp = g.grp on conflict do nothing;
      get diagnostics k = row_count; n := n + k;
    exception when others then v_note := v_note || 'main rule: ' || sqlerrm || '. '; end;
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
      exception when others then v_note := v_note || 'simple rules: ' || sqlerrm || '. '; end;
      begin   -- version 2, the old forecast, as it stood this morning
        insert into donut_live_test (version, day, lead, location_code, grp, rule, how, pieces, known, price, cost, lines, run, made_day, made_at)
        select r.version, d, l, s.location_code, s.grp, 'v2', 'order', s.suggested, kn || jsonb_build_object('weeks', s.same_days), m.price, m.cost, jsonb_build_object('usual', s.usual, 'small', s.smallest, 'expect', s.expect), q, t, now()
        from donut_suggestions s left join donut_money(null, 28) m on m.location_code = s.location_code and m.grp = s.grp where s.day = d and s.lead = l and s.times = 1 and s.made_day = t on conflict do nothing;
        get diagnostics k = row_count; n := n + k;
      exception when others then v_note := v_note || 'version 2: ' || sqlerrm || '. '; end;
    end if;
  end if;
  if n > 0 or v_note <> '' then
    insert into donut_live_log (n, version, made_day, lead, rows, register_to, orders_to, settings, note, before_, print, made_at) values (q, r.version, t, l, n, reg, ord, v_sets, nullif(v_note, ''), b, donut_live_print(q, r.version, t, l, n, reg, ord, v_sets, nullif(v_note, ''), b), now());
  end if;
  return jsonb_build_object('rows', n, 'run', q, 'print', (select g.print from donut_live_log g where g.n = q), 'note', nullif(v_note, ''));
end $$;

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
  get diagnostics n = row_count;
  -- what was expected, what was scored, and why the rest wasn't: one day ahead and two
  return jsonb_build_object('reading', v, 'rows', n, 'print', (select md5(string_agg(concat_ws('|', to_char(x.day, 'YYYY-MM-DD'), x.lead, x.location_code, x.grp, x.rule, x.took, x.came, x.rung, x.cost, x.price, x.gain), ';' order by x.day, x.lead, x.location_code collate "C", x.grp collate "C", x.rule collate "C")) from donut_live_scores x where x.version = p_version and x.reading = v),
    'store_days', (select jsonb_agg(to_jsonb(z)) from (select e.lead, e.grp, count(*) expected, count(sc.day) scored, count(*) filter (where sc.day is null and coalesce(g.delivered, 0) = 0) no_delivery, count(*) filter (where sc.day is null and g.delivered > 0 and coalesce(case e.grp when 'Donuts' then o.donuts else o.munchkins end, 0) = 0) no_register, count(*) filter (where sc.day is null and g.delivered > 0 and (case e.grp when 'Donuts' then o.donuts else o.munchkins end) > 0) no_price
        from donut_live_test e left join donut_group_days g on g.location_code = e.location_code and g.day = e.day and g.grp = e.grp left join donut_register_days o on o.location_code = e.location_code and o.day = e.day
          left join donut_live_scores sc on sc.version = e.version and sc.day = e.day and sc.lead = e.lead and sc.location_code = e.location_code and sc.grp = e.grp and sc.rule = 'main' and sc.reading = v where e.version = p_version and e.rule = 'main' group by 1, 2) z),
    'days_missing_at_most_stores', (select jsonb_agg(d::date order by d) from generate_series(r.started, r.last_day, interval '1 day') d where (select count(*) from donut_live_scores x where x.version = p_version and x.reading = v and x.day = d::date and x.lead = 1 and x.grp = 'Munchkins' and x.rule = 'main') < 23));
end $$;
revoke all on function public.donut_live_guard(), public.donut_live_keep(int), public.donut_live_score(text), public.donut_live_prints() from public, anon, authenticated, service_role;
grant execute on function public.donut_live_prints() to service_role;
