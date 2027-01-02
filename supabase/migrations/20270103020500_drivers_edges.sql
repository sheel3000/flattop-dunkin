-- The hour after the last full hour (or before the first) rings a little at most stores: a guest at the door at 3:02. It was taken for an open hour when it rang on 3 days in 10.
-- Now it is taken for one when it brings 15% or more of the full hour's sales. Changed in place, and it stops if the words it looks for aren't there.
do $do$
declare d text := pg_get_functiondef('public.drivers_night_make()'::regprocedure); a constant text := 'coalesce(o.share, 0) already'; b constant text := 'x.already <= 0.3';
begin
  if position(a in d) = 0 or position(b in d) = 0 then raise exception 'drivers_night_make is not the version this file changes'; end if;
  execute replace(replace(d, a, 'coalesce(o.s, 0) / nullif(t.s, 0) already'), b, 'x.already < 0.15');
end $do$;
revoke all on function public.drivers_night_make() from public, anon, authenticated;
