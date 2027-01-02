-- DONUT HOURS FOR DAYS ALREADY READ, WITHOUT WRITING THE ITEM LINES AGAIN (Jan 1, 2027). Additive: two functions changed.
-- Asking the checks of a day once more would write every item line again and leave as much dead space behind, about 50 KB a store-day. The stores
-- whose items are on file are now asked with only: "hours": the same requests, but only the hours, the add-on totals and the donut lines are
-- written, about 10 KB a store-day. Stores without items on a day get a call of their own, which keeps the items too.
do $do$
declare d text := pg_get_functiondef('public.ct_history_tick()'::regprocedure);
  was text := $$where l.what = 'items' and l.day = (q.body->>'day')::date$$;
  becomes text := $$where l.what = coalesce(a->>'noted_as', 'items') and l.day = (q.body->>'day')::date$$;
begin
  if position(becomes in d) > 0 then return; end if;
  if (length(d) - length(replace(d, was, ''))) <> length(was) then raise exception 'ct_history_tick is not the version expected'; end if;
  execute replace(d, was, becomes);
end $do$;

create or replace function public.ct_history_plan_hours(p_first date, p_last date)
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  with s as (select distinct d.location_code as c from public.donut_register_days d join public.ct_locations l on l.code = d.location_code and l.active),
  w as (select x.d::date as d, s.c, exists (select 1 from public.ct_items_day i where i.location_code = s.c and i.day = x.d::date) as has from generate_series(p_first, p_last, interval '1 day') x(d) cross join s
        where not exists (select 1 from public.ct_donut_hours h where h.day = x.d::date and h.location_code = s.c)
          and not exists (select 1 from public.ct_history_log l where l.what in ('items', 'hours') and l.day = x.d::date and l.location_code = s.c and l.status = 404)),
  m as (select w.d, w.has, jsonb_agg(w.c order by w.c) as stores from w group by 1, 2)
  select public.ct_history_add('donut hours ' || p_first || ' to ' || p_last, (select jsonb_agg(jsonb_build_object('what', 'items', 'day', m.d, 'stores', m.stores, 'seconds', 45, 'addons', true, 'again', true)
    || case when m.has then '{"only": "hours"}'::jsonb else '{}'::jsonb end order by m.d desc, m.has) from m))
$function$;
revoke all on function public.ct_history_plan_hours(date, date) from public, anon, authenticated;
