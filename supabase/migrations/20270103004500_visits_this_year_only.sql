-- Crunchtime's daily count of checks changed about February 23, 2026 (4.6% under Oracle before, about 7% after), so visits aren't held against a year ago across that date.
-- Goals: the visit goal takes the same step up as the sales goal, on this year's own forecast, and no visits from a year ago are handed out. Results: a store's visits are held against its own weeks before, not against last year.
do $do$
declare r record; d text;
begin
  for r in select * from (values
    ('public.goals_make(date)', 'case when b.dc is null or pe.rc is null then 0.01 else greatest(0.01, least(0.05, (pe.rc - b.dc) / 2)) end uc', 'case when b.dn is null or pe.rn is null then 0.01 else greatest(0.01, least(0.05, (pe.rn - b.dn) / 2)) end uc'),
    ('public.goals_make(date)', '''gv'', round(100 * q.dc::numeric, 1), ''rv'', round(100 * q.pc::numeric, 1), ', ''),
    ('public.goals_make(date)', 'round(q.ln), round(q.lc), ', 'round(q.ln), null::numeric, '),
    ('public.finding_read(public.finding_marks, date)', 'how = ''log'' and p.p0 >=', 'how = ''log'' and m.kind <> ''visits'' and p.p0 >=')) v(fn, a, b) loop
    d := pg_get_functiondef(r.fn::regprocedure);
    if position(r.a in d) = 0 then raise exception 'nothing to change in %: %', r.fn, r.a; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $do$;
