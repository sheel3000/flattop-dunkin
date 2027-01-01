-- NOT APPLIED. Job C: what stores record as waste in Oracle. Adds only; deletes nothing. Needs orc_night.sql (orc_night_add) first.
-- The reports (library read Jan 1, 2027; all three open to this login, none of them on the legacy address):
--   330    Menu Item Waste              "Waste count and amount by menu item and price level"                 <- the one that is read
--   13320  Menu Item Waste Detail       "... by menu item and price level detail report"                      <- looked at once, only if 330 has rows
--   335    Menu Item Waste by Location  "Waste count and amount by location and employee"                     <- NOT used: it splits by employee
-- Already known: 335 was asked twice (the day of Dec 31, 2026, and the year to date, all stores) and both times Oracle said
-- "No information is available for the selected range". So the likely end of this job is "no store records waste in Oracle".
-- No column for who entered it exists here, and an answer with an employee column is not read at all.

create table if not exists public.orc_waste (
  location_code text not null, day date not null, through date not null,          -- one business day when both are the same
  item text not null, price_level text not null default '', reason text not null default '',   -- reason only if Oracle gives a column of that name
  item_group text, count numeric, amount numeric, read_at timestamptz not null,
  primary key (location_code, day, through, item, price_level, reason));
alter table public.orc_waste enable row level security;
comment on table public.orc_waste is 'Waste recorded at the register, by store and menu item, from Oracle report 330. A row belongs to the newest read only when its read_at equals that of orc_waste_read for the same store and dates.';

create table if not exists public.orc_waste_read (
  pull_id bigint not null, n int not null, location_code text not null,            -- 'all' = every store together
  day date not null, through date not null, answer text not null check (answer in ('rows', 'nothing recorded', 'not read')),
  count numeric, amount numeric, note text, read_at timestamptz not null, primary key (pull_id, n));
alter table public.orc_waste_read enable row level security;
comment on table public.orc_waste_read is 'Every waste question asked of Oracle and what came back, so that "nothing recorded" is never mixed up with "not asked" or "could not be read".';

