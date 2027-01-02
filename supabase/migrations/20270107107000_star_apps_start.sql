-- Superstar stores: the delivery app check starts from the number the plan showed when too few of the last 28 days are on file yet to work it out again. Our own two functions, changed in place
do $do$ declare r record; d text; begin
  for r in select * from (values ('star_measure', $x$jsonb_build_object('m', 'apps', 'goal', w->'usual')$x$, $x$jsonb_build_object('m', 'apps', 'goal', w->'usual', 'was', w->'now')$x$),
    ('star_answer', $x$a.num0 := star_number(a.code, a.measure, a.x, a.num0_from, z);$x$, $x$a.num0 := coalesce(star_number(a.code, a.measure, a.x, a.num0_from, z), (a.x->>'was')::numeric);$x$)) v(f, a, b) loop
    select pg_get_functiondef(p.oid) into d from pg_proc p where p.proname = r.f and p.pronamespace = 'public'::regnamespace;
    if position(r.b in d) = 0 then if position(r.a in d) = 0 then raise exception '% is not as expected', r.f; end if; execute replace(d, r.a, r.b); end if;
  end loop;
end $do$;
