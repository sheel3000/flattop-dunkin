-- THE HISTORY LOAD WAITS AN HOUR AFTER A REFUSAL (Jan 1, 2027). Additive: one new table, two functions changed.
--
-- Crunchtime says "Not accepting requests until further notice" about once in a thousand requests or more, and has answered again later. Until now the
-- first one ended the load for the day. From here on:
--   * the first and the second in one day (Chicago): the load stops at once, sends nothing for a full hour, then goes on with the store it left open;
--   * the third in one day ends it. ct_history_go starts nothing again before the next day, and someone has to start it;
--   * a 429, or any other answer that is not 200 or 404, still ends it for the day the first time;
--   * the pace is the same as before, and the pause from 3:55 to 7:45 AM Central stays.
-- A load that was ended before this rule (ct_history_loads.refused_at) stays ended until the next day.
create table if not exists public.ct_history_refusals (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  load text not null,
  said text
);
alter table public.ct_history_refusals enable row level security;
revoke all on table public.ct_history_refusals from public, anon, authenticated;
comment on table public.ct_history_refusals is 'Each time Crunchtime refused a long load. The load waits an hour after one; the third in a day ends it. Service only.';

create or replace function public.ct_history_wait(p_now timestamptz default now())
returns text
language sql
stable security definer
set search_path to ''
as $function$
  with t as (select (p_now at time zone 'America/Chicago')::time as c, (p_now at time zone 'America/Chicago')::date - 1 as y),
  f as (select max(r.at) as at from public.ct_history_refusals r where r.at <= p_now)
  select case
    when t.c >= time '03:55' and t.c < time '07:45' then 'the morning read has the road until 7:45 AM Central'
    when f.at > p_now - interval '1 hour' then 'Crunchtime refused at ' || to_char(f.at at time zone 'America/Chicago', 'FMHH12:MI AM') || ': waits a full hour'
    when exists (select 1 from public.ct_night_queue q where q.status in ('waiting', 'sent')) then 'the morning queue has work'
    when t.c >= time '07:45' and exists (select 1 from public.ct_night_runs r where r.pass in ('six', 'seven') and r.day = t.y and r.stopped is not null) then 'stop: this morning''s read was stopped'
    when t.c >= time '07:45' and (select count(*) from public.ct_night_runs r where r.pass in ('six', 'seven') and r.day = t.y and r.finished_at is not null) < 2 then 'this morning''s read is not over'
  end from t, f
$function$;
revoke all on function public.ct_history_wait(timestamptz) from public, anon, authenticated;

-- ct_history_tick: changed in place, only where the text is exactly the one expected
do $do$
declare d text := pg_get_functiondef('public.ct_history_tick()'::regprocedure);
  was text := $$        v_refused := true; v_stop := 'Crunchtime refused: '$$;
  becomes text := $$        insert into public.ct_history_refusals (load, said) values (q.load, left((coalesce(a->'statuses', '{}'::jsonb))::text || ' ' || coalesce(a->>'said', ''), 240));
        -- "not accepting requests" the first or second time today: nothing is sent for an hour (ct_history_wait), then it goes on. Anything else, or the third: over for today
        v_refused := coalesce(a->>'said', '') not ilike '%not accepting%' or coalesce((a->>'limited')::integer, 0) > 0 or coalesce(a->'statuses', '{}'::jsonb) ? '429'
          or (select count(*) from public.ct_history_refusals r where (r.at at time zone 'America/Chicago')::date = (now() at time zone 'America/Chicago')::date) >= 3;
        if v_refused then v_stop := 'Crunchtime refused: '$$;
  tail_was text := $$ || ' ' || left(coalesce(a->>'said', ''), 160);
      elsif$$;
  tail_becomes text := $$ || ' ' || left(coalesce(a->>'said', ''), 160); end if;
      elsif$$;
begin
  if position('ct_history_refusals' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, was, ''))) <> length(was) or (length(d) - length(replace(d, tail_was, ''))) <> length(tail_was) then raise exception 'ct_history_tick is not the version expected'; end if;
  execute replace(replace(d, was, becomes), tail_was, tail_becomes);
end $do$;
