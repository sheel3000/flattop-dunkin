-- A NIGHT COUNTS AS ONE DAY (Jan 2, 2027). The three refusals that end a long load were counted from midnight to midnight in Chicago, so a load
-- that runs into the night would have got three more at midnight, hours before the morning read. They are counted from 7:45 AM to 7:45 AM now.
-- Stricter only: nothing else changes.
do $do$
declare r record; d text; was text := $$(r.at at time zone 'America/Chicago')::date = (now() at time zone 'America/Chicago')::date$$;
  becomes text := $$(r.at at time zone 'America/Chicago' - interval '7 hours 45 minutes')::date = (now() at time zone 'America/Chicago' - interval '7 hours 45 minutes')::date$$;
begin
  for r in select * from (values ('public.ct_history_tick()'), ('public.ct_history_go(text)')) x(fn) loop
    d := pg_get_functiondef(r.fn::regprocedure);
    if position(becomes in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, was, ''))) <> length(was) then raise exception '% is not the version expected', r.fn; end if;
    execute replace(d, was, becomes);
  end loop;
end $do$;
