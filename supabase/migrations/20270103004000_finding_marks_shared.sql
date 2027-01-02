-- SHARED by Results and To do. Table: public.finding_marks. Write function: public.dunkin_finding_mark(p jsonb, p_id bigint), members only. Flattop itself: public.finding_mark_propose(kind, code, for_role, due), service only.
-- One row a finding and store (kind, code; code '' = every store), from the first ask to the last reading. Read it with: undone_at is null. Nobody else writes to it, and nothing is ever taken away: finding_mark_changes keeps every step.
--   state       open = asked for and not started, on = "We're on it", fixed = "Fixed", cant = "Can't", with a reason, later = "Not now", until not_before
--   for_role    who it is for, by role and never by name; due = the day it is due; reason; not_before = the day it comes back; made_by = person or flattop
--   since       the day work started: null until then. Results reads before and after only for 'on' and 'fixed'
alter table public.finding_marks alter column since drop not null;
alter table public.finding_marks add column if not exists for_role text check (length(for_role) <= 40), add column if not exists due date, add column if not exists reason text check (length(reason) <= 400), add column if not exists not_before date,
  add column if not exists made_by text not null default 'person' check (made_by in ('person', 'flattop'));
alter table public.finding_marks drop constraint if exists finding_marks_state_check;
alter table public.finding_marks add constraint finding_marks_state_check check (state in ('open', 'on', 'fixed', 'cant', 'later') and (state not in ('on', 'fixed') or since is not null) and (state <> 'cant' or reason is not null) and (state <> 'later' or not_before is not null));
create index if not exists finding_marks_due on public.finding_marks (due) where undone_at is null;

create or replace function public.finding_state_word(p text) returns text language sql immutable set search_path to 'public' as $$ select case p when 'open' then 'Asked for' when 'on' then 'We''re on it' when 'fixed' then 'Fixed' when 'cant' then 'Can''t' when 'later' then 'Not now' end $$;

