-- To do: the food task says what to count first without promising that one thing settles it, and the three questions carry their number so they can be answered on the spot
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.todo_found(text, date)'::regprocedure);
  a := $x$('Count the ' || coalesce(g.what, 'shelf') || ' before the next National DCP order, and order less')::text$x$; b := $x$('Count the shelf before the next National DCP order' || coalesce(', ' || g.what || ' first', ''))::text$x$;
  if position(b in d) = 0 then if position(a in d) = 0 then raise exception 'todo_found is not as expected'; end if; execute replace(d, a, b); end if;
  d := pg_get_functiondef('public.dunkin_todo()'::regprocedure);
  a := 'select jsonb_agg(s.question order by e.o)'; b := 'select jsonb_agg(jsonb_build_object(''id'', s.id, ''q'', s.question) order by e.o)';
  if position(b in d) = 0 then if position(a in d) = 0 then raise exception 'dunkin_todo is not as expected'; end if; execute replace(d, a, b); end if;
end $do$;
