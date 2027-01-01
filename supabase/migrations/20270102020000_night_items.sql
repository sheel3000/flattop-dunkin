-- ITEMS EVERY MORNING, and the store list (Jan 1, 2027). Additive: nothing is deleted or dropped.
--
-- The morning read asked for yesterday's checks at every open store and kept only the hours. The same answer holds every item sold, so
-- from here on that step keeps both: item lines (ct_items_day) and hours (ct_hours_day). Not one request to Crunchtime more.
-- It stays where the hours were: after sales and labor, before the bills, so it never delays them.
--   cost, measured Jan 1, 2027 on the hours step: about 5.5 seconds a store, 5.3 minutes for every open store with two calls at once.
--   size: about 30,000 lines a day for every store, 174 bytes a line with its indexes: about 5 MB a day.
-- WHOLE OR NOT: a store's item lines for a day have to add up to its net sales within 1% (ct_items_off says which don't). Those stores are
--   asked again at seven, for yesterday and for the two days before it. The same for stores that were never answered on those days.
--   A line Crunchtime has taken off in the meantime stays on file (rows are only added or updated), so such a store may stay marked.
-- THE STORE LIST: the last call of the six o'clock pass is one request for the list of stores (crunchtime-pull, what: 'stores'). A store that
--   is new, closed or open again is kept in ct_location_changes, and the seven o'clock pass asks a new store for yesterday.
-- Needs crunchtime-pull version 10. ct_nightly and dunkin_ct_status start from the versions in the database on Jan 1, 2027.

-- The stores whose item lines for a day do not add up to their net sales within 1%. Service only.
create or replace function public.ct_items_off(p_day date)
returns table(location_code text, items numeric, net numeric)
language sql
stable security definer
set search_path to ''
as $function$
  select s.location_code, coalesce(i.a, 0), s.net
  from public.ct_sales_day s
  left join (select x.location_code, sum(x.amount) as a from public.ct_items_day x where x.day = p_day group by 1) i on i.location_code = s.location_code
  where s.day = p_day and s.location_code <> '000000' and s.net is not null
    and (i.location_code is not null or exists (select 1 from public.ct_history_log l where l.what = 'items' and l.day = p_day and l.location_code = s.location_code and l.status = 200))
    and abs(coalesce(i.a, 0) - s.net) > 0.01 * abs(s.net)
$function$;
revoke all on function public.ct_items_off(date) from public, anon, authenticated;
comment on function public.ct_items_off(date) is 'Stores whose item lines for a day do not add up to net sales within 1 percent. Service only.';

-- A store that is new, closed or open again, noted when the store list is read. Service only; members see it through dunkin_ct_status.
create table if not exists public.ct_location_changes (
  id bigint generated always as identity primary key,
  code text not null,
  what text not null check (what in ('new', 'closed', 'open again')),
  seen_at timestamptz not null default now()
);
alter table public.ct_location_changes enable row level security;
revoke all on table public.ct_location_changes from public, anon, authenticated;
comment on table public.ct_location_changes is 'One row each time the store list shows a store that is new, closed or open again. Service only.';

create or replace function public.ct_location_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.code = '000000' then return null; end if;
  if tg_op = 'INSERT' then
    if new.active then insert into public.ct_location_changes (code, what) values (new.code, 'new'); end if;
  elsif new.active is distinct from old.active then
    insert into public.ct_location_changes (code, what) values (new.code, case when new.active then 'open again' else 'closed' end);
  end if;
  return null;
end
$function$;
revoke all on function public.ct_location_change() from public, anon, authenticated;
create or replace trigger ct_location_change after insert or update of active on public.ct_locations for each row execute function public.ct_location_change();

