-- The day after a holiday: what a store ordered for it last year is still the holiday's order (December 26, 2026: 459 came, 234 sold), so only how its checks moved is used. One condition added to donut_expect() in place.
do $do$
declare f text := pg_get_functiondef('public.donut_expect(date,date,integer)'::regprocedure);
  a constant text := 'c2.d >= tg.d - 400 where tg.sp is not null group by 1)'; b constant text := 'c2.d >= tg.d - 400 where tg.sp is not null and tg.sp !~* ''^(day|saturday) after|black friday'' group by 1)';
begin
  if position(b in f) > 0 then return; end if;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for'; end if;
  execute replace(f, a, b);
end $do$;
