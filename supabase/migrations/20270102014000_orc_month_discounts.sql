-- Adds only; deletes nothing.
-- The month just over also brings its discounts, gross and tax by store (Operations Analysis, report 11951): one request a month, added by
-- orc_month_fill the same way as the rest. orc_month_state says whether they are in. Each of the three functions is changed in place and
-- the change refuses to run if the function in the database is not exactly the one it was written for.
do $do$
declare r record; d text; was text;
begin
  for r in select * from (values
    ('orc_night_done(date,int,boolean,text,text)', '092d4c8fb779c825ab88e851f64805c9',
     $x$  elsif st.refresh = 'orc_group_month_refresh' then out := orc_group_month_refresh();
$x$, $x$  elsif st.refresh = 'orc_group_month_refresh' then out := orc_group_month_refresh();
  elsif st.refresh = 'orc_store_month_ops_refresh' then out := orc_store_month_ops_refresh();
$x$),
    ('orc_month_state(text)', 'c8eb914d0ab2ed49fca315ffec6be5ac',
     $x$'store_totals', exists (select 1 from m),$x$, $x$'store_totals', exists (select 1 from m), 'discounts', exists (select 1 from orc_store_month_sales g where g.period = p_period and g.ops_at is not null),$x$),
    ('orc_month_fill(int,text,boolean)', '49bf5f87ede11c21465a7e7bf496a8a0',
     $x$  if not (s->>'group_totals')::boolean and used < n then$x$,
     $x$  if not (s->>'discounts')::boolean and used < n then
    perform orc_night_add('month ' || p || ': discounts by store', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_opsmonths', 'urls', jsonb_build_array(u || '11951'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(r), 'type', 2, 'system', '', 'span', 'star', 'partial', true, 'pause', 2500, 'margin', 1.2)), 'orc_store_month_ops_refresh');
    used := used + 1; added := added || '"discounts"'::jsonb;
  end if;
  if not (s->>'group_totals')::boolean and used < n then$x$)) v(fn, md, a, b) loop
    select md5(prosrc), pg_get_functiondef(oid) into was, d from pg_proc where oid = ('public.' || r.fn)::regprocedure;
    if was <> r.md then raise exception '% is not the version this change was written for', r.fn; end if;
    if (length(d) - length(replace(d, r.a, ''))) <> length(r.a) then raise exception 'not found exactly once in %', r.fn; end if;
    execute replace(d, r.a, r.b);
  end loop;
end
$do$;
