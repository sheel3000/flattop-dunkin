-- 1. What reads the findings knows the ones with no yearly dollars: the list's order, To do, and how a mark is read (x.usd_day is the size a day, kept for judging a change, never shown)
-- 2. A store held against its own year ago counts from 78 weeks after it opened, in profit, food, orders, how people order and the Find money map, by same_store_from() like everywhere else
-- Each function is changed from the one that is live, line by line, and the file stops if a line isn't there. dunkin_more is not touched.
do $do$
declare r record; f text; n int;
begin
  for r in select * from (values
    (1, 'insight_rows_of(text, jsonb)', $t$m as (select sum(q.a) a, sum(q.b) b,$t$, $t$m as (select sum(least(q.a, q.b)) a, sum(greatest(q.a, q.b)) b,$t$, 1),
    (2, 'insight_rows_of(text, jsonb)', $t$round(365 * least(sum(q.a), sum(q.b))), round(365 * greatest(sum(q.a), sum(q.b)))$t$, $t$round(365 * sum(least(q.a, q.b))), round(365 * sum(greatest(q.a, q.b)))$t$, 1),
    (3, 'dunkin_insights(text)', $t$order by r.usd desc nulls last, r.kind$t$, $t$order by coalesce(r.usd, (r.x->>'seen')::numeric) desc nulls last, r.kind$t$, 1),
    (4, 'finding_read(finding_marks, date)', $t$v_usd_day float8 := (m.base->>'usd')::float8 / coalesce((x->>'year_days')::float8, 365);$t$, $t$v_usd_day float8 := coalesce((x->>'usd_day')::float8, (m.base->>'usd')::float8 / coalesce((x->>'year_days')::float8, 365));$t$, 1),
    (5, 'todo_morning(date)', $t$i.usd * case i.tag when 'sales' then 0.25 else 1 end, null, r.finding$t$, $t$coalesce(i.usd, 250 * (i.x->>'usd_day')::numeric) * case i.tag when 'sales' then 0.25 else 1 end, null, r.finding$t$, 1),
    (6, 'todo_morning(date)', $t$i.code <> '' and i.usd > 0 and not exists$t$, $t$i.code <> '' and coalesce(i.usd, (i.x->>'usd_day')::numeric) > 0 and not exists$t$, 1),
    (7, 'dunkin_todo()', $t$select 'f' || m.id, (m.base->>'usd')::numeric * case$t$, $t$select 'f' || m.id, coalesce((m.base->>'usd')::numeric, 250 * (m.base->'x'->>'usd_day')::numeric) * case$t$, 1),
    (8, 'todo_finding_words(text, text, jsonb)', $t$'sure', 'estimated', 'sure_why', 'Sales lost in those hours against a year ago, for a year at the same pace. Sales, not profit, and not all of it can come back.'$t$, $t$'sure', 'measured', 'sure_why', 'What was rung up in those hours on those days, against a year ago. Don''t count it for a whole year: other months were better. Sales, not profit.'$t$, 1),
    -- the map on Find money
    (20, 'insight_places()', $t$b.day = a.day - 364 where a.day > v_to - 91$t$, $t$b.day = a.day - 364 join same_store_from() sf on sf.code = a.location_code and a.day >= sf.from_day where a.day > v_to - 91$t$, 1),
    -- profit
    (30, 'dunkin_profit(date, date, date, date, date, date, text[])', $t$v_f0 date; v_l0 date;$t$, $t$v_f0 date; v_l0 date; v_same text[] := array(select sf.code from same_store_from() sf where sf.from_day <= p_from);$t$, 1),
    (31, 'dunkin_profit(date, date, date, date, date, date, text[])', $t$from profit_sums(v_a, v_z, p_codes) x) end);$t$, $t$from profit_sums(v_a, v_z, p_codes) x where v_k <> 'year' or x.c = any (v_same)) end);$t$, 1),
    (32, 'dunkin_profit_months(text)', $t$'months', r);$t$, $t$'months', r, 'counts', (select coalesce(jsonb_object_agg(sf.code, sf.from_day), '{}') from same_store_from() sf where sf.known));$t$, 1),
    -- food cost
    (40, 'dunkin_food_between(date, date, date, date, date, date, text[], text)', $t$from q x join q y on y.c = x.c and y.k <> 'cur' where x.k = 'cur'),$t$, $t$from q x join q y on y.c = x.c and y.k <> 'cur' where x.k = 'cur' and (y.k <> 'year' or x.c in (select sf.code from same_store_from() sf where sf.from_day <= p_from))),$t$, 1),
    -- orders
    (50, 'dunkin_orders_between(date, date, date, date, date, date, text[], text, boolean)', $t$from t x join t y on y.c = x.c and y.k <> 'cur' where x.k = 'cur'),$t$, $t$from t x join t y on y.c = x.c and y.k <> 'cur' where x.k = 'cur' and (y.k <> 'year' or x.c in (select sf.code from same_store_from() sf where sf.from_day <= p_from))),$t$, 1),
    -- how people order and pay, by month: Oracle's group totals hold every store, so a store still settling is taken off both years once its own months are on file, and until then the answer says it isn't
    (60, 'dunkin_orc_span(text, date, date, date, date)', $t$from l where l.period in (select y from pr) group by 1),
