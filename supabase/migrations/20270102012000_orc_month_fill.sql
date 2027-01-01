-- Adds only; deletes nothing. No timer is set here (20270102013000_orc_month_timer.sql, after one look by hand).
-- Orders by app, store by store, for the month just over, read by itself: a few looks each morning from the 2nd, after the night's own
-- steps and through the same door (orc_night_add), so the same lock, sign-in limits, quiet minutes and stop switch hold.

-- orc_night_done learns two more tidy steps. Refuses to run if the function in the database is not exactly the one in 20270101240000.
do $do$
declare d text; was text; a text := $x$  elsif st.refresh = 'orc_store_month_refresh' then out := orc_store_month_refresh();
$x$;
begin
  select md5(prosrc), pg_get_functiondef(oid) into was, d from pg_proc where oid = 'public.orc_night_done(date,int,boolean,text,text)'::regprocedure;
  if was <> '3f702db991f797c0d2ed80856adc6006' then raise exception 'orc_night_done is not the version this change was written for'; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'not found exactly once'; end if;
  execute replace(d, a, a || $x$  elsif st.refresh = 'orc_store_month_sales_refresh' then out := orc_store_month_sales_refresh();
  elsif st.refresh = 'orc_group_month_refresh' then out := orc_group_month_refresh();
$x$);
end
$do$;