-- The one place a finding's row is written. New: { kind, codes, state, since?, fixed_on?, note?, name?, for_role?, due?, reason?, not_before? }. A change: p_id and any of those (not kind or codes), { undone } and { seen }.
-- A store that already has an 'open', 'cant' or 'later' row for that finding isn't given a second one: its own row moves on. One that is 'on' or 'fixed' answers { why: 'already' }.
-- since is left out for 'open', 'cant' and 'later'; for 'on' it is today when it is left out. The finding is frozen again when work starts, so before and after stand on it as it was that day
create or replace function public.dunkin_finding_mark(p jsonb, p_id bigint default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare no constant jsonb := '{"allowed":true,"saved":false}'; v_today date := (now() at time zone 'America/Chicago')::date; v_name text; o finding_marks; n finding_marks; k text; c text; v_id bigint; v_r jsonb; v_ids bigint[] := '{}'; v_base jsonb; v_what text; a jsonb; b jsonb; v_was jsonb := '{}'; v_now jsonb := '{}';
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 20000 then return no || '{"why":"shape"}'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('kind', 'codes', 'state', 'since', 'fixed_on', 'note', 'name', 'undone', 'seen', 'for_role', 'due', 'reason', 'not_before') or jsonb_typeof(p->k) <> 'null' and jsonb_typeof(p->k) <> (case k when 'codes' then 'array' when 'undone' then 'boolean' else 'string' end) then return no || jsonb_build_object('why', 'shape'); end if;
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
    if p ? 'since' then n.since := (p->>'since')::date; end if;
    if p ? 'fixed_on' then n.fixed_on := (p->>'fixed_on')::date; end if;
    if p ? 'due' then n.due := (p->>'due')::date; end if;
    if p ? 'not_before' then n.not_before := (p->>'not_before')::date; end if;
  exception when others then return no || '{"why":"date"}'; end;
  if p ? 'note' then n.note := nullif(btrim(p->>'note'), ''); end if;
  if n.state is null or n.state not in ('open', 'on', 'fixed', 'cant', 'later') then return no || '{"why":"state"}'; end if;
  if p ? 'for_role' then n.for_role := nullif(btrim(p->>'for_role'), ''); end if;
  if p ? 'reason' then n.reason := nullif(btrim(p->>'reason'), ''); end if;
  if length(n.note) > 400 or length(n.reason) > 400 or length(n.for_role) > 40 then return no || '{"why":"note"}'; end if;
  if n.state = 'cant' and n.reason is null then return no || '{"why":"reason"}'; end if;
  if n.state = 'later' and (n.not_before is null or (p ? 'not_before' or o.state is distinct from 'later') and n.not_before <= v_today) then return no || '{"why":"until"}'; end if;
  if n.due > v_today + 400 or n.not_before > v_today + 400 or p ? 'due' and n.due < v_today then return no || '{"why":"date"}'; end if;
  if n.state in ('on', 'fixed') and n.since is null then n.since := coalesce(n.fixed_on, v_today); end if;
  -- marked Fixed straight away: the day given is the day it was fixed
  if n.state = 'fixed' and n.fixed_on is null then n.fixed_on := case when p_id is null then n.since else v_today end; end if;
  if n.state <> 'fixed' then n.fixed_on := null; end if;
  if n.since > v_today or n.since < v_today - 180 or n.fixed_on > v_today or n.fixed_on < n.since then return no || '{"why":"date"}'; end if;
  if p_id is null then
    if p->>'kind' is null or not p ? 'codes' or jsonb_array_length(p->'codes') not between 1 and 150 or exists (select 1 from jsonb_array_elements(p->'codes') z where jsonb_typeof(z) <> 'string') then return no || '{"why":"shape"}'; end if;
    for c in select distinct z from jsonb_array_elements_text(p->'codes') z order by 1 loop
      v_base := finding_base(p->>'kind', c);
      -- the group as a whole only where the finding has no stores of its own
      if v_base is null or c = '' and exists (select 1 from insight_rows r where r.kind = p->>'kind' and r.code <> '') then return no || jsonb_build_object('why', 'finding', 'code', c); end if;
      if exists (select 1 from finding_marks q where q.kind = p->>'kind' and q.code = c and q.undone_at is null and (q.state in ('on', 'fixed') or n.state = 'open')) then return no || jsonb_build_object('why', 'already', 'code', c); end if;
    end loop; -- all of them are good: now save, so a list is never half saved
    for c in select distinct z from jsonb_array_elements_text(p->'codes') z order by 1 loop
      select q.id into v_id from finding_marks q where q.kind = p->>'kind' and q.code = c and q.undone_at is null;
      if v_id is not null then -- asked for before, or put off: the same row moves on
        v_r := dunkin_finding_mark(p - 'kind' - 'codes' - 'seen' - 'undone', v_id);
        if not coalesce((v_r->>'saved')::boolean, false) then raise exception 'finding_marks: %', v_r; end if;
        v_ids := v_ids || v_id; continue;
      end if;
      insert into finding_marks (kind, code, state, since, fixed_on, note, for_role, due, reason, not_before, base, added_by, added_name) values (p->>'kind', c, n.state, n.since, n.fixed_on, n.note, n.for_role, n.due, n.reason, n.not_before, finding_base(p->>'kind', c), auth.uid(), v_name) returning id into n.id;
      insert into finding_mark_changes (mark_id, by, by_name, what, became) values (n.id, auth.uid(), v_name, finding_state_word(n.state), jsonb_strip_nulls(jsonb_build_object('state', n.state, 'since', n.since, 'fixed_on', n.fixed_on, 'note', n.note, 'for_role', n.for_role, 'due', n.due, 'reason', n.reason, 'not_before', n.not_before)));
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
    if n.state in ('on', 'fixed') and o.state not in ('on', 'fixed') and o.since is null then n.base := coalesce(finding_base(o.kind, o.code), o.base); end if;
    a := to_jsonb(o); b := to_jsonb(n);
    foreach k in array array['state', 'since', 'fixed_on', 'note', 'undone_at', 'for_role', 'due', 'reason', 'not_before'] loop if (a->k) is distinct from (b->k) then v_was := v_was || jsonb_build_object(k, a->k); v_now := v_now || jsonb_build_object(k, b->k); end if; end loop;
    if v_now <> '{}'::jsonb then
      v_what := case when v_now ? 'undone_at' then case when n.undone_at is null then 'Brought back' else 'Taken back' end when v_now ? 'state' then finding_state_word(n.state) else 'Edited' end;
      update finding_marks q set state = n.state, since = n.since, fixed_on = n.fixed_on, note = n.note, for_role = n.for_role, due = n.due, reason = n.reason, not_before = n.not_before, base = n.base, undone_at = n.undone_at, undone_by = n.undone_by, undone_name = n.undone_name, updated_at = clock_timestamp() where q.id = p_id;
      insert into finding_mark_changes (mark_id, by, by_name, what, was, became) values (p_id, auth.uid(), v_name, v_what, v_was, v_now);
    end if;
    v_ids := array[p_id];
  end if;
  -- the first few are read on the spot; a long list waits for the next reading, and says so by having none
  insert into finding_reads (mark_id, answer) select q.id, finding_read(q) from finding_marks q where q.id = any (v_ids[1:5]) and q.undone_at is null and q.state in ('on', 'fixed') on conflict (mark_id) do update set answer = excluded.answer, made_at = now();
  return jsonb_build_object('allowed', true, 'saved', true, 'ids', to_jsonb(v_ids));
end $$;

-- Flattop asks: a row nobody has answered yet. Nothing happens when the finding isn't listed for that store or already has a row, or was taken back in the last 90 days
create or replace function public.finding_mark_propose(p_kind text, p_code text, p_for text default null, p_due date default null) returns bigint language plpgsql security definer set search_path to 'public' as $$
declare v_base jsonb := finding_base(p_kind, p_code); v_id bigint;
begin
  if v_base is null or p_code = '' and exists (select 1 from insight_rows r where r.kind = p_kind and r.code <> '') or exists (select 1 from finding_marks q where q.kind = p_kind and q.code = p_code and (q.undone_at is null or q.undone_at > now() - interval '90 days')) then return null; end if;
  insert into finding_marks (kind, code, state, for_role, due, base, made_by, added_name) values (p_kind, p_code, 'open', left(p_for, 40), p_due, v_base, 'flattop', 'Flattop') on conflict do nothing returning id into v_id;
  if v_id is not null then insert into finding_mark_changes (mark_id, by_name, what, became) values (v_id, 'Flattop', 'Asked for', jsonb_strip_nulls(jsonb_build_object('state', 'open', 'for_role', p_for, 'due', p_due))); end if;
  return v_id;
end $$;

-- Results counts only what somebody is working on or has fixed: a row that is asked for, can't or not now neither shows there, nor leaves the list of what can be taken on, nor takes a store out of the comparison
do $do$
declare r record; d text;
begin
  for r in select * from (values
    ('public.finding_read(public.finding_marks, date)', 'from finding_marks q where q.undone_at is null and q.kind', 'from finding_marks q where q.undone_at is null and q.state in (''on'', ''fixed'') and q.kind'),
    ('public.finding_gone()', 'q.code = w.code and q.undone_at is null', 'q.code = w.code and q.undone_at is null and q.state in (''on'', ''fixed'')'),
    ('public.keep_results()', 'from finding_marks q where q.undone_at is null on', 'from finding_marks q where q.undone_at is null and q.state in (''on'', ''fixed'') on'),
    ('public.dunkin_results(text)', 'k.code = r.code and k.undone_at is null', 'k.code = r.code and k.undone_at is null and k.state in (''on'', ''fixed'')'),
    ('public.dunkin_results(text)', 'where q.undone_at is null or q.undone_at > now() - interval ''30 days''', 'where q.state in (''on'', ''fixed'') and (q.undone_at is null or q.undone_at > now() - interval ''30 days'')')) v(fn, a, b) loop
    d := pg_get_functiondef(r.fn::regprocedure); continue when position(r.b in d) > 0;
    if position(r.a in d) = 0 then raise exception 'nothing to change in %', r.fn; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $do$;
revoke all on function public.finding_state_word(text), public.finding_mark_propose(text, text, text, date), public.dunkin_finding_mark(jsonb, bigint) from public, anon, authenticated;
grant execute on function public.dunkin_finding_mark(jsonb, bigint) to authenticated;
