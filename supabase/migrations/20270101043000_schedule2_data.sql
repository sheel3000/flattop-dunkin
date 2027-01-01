-- Applied Dec 31, 2026, 10:25 PM Central (migration "schedule2_data").
-- Schedule page, version 2: the numbers a week is built against, and a roster of people per store.
--   dunkin_schedule_demand(store, week)  what the store usually does hour by hour on each weekday, the same week a year earlier,
--                                        what an hour of labor costs there, and its own usual transactions and sales per labor hour
--   dunkin_schedule_actual(store, week)  what was worked and sold on the days of that week that are on file (store totals)
--   dunkin_roster_get(store) / dunkin_roster_save(store, people, settings)  the people a store schedules and its own settings
-- How each number is built is in docs/schedule_data.md.
--
-- Additive only: one new table, two helpers and four functions. Nothing existing is changed, nothing is dropped, no row is deleted.
-- The one write is an upsert of one store's own row in schedule_rosters.
-- Names typed on a roster (and in its usual week) live only in that table and in the operator's own browser: row security is on
-- with no policies and the table is closed to the page's sign-in roles, so the two roster functions are the only way in or out,
-- and each of them only ever touches the row of the store it was asked for. Nothing here is logged.
-- Nothing about any employee comes from Crunchtime or Oracle: labor is the store's daily totals only.

create table if not exists public.schedule_rosters (
  location_code text primary key,
  people jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now(),
  updated_by uuid,
  constraint schedule_rosters_people_is_list check (jsonb_typeof(people) = 'array'),
  constraint schedule_rosters_settings_is_object check (jsonb_typeof(settings) = 'object')
);
alter table public.schedule_rosters enable row level security;
revoke all on table public.schedule_rosters from public, anon, authenticated;

-- The days a store does not trade like an ordinary weekday. Null for every other day.
create or replace function public.sched_holiday(d date) returns text language sql immutable set search_path to 'public' as $$
  select case
    when extract(month from d) = 1 and extract(day from d) = 1 then 'New Year''s Day'
    when extract(month from d) = 7 and extract(day from d) = 4 then 'July 4'
    when extract(month from d) = 11 and extract(dow from d) = 4 and extract(day from d) between 22 and 28 then 'Thanksgiving' -- the fourth Thursday
    when extract(month from d) = 12 and extract(day from d) = 24 then 'Christmas Eve'
    when extract(month from d) = 12 and extract(day from d) = 25 then 'Christmas Day'
  end
$$;

