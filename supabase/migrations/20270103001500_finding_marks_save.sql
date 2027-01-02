-- Results, part 2b: saving a mark, what went away by itself, the morning's work and the page
-- What is frozen when a mark is made: the finding as it stood, and the settings its number is followed with, so a later change in a finding can't move the goalposts
create or replace function public.finding_base(p_kind text, p_code text) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_strip_nulls(jsonb_build_object('claim', r.claim, 'usd', r.usd, 'usd_high', r.usd_high, 'tag', r.tag, 'asof', finding_upto(p_kind, a.answer), 'v', (select f.v from finding_values(p_kind, a.answer) f where f.code = p_code limit 1),
    'x', coalesce(r.x, '{}') || case p_kind
      when 'labor' then (select jsonb_build_object('per_visit', jsonb_object_agg(l->>'group', l->'per_visit'), 'line', jsonb_object_agg(l->>'group', l->'base')) from jsonb_array_elements(a.answer->'lines') l)
      when 'hour' then (select jsonb_build_object('keep', insight_assume()->'keep', 'staff', round((insight_assume()->'crew'->>0)::numeric * greatest((insight_assume()->>'wage_floor')::numeric, (e->>'rate')::numeric), 2)) from jsonb_array_elements(a.answer->'stores') e where e->>'code' = p_code)
      when 'visits' then jsonb_build_object('lo', a.answer->'block'->'lo', 'hi', a.answer->'block'->'hi', 'weekend', a.answer->'block'->'weekend', 'year_days', a.answer->'block'->'year_days') else '{}' end))
  from insight_rows r join insight_answers a on a.what = r.kind where r.kind = p_kind and r.code = p_code $$;

