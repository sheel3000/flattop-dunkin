-- To do, part 2: what makes a task, and what ends one by itself. Each rule reads what is already on file and answers in plain words. No staff name is read.
create or replace function public.todo_usd(v numeric) returns text language sql immutable set search_path to 'public' as $$ select '$' || to_char(round(v), 'FM999,999,999') $$;
create or replace function public.todo_and(a text[]) returns text language sql immutable set search_path to 'public' as $$ select case cardinality(a) when 0 then '' when 1 then a[1] else array_to_string(a[1:cardinality(a) - 1], ', ') || ' and ' || a[cardinality(a)] end $$;
-- {1,2,3,5} is "Monday to Wednesday and Friday"
create or replace function public.todo_days(w int[]) returns text language sql immutable set search_path to 'public' as $$
  select case when count(*) = 7 then 'every day' else todo_and((select array_agg(t order by a, o) from (select g.a, 1 o, case when g.z - g.a >= 2 then n[g.a] || ' to ' || n[g.z] else n[g.a] end t, n from (select min(d) a, max(d) z from (select d, d - row_number() over (order by d) k from (select distinct unnest(w) d) u) v group by k) g,
      (select array['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] n) m
    union all select g.z, 2, m.n[g.z], m.n from (select min(d) a, max(d) z from (select d, d - row_number() over (order by d) k from (select distinct unnest(w) d) u) v group by k) g, (select array['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] n) m where g.z - g.a = 1) x)) end from (select distinct unnest(w) d) c $$;
create or replace function public.todo_count(n int) returns text language sql immutable set search_path to 'public' as $$ select coalesce((array['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'])[n], n::text) $$;

-- Food bought as a share of sales over the last 4 weeks that are on file for nearly every store, and each half of them. Bought, never used: nobody counts the shelf
create or replace function public.todo_food(p_store text default null) returns table (code text, last date, days int, net numeric, food numeric, with_paper numeric, first_half numeric, second_half numeric) language sql stable security definer set search_path to 'public' as $$
  with z as (select max(q.day) as day from (select f.day from ct_food_day f where f.lines > 0 and f.day > (now() at time zone 'America/Chicago')::date - 21 group by 1 having count(*) >= 80) q where q.day <= (select max(s.day) from ct_sales_day s where s.net >= 100)),
  s as (select x.location_code c, count(*)::int n, sum(x.net) t, count(*) filter (where x.day <= z.day - 14) n1, sum(x.net) filter (where x.day <= z.day - 14) a, sum(x.net) filter (where x.day > z.day - 14) b from z join ct_sales_day x on x.day between z.day - 27 and z.day and x.net >= 100 where p_store is null or x.location_code = p_store group by 1),
  f as (select x.location_code c, sum(x.food) t, sum(x.paper) p, sum(x.food) filter (where x.day <= z.day - 14) a, sum(x.food) filter (where x.day > z.day - 14) b from z join ct_food_day x on x.day between z.day - 27 and z.day where p_store is null or x.location_code = p_store group by 1)
  select s.c, z.day, s.n, s.t, round(100 * f.t / s.t, 1), round(100 * (f.t + f.p) / s.t, 1), round(100 * f.a / nullif(s.a, 0), 1), round(100 * f.b / nullif(s.b, 0), 1) from z, s join f on f.c = s.c join ct_locations l on l.code = s.c where l.active and l.code <> '000000' and s.n >= 24 and s.n1 >= 12 and f.t > 0 $$;

create or replace function public.todo_found(p_rule text, p_day date) returns table (key text, codes text[], role text, title text, why text, usd numeric, per text, usd_kind text, sure text, sure_why text, link text, proof jsonb, size numeric, due date) language plpgsql stable security definer set search_path to 'public' set jit to off as $fn$
declare d date; r record; n int; w date; ids jsonb; q record; v text;
begin
  if p_rule = 'clock' then
    select max(b.day) into d from ct_labor_used b where b.cost > 0;
    return query select 'clock'::text, x.codes, 'owner'::text, ('Ask payroll if the manager clock that never stops is ' || case when cardinality(x.codes) = 1 then 'being paid' else 'being paid at these ' || todo_count(cardinality(x.codes)) || ' stores' end)::text,
        ('A manager has been clocked in day and night since ' || to_char(x.a, 'FMMonth YYYY') || '. ' || todo_usd(x.c) || ' of pay is on file for it over the last 12 months.')::text, x.c, 'year'::text, 'ask'::text, 'measured'::text, 'The hours and the pay are on file. It is money back only if payroll really pays it.'::text, '#/money/labor'::text, jsonb_build_object('last', d, 'seed', 'payroll-24'), x.c, null::date
      from (select array_agg(c.location_code order by c.c desc) codes, sum(c.c) c, min(c.a) a from (select k.location_code, sum(k.cost) filter (where k.day > d - 364) c, min(k.day) a, max(k.day) z from labor_clock_days k group by 1) c where c.z = d and c.c > 0) x
      where x.codes is not null and not exists (select 1 from store_questions s where s.seed = 'payroll-24' and s.state = 'answered');

  elsif p_rule = 'food' then
    return query select 'food:' || f.code, array[f.code], 'manager'::text, ('Count the ' || coalesce(g.what, 'shelf') || ' before the next National DCP order, and order less')::text,
        ('Food bought was ' || f.food || '% of sales over the last 4 weeks, over 28% in both halves of them. With paper it was ' || f.with_paper || '%.' || coalesce(' ' || g.line || '.', ''))::text,
        round((f.food - 28) / 100 * f.net / 28 * 365), 'year'::text, 'cost'::text, 'worked out'::text, 'If buying came down to 28% of the same sales for a year. It is what was bought, not what was used: nobody counts the shelf.'::text, '#/home/food'::text, jsonb_build_object('last', f.last, 'food', f.food, 'with_paper', f.with_paper), round((f.food - 28) / 100 * f.net / 28 * 365), null::date
      from todo_food() f left join lateral (select case when i.kind = 'bacon' then 'bacon' else regexp_replace(i.claim, '^Buys more (.*) than it rings up$', '\1') end what, i.claim line from insight_rows i where i.code = f.code and (i.kind = 'bacon' or i.kind = 'use' and i.claim ~ '^Buys more .* than it rings up$') order by i.kind = 'bacon' desc limit 1) g on true
      where f.food > 28 and f.first_half > 28 and f.second_half > 28;

  elsif p_rule = 'dcp' then
    select max(x.loaded_at at time zone 'America/Chicago')::date into d from dcp_invoices x;
    return query select 'dcp'::text, b.codes, 'office'::text, ('Ask National DCP about ' || b.n || case when b.n = 1 then ' bill' else ' bills' end || ' still marked unpaid')::text,
        (todo_usd(b.t) || ' in all. ' || case when b.old = b.n then 'All' else b.old::text end || ' were due in ' || b.m || '.' || case when c.n > 0 then ' Ask about ' || c.n || ' old credits too: ' || todo_usd(c.t) || ' shows as never used.' else '' end)::text,
        round(b.t), 'once'::text, 'ask'::text, 'measured'::text, ('As National DCP showed it on ' || to_char(d, 'FMMonth FMDD') || '. They may owe you nothing: it can also be a payment that was never matched.')::text, '#/dcp/open'::text, jsonb_build_object('last', d, 'credits', c.t), round(b.t / 2), null::date
      from (select array_agg(distinct x.location_code) codes, count(*)::int n, sum(x.amount) t, (select to_char(y.due, 'FMMonth YYYY') from dcp_invoices y where not y.paid and y.kind <> 'Credit Memo' and y.amount > 0 and y.due < d - 7 group by 1 order by sum(y.amount) desc limit 1) m from dcp_invoices x where not x.paid and x.kind <> 'Credit Memo' and x.amount > 0 and x.due < d - 7) b0
      cross join lateral (select b0.*, (select count(*)::int from dcp_invoices y where not y.paid and y.kind <> 'Credit Memo' and y.amount > 0 and y.due < d - 7 and to_char(y.due, 'FMMonth YYYY') = b0.m) old) b
      cross join (select count(*)::int n, coalesce(sum(x.amount), 0) t from dcp_invoices x where not x.paid and x.kind = 'Credit Memo' and x.amount > 0 and x.due < d - 30) c where b.n > 0;

  elsif p_rule = 'questions' then
    select jsonb_agg(z.id order by z.o), count(*) into ids, n from (select s.id, a.o from unnest(array['food-line', 'todo-who', 'google-owner', 'order-who', 'surcharge', 'profit-rent', 'week-dcp', 'royalty']) with ordinality a(seed, o) join store_questions s on s.seed = a.seed where s.state = 'open' and not s.away order by a.o limit 3) z;
    if n = 3 then return query select 'questions'::text, '{}'::text[], 'owner'::text, 'Answer three short questions'::text, 'Only you know these, and they change what Flattop tells you.'::text, null::numeric, null::text, null::text, null::text, null::text, '#/money/questions'::text, jsonb_build_object('ids', ids), 4000::numeric, null::date; end if;

  elsif p_rule = 'overtime' then
    select max(b.day) into d from ct_labor_used b where b.cost > 0; w := d - extract(dow from d)::int;
    if extract(dow from d) not between 2 and 4 or p_day - d > 2 then return; end if;
    return query select 'overtime:' || x.c || ':' || w, array[x.c], 'manager'::text, 'Move weekend shifts to people under 40 hours'::text,
        (round(x.ot) || ' hours of overtime by ' || to_char(d, 'FMDay') || '. A whole week here is usually ' || round(x.usual) || '.')::text, round(x.half), 'week'::text, 'cost'::text, 'worked out'::text, 'The extra half on the overtime so far this week. What is worked can''t be taken back: this is about Friday and Saturday.'::text, '#/labor/overtime'::text, jsonb_build_object('last', d, 'week', w, 'ot', round(x.ot, 1), 'usual', round(x.usual, 1)), x.half * 4, w + 6
      from (select b.location_code c, sum(b.ot_hours) ot, sum(b.ot_hours) * sum(b.cost) / nullif(sum(b.reg_hours + 1.5 * b.ot_hours), 0) / 2 half, (select percentile_cont(0.5) within group (order by y.ot) from (select coalesce((select sum(p.ot_hours) from ct_labor_used p where p.location_code = b.location_code and p.day between w - 7 * g and w - 7 * g + 6), 0) ot from generate_series(1, 4) g) y)::numeric usual
        from ct_labor_used b join ct_locations l on l.code = b.location_code where b.day between w and d and l.active group by 1) x where x.ot >= 10 and x.ot > x.usual;

  elsif p_rule = 'munchkins' then
    return query with k as (select a.answer->'rows' rows, a.made_at from kept_answers a where a.k = 'donut_standing'), st as (select s.c from kept_answers a, jsonb_array_elements_text(a.answer->'stores') s(c) where a.k = 'donut_start'),
      x as materialized (select e->>0 c, (e->>1)::int w, e->10 wk, p->>0 kind, ((p->>3)::numeric / (p->>1)::numeric)::int packs, (p->>2)::numeric now_, (p->>3)::numeric * (p->>5)::numeric u from k, jsonb_array_elements(k.rows) e, jsonb_array_elements(e->11) p where e->>2 = 'Munchkins' and jsonb_typeof(e->11) = 'array' and (p->>3)::numeric > 0 and e->>0 in (select st.c from st)),
      g as (select x.c, x.kind, x.packs, array_agg(x.w order by x.w) ws, sum(x.u) u from x group by 1, 2, 3), b as (select distinct on (g.c) g.* from g order by g.c, g.u desc, g.kind, g.packs),
      t as (select b.c, sum((z->>1)::numeric) came, sum((z->>2)::numeric) rang from b join x on x.c = b.c and x.kind = b.kind and x.packs = b.packs, jsonb_array_elements(x.wk) z group by 1), m as (select x.c, count(distinct x.kind || x.packs) n, sum(x.u) u from x group by 1)
      select 'munchkins:' || b.c, array[b.c], 'manager'::text, ('Take ' || todo_count(b.packs) || case when b.packs = 1 then ' pack' else ' packs' end || ' of ' || replace(b.kind, ' Munchkin', ' Munchkins') || ' off ' || todo_days(b.ws))::text,
        ('Of the Munchkins that came on those days, ' || round(100 * t.rang / t.came) || '% were rung up.' || case when m.n > 1 then ' It is the biggest of ' || todo_count(m.n::int) || ' changes for this store.' else '' end)::text,
        round(b.u * 52), 'year'::text, 'cost'::text, 'estimated'::text, 'What those packs cost at the kitchen. It would have been worth it on past days. Whether it holds on new days is being tested until February.'::text, '#/donuts/suggest'::text, jsonb_build_object('kind', b.kind, 'days', to_jsonb(b.ws), 'packs', b.packs, 'made', (select k.made_at from k)), round(b.u * 52), null::date
      from b join t on t.c = b.c join m on m.c = b.c where not exists (select 1 from ct_locations l where l.code = b.c and not l.active);

  elsif p_rule = 'reviews' then
    select jsonb_agg(z.review_id) ids, count(*) n, coalesce(array_agg(distinct z.code), '{}') c into q from (select g.review_id, g.code from gr_reviews g join gr_places p on p.code = g.code and not p.closed left join gr_work k on k.review_id = g.review_id where g.stars <= 2 and g.reply is null and g.gone_at is null and g.reviewed_at > p_day - 14 and coalesce(k.state, 'new') in ('new', 'drafted') order by g.reviewed_at desc, g.review_id limit 10) z;
    if q.n >= 3 then
      select count(*) filter (where g.reply is not null) || ' of the ' || count(*) into v from gr_reviews g join gr_places p on p.code = g.code and not p.closed where g.stars <= 2 and g.gone_at is null and g.reviewed_at > p_day - 90;
      return query select 'reviews'::text, q.c, 'office'::text, ('Answer ' || q.n || ' unhappy Google reviews')::text, ('The newest with 1 or 2 stars. ' || replace(v, '0 of the', 'None of the') || ' from the last 90 days ' || case when v like '1 of%' or v like '0 of%' then 'has' else 'have' end || ' a reply. A draft is ready for each.')::text, null::numeric, null::text, null::text, null::text, null::text, '#/reviews/inbox'::text, jsonb_build_object('reviews', q.ids), 1500::numeric, null::date;
    end if;

  elsif p_rule = 'schedule' then
    w := p_day - extract(dow from p_day)::int + 7;
    if extract(dow from p_day) < 3 then return; end if;
    return query select 'schedule:' || w, array_agg(x.c order by x.c), 'scheduler'::text, ('Make next week''s schedule for ' || case when count(*) = 1 then 'one store' else count(*) || ' stores' end)::text, ('The week starts Sunday, ' || to_char(w, 'FMMonth FMDD') || '. These stores made theirs here before.')::text, null::numeric, null::text, null::text, null::text, null::text, '#/schedule'::text, jsonb_build_object('week', w), 3000::numeric, w - 2
      from (select distinct s.location_code c from schedules s where s.week_start between w - 35 and w - 1 and jsonb_array_length(s.rows) > 0 and not exists (select 1 from schedules t where t.location_code = s.location_code and t.week_start = w)) x having count(*) > 0;
  end if;
end $fn$;

-- Has the number come right? Nothing when it hasn't, or when nothing newer is on file to tell. how: came_right = the number did it, over = its time has passed
create or replace function public.todo_over(t public.todo_tasks, p_day date) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare d date; f record; v numeric; n int;
begin
  if t.rule = 'clock' then
    if exists (select 1 from store_questions s where s.seed = 'payroll-24' and s.state = 'answered') then return '{"how":"came_right","why":"The payroll question was answered"}'; end if;
    select max(b.day) into d from ct_labor_used b where b.cost > 0;
    if d > (t.proof->>'last')::date and not exists (select 1 from labor_clock_days k where k.location_code = any (t.codes) and k.day >= d - 2) then return '{"how":"came_right","why":"The clock has stopped"}'; end if;
  elsif t.rule = 'food' then
    select * into f from todo_food(t.codes[1]);
    if f.last > (t.proof->>'last')::date and f.food <= 28 then return jsonb_build_object('how', 'came_right', 'why', 'Food bought is down to ' || f.food || '% over the last 4 weeks'); end if;
  elsif t.rule = 'dcp' then
    select max(x.loaded_at at time zone 'America/Chicago')::date into d from dcp_invoices x;
    if d > (t.proof->>'last')::date and not exists (select 1 from dcp_invoices x where not x.paid and x.kind <> 'Credit Memo' and x.amount > 0 and x.due < d - 7) then return '{"how":"came_right","why":"National DCP shows them paid"}'; end if;
  elsif t.rule = 'questions' then
    if not exists (select 1 from store_questions s where s.id in (select z::bigint from jsonb_array_elements_text(t.proof->'ids') z) and s.state = 'open' and not s.away) then return '{"how":"came_right","why":"All three were answered or passed on"}'; end if;
  elsif t.rule = 'overtime' then
    select max(b.day) into d from ct_labor_used b where b.cost > 0;
    if d >= (t.proof->>'week')::date + 6 or p_day > (t.proof->>'week')::date + 8 then
      select sum(b.ot_hours) into v from ct_labor_used b where b.location_code = t.codes[1] and b.day between (t.proof->>'week')::date and (t.proof->>'week')::date + 6;
      return jsonb_build_object('how', 'over', 'why', 'The week is over, with ' || round(coalesce(v, 0)) || ' hours of overtime');
    end if;
  elsif t.rule = 'munchkins' then
    if not exists (select 1 from kept_answers a where a.k = 'donut_standing' and a.made_at > (t.proof->>'made')::timestamptz) then return null; end if;
    select count(*) into n from kept_answers a, jsonb_array_elements(a.answer->'rows') e, jsonb_array_elements(case when jsonb_typeof(e->11) = 'array' then e->11 else '[]' end) p where a.k = 'donut_standing' and e->>0 = t.codes[1] and e->>2 = 'Munchkins' and p->>0 = t.proof->>'kind' and (p->>3)::numeric > 0 and t.proof->'days' @> to_jsonb((e->>1)::int);
    if n = 0 and exists (select 1 from kept_answers a, jsonb_array_elements(a.answer->'rows') e where a.k = 'donut_standing' and e->>0 = t.codes[1]) then return '{"how":"came_right","why":"The pack came off the standing order, or it sells now"}'; end if;
  elsif t.rule = 'reviews' then
    if not exists (select 1 from gr_reviews g left join gr_work k on k.review_id = g.review_id where g.review_id in (select jsonb_array_elements_text(t.proof->'reviews')) and g.reply is null and g.gone_at is null and coalesce(k.state, 'new') in ('new', 'drafted')) then return '{"how":"came_right","why":"Every one of them is answered"}'; end if;
  elsif t.rule = 'schedule' then
    if not exists (select 1 from unnest(t.codes) c where not exists (select 1 from schedules s where s.location_code = c and s.week_start = (t.proof->>'week')::date)) then return '{"how":"came_right","why":"Every one of these schedules is saved"}'; end if;
    if p_day >= (t.proof->>'week')::date then return '{"how":"over","why":"That week has started"}'; end if;
  end if;
  return null;
end $$;

-- A finding as a task: what to do and why. The finding itself stays where it is
create or replace function public.todo_finding_words(p_kind text, p_code text, p_base jsonb) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case p_kind when 'labor' then jsonb_build_object('title', 'Bring labor in line with stores that have the same visits', 'why', (p_base->>'claim') || '. Ask first if managers who cover other stores clock in here.', 'sure', 'estimated', 'sure_why', 'The smallest of four ways to measure it, for a year. Worth it only if the hours aren''t really needed there.')
    when 'visits' then jsonb_build_object('title', 'Stand in the store in the hours that lost visits', 'why', (p_base->>'claim') || '.', 'sure', 'estimated', 'sure_why', 'Sales, not profit, for a year at the same pace.')
    else jsonb_build_object('title', coalesce(p_base->>'claim', 'A finding'), 'why', null, 'sure', 'estimated', 'sure_why', 'See the finding for how it was worked out.') end || jsonb_build_object('link', '#/money/' || p_kind) $$;

-- The days National DCP's truck comes to each store: a weekday in at least 6 of 10 weeks, holiday weeks left out
create or replace function public.todo_trucks_make() returns jsonb language sql stable security definer set search_path to 'public' as $$
  with z as (select max(o.expected) d from ct_orders o where o.vendor_code = 'NDCP' and o.delivered is not null), o as (select distinct x.location_code c, coalesce(x.delivered, x.expected) d from z join ct_orders x on x.vendor_code = 'NDCP' and x.total > 300 and coalesce(x.delivered, x.expected) between z.d - 90 and z.d),
  k as (select o.c, date_trunc('week', o.d)::date w, extract(isodow from o.d)::int dw from o where not exists (select 1 from generate_series(date_trunc('week', o.d), date_trunc('week', o.d) + interval '6 days', interval '1 day') g where sched_holiday(g::date) is not null)),
  n as (select k.c, count(distinct k.w) n from k group by 1 having count(distinct k.w) >= 4), u as (select k.c, k.dw, count(distinct k.w) m from k group by 1, 2)
  select jsonb_build_object('to', (select z.d from z), 'rows', coalesce(jsonb_agg(jsonb_build_array(q.c, q.days, q.n) order by q.c), '[]'::jsonb)) from (select n.c, n.n, to_jsonb(coalesce(array_agg(u.dw order by u.dw) filter (where u.m >= 0.6 * n.n), '{}')) days from n join u on u.c = n.c join ct_locations l on l.code = n.c where l.active group by 1, 2) q $$;
revoke all on function public.todo_usd(numeric), public.todo_and(text[]), public.todo_days(int[]), public.todo_count(int), public.todo_food(text), public.todo_found(text, date), public.todo_over(public.todo_tasks, date), public.todo_finding_words(text, text, jsonb), public.todo_trucks_make() from public, anon, authenticated;
