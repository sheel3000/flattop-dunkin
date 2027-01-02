-- National DCP "past due" stops at the day each invoice was last read: one that came due after the reading may well have been paid,
-- and we haven't looked. Before this every unpaid invoice went past due as the days went by, read or not.
-- Takes the live definition and changes only these words; it stops if they are not found exactly three times.
do $do$ declare s text := pg_get_functiondef('public.dunkin_more(text)'::regprocedure); a constant text := 'due < current_date'; b constant text := 'due < (loaded_at at time zone ''America/Chicago'')::date'; o constant text := '''amount'', i.amount) order by i.due nulls last'; n integer;
begin
  n := (length(s) - length(replace(s, a, ''))) / length(a);
  if n <> 3 then raise exception 'expected the words three times, found %', n; end if;
  if position(o in s) = 0 then raise exception 'the open list has changed'; end if;
  s := replace(s, a, b);
  s := replace(s, o, '''amount'', i.amount, ''late'', i.due < (i.loaded_at at time zone ''America/Chicago'')::date) order by i.due nulls last');
  execute s;
end $do$;
