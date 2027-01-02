-- Donuts > Orders > Suggested: no savings figure while the test is done again (docs/donut_test_plan.md). One setting, retest: 1 takes the test and the kept score out of both answers and says so; 0 puts them back.
-- Why: the old score counted a donut short at its full price on top of what it would have cost to buy, and charged the order as it came for flavors it ran out of on top of what it really rang up. Both flattered the suggestion.
insert into public.donut_suggest_set (k, v, says) values ('retest', 1, '1: the page says "Being retested" and shows no savings. 0: the test card is back') on conflict (k) do nothing;
do $do$
declare f text; a text; b text;
begin
  f := pg_get_functiondef('public.dunkin_donut_suggest(date,numeric)'::regprocedure);
  if position('retest' in f) = 0 then
    a := $a$from kept_answers where k = 'donut_test'),$a$; b := $b$from kept_answers where k = 'donut_test' and coalesce(donut_set('retest'), 0) <> 1), 'retest', coalesce(donut_set('retest'), 0) = 1,$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'dunkin_donut_suggest is not the one this file was written for (1)'; end if; f := replace(f, a, b);
    a := $a$where scored_at is not null and lead = 1 and times = p_times and day > t - 29 group by 1, 2) q)$a$; b := $b$where scored_at is not null and lead = 1 and times = p_times and day > t - 29 and coalesce(donut_set('retest'), 0) <> 1 group by 1, 2) q)$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'dunkin_donut_suggest is not the one this file was written for (2)'; end if; f := replace(f, a, b);
    execute f;
  end if;
  f := pg_get_functiondef('public.dunkin_donut_suggest_store(text,date,numeric)'::regprocedure);
  if position('retest' in f) = 0 then
    a := $a$and scored_at is not null and lead = 1 and times = p_times and day > t - 29)$a$; b := $b$and scored_at is not null and lead = 1 and times = p_times and day > t - 29 and coalesce(donut_set('retest'), 0) <> 1)$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'dunkin_donut_suggest_store is not the one this file was written for (1)'; end if; f := replace(f, a, b);
    a := $a$where k.k = 'donut_test' and x->>1 = p_store)$a$; b := $b$where k.k = 'donut_test' and x->>1 = p_store and coalesce(donut_set('retest'), 0) <> 1)$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'dunkin_donut_suggest_store is not the one this file was written for (2)'; end if; f := replace(f, a, b);
    execute f;
  end if;
end $do$;
