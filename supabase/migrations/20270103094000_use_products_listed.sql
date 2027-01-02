-- Each product in the "bought, never rung up" finding also says what it comes to at the stores on the list, so taking luck off the products adds up to the finding
do $do$
declare f text := pg_get_functiondef('public.insight_use()'::regprocedure); r record;
begin
  for r in select * from (values ($t$select r.product, r.name, sum(r.usd) usd,$t$, $t$select r.product, r.name, sum(r.usd) usd, coalesce(sum(r.usd) filter (where r.code in (select s.code from s where s.usd >= (insight_assume()->>'use_usd')::numeric)), 0) listed,$t$),
      ($t$'name', name, 'usd_year', usd,$t$, $t$'name', name, 'usd_year', usd, 'listed', listed,$t$)) v(was, now) loop
    if length(f) - length(replace(f, r.was, '')) <> length(r.was) then raise exception 'insight_use is not as expected: %', r.was; end if;
    f := replace(f, r.was, r.now);
  end loop;
  execute f;
end $do$;
