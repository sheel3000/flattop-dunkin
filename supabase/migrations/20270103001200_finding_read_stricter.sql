-- Results: a stricter reading. Tried on 96 readings of labor and 49 of sales at stores nobody had marked, the 80% range called 12% and 10% of them "moved".
-- With a 95% range and a change of at least a quarter of the finding it is 5% and 4%. Only these numbers change in finding_read(); the rest of it is in 20270103001000
do $do$
declare d text := pg_get_functiondef('public.finding_read(public.finding_marks, date)'::regprocedure);
begin
  d := replace(replace(d, '1.2816 * coalesce', '1.96 * coalesce'), 'e >= gap / 7', 'e >= gap / 4');
  execute d;
end $do$;
comment on function public.finding_read(public.finding_marks, date) is 'moved: the whole 95% range is on the good side and the change is a quarter of the finding or more. not: the top of the range is under half of the finding, or the whole range is on the wrong side. unsure: anything between.';
