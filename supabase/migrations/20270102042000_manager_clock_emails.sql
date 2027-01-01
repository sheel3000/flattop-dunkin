-- The two emails read labor as the site does: without the manager clock that never stops, until payroll says the hours are paid (20270102040000_manager_clock.sql).
-- Each function is taken from the database as it is and only its labor read changes, so nothing else in it moves. Which states send overtime, and the last day on file, stay as Crunchtime sent them.
-- New in the answers, for the email to say so: labor.clock (daily) and week.labor.clock (weekly), null when nothing was taken out; and clock = true on an overtime or store row it touches.
-- Also: the most hours a week the payroll answers accept for one store goes by the same labor. This sends nothing and turns nothing on.

-- What was taken out between two days, and at which stores. The days it is compared with count for the stores, not for the amounts
create or replace function public.clock_out(p_a date, p_z date, p_was_a date, p_was_z date) returns jsonb language sql stable set search_path = public as $fn$
  select case when count(*) > 0 then jsonb_build_object('stores', jsonb_agg(jsonb_build_object('name', l.name, 'city', l.city) order by l.code), 'hours', round(sum(x.h), 1), 'ot', round(sum(x.o), 1), 'cost', round(sum(x.y), 2), 'confirmed', bool_and(x.paid is not distinct from 'not_paid')) end
    from (select d.location_code c, s.paid, coalesce(sum(d.hours) filter (where d.day between p_a and p_z), 0) h, coalesce(sum(d.ot) filter (where d.day between p_a and p_z), 0) o, coalesce(sum(d.cost) filter (where d.day between p_a and p_z), 0) y
            from labor_clock_days d join labor_clock_state s on s.code = d.location_code where d.hours > 0 and s.paid is distinct from 'paid' and (d.day between p_a and p_z or d.day between p_was_a and p_was_z) group by 1, 2) x join ct_locations l on l.code = x.c $fn$;
revoke all on function public.clock_out(date, date, date, date) from public, anon, authenticated;

do $do$
declare d text; r record;
begin
  for r in select * from (values
    (1, 'public.email_daily_data(date)', 'from ct_labor_day b cross join v left join nm', 'from ct_labor_used b cross join v left join nm'),
    (2, 'public.email_daily_data(date)', '''prev_stores'', (select count(*) from lp),', '''clock'', clock_out(v.d, v.d, v.d - 7, v.d - 7), ''prev_stores'', (select count(*) from lp),'),
    (3, 'public.email_daily_data(date)', '''ot'', round(q.ot, 1), ''hours'', round(q.hours, 1))', '''ot'', round(q.ot, 1), ''hours'', round(q.hours, 1), ''clock'', clock_out(v.d, v.d, v.d, v.d)->''stores'' @> jsonb_build_array(jsonb_build_object(''name'', nm.name)))'),
    (4, 'public.email_weekly_data(date)', 'from ct_labor_day b cross join v left join nm', 'from ct_labor_used b cross join v left join nm'),
    (5, 'public.email_weekly_data(date)', 'from lo o where o.cur) from lw l where l.cur)', 'from lo o where o.cur) || jsonb_build_object(''clock'', clock_out(v.s, v.e, v.ps, v.pe)) from lw l where l.cur)'),
    (6, 'public.email_weekly_data(date)', 'left join nm on nm.c = bs.c where bs.net > 0)', 'left join nm on nm.c = bs.c cross join (select clock_out(v.s, v.e, v.ps, v.pe)->''stores'' j) clk where bs.net > 0)'),
    (7, 'public.email_weekly_data(date)', '''pbdays'', coalesce(bl.pbdays, 0),', '''pbdays'', coalesce(bl.pbdays, 0), ''clock'', clk.j @> jsonb_build_array(jsonb_build_object(''name'', nm.name)),'),
    (8, 'public.dunkin_question_save(jsonb, bigint)', 'from ct_labor_day x where x.location_code = n.stores[1]', 'from ct_labor_used x where x.location_code = n.stores[1]')) v(n, f, was, now) order by n loop
    d := pg_get_functiondef(r.f::regprocedure);
    continue when position(r.now in d) > 0;
    if (length(d) - length(replace(d, r.was, ''))) / length(r.was) <> 1 then raise exception '% is not as expected: %', r.f, r.was; end if;
    execute replace(d, r.was, r.now);
  end loop;
end $do$;
