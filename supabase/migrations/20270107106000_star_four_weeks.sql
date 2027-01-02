-- SUPERSTAR STORES, part 6, on Jan 2, 2027. Our own functions only, changed in place in the words below; the file stops if one isn't as expected.
-- 1. Nothing slow is judged on a short stretch. A number is looked at once, four weeks after "done" (the two-week look is gone), and reviews after three months. A pile of complaints is six about one thing in four months,
--    where it was three in 30 days. The column star_actions.two is no longer written.
-- 2. One free thing to try in Sales, only at the stores clearly low on the apps after 2 PM: check that DoorDash and Uber Eats are on at 3 PM. No dollars. It is shown and texted, and never counts against the area.
create or replace function public.star_apps() returns table (c text, a jsonb) language sql stable security definer set search_path to 'public' as $$
  -- the same rule as roomApps(...).sure in app/src/dunkin/slowhours.ts: app orders from 2 to 6 PM against the share of the day they are at the stores of its state; short by more than luck (2 in 100) and in both halves of the days
  with k as (select answer j from slow_hours_kept order by made_at desc limit 1), s as (select e->>0 c, case when e->>1 = 'IL' then 'IL' else 'Other' end g, (e->>2)::float8 n, (e->>3)::float8 d, (e->>4)::float8 pm, (e->>5)::float8 d1, (e->>6)::float8 pm1 from k cross join lateral jsonb_array_elements(j->'stores') e
      where (e->>2)::float8 >= 0.75 * (j->>'days')::float8 and not coalesce((e->>12)::boolean, false) and coalesce((e->>11)::int, 0) >= 18),
  p as (select g, sum(pm) / greatest(1, sum(d)) p from s group by 1)
  select s.c, jsonb_build_object('kind', 'apps', 'sure', 'check', 'now', round((pm / n)::numeric, 1), 'usual', round((p * d / n)::numeric, 1)) from s join p using (g) where p * d > 0 and (pm - p * d) / sqrt(p * d) <= -2 and pm1 < p * d1 and pm - pm1 < p * (d - d1) $$;
revoke all on function public.star_apps() from public, anon, authenticated; grant execute on function public.star_apps() to service_role;

