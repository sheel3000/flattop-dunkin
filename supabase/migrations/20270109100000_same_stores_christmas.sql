-- Same stores by state: a month is whole when every day of it is on file for the company, not only for the state. Every Indiana and Michigan store shut on Christmas Day,
-- so December had 30 days of trading there and was left out. Changes the live function in place; no table is touched, and the sums are as they were.
do $do$
declare d text := pg_get_functiondef('public.dunkin_same_stores(text)'::regprocedure); a text := $a$'whole', nm.days = extract(day from nm.m + interval '1 month' - interval '1 day')::int,$a$; b text := $b$'whole', greatest(nm.days, (select count(distinct x.day) from ct_sales_day x where x.location_code <> '000000' and x.net >= v_floor and x.day >= nm.m and x.day < nm.m + interval '1 month')) = extract(day from nm.m + interval '1 month' - interval '1 day')::int,$b$;
begin
  if position(b in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'the line to change was not found once'; end if;
  execute replace(d, a, b);
end $do$;
