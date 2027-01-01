-- NOT APPLIED YET (Jan 1, 2027). Apply it after a good morning read, before 3:55 AM or after 7:45 AM Central.
--
-- Turns the add-on totals on for the morning read: the three places where ct_nightly asks for items also say addons: true. Not one request
-- more. crunchtime-pull (version 11 or later) works the totals out of the pages it already has, writes them last, and a fault in them is only
-- told in its answer: sales, labor, items and hours come out the same. Changed in place from the version in the database, and only if it is
-- exactly the one expected. To turn it off: the same block with the two texts swapped.
do $do$
declare d text := pg_get_functiondef('public.ct_nightly(text, boolean, date)'::regprocedure); was text := $$jsonb_build_object('what', 'items', 'seconds', 45$$; becomes text := $$jsonb_build_object('what', 'items', 'addons', true, 'seconds', 45$$;
begin
  if position(becomes in d) > 0 then return; end if;
  if (length(d) - length(replace(d, was, ''))) <> 3 * length(was) then raise exception 'ct_nightly is not the version expected'; end if;
  execute replace(d, was, becomes);
end $do$;
