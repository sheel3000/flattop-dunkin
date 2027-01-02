-- To do takes its visits tasks from stores whose line names weekdays from 9 to 2. The line now goes on to say the dollars, so the match is on how it starts
do $do$
declare f text := pg_get_functiondef('public.todo_morning(date)'::regprocedure); w text := $t$i.claim like '% on weekdays, 9 AM to 2 PM'$t$;
begin
  if length(f) - length(replace(f, w, '')) <> length(w) then raise exception 'todo_morning is not as expected'; end if;
  execute replace(f, w, $t$i.claim like '% on weekdays, 9 AM to 2 PM%'$t$);
end $do$;