-- One person on a roster, checked. Returns the person with exactly the seven fields, or null when something is not right.
--   id         text the browser made (a uuid), 1 to 64 characters, no spaces
--   name       text, not blank, under 80 characters, on one line
--   role       nothing, or text up to 40 characters
--   max_hours  nothing, or hours a week from 0 to 168
--   minor      true or false (nothing counts as false)
--   avail      nothing (no limits), or seven entries Sunday to Saturday, each nothing or {from, to} as "HH:MM".
--              "to" may be "24:00"; a "to" earlier than "from" means the window ends the next morning.
--   note       nothing, or text up to 500 characters
-- Any other field is refused, so a roster cannot collect things nobody agreed to keep.
create or replace function public.sched_person(e jsonb) returns jsonb language plpgsql immutable set search_path to 'public' as $$
declare v jsonb; a jsonb; av jsonb := '[]'::jsonb; hhmm constant text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
  if e is null or jsonb_typeof(e) <> 'object' then return null; end if;
  if exists (select 1 from jsonb_object_keys(e) k where k not in ('id', 'name', 'role', 'max_hours', 'minor', 'avail', 'note')) then return null; end if;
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
  v := e -> 'note';
  if v is not null and jsonb_typeof(v) <> 'null' and (jsonb_typeof(v) <> 'string' or length(v #>> '{}') > 500) then return null; end if;
  return jsonb_build_object('id', e -> 'id', 'name', e -> 'name', 'role', coalesce(e -> 'role', 'null'::jsonb),
    'max_hours', coalesce(e -> 'max_hours', 'null'::jsonb), 'minor', coalesce((e ->> 'minor')::boolean, false), 'avail', av,
    'note', coalesce(e -> 'note', 'null'::jsonb));
end $$;

-- What to build a week against. Every day is counted only once it is over (Central time), so a day still being rung up never counts.
--   days[i].hours  the average, hour by hour, of the most recent same weekdays on file before the week: at most eight, none more than
--                  13 weeks older than the newest one used, holidays left out when ordinary days exist. An hour missing on one of
--                  those days counts as nothing sold that hour, so every hour is divided by the same number of days (n_days).
--                  When the day planned is itself a holiday and the same holiday a year earlier is on file, that one day is used instead.
--                  based_on lists the days used, oldest first; basis says what they are: 'weekdays' (ordinary same weekdays),
--                  'same_holiday' (that holiday a year earlier) or 'holidays_only' (the only same weekdays on file are holidays).
--   last_year      the same seven days 52 weeks (364 days) earlier, where on file.
--   rate           labor cost divided by labor hours over the 28 days ending on the latest day of labor on file.
--   usual          over those of the same days that also have sales by hour on file: transactions per labor hour, sales per labor hour,
--                  and labor cost as a percent of sales (24.1 means 24.1%).
-- Transactions are always the count of checks by hour of sale, and sales the register's lines by hour (they add up to net sales).
create or replace function public.dunkin_schedule_demand(p_store text, p_week date) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_today date := (now() at time zone 'America/Chicago')::date;
  v_d date; v_hol text; v_ly date; v_used date[]; v_basis text; v_n int; v_hrs jsonb; v_c numeric; v_s numeric; v_to date;
  v_days jsonb := '[]'::jsonb; v_last jsonb := '[]'::jsonb; v_rate jsonb; v_usual jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_week is not null then
    for i in 0..6 loop
      v_d := p_week + i; v_hol := sched_holiday(v_d); v_used := null; v_basis := null; v_ly := null;
      if v_hol is not null then
        -- the same holiday a year earlier (Thanksgiving moves, so look it up by name)
        select v_d - g into v_ly from generate_series(358, 372) g where sched_holiday(v_d - g) = v_hol limit 1;
        if v_ly is not null and v_ly < v_today and exists (select 1 from ct_hours_day h where h.location_code = p_store and h.day = v_ly) then
          v_used := array[v_ly]; v_basis := 'same_holiday';
        end if;
      end if;
      if v_used is null then
        with same as (select h.day, sched_holiday(h.day) is not null as is_holiday from ct_hours_day h
                      where h.location_code = p_store and h.day < least(p_week, v_today) and extract(dow from h.day) = extract(dow from v_d) group by h.day),
             pool as (select s.day from same s where s.is_holiday = (not exists (select 1 from same o where not o.is_holiday)))
        select array_agg(q.day order by q.day) into v_used
          from (select p.day from pool p where p.day > (select max(x.day) from pool x) - 91 order by p.day desc limit 8) q;
        if v_used is not null then v_basis := case when sched_holiday(v_used[1]) is null then 'weekdays' else 'holidays_only' end; end if;
      end if;
      if v_used is null then
        v_days := v_days || jsonb_build_array(jsonb_build_object('day', v_d, 'weekday', extract(dow from v_d)::int, 'holiday', v_hol, 'n_days', 0,
          'based_on', '[]'::jsonb, 'basis', null, 'hours', '[]'::jsonb, 'checks', null, 'sales', null));
      else
        v_n := cardinality(v_used);
        select coalesce(jsonb_agg(jsonb_build_object('hour', q.hour, 'checks', q.c, 'sales', q.a) order by q.hour), '[]'::jsonb), sum(q.c), sum(q.a) into v_hrs, v_c, v_s
          from (select h.hour, round(sum(coalesce(h.checks, 0))::numeric / v_n, 2) c, round(sum(coalesce(h.amount, 0)) / v_n, 2) a
                from ct_hours_day h where h.location_code = p_store and h.day = any(v_used) group by h.hour) q;
        v_days := v_days || jsonb_build_array(jsonb_build_object('day', v_d, 'weekday', extract(dow from v_d)::int, 'holiday', v_hol, 'n_days', v_n,
          'based_on', to_jsonb(v_used), 'basis', v_basis, 'hours', v_hrs, 'checks', v_c, 'sales', v_s));
      end if;
    end loop;
    for i in 0..6 loop
      v_d := p_week + i - 364;
      if v_d < v_today then
        select sum(coalesce(h.checks, 0)), sum(coalesce(h.amount, 0)), count(*) into v_c, v_s, v_n from ct_hours_day h where h.location_code = p_store and h.day = v_d;
        if v_n = 0 then
          v_c := null; v_s := null;
          select s.net into v_s from ct_sales_day s where s.location_code = p_store and s.day = v_d;
        end if;
        if v_c is not null or v_s is not null then
          v_last := v_last || jsonb_build_array(jsonb_build_object('day', v_d, 'weekday', extract(dow from v_d)::int, 'holiday', sched_holiday(v_d), 'checks', v_c, 'sales', round(v_s, 2)));
        end if;
      end if;
    end loop;
  end if;
  select max(b.day) into v_to from ct_labor_day b
    where b.location_code = p_store and b.day < v_today and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0 and b.cost > 0;
  if v_to is not null then
    select jsonb_build_object('hourly', round(sum(b.cost) / sum(coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0)), 2), 'from', min(b.day), 'to', max(b.day), 'days', count(*)) into v_rate
      from ct_labor_day b
      where b.location_code = p_store and b.day between v_to - 27 and v_to and coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0) > 0 and b.cost > 0;
    select case when count(*) = 0 then null else jsonb_build_object(
        'checks_per_labor_hour', round(sum(h.c) / sum(b.hrs), 2), 'sales_per_labor_hour', round(sum(h.a) / sum(b.hrs), 2),
        'labor_share', round(100 * sum(b.cost) / nullif(sum(h.a), 0), 1), 'from', min(b.day), 'to', max(b.day), 'days', count(*)) end into v_usual
      from (select l.day, coalesce(l.reg_hours, 0) + coalesce(l.ot_hours, 0) hrs, l.cost from ct_labor_day l
            where l.location_code = p_store and l.day between v_to - 27 and v_to and coalesce(l.reg_hours, 0) + coalesce(l.ot_hours, 0) > 0 and l.cost > 0) b
      join (select x.day, sum(coalesce(x.checks, 0))::numeric c, sum(coalesce(x.amount, 0)) a from ct_hours_day x
            where x.location_code = p_store and x.day between v_to - 27 and v_to group by x.day) h on h.day = b.day;
  end if;
  return jsonb_build_object('allowed', true, 'store', p_store, 'week', p_week, 'days', v_days, 'last_year', v_last, 'rate', v_rate, 'usual', v_usual);
