-- Applied Dec 31, 2026, 8:15 PM Central (migration "schedules").
-- Schedule page: one store's week as the operator typed it, kept so it is there next time.
-- rows is the sheet itself: [{"n": "<name as typed>", "c": ["<Sunday's cell>", ... seven cells, Sunday to Saturday]}].
-- Names live only in this table and in the operator's own browser. Nothing else reads them: row security is on with no policies,
-- and the table is closed to the page's sign-in roles, so the three functions below are the only way in or out.
-- Additive only. The one write is an upsert of the same store and week: saving can never touch another store's or another week's row, and nothing is ever deleted.
create table if not exists public.schedules (
  location_code text not null,
  week_start date not null,
  rows jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (location_code, week_start),
  constraint schedules_rows_is_list check (jsonb_typeof(rows) = 'array')
);
alter table public.schedules enable row level security;
revoke all on table public.schedules from public, anon, authenticated;

-- One store's week. A week nobody has saved comes back with saved false and no rows.
create or replace function public.dunkin_schedule_get(p_store text, p_week date) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select jsonb_build_object('allowed', true, 'store', s.location_code, 'week', s.week_start, 'saved', true, 'rows', s.rows, 'updated_at', s.updated_at) into r
    from schedules s where s.location_code = p_store and s.week_start = p_week;
  return coalesce(r, jsonb_build_object('allowed', true, 'store', p_store, 'week', p_week, 'saved', false, 'rows', '[]'::jsonb, 'updated_at', null));
end $$;

-- The weeks saved for one store, newest first: the week, how many people are on it and when it was last saved. No names.
create or replace function public.dunkin_schedule_list(p_store text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true, 'store', p_store,
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object('week', q.week_start, 'people', jsonb_array_length(q.rows), 'updated_at', q.updated_at) order by q.week_start desc), '[]')
              from (select s.week_start, s.rows, s.updated_at from schedules s where s.location_code = p_store order by s.week_start desc limit 120) q));
end $$;

-- Save one store's week. The only write there is: insert that store and week, or replace that same row. why says what was wrong when nothing was saved.
create or replace function public.dunkin_schedule_save(p_store text, p_week date, p_rows jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_store is null or not exists (select 1 from ct_locations l where l.code = p_store) then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'store'); end if;
  -- weeks run Sunday to Saturday, so the week is always named by its Sunday
  if p_week is null or extract(dow from p_week) <> 0 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'week'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 200 or octet_length(p_rows::text) > 200000 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'rows'); end if;
  -- every row is a name and seven cells of text, nothing else
  if exists (select 1 from jsonb_array_elements(p_rows) e where
      case when jsonb_typeof(e) <> 'object' then true
           when jsonb_typeof(e -> 'n') is distinct from 'string' then true
           when jsonb_typeof(e -> 'c') is distinct from 'array' then true
           when jsonb_array_length(e -> 'c') <> 7 then true
           else exists (select 1 from jsonb_array_elements(e -> 'c') x where jsonb_typeof(x) <> 'string') end) then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'rows');
  end if;
  insert into schedules as s (location_code, week_start, rows, updated_at, updated_by) values (p_store, p_week, p_rows, now(), auth.uid())
    on conflict (location_code, week_start) do update set rows = excluded.rows, updated_at = excluded.updated_at, updated_by = excluded.updated_by
    returning s.updated_at into t;
  return jsonb_build_object('allowed', true, 'saved', true, 'store', p_store, 'week', p_week, 'people', jsonb_array_length(p_rows), 'updated_at', t);
end $$;

revoke all on function public.dunkin_schedule_get(text, date) from public, anon;
revoke all on function public.dunkin_schedule_list(text) from public, anon;
revoke all on function public.dunkin_schedule_save(text, date, jsonb) from public, anon;
grant execute on function public.dunkin_schedule_get(text, date) to authenticated;
grant execute on function public.dunkin_schedule_list(text) to authenticated;
grant execute on function public.dunkin_schedule_save(text, date, jsonb) to authenticated;