-- Where a month stands: stores that traded (Oracle's store months, or its days while those are not in), stores with order types on file,
-- how many of those equal the store's own net (within $1) and checks, and which do not. whole = every store that traded is on file.
create or replace function public.orc_month_state(p_period text) returns jsonb language sql stable security definer set search_path to 'public' as $$
  with m as (select location_code c, net, checks from orc_store_month_sales where period = p_period and net > 0),
       t as (select c from m union select location_code from orc_store_day where not exists (select 1 from m) and day >= (p_period || '-01')::date and day < ((p_period || '-01')::date + interval '1 month')::date and net > 0),
       k as (select t.c from t join ct_locations l on l.code = t.c and l.active and l.code <> '000000'),
       o as (select location_code c, sum(n1) net, sum(n2) checks from orc_store_month where kind = 'order_type' and period = p_period group by 1)
  select jsonb_build_object('period', p_period, 'trading', count(k.c), 'on_file', count(o.c), 'whole', count(k.c) > 0 and count(k.c) = count(o.c), 'store_totals', exists (select 1 from m), 'group_totals', exists (select 1 from orc_group_month g where g.period = p_period and g.kind = 'order_type'),
    'equal', count(*) filter (where abs(o.net - m.net) <= 1 and o.checks = m.checks), 'odd', coalesce(jsonb_agg(k.c order by k.c) filter (where o.c is not null and m.c is not null and not (abs(o.net - m.net) <= 1 and o.checks = m.checks)), '[]'::jsonb))
  from k left join o on o.c = k.c left join m on m.c = k.c $$;
revoke all on function public.orc_month_state(text) from public, anon, authenticated;

-- Adds up to p_looks looks for the month just over: first the month's store totals (1 request) and the group's order types and payments
-- (2 requests) if they are not in, then the stores still without order types, six a look. Empty p_period = last month, and then it only
-- acts from the 2nd to the 12th, once a day. p_again = ask stores that are on file again (to try it out, or after a doubt).
create or replace function public.orc_month_fill(p_looks int default 4, p_period text default null, p_again boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare today date := (now() at time zone 'America/Chicago')::date; p text := coalesce(p_period, to_char(today - interval '1 month', 'YYYY-MM')); a date; z date; r text; n int := least(greatest(coalesce(p_looks, 4), 1), 8); used int := 0; s jsonb; part text[]; locs text[]; added jsonb := '[]'::jsonb;
  u text := 'https://simphony-home.dunk.oraclerestaurants.com/portal/?root=reports&reports=myReports&myReports=reportGroup&reportGroup=';
begin
  if p !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'a month is written YYYY-MM'; end if;
  a := (p || '-01')::date; z := (a + interval '1 month')::date - 1; r := a || '..' || z;
  if z >= today then raise exception 'only a month that is over'; end if;
  if (select stopped from orc_night_state where id = 1) then return jsonb_build_object('did', 'nothing', 'why', 'the Oracle read is stopped'); end if;
  if p_period is null and extract(day from today) not between 2 and 12 then return jsonb_build_object('did', 'nothing', 'why', 'only from the 2nd to the 12th'); end if;
  if p_period is null and exists (select 1 from orc_night_step where day = today and seq >= 100 and name like 'month ' || p || ':%') then return jsonb_build_object('did', 'nothing', 'why', 'already added today'); end if;
  s := orc_month_state(p);
  if not (s->>'store_totals')::boolean then
    perform orc_night_add('month ' || p || ': store totals', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_storemonths', 'urls', jsonb_build_array(u || '16'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(r), 'only', jsonb_build_array('OrderChannelDailyOps_MainRpt'), 'type', 2, 'system', '', 'span', 'star', 'partial', true, 'pause', 2500, 'margin', 1.2)), 'orc_store_month_sales_refresh');
    used := used + 1; added := added || '"store totals"'::jsonb;
  end if;
  if not (s->>'group_totals')::boolean and used < n then
    perform orc_night_add('month ' || p || ': group order types and payments', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_allparts', 'urls', jsonb_build_array(u || '2'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(r), 'only', jsonb_build_array('DailyOperations_OrderType', 'DailyOperations_Tenders'), 'type', 2, 'system', '', 'span', 'star', 'partial', true, 'pause', 2500, 'margin', 1.2, 'max', 12)), 'orc_group_month_refresh');
    used := used + 1; added := added || '"group totals"'::jsonb;
  end if;
  -- the stores that traded and have no order types on file, and are not waiting in a look already
  select array_agg(l.location_id::text order by l.location_code) into locs
  from orc_locations l join ct_locations c on c.code = l.location_code and c.active and c.code <> '000000'
  where (exists (select 1 from orc_store_month_sales m where m.location_code = c.code and m.period = p and m.net > 0) or (not (s->>'store_totals')::boolean and exists (select 1 from orc_store_day d where d.location_code = c.code and d.day between a and z and d.net > 0)))
    and (p_again or not exists (select 1 from orc_store_month o where o.location_code = c.code and o.period = p and o.kind = 'order_type'))
    and not exists (select 1 from orc_night_step w where w.seq >= 100 and w.state in ('todo', 'doing') and w.body->>'keep' = 'orc_parts_' || replace(p, '-', '_') and w.body->'ask_again'->'locations' ? l.location_id::text);
  while used < n and coalesce(cardinality(locs), 0) > 0 loop
    part := locs[1:6]; locs := locs[7:];
    perform orc_night_add('month ' || p || ': order types, ' || cardinality(part) || ' stores', jsonb_build_object('mode', 'explore', 'site', 'oracle', 'save', true, 'keep', 'orc_parts_' || replace(p, '-', '_'), 'urls', jsonb_build_array(u || '2'), 'values', jsonb_build_array('reports/generate'), 'settle', 3000,
      'ask_again', jsonb_build_object('dates', jsonb_build_array(r), 'only', jsonb_build_array('DailyOperations_OrderType'), 'type', 2, 'system', '', 'span', 'star', 'locations', to_jsonb(part), 'each_location', true, 'partial', true, 'pause', 1500, 'margin', 1.2, 'max', 12)), 'orc_store_month_refresh');
    used := used + 1; added := added || to_jsonb(cardinality(part) || ' stores');
  end loop;
  return jsonb_build_object('did', case when used > 0 then 'added' else 'nothing' end, 'looks', used, 'added', added, 'stores_left_after', coalesce(cardinality(locs), 0), 'month', s);
end $$;
revoke all on function public.orc_month_fill(int, text, boolean) from public, anon, authenticated;