end $$;

-- What was worked and sold on the days of that week that are over and on file. Store totals only: hours clocked, how many of them
-- were overtime, what they cost, net sales and transactions. A part that is not on file for a day comes back null; a day with nothing is left out.
create or replace function public.dunkin_schedule_actual(p_store text, p_week date) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_today date := (now() at time zone 'America/Chicago')::date; v_days jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select coalesce(jsonb_agg(jsonb_build_object('day', x.day,
           'clocked_hours', case when b.day is not null then round(coalesce(b.reg_hours, 0) + coalesce(b.ot_hours, 0), 2) end,
           'overtime_hours', case when b.day is not null then round(coalesce(b.ot_hours, 0), 2) end,
           'cost', round(b.cost, 2), 'net', round(coalesce(s.net, h.a), 2), 'checks', h.c) order by x.day), '[]'::jsonb) into v_days
    from (select p_week + g as day from generate_series(0, 6) g) x
    left join ct_labor_day b on b.location_code = p_store and b.day = x.day
    left join ct_sales_day s on s.location_code = p_store and s.day = x.day
    left join lateral (select sum(coalesce(t.checks, 0)) c, sum(coalesce(t.amount, 0)) a, count(*) n from ct_hours_day t where t.location_code = p_store and t.day = x.day) h on true
    where x.day < v_today and (b.day is not null or s.day is not null or h.n > 0);
  return jsonb_build_object('allowed', true, 'store', p_store, 'week', p_week, 'days', v_days);
end $$;

