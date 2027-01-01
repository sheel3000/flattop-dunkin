-- Sales and checks by hour of the day over any stretch, for every store, a state's or one: the average of a store's day, so stretches and stores with more or fewer days on file can be held side by side.
-- "rows" is [hour, dollars, checks] over the whole stretch; "week" is [weekday 1 (Monday) to 7, hour, dollars, checks]. Divide by store_days (or week_days of that weekday) for a store's average day.
-- New function; nothing else changes. Hours are on file for fewer days than sales: "days" says how many.
create or replace function public.dunkin_period_hours(p_from date, p_to date, p_codes text[] default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' as $function$
declare v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then return jsonb_build_object('allowed', true, 'error', 'a first and a last day are needed, at most three years apart'); end if;
  with h as materialized (select h.location_code c, h.day, h.hour, h.amount::float8 a, h.checks::float8 k, extract(isodow from h.day)::int w from ct_hours_day h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day between p_from and p_to and (p_codes is null or h.location_code = any (p_codes))),
  g as materialized (select w, hour, sum(a) a, sum(k) k from h group by 1, 2), s as materialized (select c, day, max(w) w from h group by 1, 2)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'days', (select count(distinct day) from s), 'stores', (select count(distinct c) from s), 'store_days', (select count(*) from s),
    'week_days', (select coalesce(jsonb_object_agg(w, n), '{}'::jsonb) from (select w, count(*) n from s group by 1) q), 'first', (select min(day) from s), 'last', (select max(day) from s),
    'rows', (select coalesce(jsonb_agg(jsonb_build_array(hour, round(a::numeric, 2), k) order by hour), '[]'::jsonb) from (select hour, sum(a) a, sum(k) k from g group by 1) q),
    'week', (select coalesce(jsonb_agg(jsonb_build_array(w, hour, round(a::numeric, 2), k) order by w, hour), '[]'::jsonb) from g)) into v_out;
  return v_out;
end $function$;
comment on function public.dunkin_period_hours(date, date, text[]) is 'Members only: sales and checks by hour of the day, and by weekday and hour, over any stretch.';
revoke all on function public.dunkin_period_hours(date, date, text[]) from public, anon;
grant execute on function public.dunkin_period_hours(date, date, text[]) to authenticated, service_role;
