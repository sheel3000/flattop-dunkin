-- Small repairs (Jan 1, 2027). Nothing is deleted.
--
-- 1. Code 000000 in ct_locations is the company's own line in Crunchtime, not a store. It has no rows in any other table. It was still
--    counted in dunkin_overview (stores, open stores, the list by store), and four save functions would have taken it as a store. Every
--    function that lists or counts stores leaves it out now; the rest only join it to rows, and it has none.
--    The functions are changed in place, from the version in the database, and only where the text is exactly the one expected.
-- 2. The question "Who changes the donut orders" had a number typed into it that would go stale. Its reason has no number now. Only the
--    untouched text is changed: if someone has edited it, it stays as they wrote it.
do $do$
declare r record; d text;
begin
  for r in select * from (values
      ('dunkin_overview()', $$from ct_locations where active group by 1) q)) from ct_locations)$$, $$from ct_locations where active and code <> '000000' group by 1) q)) from ct_locations where code <> '000000')$$),
      ('dunkin_overview()', $$(select max(day) from ct_sales_day) where l.active)$$, $$(select max(day) from ct_sales_day) where l.active and l.code <> '000000')$$),
      ('dunkin_schedule_save(text, date, jsonb)', $$where l.code = p_store)$$, $$where l.code = p_store and l.code <> '000000')$$),
      ('dunkin_roster_save(text, jsonb, jsonb)', $$where l.code = p_store)$$, $$where l.code = p_store and l.code <> '000000')$$),
      ('dunkin_moneyback_save(text, date, integer, integer, numeric)', $$where l.code = p_store and l.active)$$, $$where l.code = p_store and l.active and l.code <> '000000')$$),
      ('dunkin_question_save(jsonb, bigint)', $$where l.code = e #>> '{}')$$, $$where l.code = e #>> '{}' and l.code <> '000000')$$)) x(fn, was, becomes) loop
    d := pg_get_functiondef(('public.' || r.fn)::regprocedure);
    if position(r.becomes in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.was, ''))) <> length(r.was) then raise exception '% is not the version expected', r.fn; end if;
    execute replace(d, r.was, r.becomes);
  end loop;
end $do$;

update public.store_questions set why = 'Supplyit doesn''t say. Many stores take the same order week after week and never change a day.'
where seed = 'order-who' and why = 'Supplyit doesn''t say. 32 of 47 stores never changed a single day in the 90 days to Dec 31.';