CREATE OR REPLACE FUNCTION public.ct_nightly(p_pass text, p_force boolean DEFAULT false, p_day date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_now timestamp := now() at time zone 'America/Chicago';
  v_day date := coalesce(p_day, (now() at time zone 'America/Chicago')::date - 1);
  v_run text; v_stores text[]; v_half text[]; v_miss text[]; n integer; i integer; k integer := 0; d date; m date; f text;
  v_since timestamptz := date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago';   -- midnight in Chicago today
begin
  if p_pass is null or p_pass not in ('six', 'seven') then return jsonb_build_object('ok', false, 'why', 'pass must be six or seven'); end if;
  if not coalesce(p_force, false) and extract(hour from v_now)::integer <> (case p_pass when 'six' then 6 else 7 end) then
    return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'it is not that hour in Chicago');
  end if;
  if v_day >= v_now::date then return jsonb_build_object('ok', false, 'why', 'the day must be over in Chicago'); end if;
  -- wait for a tick that is at work: one that is just finding the queue empty would otherwise remove itself while these rows are
  -- being added, and they would wait for ever
  perform pg_advisory_xact_lock(74260110);
  if exists (select 1 from public.ct_night_queue where status in ('waiting', 'sent')) then perform public.ct_night_wake(); end if;   -- work but no tick: put it back
  v_run := v_day::text || ' ' || p_pass;
  if exists (select 1 from public.ct_night_runs x where x.run = v_run) then
    return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'this pass was already queued', 'run', v_run);
  end if;
  -- after a 429 nothing new is queued for six hours: someone looks first
  if exists (select 1 from public.ct_night_runs x where x.stopped like '%429%' and coalesce(x.finished_at, now()) > now() - interval '6 hours') then
    return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'a 429 stopped a run in the last six hours');
  end if;
  -- one nightly pass at a time: while an earlier one still has calls waiting or in flight, this one waits for the timer's next try
  if exists (select 1 from public.ct_night_queue y join public.ct_night_runs x on x.run = y.run where x.pass in ('six', 'seven') and y.status in ('waiting', 'sent')) then
    return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'an earlier pass is still at work');
  end if;
  select array_agg(l.code order by l.code) into v_stores from public.ct_locations l where l.active and l.code <> '000000';
  n := coalesce(cardinality(v_stores), 0);
  if n = 0 then return jsonb_build_object('ok', false, 'why', 'no open stores in ct_locations'); end if;
  insert into public.ct_night_runs (run, pass, day) values (v_run, p_pass, v_day);

  if p_pass = 'six' then
    -- yesterday, every open store, asked again whatever was asked before; each feed in two halves so that two can be in flight.
    -- items: the checks of the day, which fill the item lines and the hours in one read (the same requests the hours alone took)
    foreach f in array array['sales', 'labor', 'items'] loop
      for i in 0..1 loop
        v_half := case i when 0 then v_stores[1:(n + 1) / 2] else v_stores[(n + 1) / 2 + 1:n] end;
        continue when coalesce(cardinality(v_half), 0) = 0;
        insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-pull',
          case f when 'items' then jsonb_build_object('what', 'items', 'seconds', 45) else jsonb_build_object('what', f, 'seconds', 80) end
          || jsonb_build_object('day', v_day, 'stores', to_jsonb(v_half), 'again', true));
        k := k + 1;
      end loop;
    end loop;
    -- the bills with their lines: the month of yesterday, and the month before while bills for it still come in
    for m in select x.mm from (values (date_trunc('month', v_day)::date), ((date_trunc('month', v_day) - interval '1 month')::date)) x(mm)
             where x.mm = date_trunc('month', v_day)::date or extract(day from v_day) <= 7 order by 1 desc loop
      for i in 0..1 loop
        v_half := case i when 0 then v_stores[1:(n + 1) / 2] else v_stores[(n + 1) / 2 + 1:n] end;
        continue when coalesce(cardinality(v_half), 0) = 0;
        insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-more',
          jsonb_build_object('what', 'orders', 'month', to_char(m, 'YYYY-MM'), 'lines', true, 'seconds', 45, 'stores', to_jsonb(v_half), 'again', true));
        k := k + 1;
      end loop;
    end loop;
    -- last, the store list: one request, so that the seven o'clock pass already knows a store that is new
    insert into public.ct_night_queue (run, priority, fn, body, max_tries) values (v_run, 1, 'crunchtime-pull', jsonb_build_object('what', 'stores'), 2);
    k := k + 1;

  else
    -- 1. what yesterday still lacks: stores with no loaded answer for a feed (this also covers a six o'clock pass that was stopped)
    foreach f in array array['sales', 'labor', 'items'] loop
      select array_agg(s.code order by s.code) into v_miss from unnest(v_stores) s(code)
      where not exists (select 1 from public.ct_history_log l where l.day = v_day and l.location_code = s.code and l.status = 200 and l.what = f)
         or (f = 'items' and s.code in (select o.location_code from public.ct_items_off(v_day) o));   -- its lines don't add up to its net sales: once more
      if v_miss is not null then
        insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-pull',
          case f when 'items' then jsonb_build_object('what', 'items', 'seconds', 45) else jsonb_build_object('what', f, 'seconds', 80) end
          || jsonb_build_object('day', v_day, 'stores', to_jsonb(v_miss), 'again', true));
        k := k + 1;
      end if;
    end loop;
    -- the bills of yesterday's month for stores that were not answered since midnight
    m := date_trunc('month', v_day)::date;
    select array_agg(s.code order by s.code) into v_miss from unnest(v_stores) s(code)
    where not exists (select 1 from public.ct_history_log l where l.what = 'order_lines' and l.day = m and l.location_code = s.code
                        and l.status in (200, 404) and l.asked_at >= v_since);
    if v_miss is not null then
      insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-more',
        jsonb_build_object('what', 'orders', 'month', to_char(m, 'YYYY-MM'), 'lines', true, 'seconds', 45, 'stores', to_jsonb(v_miss), 'again', true));
      k := k + 1;
    end if;
    -- 2. sales and labor of the two days before yesterday, whole, once more (items only where they are missing or don't add up, step 3)
    foreach d in array array[v_day - 1, v_day - 2] loop
      foreach f in array array['sales', 'labor'] loop
        for i in 0..1 loop
          v_half := case i when 0 then v_stores[1:(n + 1) / 2] else v_stores[(n + 1) / 2 + 1:n] end;
          continue when coalesce(cardinality(v_half), 0) = 0;
          insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-pull',
            jsonb_build_object('what', f, 'seconds', 80, 'day', d, 'stores', to_jsonb(v_half), 'again', true));
          k := k + 1;
        end loop;
      end loop;
    end loop;
    -- 3. items of those two days: only the stores that were never answered, or whose lines don't add up to sales as corrected since
    foreach d in array array[v_day - 1, v_day - 2] loop
      select array_agg(s.code order by s.code) into v_miss from unnest(v_stores) s(code)
      where s.code in (select o.location_code from public.ct_items_off(d) o)
         or (not exists (select 1 from public.ct_history_log l where l.what = 'items' and l.day = d and l.location_code = s.code and l.status in (200, 404))
             and not exists (select 1 from public.ct_items_day i where i.day = d and i.location_code = s.code));
      if v_miss is not null then
        insert into public.ct_night_queue (run, priority, fn, body) values (v_run, 1, 'crunchtime-pull',
          jsonb_build_object('what', 'items', 'seconds', 45, 'day', d, 'stores', to_jsonb(v_miss), 'again', true));
        k := k + 1;
      end if;
    end loop;
  end if;

  perform public.ct_night_wake();
  return jsonb_build_object('ok', true, 'run', v_run, 'day', v_day, 'stores', n, 'calls_queued', k);
