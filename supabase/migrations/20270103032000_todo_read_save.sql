-- To do, part 3: the morning's work, the one read the page makes, and the saves.
-- Who is asking: an owner sees everything and can look as somebody else would; a store manager sees only their own stores' tasks for managers. Anyone else with access sees everything, as on every other page
create or replace function public.todo_me() returns table (uid uuid, owner boolean, job text, stores text[]) language sql stable security definer set search_path to 'public' as $$
  select m.user_id, m.role = 'owner', coalesce(p.job, case when m.role = 'owner' then 'owner' else 'office' end), coalesce(p.stores, m.stores) from members m left join todo_people p on p.user_id = m.user_id where m.user_id = auth.uid() $$;
-- Somebody in the app does this job at this store ('' = any). When nobody does, the task comes to the owner
create or replace function public.todo_has(p_role text, p_code text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select p_role = 'owner' or exists (select 1 from todo_people p where p.job = p_role and (p.stores is null or p_code = '' or p_code = any (p.stores))) $$;

-- Once a morning. At most 3 open tasks a store and 10 for each person, biggest first, never two for the same thing. What doesn't fit is kept as waiting and comes up when something is finished. Safe to run again the same day
create or replace function public.todo_morning(p_day date default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_day date := coalesce(p_day, (now() at time zone 'America/Chicago')::date); t0 timestamptz := clock_timestamp(); t todo_tasks; r todo_rules; f record; j jsonb; v_err jsonb := '{}'; v_made int := 0; v_end int := 0; v_back int := 0; v_wait jsonb := '[]'; o record; v_id bigint; v_due date; v_who text; n int; v_why text; c_store constant int := 3; c_person constant int := 10; v_seen text[] := '{}'; v_fits boolean;
begin
  perform pg_advisory_xact_lock(hashtext('todo_morning'));
  -- 1. put off until today or earlier: back on the list
  for t in select * from todo_tasks q where q.state = 'later' and q.until <= v_day loop
    update todo_tasks q set state = 'new', until = null, due = v_day + 2, updated_at = clock_timestamp() where q.id = t.id; v_back := v_back + 1;
    insert into todo_log (task_id, by_name, what) values (t.id, 'Flattop', 'Back from not now');
  end loop;
  -- 2. the number came right by itself: nobody's win, and it says so
  for t in select * from todo_tasks q where q.state in ('new', 'doing') and q.rule is not null loop
    begin j := todo_over(t, v_day); exception when others then j := null; v_err := v_err || jsonb_build_object(t.rule, left(sqlerrm, 200)); end;
    if j is not null then
      update todo_tasks q set state = 'closed', ended_at = now(), ended_why = j->>'why', proof = q.proof || jsonb_build_object('how', j->>'how'), updated_at = clock_timestamp() where q.id = t.id; v_end := v_end + 1;
      insert into todo_log (task_id, by_name, what, note) values (t.id, 'Flattop', case j->>'how' when 'came_right' then 'Fixed itself' else 'Its time passed' end, j->>'why');
    end if;
  end loop;
  -- 3. everything the rules find today, each on its own: one that breaks doesn't stop the others
  create temp table if not exists todo_today (rule text, cap int, key text, codes text[], role text, title text, why text, usd numeric, per text, usd_kind text, sure text, sure_why text, link text, proof jsonb, size numeric, due date, finding text) on commit drop;
  delete from todo_today where true;
  for r in select * from todo_rules q where q.active order by q.sort loop
    begin
      if r.finding is not null then
        insert into todo_today select r.rule, r.cap, r.rule || ':' || i.code, array[i.code], case r.finding when 'visits' then 'owner' else 'owner' end, w->>'title', w->>'why', i.usd, 'year', i.tag, w->>'sure', w->>'sure_why', w->>'link', '{}', i.usd * case i.tag when 'sales' then 0.25 else 1 end, null, r.finding
          from insight_rows i cross join lateral (select todo_finding_words(i.kind, i.code, jsonb_build_object('claim', i.claim)) w) w where i.kind = r.finding and i.code <> '' and i.usd > 0 and not exists (select 1 from finding_marks m where m.kind = i.kind and m.code = i.code and (m.undone_at is null or m.undone_at > now() - interval '90 days'))
            and not (r.finding = 'labor' and (i.code in (select s.code from labor_clock_stores s) or i.code in (select h.code from store_hours h group by 1 having bool_and(h.all_day))));
      else insert into todo_today select r.rule, r.cap, x.*, null from todo_found(r.rule, v_day) x; end if;
    exception when others then v_err := v_err || jsonb_build_object(r.rule, left(sqlerrm, 200)); end;
  end loop;
  -- 4. biggest first, and only what fits
  for f in select q.*, u.due_days, u.cool_days, u.again_days from todo_today q join todo_rules u on u.rule = q.rule order by q.size desc, q.key loop
    select q.* into t from todo_tasks q where q.key = f.key and q.state in ('new', 'doing', 'later') limit 1;
    if t.id is not null then -- open already: a new one keeps up with the numbers, one somebody is on stays as they read it
      if t.state = 'new' and f.rule in ('clock', 'food', 'dcp', 'overtime', 'munchkins') and (t.title, t.why, t.usd) is distinct from (f.title, f.why, f.usd) then update todo_tasks q set title = f.title, why = f.why, usd = f.usd, codes = f.codes, size = f.size, proof = q.proof || f.proof || case when f.rule = 'munchkins' then '{}' else jsonb_build_object('last', q.proof->'last') end, updated_at = clock_timestamp() where q.id = t.id; end if;
      continue;
    end if;
    select q.* into t from todo_tasks q where q.key = f.key and q.state in ('done', 'cant', 'closed') order by q.ended_at desc nulls last limit 1;
    if t.id is not null and (t.ended_at at time zone 'America/Chicago')::date + (case when t.state = 'cant' then f.cool_days else f.again_days end) > v_day then continue; end if;
    v_why := f.why || case when t.state = 'done' then ' It was marked done on ' || to_char(t.ended_at at time zone 'America/Chicago', 'FMMonth FMDD') || ', and the number still says so.' else '' end;
    v_who := case when todo_has(f.role, case when cardinality(f.codes) = 1 then f.codes[1] else '' end) then f.role else 'owner' end;
    select count(*) filter (where q.rule = f.rule) by_rule, count(*) filter (where cardinality(f.codes) = 1 and q.codes = f.codes) by_store, count(*) filter (where case when todo_has(q.role, case when cardinality(q.codes) = 1 then q.codes[1] else '' end) then q.role else 'owner' end = v_who and (v_who <> 'manager' or q.codes && f.codes)) by_person into o
      from (select z.rule, z.codes, z.role from todo_tasks z where z.state in ('new', 'doing') union all select m.kind, array[m.code], coalesce(m.for_role, 'owner') from finding_marks m where m.undone_at is null and m.state = 'open') q;
    v_fits := o.by_rule < f.cap and o.by_store < c_store and o.by_person < c_person;
    if not v_fits then v_wait := v_wait || jsonb_build_object('rule', f.rule, 'codes', f.codes, 'role', f.role, 'title', f.title, 'usd', f.usd, 'per', f.per, 'kind', f.usd_kind); continue; end if;
    v_due := coalesce(f.due, v_day + f.due_days); if f.due is null and f.role in ('owner', 'office') then v_due := v_due + case extract(isodow from v_due)::int when 6 then 2 when 7 then 1 else 0 end; end if;
    if f.finding is not null then v_id := finding_mark_propose(f.finding, f.codes[1], f.role, v_due); if v_id is not null then v_made := v_made + 1; end if; continue; end if;
    insert into todo_tasks (rule, key, codes, role, title, why, usd, per, usd_kind, sure, sure_why, link, proof, size, due) values (f.rule, f.key, f.codes, f.role, f.title, v_why, f.usd, f.per, f.usd_kind, f.sure, f.sure_why, f.link, f.proof, f.size, v_due) returning id into v_id;
    insert into todo_log (task_id, by_name, what) values (v_id, 'Flattop', 'Made'); v_made := v_made + 1;
  end loop;
  begin insert into kept_answers (k, answer, took_ms, made_at) values ('todo_trucks', todo_trucks_make(), 0, now()) on conflict (k) do update set answer = excluded.answer, made_at = excluded.made_at; exception when others then v_err := v_err || jsonb_build_object('trucks', left(sqlerrm, 200)); end;
  insert into todo_runs as u (day, made, ended, back, waiting, errors, ms) values (v_day, v_made, v_end, v_back, v_wait, v_err, (1000 * extract(epoch from clock_timestamp() - t0))::int)
    on conflict (day) do update set at = now(), made = u.made + excluded.made, ended = u.ended + excluded.ended, back = u.back + excluded.back, waiting = excluded.waiting, errors = excluded.errors, ms = excluded.ms;
  return jsonb_build_object('day', v_day, 'made', v_made, 'ended', v_end, 'back', v_back, 'waiting', jsonb_array_length(v_wait), 'errors', v_err, 'ms', (1000 * extract(epoch from clock_timestamp() - t0))::int);
end $$;

-- The one read behind My list, Every store, The week and the card on Home: what is open, what ended in the last 14 days, what waits, the routine and the truck days. Tasks about a finding come from finding_marks and look the same
create or replace function public.dunkin_todo() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me record; v_day date := (now() at time zone 'America/Chicago')::date; v_only boolean;
begin
  select * into me from todo_me(); if me.uid is null then return jsonb_build_object('allowed', false); end if;
  v_only := not me.owner and me.job = 'manager';
  return jsonb_build_object('allowed', true, 'today', v_day, 'me', jsonb_build_object('owner', me.owner, 'job', me.job, 'stores', to_jsonb(me.stores)),
    'on', exists (select 1 from cron.job c where c.jobname = 'todo-morning' and c.active), 'run', (select jsonb_build_object('day', u.day, 'at', u.at, 'made', u.made, 'ended', u.ended) from todo_runs u order by u.day desc limit 1),
    'here', (select coalesce(jsonb_object_agg(x.job, x.n), '{}') from (select p.job, count(*) n from todo_people p group by 1) x),
    'tasks', (select coalesce(jsonb_agg(z.j order by z.size desc nulls last, z.id), '[]') from (
        select 't' || q.id id, q.size, jsonb_build_object('id', 't' || q.id, 'rule', q.rule, 'codes', q.codes, 'role', q.role, 'alone', not todo_has(q.role, case when cardinality(q.codes) = 1 then q.codes[1] else '' end), 'title', q.title, 'why', q.why, 'usd', q.usd, 'per', q.per, 'kind', q.usd_kind, 'sure', q.sure, 'sure_why', q.sure_why, 'link', q.link,
            'asks', case when q.rule = 'questions' then (select jsonb_agg(s.question order by e.o) from jsonb_array_elements_text(q.proof->'ids') with ordinality e(i, o) join store_questions s on s.id = e.i::bigint where s.state = 'open') end,
            'state', q.state, 'how', q.proof->>'how', 'until', q.until, 'reason', q.reason, 'due', q.due, 'made', q.made_at, 'by', q.made_name, 'updated', q.updated_at, 'ended', q.ended_at, 'ended_why', q.ended_why, 'seen', q.owner_seen_at is not null,
            'log', (select jsonb_agg(jsonb_build_array(l.at, case when l.by = me.uid then 'You' else coalesce(l.by_name, 'Someone with access') end, l.what, l.note) order by l.id) from todo_log l where l.task_id = q.id)) j
          from todo_tasks q where (q.state in ('new', 'doing', 'later') or q.ended_at > now() - interval '14 days') and (not v_only or q.role = 'manager' and (me.stores is null or q.codes && me.stores))
        union all
        select 'f' || m.id, (m.base->>'usd')::numeric * case m.base->>'tag' when 'sales' then 0.25 else 1 end, jsonb_build_object('id', 'f' || m.id, 'rule', m.kind, 'finding', true, 'codes', case when m.code = '' then '[]'::jsonb else jsonb_build_array(m.code) end, 'role', coalesce(m.for_role, 'owner'), 'alone', not todo_has(coalesce(m.for_role, 'owner'), m.code), 'usd', m.base->'usd', 'per', 'year', 'kind', m.base->'tag',
            'state', case when m.state = 'open' and m.made_by = 'flattop' and not exists (select 1 from insight_rows i where i.kind = m.kind and i.code = m.code) then 'closed' when m.state = 'later' and m.not_before <= v_day then 'new' else case m.state when 'open' then 'new' when 'on' then 'doing' when 'fixed' then 'done' else m.state end end,
            'how', 'came_right', 'ended_why', 'It is off that finding now', 'until', m.not_before, 'reason', m.reason, 'due', case when m.state = 'later' and m.not_before <= v_day then m.not_before + 2 else m.due end, 'made', m.added_at, 'by', coalesce(m.added_name, 'Someone with access'), 'person', m.made_by = 'person', 'updated', m.updated_at, 'ended', case when m.state in ('fixed', 'cant') then m.updated_at end, 'seen', false,
            'log', (select jsonb_agg(jsonb_build_array(l.at, case when l.by = me.uid then 'You' else coalesce(l.by_name, 'Someone with access') end, case l.what when 'Asked for' then 'Made' when 'We''re on it' then 'On it' when 'Fixed' then 'Done' else l.what end, coalesce(l.became->>'reason', l.became->>'note')) order by l.id) from finding_mark_changes l where l.mark_id = m.id)) || w.w
          from finding_marks m cross join lateral (select case when m.made_by = 'flattop' then todo_finding_words(m.kind, m.code, m.base) else todo_finding_words(m.kind, m.code, m.base) || jsonb_build_object('title', m.base->>'claim', 'why', m.note) end w) w
          where m.undone_at is null and (m.state not in ('fixed', 'cant') or m.updated_at > now() - interval '14 days') and (not v_only or m.for_role = 'manager' and (me.stores is null or m.code = any (me.stores)))) z),
    'waiting', (select coalesce(jsonb_agg(w), '[]') from (select u.waiting from todo_runs u order by u.day desc limit 1) x, jsonb_array_elements(x.waiting) w where not v_only or w->>'role' = 'manager' and (me.stores is null or (select array_agg(c) from jsonb_array_elements_text(w->'codes') c) && me.stores)),
    'week', (select coalesce(jsonb_agg(jsonb_build_object('key', w.key, 'label', w.label, 'role', w.role, 'days', w.days, 'time', w.by_time, 'how', w.how, 'basis', w.basis, 'link', w.link, 'per_store', w.per_store, 'off', w.off, 'updated', w.updated_at, 'ask', (select jsonb_build_object('id', s.id, 'q', s.question, 'state', s.state, 'answer', s.answer) from store_questions s where s.seed = w.ask)) order by w.sort, w.key), '[]') from todo_week w),
    'ticks', (select coalesce(jsonb_agg(jsonb_build_array(k.key, k.day, k.code, k.id)), '[]') from todo_ticks k where k.undone_at is null and k.day > v_day - 8 and (not v_only or me.stores is null or k.code = any (me.stores))),
    'trucks', (select a.answer from kept_answers a where a.k = 'todo_trucks'),
    'rules', (select jsonb_agg(jsonb_build_object('rule', u.rule, 'on', u.active, 'looks', u.looks, 'ends', u.ends, 'cap', u.cap) order by u.sort) from todo_rules u));
end $$;

-- Save a task. A change: p_id ('t12', or 'f5' for a finding) and any of { state, until, reason, note, due, role, seen_ok, seen, name }. A new one, by an owner: { title, role, due, codes?, why? }
create or replace function public.dunkin_todo_save(p jsonb, p_id text default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare no constant jsonb := '{"allowed":true,"saved":false}'; me record; v_day date := (now() at time zone 'America/Chicago')::date; o todo_tasks; n todo_tasks; k text; v_name text; v_note text; v_was jsonb := '{}'; v_now jsonb := '{}'; a jsonb; b jsonb; v_what text; m finding_marks; r jsonb;
begin
  select * into me from todo_me(); if me.uid is null then return jsonb_build_object('allowed', false); end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 10000 then return no || '{"why":"shape"}'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('state', 'until', 'reason', 'note', 'due', 'role', 'seen_ok', 'seen', 'name', 'title', 'codes', 'why') or jsonb_typeof(p->k) <> 'null' and jsonb_typeof(p->k) <> (case k when 'codes' then 'array' when 'seen_ok' then 'boolean' else 'string' end) then return no || '{"why":"shape"}'; end if;
  end loop;
  v_name := left(nullif(btrim(p->>'name'), ''), 60); v_note := nullif(btrim(p->>'note'), '');
  if length(v_note) > 600 or length(p->>'reason') > 300 then return no || '{"why":"long"}'; end if;
  if p ? 'role' and coalesce(p->>'role', '') not in ('owner', 'scheduler', 'manager', 'office') then return no || '{"why":"role"}'; end if;

  if p_id ~ '^f\d{1,15}$' then -- a finding: its one row is in finding_marks, and dunkin_finding_mark is the one place that writes it
    select * into m from finding_marks q where q.id = substr(p_id, 2)::bigint and q.undone_at is null;
    if m.id is null or not me.owner and me.job = 'manager' and not (m.for_role is not distinct from 'manager' and (me.stores is null or m.code = any (me.stores))) then return no || '{"why":"gone"}'; end if;
    r := '{}'; if p ? 'state' then r := r || jsonb_build_object('state', case p->>'state' when 'new' then 'open' when 'doing' then 'on' when 'done' then 'fixed' else p->>'state' end); end if;
    if p ? 'until' then r := r || jsonb_build_object('not_before', p->'until'); end if;
    if p ? 'role' then r := r || jsonb_build_object('for_role', p->'role'); end if;
    for k in select unnest(array['reason', 'note', 'due', 'seen', 'name']) loop if p ? k then r := r || jsonb_build_object(k, p->k); end if; end loop;
    return dunkin_finding_mark(r, m.id);
  end if;

  if p_id is null then
    if not me.owner then return no || '{"why":"owner"}'; end if;
    n.title := nullif(btrim(regexp_replace(p->>'title', '\s+', ' ', 'g')), ''); n.why := nullif(btrim(p->>'why'), ''); n.role := coalesce(p->>'role', 'owner'); n.codes := '{}';
    if n.title is null or length(n.title) not between 3 and 160 or length(n.why) > 600 then return no || '{"why":"title"}'; end if;
    if p ? 'codes' and jsonb_typeof(p->'codes') = 'array' then
      if jsonb_array_length(p->'codes') > 150 or exists (select 1 from jsonb_array_elements(p->'codes') e where jsonb_typeof(e) <> 'string' or not exists (select 1 from ct_locations l where l.code = e #>> '{}' and l.code <> '000000')) then return no || '{"why":"stores"}'; end if;
      select coalesce(array_agg(distinct e order by e), '{}') into n.codes from jsonb_array_elements_text(p->'codes') e;
    end if;
    begin n.due := coalesce((p->>'due')::date, v_day + 7); exception when others then return no || '{"why":"date"}'; end;
    if n.due < v_day or n.due > v_day + 366 then return no || '{"why":"date"}'; end if;
    insert into todo_tasks (codes, role, title, why, due, made_by, made_name, size) values (n.codes, n.role, n.title, n.why, n.due, me.uid, coalesce(v_name, 'Someone with access'), 1000000) returning * into n;
    insert into todo_log (task_id, by, by_name, what) values (n.id, me.uid, v_name, 'Made');
    return jsonb_build_object('allowed', true, 'saved', true, 'id', 't' || n.id, 'updated', n.updated_at);
  end if;

  if p_id !~ '^t\d{1,15}$' then return no || '{"why":"gone"}'; end if;
  select * into o from todo_tasks q where q.id = substr(p_id, 2)::bigint for update;
  if o.id is null or not me.owner and me.job = 'manager' and not (o.role = 'manager' and (me.stores is null or o.codes && me.stores)) then return no || '{"why":"gone"}'; end if;
  begin if p ? 'seen' and (p->>'seen')::timestamptz is distinct from o.updated_at then return no || '{"why":"changed"}'; end if; exception when others then return no || '{"why":"shape"}'; end;
  n := o;
  if p ? 'state' then
    n.state := p->>'state'; if n.state is null or n.state not in ('new', 'doing', 'done', 'cant', 'later') then return no || '{"why":"state"}'; end if;
    n.reason := case when n.state = 'cant' then nullif(btrim(p->>'reason'), '') end; if n.state = 'cant' and n.reason is null then return no || '{"why":"reason"}'; end if;
    begin n.until := case when n.state = 'later' then (p->>'until')::date end; exception when others then return no || '{"why":"until"}'; end;
    if n.state = 'later' and (n.until is null or n.until <= v_day or n.until > v_day + 180) then return no || '{"why":"until"}'; end if;
    n.ended_at := case when n.state in ('done', 'cant') then case when o.state = n.state then o.ended_at else now() end end; n.ended_why := null; n.proof := n.proof - 'how'; n.owner_seen_at := null;
    if n.state in ('new', 'doing', 'later') and o.state not in ('new', 'doing', 'later') and o.key is not null and exists (select 1 from todo_tasks q where q.key = o.key and q.id <> o.id and q.state in ('new', 'doing', 'later')) then return no || '{"why":"already"}'; end if;
  end if;
  if p ? 'due' then begin n.due := (p->>'due')::date; exception when others then return no || '{"why":"date"}'; end; if n.due is null or n.due < v_day or n.due > v_day + 366 then return no || '{"why":"date"}'; end if; end if;
  if p ? 'role' then n.role := p->>'role'; end if;
  if p ? 'seen_ok' then if not me.owner then return no || '{"why":"owner"}'; end if; n.owner_seen_at := case when (p->>'seen_ok')::boolean then now() end; end if;
  a := to_jsonb(o); b := to_jsonb(n);
  foreach k in array array['state', 'until', 'reason', 'due', 'role', 'owner_seen_at'] loop if (a->k) is distinct from (b->k) then v_was := v_was || jsonb_build_object(k, a->k); v_now := v_now || jsonb_build_object(k, b->k); end if; end loop;
  if v_now = '{}'::jsonb and v_note is null then return jsonb_build_object('allowed', true, 'saved', true, 'id', p_id, 'updated', o.updated_at); end if;
  v_what := case when v_now ? 'state' then case n.state when 'new' then 'Back on the list' when 'doing' then 'On it' when 'done' then 'Done' when 'cant' then 'Can''t' else 'Not now' end when v_now ? 'role' then 'Handed on' when v_now ? 'due' then 'New date' when v_now ? 'owner_seen_at' then 'Seen' else 'Note' end;
  update todo_tasks q set state = n.state, until = n.until, reason = n.reason, due = n.due, role = n.role, ended_at = n.ended_at, ended_why = n.ended_why, proof = n.proof, owner_seen_at = n.owner_seen_at, updated_at = clock_timestamp() where q.id = o.id returning * into n;
  insert into todo_log (task_id, by, by_name, what, note, was, became) values (o.id, me.uid, v_name, v_what, coalesce(v_note, case when v_now ? 'state' then n.reason end), nullif(v_was, '{}'), nullif(v_now, '{}'));
  return jsonb_build_object('allowed', true, 'saved', true, 'id', p_id, 'updated', n.updated_at);
end $$;

-- The routine. A tick: { tick: day, on, code? }. A change or a new one (p_key null), not by a store manager: any of { label, role, days, time, off, name }. Days typed in answer the question that stood there
create or replace function public.dunkin_todo_week_save(p jsonb, p_key text default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare no constant jsonb := '{"allowed":true,"saved":false}'; me record; v_day date := (now() at time zone 'America/Chicago')::date; o todo_week; n todo_week; k text; v_name text; d date; c text; v_q store_questions; v_words text;
begin
  select * into me from todo_me(); if me.uid is null then return jsonb_build_object('allowed', false); end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 4000 then return no || '{"why":"shape"}'; end if;
  for k in select jsonb_object_keys(p) loop if k not in ('tick', 'on', 'code', 'label', 'role', 'days', 'time', 'off', 'name') or jsonb_typeof(p->k) <> 'null' and jsonb_typeof(p->k) <> (case k when 'days' then 'array' when 'on' then 'boolean' when 'off' then 'boolean' else 'string' end) then return no || '{"why":"shape"}'; end if; end loop;
  v_name := left(nullif(btrim(p->>'name'), ''), 60);
  if p_key is not null then select * into o from todo_week q where q.key = p_key for update; if o.key is null then return no || '{"why":"gone"}'; end if; end if;
  if p ? 'tick' then
    begin d := (p->>'tick')::date; exception when others then return no || '{"why":"date"}'; end; c := coalesce(p->>'code', '');
    if o.key is null or d is null or d not between v_day - 7 and v_day + 1 or c <> '' and not exists (select 1 from ct_locations l where l.code = c and l.code <> '000000') then return no || '{"why":"date"}'; end if;
    if not me.owner and me.job = 'manager' and (c = '' or me.stores is not null and not c = any (me.stores)) then return no || '{"why":"gone"}'; end if;
    if coalesce((p->>'on')::boolean, true) then insert into todo_ticks (key, day, code, by, by_name) values (p_key, d, c, me.uid, v_name) on conflict do nothing; else update todo_ticks q set undone_at = now() where q.key = p_key and q.day = d and q.code = c and q.undone_at is null; end if;
    return jsonb_build_object('allowed', true, 'saved', true);
  end if;
  if not me.owner and me.job = 'manager' then return no || '{"why":"owner"}'; end if;
  n := o; if p_key is null then n.key := 'own-' || replace(gen_random_uuid()::text, '-', ''); n.sort := 100; n.how := 'typed'; n.days := '{}'; n.off := false; n.per_store := false; n.role := 'owner'; end if;
  if p ? 'label' then n.label := nullif(btrim(regexp_replace(p->>'label', '\s+', ' ', 'g')), ''); end if; if n.label is null or length(n.label) not between 3 and 80 then return no || '{"why":"label"}'; end if;
  if p ? 'role' then n.role := p->>'role'; end if; if n.role is null or n.role not in ('owner', 'scheduler', 'manager', 'office') then return no || '{"why":"role"}'; end if;
  if p ? 'time' then n.by_time := nullif(p->>'time', ''); end if; if n.by_time is not null and n.by_time !~ '^([01]\d|2[0-3]):[0-5]\d$' then return no || '{"why":"time"}'; end if;
  if p ? 'off' then n.off := coalesce((p->>'off')::boolean, false); end if;
  if p ? 'days' then
    if jsonb_typeof(p->'days') <> 'array' or exists (select 1 from jsonb_array_elements(p->'days') e where e::text !~ '^[1-7]$') then return no || '{"why":"days"}'; end if;
    select coalesce(array_agg(distinct e::text::smallint order by e::text::smallint), '{}') into n.days from jsonb_array_elements(p->'days') e; n.how := case when cardinality(n.days) > 0 then 'typed' else 'unknown' end; if n.how = 'typed' then n.per_store := false; end if;
  end if;
  if p_key is null and cardinality(n.days) = 0 then return no || '{"why":"days"}'; end if;
  n.updated_at := clock_timestamp();
  if p_key is null then insert into todo_week select n.*; else update todo_week q set label = n.label, role = n.role, by_time = n.by_time, off = n.off, days = n.days, how = n.how, per_store = n.per_store, updated_at = n.updated_at where q.key = p_key; end if;
  insert into todo_week_log (key, by, by_name, was, became) values (n.key, me.uid, v_name, case when p_key is null then null else to_jsonb(o) end, to_jsonb(n));
  if p ? 'days' and n.how = 'typed' and o.ask = 'week-schedule' then
    select * into v_q from store_questions q where q.seed = o.ask and q.state <> 'answered';
    if v_q.id is not null then v_words := todo_days(n.days::int[]); perform dunkin_question_save(jsonb_strip_nulls(jsonb_build_object('state', 'answered', 'answer', upper(left(v_words, 1)) || substr(v_words, 2) || ', typed on The week', 'name', v_name)), v_q.id); end if;
  end if;
  return jsonb_build_object('allowed', true, 'saved', true, 'key', n.key);
end $$;
revoke all on function public.todo_me(), public.todo_has(text, text), public.todo_morning(date), public.dunkin_todo(), public.dunkin_todo_save(jsonb, text), public.dunkin_todo_week_save(jsonb, text) from public, anon, authenticated;
grant execute on function public.dunkin_todo(), public.dunkin_todo_save(jsonb, text), public.dunkin_todo_week_save(jsonb, text) to authenticated;