$t$, $t$from l where l.period in (select y from pr) group by 1),
    so as materialized (select z.side, z.m, sf.code from pr join same_store_from() sf on sf.known and sf.from_day > (pr.p || '-01')::date cross join lateral (values ('now', pr.p), ('was', pr.y)) z(side, m)
      where exists (select 1 from ct_sales_day s where s.location_code = sf.code and s.net >= 100 and s.day >= (z.m || '-01')::date and s.day < ((z.m || '-01')::date + interval '1 month')::date)),
    al as materialized (select not exists (select 1 from so where not exists (select 1 from orc_store_month o where o.kind = p_kind and o.period = so.m and o.location_code = so.code)) ok),
    oa as (select o.name, sum(o.n1) filter (where so.side = 'now') ca, sum(o.n2) filter (where so.side = 'now') cc, sum(o.n1) filter (where so.side = 'was') pa, sum(o.n2) filter (where so.side = 'was') pc from so join orc_store_month o on o.kind = p_kind and o.period = so.m and o.location_code = so.code where (select ok from al) group by 1),
    sx as (select count(*) filter (where so.side = 'now') now, count(*) filter (where so.side = 'was') was from so join ct_sales_day s on s.location_code = so.code and s.net >= 100 and s.day >= (so.m || '-01')::date and s.day < ((so.m || '-01')::date + interval '1 month')::date where (select ok from al)),
$t$, 1),
    (61, 'dunkin_orc_span(text, date, date, date, date)', $t$'store_days', (select sum(n) from sd where p in (select p from pr)), 'was_store_days', (select sum(n) from sd where p in (select y from pr)))$t$, $t$'store_days', (select sum(n) from sd where p in (select p from pr)) - (select now from sx), 'was_store_days', (select sum(n) from sd where p in (select y from pr)) - (select was from sx), 'settled', (select ok from al), 'new', (select coalesce(jsonb_agg(distinct so.code), '[]') from so))$t$, 1),
    (62, 'dunkin_orc_span(text, date, date, date, date)', $t$case when q.n > 0 then coalesce(round(c.ca, 2), 0) end, case when q.n > 0 then coalesce(c.cc, 0) end, case when q.n > 0 then coalesce(round(p.a, 2), 0) end, case when q.n > 0 then coalesce(p.c, 0) end)$t$, $t$case when q.n > 0 then round(coalesce(c.ca, 0) - coalesce(oa.ca, 0), 2) end, case when q.n > 0 then coalesce(c.cc, 0) - coalesce(oa.cc, 0) end, case when q.n > 0 then round(coalesce(p.a, 0) - coalesce(oa.pa, 0), 2) end, case when q.n > 0 then coalesce(p.c, 0) - coalesce(oa.pc, 0) end)$t$, 1),
    (63, 'dunkin_orc_span(text, date, date, date, date)', $t$from c full join p using (name) cross join (select count(*) n from pr) q$t$, $t$from c full join p using (name) left join oa using (name) cross join (select count(*) n from pr) q$t$, 1)
  ) v(i, fn, was, now, times) order by i loop
    f := pg_get_functiondef(('public.' || r.fn)::regprocedure); n := (length(f) - length(replace(f, r.was, ''))) / length(r.was);
    if n <> r.times then raise exception '% step %: the line is there % times', r.fn, r.i, n; end if;
    execute replace(f, r.was, r.now);
  end loop;
end $do$;
