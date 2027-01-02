-- dunkin_profit again: two of its names were also columns of a list inside it, so it could not answer. Same answer as written in 20270102230500.
create or replace function public.dunkin_profit(p_from date, p_to date, p_prev_from date, p_prev_to date, p_year_from date, p_year_to date, p_codes text[] default null) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare r jsonb := '{}'; v_k text; v_a date; v_z date; v_f0 date; v_l0 date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then return jsonb_build_object('allowed', true, 'error', 'a first and a last day are needed'); end if;
  select min(day) into v_f0 from ct_food_day where bills > 0; select min(day) into v_l0 from ct_labor_day where cost > 0;
  for v_k, v_a, v_z in values ('cur', p_from, p_to), ('prev', p_prev_from, p_prev_to), ('year', p_year_from, p_year_to) loop
    -- a stretch that starts before the bills or the clock-ins do would read as all profit
    r := r || jsonb_build_object(v_k, case when v_a < greatest(v_f0, v_l0) then null else (select coalesce(jsonb_agg(jsonb_build_array(x.c, x.net, x.days, x.food, x.paper, x.bills, x.labor, x.labor_days, x.drops, x.apps) order by x.c), '[]'::jsonb) from profit_sums(v_a, v_z, p_codes) x) end);
  end loop;
  return jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'first', greatest(v_f0, v_l0), 'last_bill', (select max(f.day) from ct_food_day f where f.bills > 0),
    'apps', (select coalesce(jsonb_agg(jsonb_build_array(x.app, x.d0, x.d1) order by x.app), '[]'::jsonb) from (select s.app, min(s.paid_on) d0, max(s.paid_on) d1 from delivery_statements s group by 1) x)) || r;
end $fn$;
