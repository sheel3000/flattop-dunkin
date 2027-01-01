-- Applied Jan 1, 2027. Tested first in a rolled-back transaction.
-- Two register names that sellthrough2_make() read wrong, and nothing else in it changes:
--   "50 Count Halloween Munchkins Bucket Empty" is a bucket with nothing in it. It counted as 50 Munchkins; now it is listed with the names not counted.
--   "Donuts, 10" is a box of 10. It was left out; now it is 10 donuts, with the other box sizes.
do $do$
declare f text := pg_get_functiondef('public.sellthrough2_make()'::regprocedure); a text; b text; i int;
  was text[] := array[
    $a$          when item ~ '^(1|3|5|10|25|50) Munchkins?$' then 'munchkin'$a$,
    $a$          when item ~* 'munchkin' and item ~ '\d' then 'munchkin_other'$a$,
    $a$          when item ~* '^"?[DF][- ]' then 1$a$];
  now_ text[] := array[
    $b$          when item ~ '^Donuts, \d+$' then 'donut_other'
          when item ~ '^(1|3|5|10|25|50) Munchkins?$' then 'munchkin'$b$,
    $b$          when item ~* 'munchkin' and item ~* '\mempty\M' then 'not_counted'
          when item ~* 'munchkin' and item ~ '\d' then 'munchkin_other'$b$,
    $b$          when item ~ '^Donuts, \d+$' then substring(item from '\d+$')::numeric
          when item ~* '^"?[DF][- ]' then 1$b$];
begin
  if f ~ 'Donuts, ' then return; end if;
  for i in 1..3 loop
    a := was[i]; b := now_[i];
    if (length(f) - length(replace(f, a, ''))) <> length(a) then raise exception 'line % is not in the function exactly once', i; end if;
    f := replace(f, a, b);
  end loop;
  execute f;
end $do$;
revoke all on function public.sellthrough2_make() from public, anon, authenticated;
grant execute on function public.sellthrough2_make() to service_role;