end
$function$;
revoke all on function public.ct_nightly(text, boolean, date) from public, anon, authenticated;

-- What changed in the answer: "yesterday" has a feed "items" ("loaded" are the stores whose lines add up, "off" those whose lines don't), a pass
-- can miss "items" or "stores" (the store list), and "store_list" says when the list was read, how many stores are open, what changed in the last 14 days and
-- which open stores the newest list leaves out.
CREATE OR REPLACE FUNCTION public.dunkin_ct_status()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when auth.uid() is null or not exists (select 1 from public.members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (
    with sw as (select count(*) = 2 as on_now from cron.job j where j.jobname in ('ct-night-six', 'ct-night-seven') and j.active),
    t as (select now() at time zone 'America/Chicago' as c),
    p as (
      select r.started_at, jsonb_build_object('pass', r.pass, 'day', r.day, 'started_at', r.started_at, 'finished_at', r.finished_at, 'minutes', r.summary->'minutes',
          'state', case when r.stopped is not null then 'stopped' when r.finished_at is null then 'running'
                        when (r.summary->>'left')::integer > 0 or (r.summary->>'calls_failed')::integer > 0 or r.summary->>'refreshed' = 'false' then 'partly' else 'good' end,
          'why', r.stopped, 'asked', r.summary->'asked', 'got', r.summary->'got', 'nothing_there', r.summary->'empty', 'tables_ok', r.summary->'refreshed',
          'missing', (select coalesce(jsonb_agg(jsonb_build_object('what', z.what, 'for', z.d, 'stores', z.n) order by z.d desc, z.what), '[]'::jsonb) from (
              select case when q.body->>'what' = 'items' and q.body->>'only' = 'hours' then 'hours' when q.body->>'what' = 'orders' then 'bills' else q.body->>'what' end as what, coalesce(q.body->>'day', q.body->>'month', r.day::text) as d,
                     sum(coalesce(q.left_open, jsonb_array_length(q.body->'stores'), 1)) as n
              from public.ct_night_queue q where q.run = r.run and q.status in ('failed', 'stopped') group by 1, 2) z where z.n > 0)) as j
      from public.ct_night_runs r where r.pass in ('six', 'seven') order by r.started_at desc limit 14),
    st as (select l.code from public.ct_locations l where l.active and l.code <> '000000'),
    off as (select o.location_code as code from t, public.ct_items_off(t.c::date - 1) o),
    sl as (select max(l.loaded_at) as at from public.ct_locations l where l.code <> '000000')
    select jsonb_build_object('allowed', true, 'switched_on', (select on_now from sw),
      'late', (select on_now from sw) and (select c::time >= time '06:30' from t)
              and not exists (select 1 from public.ct_night_runs r, t where r.pass = 'six' and r.day = t.c::date - 1),
      'last', (select j from p order by started_at desc limit 1),
      'passes', (select coalesce(jsonb_agg(j order by started_at desc), '[]'::jsonb) from p),
      'yesterday', jsonb_build_object('day', (select c::date - 1 from t), 'stores', (select count(*) from st),
        'feeds', (select jsonb_agg(jsonb_build_object('what', f.what, 'loaded', f.ok, 'nothing_there', f.none, 'missing', f.n - f.ok - f.none - f.off) || case f.what when 'items' then jsonb_build_object('off', f.off) else '{}'::jsonb end order by f.o) from (
            select w.what, w.o, count(*) as n, count(*) filter (where a.s = 200 and not (w.what = 'items' and st.code in (select off.code from off))) as ok, count(*) filter (where a.s = 200 and w.what = 'items' and st.code in (select off.code from off)) as off, count(*) filter (where a.s = 404) as none
            from (values ('sales', array['sales'], 1), ('labor', array['labor'], 2), ('items', array['items'], 3), ('hours', array['hours', 'items'], 4)) w(what, feeds, o) cross join st
            left join lateral (select min(l.status) as s from public.ct_history_log l, t where l.day = t.c::date - 1 and l.location_code = st.code and l.what = any (w.feeds) and l.status in (200, 404)) a on true
            group by w.what, w.o) f)),
      'store_list', jsonb_build_object('read_at', (select at from sl), 'open', (select count(*) from st),
        'changes', (select coalesce(jsonb_agg(jsonb_build_object('what', x.what, 'store', public.insight_name(x.code), 'on', (x.seen_at at time zone 'America/Chicago')::date) order by x.seen_at desc), '[]'::jsonb)
                    from (select * from public.ct_location_changes c where c.seen_at > now() - interval '14 days' order by c.seen_at desc limit 20) x),
        'not_listed', (select coalesce(jsonb_agg(public.insight_name(l.code) order by l.code), '[]'::jsonb) from public.ct_locations l, sl where l.active and l.code <> '000000' and l.loaded_at < sl.at - interval '1 hour'))))
  end
$function$;
revoke all on function public.dunkin_ct_status() from public, anon;
grant execute on function public.dunkin_ct_status() to authenticated;
