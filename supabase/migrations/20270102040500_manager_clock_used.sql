-- The second half of 20270102040000_manager_clock.sql: the pages read labor without the clock, the labor finding says what was taken out, and the payroll question switches it store by store.
-- Every function the pages read labor with now reads ct_labor_used. Taken from the database as it is, one word changed, so nothing else in them moves. The two emails' functions are left as they are.
do $do$
declare r record; d text; n text;
begin
  select pg_get_functiondef('public.insight_labor(date)'::regprocedure) into d;
  if position('clock_refresh' in d) = 0 then
    if position('ct_labor_day' in d) = 0 or position('FUNCTION public.insight_labor(' in d) = 0 or position('select max(b.day) into v_to' in d) = 0 or position(E'return v_out;\nend' in d) = 0 or position(' STABLE' in d) = 0 then raise exception 'insight_labor is not as expected'; end if;
    execute replace(d, 'FUNCTION public.insight_labor(', 'FUNCTION public.insight_labor_file(');
    execute replace(replace(replace(replace(d, ' STABLE', ' VOLATILE'), 'ct_labor_day', 'ct_labor_used'), 'select max(b.day) into v_to', 'perform clock_refresh(); select max(b.day) into v_to'), E'return v_out;\nend', E'return v_out || jsonb_build_object(''clock'', clock_beside(v_out, insight_labor_file(p_to)));\nend');
  end if;
  for r in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('dunkin_history', 'dunkin_history_days', 'dunkin_labor_signs', 'dunkin_labor_time', 'dunkin_questions', 'dunkin_reviews', 'dunkin_schedule_actual', 'dunkin_schedule_demand', 'dunkin_stores_table', 'dunkin_tab', 'dunkin_worth', 'dunkin_years', 'insight_broke', 'insight_hour', 'question_number') loop
    d := pg_get_functiondef(r.oid); if position('ct_labor_day' in d) > 0 then execute replace(d, 'ct_labor_day', 'ct_labor_used'); end if;
  end loop;
  -- the group's row carries what was taken out
  d := pg_get_functiondef('public.insight_rows_of(text, jsonb)'::regprocedure); n := ' stores spend more on labor than stores with the same visits'', null from s';
  if position('j->''clock''' in d) = 0 then if position(n in d) = 0 then raise exception 'insight_rows_of is not as expected'; end if; execute replace(d, n, ' stores spend more on labor than stores with the same visits'', jsonb_build_object(''clock'', j->''clock'') from s'); end if;
  -- the questions: the payroll question carries its number and its answer store by store
  d := pg_get_functiondef('public.dunkin_questions(text)'::regprocedure);
  if position('clock_number' in d) = 0 then
    if position('''number'', question_number(coalesce(q.live,' in d) = 0 or position('q.kind, q.stores), ''who''' in d) = 0 then raise exception 'dunkin_questions is not as expected'; end if;
    execute replace(replace(d, '''number'', question_number(coalesce(q.live,', '''paid'', q.paid, ''clock'', q.seed is not distinct from ''payroll-24'', ''number'', coalesce(case when q.seed = ''payroll-24'' then clock_number() end, question_number(coalesce(q.live,'), 'q.kind, q.stores), ''who''', 'q.kind, q.stores)), ''who''');
  end if;
  -- and saving it: paid = {"store": "paid" | "not_paid"}. When what we do with a store changes, the findings that rest on labor are worked out again
  d := pg_get_functiondef('public.dunkin_question_save(jsonb, bigint)'::regprocedure);
  if position('''paid''' in d) = 0 then
    for r in select * from (values
      ('''hours_kind'', ''away'', ''name'', ''seen'')', '''hours_kind'', ''away'', ''name'', ''seen'', ''paid'')'),
      ('when ''away'' then ''boolean''', 'when ''away'' then ''boolean'' when ''paid'' then ''object'''),
      ('  if p ? ''away'' then', E'  if p ? ''paid'' then\n    a := case when jsonb_typeof(p->''paid'') = ''object'' then p->''paid'' else ''{}''::jsonb end;\n    if n.seed is distinct from ''payroll-24'' or exists (select 1 from jsonb_each_text(a) e where not e.key = any (n.stores) or e.value is null or e.value not in (''paid'', ''not_paid'')) then return no || ''{"why":"paid"}''; end if;\n    n.paid := nullif(a, ''{}''::jsonb);\n    if n.answer is null and n.paid is not null then n.answer := (select string_agg(case e.value when ''paid'' then ''Paid'' else ''Not paid'' end || '' at '' || insight_name(e.key), ''. '' order by e.key) from jsonb_each_text(n.paid) e); end if;\n  end if;\n  if p ? ''away'' then'),
      ('(n.answer, n.hours_week, n.hours_kind) is distinct from (o.answer, o.hours_week, o.hours_kind)', '(n.answer, n.hours_week, n.hours_kind, n.paid) is distinct from (o.answer, o.hours_week, o.hours_kind, o.paid)'),
      ('''hours_kind'', ''away''] loop', '''hours_kind'', ''away'', ''paid''] loop'),
      ('or v_now ? ''hours_kind'' then', 'or v_now ? ''hours_kind'' or v_now ? ''paid'' then'),
      ('hours_kind = n.hours_kind, away = n.away', 'hours_kind = n.hours_kind, paid = n.paid, away = n.away'),
      ('  return jsonb_build_object(''allowed'', true, ''saved'', true, ''id'', n.id, ''updated'', n.updated_at);', E'  if n.seed = ''payroll-24'' and (case when o.state = ''answered'' and not o.away then o.paid end) is distinct from (case when n.state = ''answered'' and not n.away then n.paid end) then\n    perform insights_refresh(''labor''); perform insights_refresh(''hour''); perform insights_refresh(''broke'');\n  end if;\n  return jsonb_build_object(''allowed'', true, ''saved'', true, ''id'', n.id, ''updated'', n.updated_at);')) v(was, now) loop
      if position(r.was in d) = 0 then raise exception 'dunkin_question_save is not as expected: %', r.was; end if;
      d := replace(d, r.was, r.now);
    end loop;
    execute d;
  end if;
end $do$;
revoke all on function public.insight_labor_file(date) from public, anon, authenticated;

-- For the pages: which stores this is done for and why, the clock's part of every day of the last 400 (the labor the pages show is already without it), and what it comes to for the group. Members only.
create or replace function public.dunkin_labor_clock() returns jsonb language plpgsql stable security definer set search_path = public as $fn$
declare v_a date; v_z date; v_last date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select (a.answer->>'from')::date, (a.answer->>'to')::date into v_a, v_z from insight_answers a where a.what = 'labor'; select max(d.day) into v_last from labor_clock_days d;
  return jsonb_build_object('allowed', true, 'from', v_a, 'to', v_z, 'question', (select max(s.question) from labor_clock_state s),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', s.code, 'job', s.job, 'note', s.note, 'paid', s.paid, 'rate', (select max(d.rate) from labor_clock_days d where d.location_code = s.code), 'first', (select min(d.day) from labor_clock_days d where d.location_code = s.code and d.hours > 0),
        'sure', (select jsonb_object_agg(q.sure, q.n) from (select d.sure, count(*) n from labor_clock_days d where d.location_code = s.code and d.day between v_a and v_z group by 1) q)) order by s.code), '[]'::jsonb) from labor_clock_state s),
    'days', (select coalesce(jsonb_agg(jsonb_build_array(d.location_code, d.day, d.hours, d.ot, d.cost) order by d.day, d.location_code), '[]'::jsonb) from labor_clock_days d where d.hours > 0 and d.day > v_last - 400),
    'group', (select jsonb_build_object('pct', round(100 * sum(x.cost) / nullif(sum(x.net), 0), 2), 'pct_file', round(100 * sum(x.file) / nullif(sum(x.net), 0), 2), 'ot', round(sum(x.ot)), 'ot_file', round(sum(x.ot_file)), 'cost', round(sum(x.cost)), 'cost_file', round(sum(x.file))) from (
        select s.net, u.cost, b.cost file, u.ot_hours ot, b.ot_hours ot_file from ct_labor_day b join ct_labor_used u on u.location_code = b.location_code and u.day = b.day join ct_sales_day s on s.location_code = b.location_code and s.day = b.day join ct_locations l on l.code = b.location_code
        where b.day between v_a and v_z and s.net >= 100 and b.cost > 0 and l.active and l.code <> '000000') x));
end $fn$;
revoke all on function public.dunkin_labor_clock() from public, anon;
grant execute on function public.dunkin_labor_clock() to authenticated, service_role;
