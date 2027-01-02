-- A change of one line in one of our own functions; deletes no data. "A second limited-time Munchkin costs more than it sells" was a comparison of later
-- weeks with one single week (September 14, 2026). With nine weeks on file instead of two it runs from -$15K to +$78K a year: it can't be said.
-- The finding is listed only when even the smallest of its weeks shows a loss.
do $do$
declare p record; d text; a text := $x$jsonb_build_object('weeks', j->'weeks_two');$x$; n int := 0;
begin
  for p in select oid from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%A second limited-time Munchkin costs more than it sells%' and prosrc like '%' || a || '%' loop
    d := pg_get_functiondef(p.oid);
    if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'not found exactly once'; end if;
    execute replace(d, a, $x$jsonb_build_object('weeks', j->'weeks_two') where (j->>'usd_low')::numeric > 0;$x$); n := n + 1;
  end loop;
  if n <> 1 then raise exception 'expected one function, found %', n; end if;
end $do$;
