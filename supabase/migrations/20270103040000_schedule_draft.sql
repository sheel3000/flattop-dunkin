-- Draft the week in one tap (branch autosched). What a draft needs to know that nothing kept yet. Additive.
--   a person on a store's roster may also carry:
--     under16      true or nothing. Asked only for a minor, because the legal hours differ. No age and no birthday is kept
--     usual_hours  the hours this person usually gets, 0 to 168, or nothing for a fair share
--     over40       true or nothing: may be drafted past 40 hours
--   schedule_rules: a store's own rules for a draft (shortest and longest shift, days, rest, minutes before opening and after closing, over 40).
-- dunkin_roster_save is left alone on purpose: branch `hours` replaces it too. People go through sched_person, which only this file changes.

create or replace function public.sched_person(e jsonb) returns jsonb language plpgsql immutable set search_path to 'public' as $$
declare v jsonb; a jsonb; av jsonb := '[]'::jsonb; hhmm constant text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
  if e is null or jsonb_typeof(e) <> 'object' then return null; end if;
  if exists (select 1 from jsonb_object_keys(e) k where k not in ('id', 'name', 'role', 'max_hours', 'minor', 'avail', 'note', 'under16', 'usual_hours', 'over40')) then return null; end if;
  v := e -> 'id';
  if v is null or jsonb_typeof(v) <> 'string' or length(v #>> '{}') not between 1 and 64 or (v #>> '{}') ~ '[[:cntrl:][:space:]]' then return null; end if;
  v := e -> 'name';
  if v is null or jsonb_typeof(v) <> 'string' or length(btrim(v #>> '{}')) < 1 or length(v #>> '{}') > 79 or (v #>> '{}') ~ '[[:cntrl:]]' then return null; end if;
  v := e -> 'role';
  if v is not null and jsonb_typeof(v) <> 'null' and (jsonb_typeof(v) <> 'string' or length(v #>> '{}') > 40 or (v #>> '{}') ~ '[[:cntrl:]]') then return null; end if;
  v := e -> 'max_hours';
  if v is not null and jsonb_typeof(v) <> 'null' then
    if jsonb_typeof(v) <> 'number' then return null; end if;
    if (v #>> '{}')::numeric < 0 or (v #>> '{}')::numeric > 168 then return null; end if;
  end if;
  v := e -> 'minor';
  if v is not null and jsonb_typeof(v) not in ('null', 'boolean') then return null; end if;
  v := e -> 'avail';
  if v is null or jsonb_typeof(v) = 'null' then
    av := '[null, null, null, null, null, null, null]'::jsonb;
  else
    if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) <> 7 then return null; end if;
    for a in select x.value from jsonb_array_elements(v) with ordinality x(value, pos) order by x.pos loop
      if jsonb_typeof(a) = 'null' then
        av := av || '[null]'::jsonb;
      elsif jsonb_typeof(a) = 'object' then
        if exists (select 1 from jsonb_object_keys(a) k where k not in ('from', 'to')) then return null; end if;
        if jsonb_typeof(a -> 'from') is distinct from 'string' or jsonb_typeof(a -> 'to') is distinct from 'string' then return null; end if;
        if (a ->> 'from') !~ hhmm then return null; end if;
        if (a ->> 'to') !~ hhmm and (a ->> 'to') <> '24:00' then return null; end if;
        av := av || jsonb_build_array(jsonb_build_object('from', a ->> 'from', 'to', a ->> 'to'));
      else
        return null;
      end if;
    end loop;
  end if;
  v := e -> 'under16';
  if v is not null and jsonb_typeof(v) not in ('null', 'boolean') then return null; end if;
  v := e -> 'over40';
  if v is not null and jsonb_typeof(v) not in ('null', 'boolean') then return null; end if;
  v := e -> 'usual_hours';
  if v is not null and jsonb_typeof(v) <> 'null' then
    if jsonb_typeof(v) <> 'number' then return null; end if;
    if (v #>> '{}')::numeric < 0 or (v #>> '{}')::numeric > 168 then return null; end if;
  end if;
  v := e -> 'note';
  if v is not null and jsonb_typeof(v) <> 'null' and (jsonb_typeof(v) <> 'string' or length(v #>> '{}') > 500) then return null; end if;
  return jsonb_build_object('id', e -> 'id', 'name', e -> 'name', 'role', coalesce(e -> 'role', 'null'::jsonb),
    'max_hours', coalesce(e -> 'max_hours', 'null'::jsonb), 'minor', coalesce((e ->> 'minor')::boolean, false), 'avail', av,
    'note', coalesce(e -> 'note', 'null'::jsonb))
    -- only when they say something, so a person saved before these existed comes back exactly as before
    || case when (e ->> 'under16')::boolean then jsonb_build_object('under16', true) else '{}'::jsonb end
    || case when (e ->> 'over40')::boolean then jsonb_build_object('over40', true) else '{}'::jsonb end
    || case when jsonb_typeof(e -> 'usual_hours') = 'number' then jsonb_build_object('usual_hours', e -> 'usual_hours') else '{}'::jsonb end;
end $$;
revoke all on function public.sched_person(jsonb) from public, anon, authenticated;

create table if not exists public.schedule_rules (
  location_code text primary key,
  rules jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint schedule_rules_is_object check (jsonb_typeof(rules) = 'object')
);
alter table public.schedule_rules enable row level security;
revoke all on table public.schedule_rules from public, anon, authenticated;

create or replace function public.dunkin_schedule_rules_get(p_store text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true, 'store', p_store, 'rules', coalesce((select r.rules from schedule_rules r where r.location_code = p_store), '{}'::jsonb));
end $$;

-- The one write: this store's row, replaced whole. Only the seven rules, each in its range.
create or replace function public.dunkin_schedule_rules_save(p_store text, p_rules jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_store is null or not exists (select 1 from ct_locations l where l.code = p_store and l.code <> '000000') then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'store'); end if;
  if p_rules is null or jsonb_typeof(p_rules) <> 'object' then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'rules'); end if;
  if exists (select 1 from jsonb_each(p_rules) e left join (values ('short', 2, 10), ('long', 3, 12), ('days', 1, 6), ('rest', 8, 14), ('early', 0, 120), ('late', 0, 120)) k(name, lo, hi) on k.name = e.key
      where case when e.key = 'over40' then jsonb_typeof(e.value) <> 'boolean' when k.name is null then true when jsonb_typeof(e.value) <> 'number' then true else (e.value #>> '{}')::numeric not between k.lo and k.hi end) then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'rules');
  end if;
  insert into schedule_rules as r (location_code, rules, updated_at, updated_by) values (p_store, p_rules, now(), auth.uid())
    on conflict (location_code) do update set rules = excluded.rules, updated_at = excluded.updated_at, updated_by = excluded.updated_by returning r.updated_at into t;
  return jsonb_build_object('allowed', true, 'saved', true, 'updated_at', t);
end $$;
revoke all on function public.dunkin_schedule_rules_get(text) from public, anon;
revoke all on function public.dunkin_schedule_rules_save(text, jsonb) from public, anon;
grant execute on function public.dunkin_schedule_rules_get(text) to authenticated;
grant execute on function public.dunkin_schedule_rules_save(text, jsonb) to authenticated;
