-- Results, part 1: one row a morning and finding, so that what a finding said on a given day can still be read later. Additive: nothing here is ever taken away.
--   finding_days   day, kind, the last day the finding used (upto), the first day of its newest stretch (win), a print of the code that worked it out (rule),
--                  and rows: { store: [dollars a year or null, the finding's own number or null, 1 when it was listed] }. The store '' is the whole group.
--                  how: 'live' = kept that morning; 'again' = worked out later for that date from the same records (labor only, see finding_days_again).
-- About 30 KB a morning before packing. Read by dunkin_results() only.
create table if not exists public.finding_days (
  day date not null, kind text not null, upto date, win date, rule text not null, how text not null default 'live' check (how in ('live', 'again')), rows jsonb not null, made_at timestamptz not null default now(), primary key (day, kind));
alter table public.finding_days enable row level security; revoke all on public.finding_days from public, anon, authenticated;

-- The code behind a finding, as a short print: when it changes, a store that drops off the list may have been dropped by the new rule and not by anything at the store
create or replace function public.finding_rule(p_kind text) returns text language sql stable set search_path to 'public' as $$
  select md5(coalesce((select string_agg(p.prosrc, '|' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = case p_kind when 'opened' then 'insight_new_stores' else 'insight_' || p_kind end), '')
    || coalesce((select substring(p.prosrc from 'p_what = ''' || p_kind || '''.*?(?:elsif|end if;)') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'insight_rows_of'), '')) $$;

-- A finding's own number for every store it judged, listed or not, in the finding's own units. A kind that isn't here keeps its dollars only
create or replace function public.finding_values(p_kind text, j jsonb) returns table (code text, v numeric) language sql stable set search_path to 'public' as $$
  select e->>'code', (e->>'least')::numeric from jsonb_array_elements(case when p_kind in ('labor', 'bacon') then j->'stores' else '[]' end) e where e->>'least' is not null
  union all select e->>'code', (e->'last'->>'sales')::numeric from jsonb_array_elements(case when p_kind = 'hour' then j->'stores' else '[]' end) e where e->'last'->>'sales' is not null
  union all select e->>'code', round(100 * ((e->>'visits')::numeric / nullif((e->>'visits0')::numeric, 0) - 1), 1) from jsonb_array_elements(case when p_kind = 'visits' then coalesce(j->'block'->'by_store', '[]') else '[]' end) e
  union all select e->>'code', (e->>'recent')::numeric from jsonb_array_elements(case when p_kind = 'broke' then j->'stores' else '[]' end) e
  union all select e->>'code', (e->>'index')::numeric from jsonb_array_elements(case when p_kind = 'prices' then j->'stores' else '[]' end) e
  union all select e->>'code', (e->>'usd_year')::numeric from jsonb_array_elements(case when p_kind in ('use', 'orders') then j->'stores' else '[]' end) e
  union all select e->>'code', round(100 * (r->>2)::numeric / nullif((r->>1)::numeric, 0), 1) from jsonb_array_elements(case when p_kind = 'cash' then j->'stores' else '[]' end) e, jsonb_array_elements(e->'quarters') r where r->>0 = j->>'quarter'
  union all select '', (j->>'weeks_two')::numeric where p_kind = 'munchkins' and j->>'weeks_two' is not null
  union all select '', sum((e->>'year')::numeric) from jsonb_array_elements(case when p_kind = 'fees' then j->'kinds' else '[]' end) e where e->>'kind' in ('temp', 'fuel') having p_kind = 'fees' $$;

create or replace function public.finding_day_rows(p_kind text, j jsonb) returns jsonb language sql stable set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(x.code, jsonb_build_array(x.usd, x.v, x.on_list)), '{}'::jsonb) from
    (select coalesce(r.code, f.code) code, r.usd, f.v, (r.code is not null)::int on_list from (select q.code, max(q.usd) usd from insight_rows_of(p_kind, j) q group by 1) r full join (select f0.code, max(f0.v) v from finding_values(p_kind, j) f0 group by 1) f on f.code = r.code) x $$;
-- The newest stretch a finding reads starts here. Bacon and Should have used take the smaller of two stretches, so the newer one is enough to bring the number down
create or replace function public.finding_win(p_kind text, j jsonb) returns date language sql immutable set search_path to 'public' as $$
  select case p_kind when 'bacon' then (j->>'half')::date when 'use' then (j->>'mid')::date when 'prices' then (select min(d::date) from jsonb_array_elements_text(j->'days') d) when 'munchkins' then (j->>'base')::date else (j->>'from')::date end $$;
create or replace function public.finding_upto(p_kind text, j jsonb) returns date language sql immutable set search_path to 'public' as $$
  select case p_kind when 'prices' then (select max(d::date) from jsonb_array_elements_text(j->'days') d) when 'fees' then (j->>'last')::date else (j->>'to')::date end $$;

-- Once a morning, after the findings are worked out. Run again on the same day it takes the newer answer
create or replace function public.keep_finding_days() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_day date := (now() at time zone 'America/Chicago')::date; n int;
begin
  insert into finding_days (day, kind, upto, win, rule, rows) select v_day, a.what, finding_upto(a.what, a.answer), finding_win(a.what, a.answer), finding_rule(a.what), finding_day_rows(a.what, a.answer)
    from insight_answers a where a.what <> 'places' and not coalesce((a.answer->>'none')::boolean, false)
    on conflict (day, kind) do update set upto = excluded.upto, win = excluded.win, rule = excluded.rule, rows = excluded.rows, made_at = now() where finding_days.how = 'live';
  get diagnostics n = row_count;
  return jsonb_build_object('day', v_day, 'kinds', n);
end $$;

-- A day gone by, for labor only: it reads sales and clock-ins up to a date and nothing later, so the same records give the same answer today.
-- The others can't be redone honestly: they read the latest opening times, the latest prices or the book's last Saturday, or take no date
create or replace function public.finding_days_again(p_day date) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare j jsonb;
begin
  if p_day >= (now() at time zone 'America/Chicago')::date then return jsonb_build_object('why', 'not a past day'); end if;
  j := insight_labor(p_day - 1);
  if j->>'to' is null or (select count(*) from jsonb_array_elements(j->'stores') e where e->>'least' is not null) < 50 then return jsonb_build_object('day', p_day, 'why', 'too few stores had all four tests'); end if;
  insert into finding_days (day, kind, upto, win, rule, how, rows) values (p_day, 'labor', finding_upto('labor', j), finding_win('labor', j), finding_rule('labor'), 'again', finding_day_rows('labor', j)) on conflict do nothing;
  return jsonb_build_object('day', p_day, 'listed', (select count(*) from finding_days f, jsonb_each(f.rows) r where f.day = p_day and f.kind = 'labor' and r.key <> '' and (r.value->>2)::int = 1));
end $$;
revoke all on function public.finding_rule(text), public.finding_values(text, jsonb), public.finding_day_rows(text, jsonb), public.finding_win(text, jsonb), public.finding_upto(text, jsonb), public.keep_finding_days(), public.finding_days_again(date) from public, anon, authenticated;