-- Save a mark, change it, take it back or bring it back. New: { kind, codes, state, since, fixed_on?, note?, name? }. A change: p_id and any of { state, since, fixed_on, note, undone, seen, name }
create or replace function public.dunkin_finding_mark(p jsonb, p_id bigint default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare no constant jsonb := '{"allowed":true,"saved":false}'; v_today date := (now() at time zone 'America/Chicago')::date; v_name text; o finding_marks; n finding_marks; k text; c text; v_ids bigint[] := '{}'; v_base jsonb; v_what text; a jsonb; b jsonb; v_was jsonb := '{}'; v_now jsonb := '{}';
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 20000 then return no || '{"why":"shape"}'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('kind', 'codes', 'state', 'since', 'fixed_on', 'note', 'name', 'undone', 'seen') or jsonb_typeof(p->k) <> 'null' and jsonb_typeof(p->k) <> (case k when 'codes' then 'array' when 'undone' then 'boolean' else 'string' end) then return no || jsonb_build_object('why', 'shape'); end if;
  end loop;
  v_name := left(nullif(btrim(p->>'name'), ''), 60);
  if p_id is not null then
    select * into o from finding_marks q where q.id = p_id for update;
    if not found then return no || '{"why":"gone"}'; end if;
    if p ? 'seen' and (p->>'seen')::timestamptz is distinct from o.updated_at then return no || '{"why":"changed"}'; end if;
    n := o;
  end if;
  begin
    if p_id is null or p ? 'state' then n.state := p->>'state'; end if;
    if p_id is null or p ? 'since' then n.since := (p->>'since')::date; end if;
    if p ? 'fixed_on' then n.fixed_on := (p->>'fixed_on')::date; end if;
  exception when others then return no || '{"why":"date"}'; end;
  if p ? 'note' then n.note := nullif(btrim(p->>'note'), ''); end if;
  if n.state is null or n.state not in ('on', 'fixed') then return no || '{"why":"state"}'; end if;
  if length(n.note) > 400 then return no || '{"why":"note"}'; end if;
  -- marked Fixed straight away: the day given is the day it was fixed
  if n.state = 'fixed' and n.fixed_on is null then n.fixed_on := case when p_id is null then n.since else v_today end; end if;
  if n.state = 'on' then n.fixed_on := null; end if;
  if n.since is null or n.since > v_today or n.since < v_today - 180 or n.fixed_on > v_today or n.fixed_on < n.since then return no || '{"why":"date"}'; end if;
  if p_id is null then
    if p->>'kind' is null or not p ? 'codes' or jsonb_array_length(p->'codes') not between 1 and 150 or exists (select 1 from jsonb_array_elements(p->'codes') z where jsonb_typeof(z) <> 'string') then return no || '{"why":"shape"}'; end if;
    for c in select distinct z from jsonb_array_elements_text(p->'codes') z order by 1 loop
      v_base := finding_base(p->>'kind', c);
      -- the group as a whole only where the finding has no stores of its own
      if v_base is null or c = '' and exists (select 1 from insight_rows r where r.kind = p->>'kind' and r.code <> '') then return no || jsonb_build_object('why', 'finding', 'code', c); end if;
      if exists (select 1 from finding_marks q where q.kind = p->>'kind' and q.code = c and q.undone_at is null) then return no || jsonb_build_object('why', 'already', 'code', c); end if;
    end loop; -- all of them are good: now save, so a list is never half saved
    for c in select distinct z from jsonb_array_elements_text(p->'codes') z order by 1 loop
      insert into finding_marks (kind, code, state, since, fixed_on, note, base, added_by, added_name) values (p->>'kind', c, n.state, n.since, n.fixed_on, n.note, finding_base(p->>'kind', c), auth.uid(), v_name) returning id into n.id;
      insert into finding_mark_changes (mark_id, by, by_name, what, became) values (n.id, auth.uid(), v_name, case n.state when 'on' then 'We''re on it' else 'Fixed' end, jsonb_build_object('since', n.since, 'fixed_on', n.fixed_on, 'note', n.note));
      v_ids := v_ids || n.id;
    end loop;
  else
    if p ? 'undone' then
      if (p->>'undone')::boolean and o.undone_at is null then n.undone_at := now(); n.undone_by := auth.uid(); n.undone_name := v_name;
      elsif not (p->>'undone')::boolean and o.undone_at is not null then
        if exists (select 1 from finding_marks q where q.kind = o.kind and q.code = o.code and q.undone_at is null) then return no || '{"why":"already"}'; end if;
        n.undone_at := null; n.undone_by := null; n.undone_name := null;
      end if;
    end if;
    a := to_jsonb(o); b := to_jsonb(n);
    foreach k in array array['state', 'since', 'fixed_on', 'note', 'undone_at'] loop if (a->k) is distinct from (b->k) then v_was := v_was || jsonb_build_object(k, a->k); v_now := v_now || jsonb_build_object(k, b->k); end if; end loop;
    if v_now <> '{}'::jsonb then
      v_what := case when v_now ? 'undone_at' then case when n.undone_at is null then 'Brought back' else 'Taken back' end when v_now ? 'state' then case n.state when 'on' then 'We''re on it' else 'Fixed' end else 'Edited' end;
      update finding_marks q set state = n.state, since = n.since, fixed_on = n.fixed_on, note = n.note, undone_at = n.undone_at, undone_by = n.undone_by, undone_name = n.undone_name, updated_at = clock_timestamp() where q.id = p_id;
      insert into finding_mark_changes (mark_id, by, by_name, what, was, became) values (p_id, auth.uid(), v_name, v_what, v_was, v_now);
    end if;
    v_ids := array[p_id];
  end if;
  -- the first few are read on the spot; a long list waits for the next reading, and says so by having none
  insert into finding_reads (mark_id, answer) select q.id, finding_read(q) from finding_marks q where q.id = any (v_ids[1:5]) and q.undone_at is null on conflict (mark_id) do update set answer = excluded.answer, made_at = now();
  return jsonb_build_object('allowed', true, 'saved', true, 'ids', to_jsonb(v_ids));
end $$;

-- Findings that went off the list with nobody's name on them: listed on two mornings or more, off it for four weeks, worked out the same way all along, and its own number down by half or more. Nobody's win
create or replace function public.finding_gone() returns jsonb language sql stable security definer set search_path to 'public' as $$
  with d as materialized (select f.kind, f.day, f.rule, r.key code, (r.value->>0)::numeric usd, (r.value->>1)::numeric v, (r.value->>2)::int l from finding_days f, jsonb_each(f.rows) r where r.key <> '' and f.day > (now() at time zone 'America/Chicago')::date - 400),
  z as (select distinct on (d.kind, d.code) d.* from d order by d.kind, d.code, d.day desc), t as (select f.kind, max(f.day) as day from finding_days f group by 1),
  w as (select d.kind, d.code, min(d.day) a, max(d.day) b, count(*) n, max(d.usd) usd, percentile_cont(0.5) within group (order by abs(d.v)) v, (array_agg(d.rule order by d.day desc))[1] rule, (array_agg(d.v order by d.day desc))[1] lastv from d where d.l = 1 group by 1, 2)
  select coalesce(jsonb_agg(jsonb_build_object('kind', w.kind, 'code', w.code, 'from', w.a, 'to', w.b, 'usd', w.usd, 'v', round(w.v::numeric, 1), 'now', z.v, 'seen', z.day) order by w.b desc, w.usd desc nulls last), '[]'::jsonb)
  from w join z using (kind, code) join t on t.kind = w.kind and t.day = z.day where z.l = 0 and w.n >= 2 and z.day - w.b >= 28 and z.rule = w.rule and z.v is not null and abs(z.v) <= 0.5 * w.v and not exists (select 1 from finding_marks q where q.kind = w.kind and q.code = w.code and q.undone_at is null) $$;

create or replace function public.keep_results() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz := clock_timestamp(); v jsonb; n int;
begin
  v := keep_finding_days();
  insert into finding_reads (mark_id, answer) select q.id, finding_read(q) from finding_marks q where q.undone_at is null on conflict (mark_id) do update set answer = excluded.answer, made_at = now(); get diagnostics n = row_count;
  insert into kept_answers (k, answer, took_ms, made_at) values ('finding_gone', finding_gone(), (1000 * extract(epoch from clock_timestamp() - t))::int, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return v || jsonb_build_object('reads', n, 'ms', (1000 * extract(epoch from clock_timestamp() - t))::int);
end $$;

-- The page. 'page': the marks with their latest reading, what went away by itself, the live donut test's dates, and since when each morning is kept. 'open': what can be marked, one row a store and finding
create or replace function public.dunkin_results(p_what text default 'page') returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_what = 'open' then
    return jsonb_build_object('allowed', true, 'rows', (select coalesce(jsonb_agg(jsonb_build_array(r.kind, r.code, r.usd, r.claim) order by r.usd desc nulls last), '[]'::jsonb) from insight_rows r
      where (r.code <> '' or not exists (select 1 from insight_rows q where q.kind = r.kind and q.code <> '')) and not exists (select 1 from finding_marks k where k.kind = r.kind and k.code = r.code and k.undone_at is null)));
  end if;
  return jsonb_build_object('allowed', true, 'today', (now() at time zone 'America/Chicago')::date, 'kept_from', (select min(f.day) from finding_days f where f.how = 'live'), 'again_from', (select min(f.day) from finding_days f where f.how = 'again'),
    'marks', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'code', q.code, 'state', q.state, 'since', q.since, 'fixed_on', q.fixed_on, 'note', q.note, 'claim', q.base->>'claim', 'usd', q.base->'usd', 'tag', q.base->>'tag', 'name', q.added_name, 'at', q.added_at, 'updated', q.updated_at, 'undone', q.undone_at, 'read', a.answer, 'read_at', a.made_at,
        'log', (select jsonb_agg(jsonb_build_array(c.at, c.what, c.by_name, c.became->>'note') order by c.at) from finding_mark_changes c where c.mark_id = q.id)) order by q.since desc, q.id desc), '[]'::jsonb) from finding_marks q left join finding_reads a on a.mark_id = q.id where q.undone_at is null or q.undone_at > now() - interval '30 days'),
    'gone', coalesce((select a.answer from kept_answers a where a.k = 'finding_gone'), '[]'::jsonb),
    'test', (select jsonb_build_object('started', t.started, 'last', t.last_day, 'read', t.first_read) from donut_live_rule t order by t.started desc limit 1));
end $$;
revoke all on function public.finding_base(text, text), public.finding_gone(), public.keep_results(), public.dunkin_finding_mark(jsonb, bigint), public.dunkin_results(text) from public, anon, authenticated;
grant execute on function public.dunkin_finding_mark(jsonb, bigint), public.dunkin_results(text) to authenticated;