-- One store's roster, exactly as it was saved. A store nobody has saved comes back with no people, no settings and no date.
-- Only the row of the store asked for is ever read.
create or replace function public.dunkin_roster_get(p_store text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select jsonb_build_object('allowed', true, 'store', t.location_code, 'people', t.people, 'settings', t.settings, 'updated_at', t.updated_at) into r
    from schedule_rosters t where t.location_code = p_store;
  return coalesce(r, jsonb_build_object('allowed', true, 'store', p_store, 'people', '[]'::jsonb, 'settings', '{}'::jsonb, 'updated_at', null));
end $$;

-- Save one store's roster: the whole list of people and the whole settings object, each replacing what was there.
-- The only write there is: insert that store's row, or replace that same row. why says what was wrong when nothing was saved.
--   people    at most 300, each as sched_person() describes, no id twice
--   settings  only these keys, each optional: checks_per_person_hour (a number above 0 and up to 1000),
--             roles (up to 30 texts of up to 40 characters), usual_week (up to 300 rows shaped like a saved schedule: a name and seven cells of text)
create or replace function public.dunkin_roster_save(p_store text, p_people jsonb, p_settings jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_people jsonb; v_n int; v_bad int; v_ids int; v jsonb; t timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_store is null or not exists (select 1 from ct_locations l where l.code = p_store) then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'store'); end if;

  if p_people is null or jsonb_typeof(p_people) <> 'array' or jsonb_array_length(p_people) > 300 or octet_length(p_people::text) > 1000000 then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'people');
  end if;
  select coalesce(jsonb_agg(q.p order by q.pos), '[]'::jsonb), count(*), count(*) filter (where q.p is null), count(distinct q.p ->> 'id') into v_people, v_n, v_bad, v_ids
    from (select sched_person(e.value) p, e.pos from jsonb_array_elements(p_people) with ordinality e(value, pos)) q;
  if v_bad > 0 or v_ids <> v_n then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'people'); end if;

  if p_settings is null or jsonb_typeof(p_settings) <> 'object' or octet_length(p_settings::text) > 300000 then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings');
  end if;
  if exists (select 1 from jsonb_object_keys(p_settings) k where k not in ('checks_per_person_hour', 'roles', 'usual_week')) then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings');
  end if;
  v := p_settings -> 'checks_per_person_hour';
  if v is not null and jsonb_typeof(v) <> 'null' then
    if jsonb_typeof(v) <> 'number' then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings'); end if;
    if (v #>> '{}')::numeric <= 0 or (v #>> '{}')::numeric > 1000 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings'); end if;
  end if;
  v := p_settings -> 'roles';
  if v is not null and jsonb_typeof(v) <> 'null' then
    if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 30 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings'); end if;
    if exists (select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) <> 'string' or length(x #>> '{}') > 40) then
      return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings');
    end if;
  end if;
  v := p_settings -> 'usual_week';
  if v is not null and jsonb_typeof(v) <> 'null' then
    if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 300 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings'); end if;
    -- every row is a name and seven cells of text, the same as a saved schedule
    if exists (select 1 from jsonb_array_elements(v) e where
        case when jsonb_typeof(e) <> 'object' then true
             when jsonb_typeof(e -> 'n') is distinct from 'string' then true
             when jsonb_typeof(e -> 'c') is distinct from 'array' then true
             when jsonb_array_length(e -> 'c') <> 7 then true
             else exists (select 1 from jsonb_array_elements(e -> 'c') x where jsonb_typeof(x) <> 'string') end) then
      return jsonb_build_object('allowed', true, 'saved', false, 'why', 'settings');
    end if;
  end if;

  insert into schedule_rosters as r (location_code, people, settings, updated_at, updated_by) values (p_store, v_people, p_settings, now(), auth.uid())
    on conflict (location_code) do update set people = excluded.people, settings = excluded.settings, updated_at = excluded.updated_at, updated_by = excluded.updated_by
    returning r.updated_at into t;
  return jsonb_build_object('allowed', true, 'saved', true, 'people', v_n, 'updated_at', t);
end $$;

revoke all on function public.sched_holiday(date) from public, anon, authenticated;
revoke all on function public.sched_person(jsonb) from public, anon, authenticated;
revoke all on function public.dunkin_schedule_demand(text, date) from public, anon;
revoke all on function public.dunkin_schedule_actual(text, date) from public, anon;
revoke all on function public.dunkin_roster_get(text) from public, anon;
revoke all on function public.dunkin_roster_save(text, jsonb, jsonb) from public, anon;
grant execute on function public.dunkin_schedule_demand(text, date) to authenticated;
grant execute on function public.dunkin_schedule_actual(text, date) to authenticated;
grant execute on function public.dunkin_roster_get(text) to authenticated;
grant execute on function public.dunkin_roster_save(text, jsonb, jsonb) to authenticated;
