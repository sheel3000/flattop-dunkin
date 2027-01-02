-- THE HISTORY LOAD'S SIZE LIMIT: 2,500 MB instead of 1,450 (Jan 1, 2027). The owner says the disk is 8 GB. Only the number changes:
-- the three refusals a day, the hour after one, the pace and the pause from 3:55 to 7:45 AM Central stay as they are.
do $do$
declare d text := pg_get_functiondef('public.ct_history_wait(timestamptz)'::regprocedure);
  was text := $$>= 1450::bigint * 1024 * 1024 then 'stop: the database has reached 1,450 MB'$$;
  becomes text := $$>= 2500::bigint * 1024 * 1024 then 'stop: the database has reached 2,500 MB'$$;
begin
  if position(becomes in d) > 0 then return; end if;
  if (length(d) - length(replace(d, was, ''))) <> length(was) then raise exception 'ct_history_wait is not the version expected'; end if;
  execute replace(d, was, becomes);
end $do$;
