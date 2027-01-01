-- Adds only; deletes nothing.
-- orc_night_plan: the group cards are asked in two looks (four parts, then two) because six parts did not fit in one look's time on the
-- first run by hand (Jan 1, 2027, 11:55 AM Central: three of six came back, the look was noted as failed and nothing of it was filed).
-- Still 11 requests a night, now 7 looks. Refuses to run if the function in the database is not exactly the one in 20270101240000.
do $do$
declare d text; was text; pair text[];
begin
  select md5(prosrc), pg_get_functiondef(oid) into was, d from pg_proc where oid = 'public.orc_night_plan(date)'::regprocedure;
  if was <> '1b4cb1dac44b58793196f84426368e5f' then raise exception 'orc_night_plan is not the version this change was written for'; end if;
  foreach pair slice 1 in array array[
    [$x$'DailyOperations_Tenders', 'DailyOperations_Adjustments', 'DailyOperations_SalesMetrics')$x$, $x$'DailyOperations_Tenders')$x$],
    [$x$'orc_store_day_ops_refresh')
  on conflict$x$, $x$'orc_store_day_ops_refresh'),
   (d, 7, 'voids and sales figures', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_close', 'urls', jsonb_build_array(u || '1'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(ds), 'only', jsonb_build_array('DailyOperations_Adjustments', 'DailyOperations_SalesMetrics'), 'type', 1, 'system', '', 'partial', true, 'pause', 2500, 'margin', 1.2, 'max', 6)), 'orc_close_refresh')
  on conflict$x$]] loop
    if (length(d) - length(replace(d, pair[1], ''))) <> length(pair[1]) then raise exception 'not found exactly once: %', pair[1]; end if;
    d := replace(d, pair[1], pair[2]);
  end loop;
  execute d;
end
$do$;