do $do$ declare r record; d text; n int; begin
  for r in select * from (values
    (1, 'star_make', $x$coalesce((t->>'c')::int >= 3, false) or coalesce(talk, false) pi$x$, $x$coalesce((t->>'c')::int + (t->>'before')::int >= 6, false) pi$x$),
    (2, 'star_make', $x$order by z.code, z.talk_to_crew desc, z.rank) p)$x$, $x$order by z.code, z.complaints + z.before desc, z.rank) p)$x$),
    (3, 'star_make', $x$case when pi and (t->>'c')::int >= 3 then '. ' || (t->>'c') || ' complaints about one thing in 30 days' else '' end$x$, $x$case when pi then '. ' || ((t->>'c')::int + (t->>'before')::int) || ' complaints about one thing in four months' else '' end$x$),
    (4, 'star_make', $x$'n', (t->>'c')::int, 'name'$x$, $x$'n', (t->>'c')::int + (t->>'before')::int, 'name'$x$),
    (5, 'star_make', $x$union all select * from la1 union all$x$, $x$union all select k.c, 'sales', k.a, false from star_apps() k join st using (c) union all select * from la1 union all$x$),
    (6, 'star_make', $x$when aa.a->>'kind' = 'broke' then 5000 else 1500 end$x$, $x$when aa.a->>'kind' = 'broke' then 5000 when aa.a->>'kind' = 'apps' then 3000 else 1500 end$x$),
    (7, 'star_words', $x$' in 30 days: '$x$, $x$' in four months: '$x$),
    (8, 'star_words', $x$'Counted from Google reviews with 1 or 2 stars. ' || case when (a->>'before')::int = 0 then 'None about this in the 90 days before.' else (a->>'before') || ' about this in the 90 days before.' end$x$, $x$'Counted from Google reviews with 1 or 2 stars, over four months so that one bad week can''t decide it.'$x$),
    (9, 'star_words', $x$Look again in two weeks: 28% or less$x$, $x$Look again in four weeks: 28% or less$x$),
    (10, 'star_words', $x$  elsif k = 'check' then$x$, $x$  elsif k = 'apps' then
    t := 'Check DoorDash and Uber Eats are on at 3 PM'; v_line := 'About ' || star_n1((a->>'now')::float8) || ' app orders a day from 2 to 6 PM, where stores like it would have ' || star_n1((a->>'usual')::float8);
    st := array['At 3 PM, look at the tablet: is DoorDash on, and Uber Eats? It takes five minutes.', 'Check the hours set in each app, and that nothing on the menu is paused.', 'If one was off, turn it on and keep it on. Look again in four weeks.'];
    dn := 'We can''t see the tablet. A tablet turned off early looks exactly like this, and so does a store whose guests order less in the afternoon.'; dl := null; su := 'Fewer app orders in the afternoon than luck would explain, in both halves of three weeks.';
  elsif k = 'check' then$x$),
    (11, 'star_measure', $x$when 'food' then '{"m":"food","goal":28}'$x$, $x$when 'apps' then jsonb_build_object('m', 'apps', 'goal', w->'usual') when 'food' then '{"m":"food","goal":28}'$x$),
    (12, 'star_number', $x$  elsif p_m = 'stars' then$x$, $x$  elsif p_m = 'apps' then
    select count(distinct day), sum(checks) filter (where way in ('19', '20', '21') and hour between 14 and 17) into n, v from ct_addons_hour where location_code = p_code and day between p_from and p_to; return case when n >= 20 then round(coalesce(v, 0) / n, 1) end;
  elsif p_m = 'stars' then$x$),
    (13, 'star_number', $x$return case when n >= 3 then round(v, 1) end$x$, $x$return case when n >= 6 then round(v, 1) end$x$),
    (14, 'star_number', $x$if v_days < 27 then return null; end if; select count(*) into n from gr_reviews$x$, $x$if v_days < 90 then return null; end if; select count(*) into n from gr_reviews$x$),
    (15, 'star_said', $x$when 'food' then star_n1(v::float8) || '% of sales'$x$, $x$when 'apps' then star_n1(v::float8) || ' app orders a day, 2 to 6 PM' when 'food' then star_n1(v::float8) || '% of sales'$x$),
    (16, 'star_said', $x$then ' complaint' else ' complaints' end$x$, $x$then ' complaint' else ' complaints' end || ' in three months'$x$),
    (17, 'star_answer', $x$case a.measure when 'stars' then 179 else 27 end$x$, $x$case a.measure when 'stars' then 179 when 'topic' then 90 else 27 end$x$),
    (18, 'star_morning', $x$a.two is null and v_day > d + 15$x$, $x$false$x$),
    (19, 'star_morning', $x$    if v_day > d + 29 then$x$, $x$    span := case when a.measure in ('stars', 'topic') then 91 else 28 end; t := case span when 91 then 'Three months' else 'Four weeks' end;
    if v_day > d + span + 1 then$x$),
    (20, 'star_morning', $x$star_number(a.code, a.measure, a.x, d + 1, d + 28)$x$, $x$star_number(a.code, a.measure, a.x, d + 1, d + span)$x$),
    (21, 'star_morning', $x$'Said done, and four weeks on the number hasn''t moved. Back on the plan'$x$, $x$'Said done, and ' || lower(t) || ' on the number hasn''t moved. Back on the plan'$x$),
    (22, 'star_morning', $x$case vd when 'none' then 'Four weeks on: too little on file to tell' else 'Four weeks on: it moved' end$x$, $x$t || case vd when 'none' then ' on: too little on file to tell' else ' on: it moved' end$x$),
    (0, 'star_morning', $x$mx jsonb; g numeric;$x$, $x$mx jsonb; span int; t text;$x$),
    (24, 'star_act', $x$jsonb_build_array((a.done_at at time zone 'America/Chicago')::date + 16, (a.done_at at time zone 'America/Chicago')::date + 30)$x$, $x$to_jsonb((a.done_at at time zone 'America/Chicago')::date + case when a.measure in ('stars', 'topic') then 93 else 30 end)$x$),
    (25, 'star_plan', $x$where (z.e->>'counts')::boolean and not$x$, $x$where ((z.e->>'counts')::boolean or z.e->>'kind' = 'apps') and not$x$),
    (26, 'star_due', $x$q.counts and q.role = 'manager'$x$, $x$(q.counts or q.kind = 'apps') and q.role = 'manager'$x$)) v(o, f, a, b) order by o loop
    select pg_get_functiondef(p.oid) into d from pg_proc p where p.proname = r.f and p.pronamespace = 'public'::regnamespace; n := (length(d) - length(replace(d, r.a, ''))) / length(r.a);
    if n < 1 then if position(r.b in d) > 0 then continue; end if; raise exception '% is not as expected (%)', r.f, r.o; end if; execute replace(d, r.a, r.b);
  end loop;
end $do$;