-- Files the kept answers (raw_pulls, what orc_waste). The names of the columns are not known until a store has waste, so they are
-- found by their heading, and an answer is only filed when its lines add up to Oracle's own total. Anything else is noted as "not read"
-- with its headings (never its lines). p_item_level = at which level under Total the menu item stands (empty = the lowest).
create or replace function public.orc_waste_refresh(p_all boolean default false, p_item_level int default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; f jsonb; h jsonb; kc text; ka text; kr text; m text[]; ok boolean; v_note text; tc numeric; ta numeric; sc numeric; sa numeric; n_rows int := 0; n_empty int := 0; n_not int := 0; k int;
begin
  for a in select p.id, t.n, p.pulled_at at, t.v->>'sent' sent, t.v->>'text' txt from raw_pulls p, jsonb_array_elements(p.body->'texts') with ordinality t(v, n)
           where p.site = 'oracle' and p.what = 'orc_waste' and t.v->>'sent' ~ 'selectionSystemTypes":\[""\]' and left(t.v->>'text', 1) = '{' and right(t.v->>'text', 1) = '}'
             and (p_all or not exists (select 1 from orc_waste_read w where w.pull_id = p.id and w.n = t.n)) order by p.id, t.n loop
    m := regexp_match(a.sent, 'selectionValues":\[\["(\d{4}-\d{2}-\d{2})(?:\*(\d{4}-\d{2}-\d{2}))?"\]\]'); continue when m is null;
    m[2] := coalesce(m[2], m[1]); continue when m[2]::date >= (a.at at time zone 'America/Chicago')::date;      -- an unfinished day is never filed
    declare code text := case when a.sent ~ 'locationIdList":\[\["All"\]\]' then 'all' else (select l.location_code from orc_locations l where l.location_id::text = substring(a.sent from 'locationIdList":\[\["(\d+)"\]\]')) end; j jsonb := a.txt::jsonb;
    begin
      continue when code is null;
      ok := false; v_note := null; tc := null; ta := null;
      if j->>'reportMsg' ~* 'no information' then
        insert into orc_waste_read values (a.id, a.n, code, m[1]::date, m[2]::date, 'nothing recorded', null, null, null, a.at) on conflict (pull_id, n) do nothing; n_empty := n_empty + 1; continue;
      end if;
      select x into f from jsonb_array_elements(coalesce(j->'topicReport', '[]'::jsonb)) x where x->>'typeProperty' = 'table' and jsonb_typeof(x->'data'->'tableHeader') = 'object' limit 1;
      if f is null then v_note := 'no table in the answer';
      else
        h := f->'data'->'tableHeader';
        select min(e.key) filter (where e.value ~* '(count|quantity|qty)$'), min(e.key) filter (where e.value ~* '(amount|dollars|value)$' and e.value !~* 'average'), min(e.key) filter (where e.value ~* 'reason') into kc, ka, kr from jsonb_each_text(h) e where e.key ~ '^col-\d+$' and e.key <> 'col-0';
        if exists (select 1 from jsonb_each_text(h) e where e.key ~ '^col-\d+$' and e.value ~* 'employee|cashier|server|entered by|\muser\M') then v_note := 'split by employee: not read';
        elsif kc is null or ka is null or (select count(*) from jsonb_each_text(h) e where e.key ~ '^col-[1-9]\d*$' and e.value ~* '(count|quantity|qty)$') <> 1 or (select count(*) from jsonb_each_text(h) e where e.key ~ '^col-[1-9]\d*$' and e.value ~* '(amount|dollars|value)$' and e.value !~* 'average') <> 1 then
          v_note := 'headings not understood: ' || left((select string_agg(e.value, ' | ' order by e.key) from jsonb_each_text(h) e where e.key ~ '^col-\d+$'), 250);
        else
          create temp table if not exists _w (path text[], c numeric, d numeric, reason text, leaf boolean, lvl int) on commit drop; truncate _w;
          with recursive tree as (select 0 lvl, array[]::text[] path, x from jsonb_array_elements(coalesce(f->'data'->'rawData', '[]'::jsonb)) x
                                  union all select t.lvl + 1, t.path || coalesce(nullif(btrim(c->'attr'->>'col-0'), ''), 'Not named'), c from tree t, jsonb_array_elements(coalesce(t.x->'children', '[]'::jsonb)) c where t.lvl < 6)
          insert into _w select path, orc_num(x->'attr'->>kc), orc_num(x->'attr'->>ka), coalesce(btrim(x->'attr'->>kr), ''), jsonb_array_length(coalesce(x->'children', '[]'::jsonb)) = 0, lvl from tree;
          select sum(w.c), sum(w.d) into tc, ta from _w w where w.lvl = 0;
          select sum(w.c), sum(w.d) into sc, sa from _w w where w.leaf and w.lvl > 0;
          ok := abs(coalesce(tc, 0) - coalesce(sc, 0)) < 0.01 and abs(coalesce(ta, 0) - coalesce(sa, 0)) < 0.05 and sc is not null;
          if not ok then v_note := 'the lines do not add up to Oracle''s total'; end if;
        end if;
      end if;
      insert into orc_waste_read values (a.id, a.n, code, m[1]::date, m[2]::date, case when ok then 'rows' else 'not read' end, tc, abs(ta), v_note, a.at)
        on conflict (pull_id, n) do update set answer = excluded.answer, count = excluded.count, amount = excluded.amount, note = excluded.note;
      if not ok then n_not := n_not + 1; continue; end if;
      if code <> 'all' then
        insert into orc_waste (location_code, day, through, item, price_level, reason, item_group, count, amount, read_at)
        select code, m[1]::date, m[2]::date, w.path[coalesce(least(p_item_level, w.lvl), w.lvl)], coalesce(array_to_string(w.path[coalesce(least(p_item_level, w.lvl), w.lvl) + 1:], ' / '), ''), w.reason,
               min(nullif(array_to_string(w.path[:coalesce(least(p_item_level, w.lvl), w.lvl) - 1], ' / '), '')), sum(w.c), abs(sum(w.d)), a.at
        from _w w where w.leaf and w.lvl > 0 group by 4, 5, 6
        on conflict (location_code, day, through, item, price_level, reason) do update set item_group = excluded.item_group, count = excluded.count, amount = excluded.amount, read_at = excluded.read_at where excluded.read_at >= orc_waste.read_at;
        get diagnostics k = row_count; n_rows := n_rows + k;
      end if;
    end;
  end loop;
  return jsonb_build_object('rows', n_rows, 'nothing_recorded', n_empty, 'not_read', n_not, 'notes', (select jsonb_agg(distinct note) from orc_waste_read where answer = 'not read'));
end $$;
revoke all on function public.orc_waste_refresh(boolean, int) from public, anon, authenticated;

-- Adds the looks: one request a store for the dates (up to 31 days in one request), ten stores a look (what fits in one look's time at 9 seconds a store). No stores = all stores together in one request.
create or replace function public.orc_waste_plan(p_from date, p_to date, p_locations text[] default null, p_report int default 330) returns int language plpgsql security definer set search_path to 'public' as $$
declare i int := 1; n int := 0; part text[]; ask jsonb;
begin
  if p_report not in (330, 13320) then raise exception 'only reports 330 and 13320 (335 splits by employee)'; end if;
  if p_to < p_from or p_to - p_from > 30 or p_to >= (now() at time zone 'America/Chicago')::date then raise exception 'finished days only, at most 31 in one request'; end if;
  loop
    part := p_locations[i:i + 9]; exit when p_locations is not null and coalesce(cardinality(part), 0) = 0;
    ask := jsonb_build_object('dates', jsonb_build_array(p_from || '..' || p_to), 'type', 2, 'system', '', 'span', 'star', 'partial', true, 'pause', 2500, 'margin', 1.2, 'max', 2);
    if p_locations is not null then ask := ask || jsonb_build_object('locations', to_jsonb(part), 'each_location', true); end if;
    perform orc_night_add('waste ' || p_report || ' ' || p_from || ' to ' || p_to || coalesce(', ' || cardinality(part) || ' stores', ', all stores'),
      jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_waste', 'urls', jsonb_build_array('https://simphony-home.dunk.oraclerestaurants.com/portal/?root=reports&reports=myReports&myReports=reportGroup&reportGroup=' || p_report),
        'values', jsonb_build_array('reports/generate'), 'settle', 6000, 'ask_again', ask), 'orc_waste_refresh');
    n := n + 1; i := i + 10; exit when p_locations is null;
  end loop;
  return n;
end $$;
revoke all on function public.orc_waste_plan(date, date, text[], int) from public, anon, authenticated;

-- THE TEST PLAN (each line only if the one before it found something; then select public.orc_night_tick(true); once a minute until done)
--   0. All stores, December 2026, one request. Empty = no store recorded any waste in December: stop here, say so, load nothing.
--        select public.orc_waste_plan('2026-12-01', '2026-12-31');
--   1. Five stores, one day, five requests. Look at the headings and at which level the menu item stands (p_item_level).
--        select public.orc_waste_plan('2026-12-30', '2026-12-30', (select array_agg(location_id::text) from (select location_id from orc_locations order by location_id limit 5) x));
--   2. Every store, that day: 107 requests, 11 looks, about 25 minutes, two sign-ins. How many stores have anything at all?
--   3. Every store, December as one range: 107 requests, the same cost. Day by day only for the stores that do record waste.
--   Before anything is shown: how many stores, how many days, and is the same item always the one recorded.
