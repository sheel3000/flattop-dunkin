-- To do: visits slipping, now that the finding leaves out stores still settling in. One store at a time, and only when it lost at least 8 points more than the middle store in the same state and hours.
-- A store that lost them to a sister store that opened nearby is left out: standing in it wouldn't tell anybody anything
create or replace function public.todo_visits() returns table (code text, v numeric, middle numeric) language sql stable security definer set search_path to 'public' as $$
  with f as (select x.code, x.v from insight_answers a, finding_values('visits', a.answer) x where a.what = 'visits' and x.v is not null), m as (select percentile_cont(0.5) within group (order by f.v)::numeric v, count(*) n from f)
  select f.code, f.v, round(m.v, 1) from f, m where m.n >= 15 and f.v <= m.v - 8 and not exists (select 1 from insight_rows i where i.kind = 'opened' and i.code = f.code) $$;
revoke all on function public.todo_visits() from public, anon, authenticated;
create or replace function public.todo_finding_words(p_kind text, p_code text, p_base jsonb) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case p_kind when 'labor' then jsonb_build_object('title', 'Bring labor in line with stores that have the same visits', 'why', (p_base->>'claim') || '. Ask first if managers who cover other stores clock in here.', 'sure', 'estimated', 'sure_why', 'The smallest of four ways to measure it, for a year. Worth it only if the hours aren''t really needed there.')
    when 'visits' then jsonb_build_object('title', 'Stand in the store on a weekday from 9 to 2 and see why people stopped coming', 'why', (p_base->>'claim') || ', against a year ago.' || coalesce((select ' The middle store in the state is down ' || round(-x.middle) || '%.' from todo_visits() x where x.code = p_code and x.middle < 0), ''), 'sure', 'estimated', 'sure_why', 'Sales lost in those hours against a year ago, for a year at the same pace. Sales, not profit, and not all of it can come back.')
    else jsonb_build_object('title', coalesce(p_base->>'claim', 'A finding'), 'why', null, 'sure', 'estimated', 'sure_why', 'See the finding for how it was worked out.') end || jsonb_build_object('link', '#/money/' || p_kind) $$;
do $do$
declare d text := pg_get_functiondef('public.todo_morning(date)'::regprocedure); a text := 'and not (r.finding = ''labor'' and'; b text := 'and (r.finding <> ''visits'' or i.claim like ''% on weekdays, 9 AM to 2 PM'' and i.code in (select v.code from todo_visits() v)) and not (r.finding = ''labor'' and';
begin
  if position(b in d) = 0 then if position(a in d) = 0 then raise exception 'todo_morning is not as expected'; end if; execute replace(d, a, b); end if;
end $do$;
update public.todo_rules set active = true, cap = 1, looks = 'A store that lost at least 8 points more of its weekday visits, 9 AM to 2 PM, than the middle store in its state. Stores with a new sister store nearby are left out', ends = 'The store drops off that finding' where rule = 'visits';
