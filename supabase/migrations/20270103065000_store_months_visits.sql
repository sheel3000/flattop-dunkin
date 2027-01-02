-- Month by month, by store: the months Crunchtime can't be read store by store showed Oracle's whole count, Mobile Guest in. They are visits now too, from sales_day, like every other month.
do $do$
declare d text := pg_get_functiondef('public.dunkin_orc_store_months(text)'::regprocedure); a constant text := 'select m.location_code, m.period, m.net, m.checks, m.read_at, m.gross, m.discounts, (m.period || ''-01'')::date d0 from orc_store_month_sales m join ct_locations l on l.code = m.location_code where';
begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'dunkin_orc_store_months is not the version this file changes'; end if;
  execute replace(d, a, 'select m.location_code, m.period, m.net, coalesce(v.k, m.checks) checks, m.read_at, m.gross, m.discounts, (m.period || ''-01'')::date d0 from orc_store_month_sales m join ct_locations l on l.code = m.location_code left join (select s.location_code c, to_char(s.day::timestamp, ''YYYY-MM'') p, sum(s.checks)::numeric k from sales_day s where s.checks > 0 group by 1, 2) v on v.c = m.location_code and v.p = m.period where');
end $do$;
