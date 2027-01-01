-- Supplyit every morning: the last days' donut orders again, today's, the days ahead Supplyit already holds, and weekly invoices. Read-only there.
-- NO TIMER in this file (see supabase/pending/supplyit_daily_timer.sql). Additive: four tables, one column, new functions, and two small insertions in sup_refresh() and sup_load_next().
--   sup_reader          one row: who is reading Supplyit now. One reader at a time, a hand run and the timer included.
--   sup_daily_runs      one row a run; sup_daily_steps one row a request (four stores each), sent one after the other
--   sup_orders_ahead    orders for days after the day they were read. Never in sup_order_lines, so no page takes them for a delivery.
--                       The day itself is read again that morning and then goes to sup_order_lines. Use sup_ahead() to read it.
--   sup_order_templates.gone_on   the day a line was first missing from the store's standing order; its end_day is then the day before
-- Stop rules: signed out, a captcha, a 401/403/407/429/5xx or words like them: the run ends there, what is in stays, nothing more is sent that
-- day, and nothing ever signs in. Two timer runs in a row that end like that: the timer waits until a person calls sup_daily_clear().
-- A call that only failed (no answer, browser did not start) is asked once more at the end; the second failure of a run ends it.
create table if not exists public.sup_reader (one boolean primary key default true check (one), busy_until timestamptz, busy_by text, last_template_pull bigint not null default 0, cleared_at timestamptz, updated_at timestamptz not null default now());
insert into public.sup_reader (one, last_template_pull) values (true, coalesce((select max(id) from public.raw_pulls where site = 'supplyit' and what = 'sup_templates_202612'), 0)) on conflict (one) do nothing;
create table if not exists public.sup_daily_runs (id bigint generated always as identity primary key, day date not null, how text not null check (how in ('timer', 'hand')), from_day date not null, to_day date not null, phase text not null default 'orders' check (phase in ('orders', 'extras', 'done')),
  started_at timestamptz not null default now(), finished_at timestamptz, state text not null default 'running' check (state in ('running', 'good', 'partly', 'stopped')), why text, refused boolean not null default false, summary jsonb not null default '{}');
create unique index if not exists sup_daily_runs_timer_day on public.sup_daily_runs (day) where how = 'timer';
create table if not exists public.sup_daily_steps (id bigint generated always as identity primary key, run_id bigint not null references public.sup_daily_runs(id), kind text not null check (kind in ('orders', 'invoices', 'templates')), stores text[] not null, from_day date, to_day date, try integer not null default 1,
  request_id bigint, sent_at timestamptz, done_at timestamptz, outcome text, got jsonb);
create index if not exists sup_daily_steps_run on public.sup_daily_steps (run_id, id);
create table if not exists public.sup_orders_ahead (location_code text not null, order_id text not null, day date not null, status text, shift text not null default '', product text, product_code text not null, category text, starting numeric, cust_adj numeric, sup_adj numeric, ordered numeric, invoiced numeric, unit_price numeric, order_total numeric, read_at timestamptz not null,
  primary key (location_code, order_id, product_code, shift));
comment on table public.sup_orders_ahead is 'Orders for days after the day of the reading, as they stood then. Open orders can still change. Rows older than the store''s newest reading are history: read through sup_ahead().';
alter table public.sup_order_templates add column if not exists gone_on date;
do $$ declare t text; begin foreach t in array array['sup_reader', 'sup_daily_runs', 'sup_daily_steps', 'sup_orders_ahead'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on table public.%I from public, anon, authenticated', t); end loop; end $$;

-- the only door to Supplyit: takes the reader's row, and refuses while Oracle is being read or another Supplyit request still waits in the queue
create or replace function public.sup_send(p_body jsonb, p_by text) returns bigint language plpgsql security definer set search_path to 'public' as $$
declare ok boolean;
begin
  if p_body->>'site' is distinct from 'supplyit' then raise exception 'sup_send is for supplyit only'; end if;
  if exists (select 1 from orc_night_state s where s.busy_until > now()) or exists (select 1 from net.http_request_queue) then return null; end if;
  update sup_reader set busy_until = now() + interval '6 minutes', busy_by = left(p_by, 60), updated_at = now() where one and (busy_until is null or busy_until < now()) returning true into ok;
  if ok is not true then return null; end if;
  return night_call('site-look', p_body, 170000);
end $$;
create or replace function public.sup_free(p_by text) returns void language sql security definer set search_path to 'public' as $$ update sup_reader set busy_until = null, updated_at = now() where one and busy_by = left(p_by, 60) $$;

-- orders for days after the day of the reading (Chicago), from the readings p_from < id <= p_to
create or replace function public.sup_ahead_file(p_from bigint, p_to bigint) returns integer language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  insert into sup_orders_ahead (location_code, order_id, day, status, shift, product, product_code, category, starting, cust_adj, sup_adj, ordered, invoiced, unit_price, order_total, read_at)
  select distinct on (loc, oid, pcode, shift) loc, oid, d::date, status, shift, product, pcode, category, orc_num(st), orc_num(ca), orc_num(sa), orc_num(uo), orc_num(ui), orc_num(up), orc_num(tot), at
  from (select regexp_replace(s->>'option', '\D', '', 'g') loc, csv_col(h.hd, r, 'OrderID') oid, csv_col(h.hd, r, 'OrderDate') d, csv_col(h.hd, r, 'OrderStatus') status, coalesce(csv_col(h.hd, r, 'ShiftName'), '') shift, csv_col(h.hd, r, 'ProductName') product, coalesce(csv_col(h.hd, r, 'ProductCode'), '') pcode, csv_col(h.hd, r, 'CategoryName') category,
          csv_col(h.hd, r, 'StartingOrder') st, csv_col(h.hd, r, 'CustomerAdjustment') ca, csv_col(h.hd, r, 'SupplierAdjustment') sa, csv_col(h.hd, r, 'UnitsOrdered') uo, csv_col(h.hd, r, 'UnitsInvoiced') ui, csv_col(h.hd, r, 'UnitPrice') up, csv_col(h.hd, r, 'TotalOrderAmount') tot,
          regexp_replace(coalesce(csv_col(h.hd, r, 'LocationCode'), ''), '\D', '', 'g') rowloc, p.pulled_at at, p.id
        from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
        where p.site = 'supplyit' and p.what like 'sup_day_%' and p.id > p_from and p.id <= p_to and s->>'url' like '%ExportOrders%' and csv_col(h.hd, r, 'OrderViewType') = 'PurchaseOrder') q
  where loc ~ '^\d{5,7}$' and rowloc = loc and oid ~ '^\d+$' and pcode <> '' and case when d ~ '^\d{4}-\d{2}-\d{2}$' then d::date > (at at time zone 'America/Chicago')::date else false end
  order by loc, oid, pcode, shift, id desc
  on conflict (location_code, order_id, product_code, shift) do update set day = excluded.day, status = excluded.status, product = excluded.product, category = excluded.category, starting = excluded.starting, cust_adj = excluded.cust_adj, sup_adj = excluded.sup_adj, ordered = excluded.ordered, invoiced = excluded.invoiced, unit_price = excluded.unit_price, order_total = excluded.order_total, read_at = excluded.read_at
    where sup_orders_ahead.read_at <= excluded.read_at;
  get diagnostics n = row_count; return n;
end $$;
-- the orders ahead as of each store's newest reading, for days that are still ahead
create or replace function public.sup_ahead() returns setof public.sup_orders_ahead language sql stable security definer set search_path to 'public' as $$
  select a.* from sup_orders_ahead a join (select location_code c, max(read_at) m from sup_orders_ahead group by 1) n on n.c = a.location_code and n.m = a.read_at where a.day > (now() at time zone 'America/Chicago')::date $$;

-- sup_refresh(): two insertions, the rest untouched. Days after the day of the reading go to sup_orders_ahead.
do $do$
declare v text := pg_get_functiondef('public.sup_refresh()'::regprocedure);
  a1 constant text := $a$ and d ~ '^\d{4}-\d{2}-\d{2}$' and pcode <> ''$a$; b1 constant text := $b$ and pcode <> '' and case when d ~ '^\d{4}-\d{2}-\d{2}$' then d::date <= (at at time zone 'America/Chicago')::date else false end$b$;
  a2 constant text := 'get diagnostics a = row_count;'; b2 constant text := 'get diagnostics a = row_count;' || chr(10) || '  perform sup_ahead_file(v_from, v_to);   -- days after the day of the reading';
begin
  if position('sup_ahead_file' in v) > 0 then return; end if;
  if (length(v) - length(replace(v, a1, ''))) <> length(a1) or (length(v) - length(replace(v, a2, ''))) <> length(a2) then raise exception 'sup_refresh is not as this expects: add the two lines by hand'; end if;
  execute replace(replace(v, a1, b1), a2, b2);
end $do$;
-- sup_load_next() (older months by hand): through the same door, so it can't meet the timer
do $do$
declare v text := pg_get_functiondef('public.sup_load_next()'::regprocedure);
  a1 constant text := $a$rid := night_call('site-look', b, 170000);$a$; b1 constant text := $b$rid := sup_send(b, 'older months'); if rid is null then return jsonb_build_object('say', 'somebody else is reading: nothing sent', 'before', a); end if;$b$;
  a2 constant text := $a$a->'got' where id = c.id;$a$; b2 constant text := $b$a->'got' where id = c.id; perform sup_free('older months');$b$;
begin
  if position('sup_send' in v) > 0 then return; end if;
  if position(a1 in v) = 0 or position(a2 in v) = 0 then raise exception 'sup_load_next is not as this expects'; end if;
  execute replace(replace(v, a1, b1), a2, b2);
end $do$;

-- the rules for one answer. got: { store: rows, or "nothing" when the site shows no such orders, or "failed: why" }. Reads only what it is given.
create or replace function public.sup_daily_judge(p_kind text, p_stores text[], p_label text, p_from date, p_to date, p_status integer, p_timed_out boolean, p jsonb) returns jsonb language plpgsql immutable set search_path to 'public' as $$
declare v_sets jsonb; s jsonb; st text; x text; nb text; got jsonb := '{}'; bad integer := 0; none integer := 0; d1 text := to_char(p_from, 'FMMM/FMDD/YYYY'); d2 text := to_char(p_to, 'FMMM/FMDD/YYYY');
  u text := case p_kind when 'orders' then '%/ExportOrders%' when 'invoices' then '%/ExportInvoices%' else '%/ExportOrderTemplates%' end;
begin
  if p_timed_out or p_status is distinct from 200 then return jsonb_build_object('outcome', 'failed: the reader answered ' || case when p_timed_out then 'nothing in time' else coalesce(p_status::text, 'nothing') end); end if;
  if p is null or jsonb_typeof(p) <> 'object' then return jsonb_build_object('outcome', 'failed: an answer that can''t be read'); end if;
  x := left(regexp_replace(coalesce(p->>'error', ''), '\S+@\S+', '(email)', 'g'), 200); if x <> '' then return jsonb_build_object('outcome', 'failed: ' || x); end if;
  x := coalesce(p->>'stopped', ''); if x <> '' then return jsonb_build_object('outcome', 'refused: ' || left(x, 200)); end if;
  v_sets := coalesce(p->'sets', '[]'); if jsonb_typeof(v_sets) <> 'array' then return jsonb_build_object('outcome', 'failed: an answer that can''t be read'); end if;
  for s in select * from jsonb_array_elements(v_sets) loop
    x := coalesce(s->>'posted', '') || ' ' || coalesce(s->>'err', '');
    if x ~ '^(401|403|407|429|5\d\d) ' or x ~* 'captcha|too many requests|rate limit|access denied|forbidden|not authorized|temporarily blocked' then return jsonb_build_object('outcome', 'refused at ' || regexp_replace(coalesce(s->>'option', '?'), '\D', '', 'g') || ': ' || left(regexp_replace(btrim(x), '\S+@\S+', '(email)', 'g'), 200)); end if;
  end loop;
  if p->>'kept' is distinct from p_label then return jsonb_build_object('outcome', 'failed: not kept: ' || left(coalesce(p->>'kept', 'nothing said'), 120)); end if;
  foreach st in array p_stores loop
    s := null; select e into s from jsonb_array_elements(v_sets) e where e->>'option' = '~(' || st || ')' and e->>'url' like u limit 1;
    nb := coalesce(s->>'note', ''); x := null;
    if s is null or coalesce(s->>'err', '') <> '' then x := 'failed: page not read';
    elsif p_kind <> 'templates' and (nb !~ ('StartDate was [^;"]* now ' || d1 || '[;"]') or nb !~ ('EndDate was [^;"]* now ' || d2 || '[;"]') or nb ~ 'NOT |ended as|no such box|no calendar|not offered|not reached|stops at') then x := 'failed: dates not set';
    elsif coalesce(s->>'posted', '') like '200 text/html%' then x := 'nothing';
    elsif coalesce(s->>'posted', '') not like '200 text/csv%' then x := 'failed: ' || left(coalesce(s->>'posted', 'no answer'), 60);
    elsif coalesce((s->>'rows')::int, 0) >= 12000 then x := 'failed: reached the row cap'; end if;
    if x = 'nothing' then none := none + 1; elsif x is not null then bad := bad + 1; end if;
    got := got || jsonb_build_object(st, coalesce(to_jsonb(x), to_jsonb(coalesce((s->>'rows')::int, 0))));
  end loop;
  -- every store of an orders step answering with a page instead of rows is not "no orders": the site is showing something else
  if p_kind <> 'invoices' and none = cardinality(p_stores) and none > 1 then return jsonb_build_object('outcome', 'refused: the site answered with a page for every store, not with rows', 'got', got); end if;
  if bad > 0 then return jsonb_build_object('outcome', 'failed: ' || bad || ' of ' || cardinality(p_stores) || ' stores', 'got', got); end if;
  return jsonb_build_object('outcome', 'ok', 'got', got);
end $$;

-- standing orders from readings kept as sup_tmpl_...: a line read again is updated, a line no longer there gets gone_on and ends the day before
create or replace function public.sup_templates_refresh() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_from bigint; v_to bigint; n integer := 0; c integer := 0; g integer := 0; l jsonb;
begin
  select last_template_pull into v_from from sup_reader where one for update;
  select max(id) into v_to from raw_pulls where site = 'supplyit' and what like 'sup_tmpl_%' and id > v_from;
  if v_to is null then return jsonb_build_object('stores', 0); end if;
  select jsonb_agg(to_jsonb(q)) into l from (select distinct on (loc, pcode) loc, pcode, csv_col(hd, r, 'ProductName') product, csv_col(hd, r, 'CategoryName') category, csv_col(hd, r, 'OrderTemplateID') tid,
      orc_num(csv_col(hd, r, 'SundayQuantity')) q0, orc_num(csv_col(hd, r, 'MondayQuantity')) q1, orc_num(csv_col(hd, r, 'TuesdayQuantity')) q2, orc_num(csv_col(hd, r, 'WednesdayQuantity')) q3, orc_num(csv_col(hd, r, 'ThursdayQuantity')) q4, orc_num(csv_col(hd, r, 'FridayQuantity')) q5, orc_num(csv_col(hd, r, 'SaturdayQuantity')) q6,
      csv_col(hd, r, 'StartDate')::date a, nullif(csv_col(hd, r, 'EndDate'), '')::date z, coalesce(csv_col(hd, r, 'CalculatorStrategy'), '') calc, at
    from (select p.id, p.pulled_at at, regexp_replace(s->>'option', '\D', '', 'g') loc, h.hd, r, csv_col(h.hd, r, 'ProductCode') pcode from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x, lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
          where p.site = 'supplyit' and p.what like 'sup_tmpl_%' and p.id > v_from and p.id <= v_to and s->>'url' like '%ExportOrderTemplates%') w
    where csv_col(hd, r, 'LocationCode') = loc and csv_col(hd, r, 'OrderViewType') = 'PurchaseOrder' and pcode <> '' order by loc, pcode, id desc) q;
  if l is not null then
    with f as (select * from jsonb_to_recordset(l) as x(loc text, pcode text, product text, category text, tid text, q0 numeric, q1 numeric, q2 numeric, q3 numeric, q4 numeric, q5 numeric, q6 numeric, a date, z date, calc text, at timestamptz))
    select count(distinct loc), count(*) filter (where (t.sun, t.mon, t.tue, t.wed, t.thu, t.fri, t.sat, t.start_day, t.end_day, t.calculator) is distinct from (q0, q1, q2, q3, q4, q5, q6, a, z, calc)) into n, c from f left join sup_order_templates t on t.location_code = f.loc and t.product_code = f.pcode;
    with f as (select * from jsonb_to_recordset(l) as x(loc text, pcode text, product text, category text, tid text, q0 numeric, q1 numeric, q2 numeric, q3 numeric, q4 numeric, q5 numeric, q6 numeric, a date, z date, calc text, at timestamptz))
    insert into sup_order_templates (location_code, product_code, product, category, template_id, sun, mon, tue, wed, thu, fri, sat, start_day, end_day, calculator, read_at) select loc, pcode, product, category, tid, q0, q1, q2, q3, q4, q5, q6, a, z, calc, at from f
    on conflict (location_code, product_code) do update set product = excluded.product, category = excluded.category, template_id = excluded.template_id, sun = excluded.sun, mon = excluded.mon, tue = excluded.tue, wed = excluded.wed, thu = excluded.thu, fri = excluded.fri, sat = excluded.sat, start_day = excluded.start_day, end_day = excluded.end_day, calculator = excluded.calculator, read_at = excluded.read_at, gone_on = null;
    -- a reading with fewer than half the store's lines marks nothing as gone
    with r as (select q.loc, q.at, (q.at at time zone 'America/Chicago')::date d from (select x->>'loc' loc, max((x->>'at')::timestamptz) at, count(*) n from jsonb_array_elements(l) x group by 1) q where q.n * 2 >= (select count(*) from sup_order_templates y where y.location_code = q.loc and y.gone_on is null))
    update sup_order_templates t set gone_on = r.d, end_day = least(coalesce(t.end_day, r.d - 1), r.d - 1) from r where t.location_code = r.loc and t.gone_on is null and t.read_at < r.at - interval '30 minutes';
    get diagnostics g = row_count;
  end if;
  update sup_reader set last_template_pull = v_to, updated_at = now() where one;
  return jsonb_build_object('stores', n, 'lines_changed', c, 'lines_gone', g);
end $$;

-- a run is made, nothing is sent yet. Dates: from the first day not invoiced yet (at most 15 days back), and never less than three days back, to four days ahead.
create or replace function public.sup_daily_start(p_how text default 'hand', p_from date default null, p_to date default null, p_stores text[] default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t date := (now() at time zone 'America/Chicago')::date; a date; z date := coalesce(p_to, t + 4); s text[]; rid bigint; i integer;
begin
  perform pg_advisory_xact_lock(hashtext('sup_daily'));
  if exists (select 1 from sup_daily_runs where finished_at is null) then return jsonb_build_object('ok', false, 'why', 'a run is on'); end if;
  if p_how = 'timer' and exists (select 1 from sup_daily_runs where how = 'timer' and day = t) then return jsonb_build_object('ok', false, 'why', 'already run today'); end if;
  a := coalesce(p_from, least(t - 3, (select min(day) from sup_order_lines where day >= t - 15 and day <= t and status is distinct from 'Invoiced')));
  select array_agg(code order by code) into s from sup_stores where p_stores is null or code = any (p_stores);
  if s is null or a > z then return jsonb_build_object('ok', false, 'why', 'no stores, or the dates are the wrong way round'); end if;
  insert into sup_daily_runs (day, how, from_day, to_day) values (t, p_how, a, z) returning id into rid;
  for i in 0..(cardinality(s) - 1) / 4 loop insert into sup_daily_steps (run_id, kind, stores, from_day, to_day) values (rid, 'orders', s[i * 4 + 1:i * 4 + 4], a, z); end loop;
  return jsonb_build_object('ok', true, 'run', rid, 'from', a, 'to', z, 'stores', cardinality(s), 'steps', (cardinality(s) + 3) / 4);
end $$;

create or replace function public.sup_daily_end(p_run bigint, p_why text default null, p_refused boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r sup_daily_runs; f jsonb; g jsonb; k integer := 0; j jsonb := '{}'; v_in integer; v_all integer; v_tell text := p_why; v_open integer;
begin
  select * into r from sup_daily_runs where id = p_run;
  begin loop f := sup_refresh(); k := k + 1; j := j || jsonb_build_object('other_store', coalesce((j->>'other_store')::int, 0) + (f->>'skipped_other_store')::int); exit when not (f->>'more')::boolean or k >= 5; end loop; exception when others then v_tell := coalesce(v_tell || '; ', '') || 'filing failed: ' || left(sqlerrm, 120); end;
  begin g := sup_templates_refresh(); exception when others then v_tell := coalesce(v_tell || '; ', '') || 'standing orders not filed: ' || left(sqlerrm, 120); end;
  select count(distinct u) into v_all from sup_daily_steps s, unnest(s.stores) u where s.run_id = p_run and s.kind = 'orders';
  select count(distinct e.key) into v_in from sup_daily_steps s, jsonb_each(coalesce(s.got, '{}')) e where s.run_id = p_run and s.kind = 'orders' and (jsonb_typeof(e.value) = 'number' or e.value = '"nothing"');
  select count(*) into v_open from sup_daily_steps s where s.run_id = p_run and s.outcome is null;
  update sup_daily_steps set outcome = 'not sent', done_at = now() where run_id = p_run and outcome is null;
  j := j || jsonb_build_object('stores', v_all, 'stores_in', v_in, 'requests', (select count(*) from sup_daily_steps where run_id = p_run and sent_at is not null), 'not_sent', v_open, 'templates', coalesce(g, '{}'),
    'invoice_stores', (select count(distinct e.key) from sup_daily_steps s, jsonb_each(coalesce(s.got, '{}')) e where s.run_id = p_run and s.kind = 'invoices' and jsonb_typeof(e.value) = 'number'),
    'nothing', (select coalesce(jsonb_agg(distinct e.key), '[]') from sup_daily_steps s, jsonb_each(coalesce(s.got, '{}')) e where s.run_id = p_run and s.kind = 'orders' and e.value = '"nothing"'),
    -- lines on file for an order that this run read again, which the order no longer has: counted, left as they were
    'lines_left_over', (select count(*) from sup_order_lines o join (select location_code c, order_id i, max(loaded_at) m from sup_order_lines where day between r.from_day and r.to_day group by 1, 2) n on n.c = o.location_code and n.i = o.order_id where o.day between r.from_day and r.to_day and n.m >= r.started_at and o.loaded_at < r.started_at));
  update sup_daily_runs set finished_at = clock_timestamp(), phase = 'done', refused = p_refused, why = v_tell, summary = j, state = case when p_refused then 'stopped' when v_in < v_all or v_tell is not null or (j->>'other_store')::int > 0 then 'partly' else 'good' end where id = p_run;
  return jsonb_build_object('say', 'done', 'run', p_run, 'why', v_tell, 'summary', j);
end $$;

-- one step forward: judge the answer that is in, then send at most one request. The timer's runs send from 5:08 to 5:48 AM Central only, so the last
-- answer is in, or given up on (170 seconds), before Crunchtime and Oracle start at 6:00. A hand run sends nothing from 3:50 to 8:00 AM.
create or replace function public.sup_daily_tick() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t time := (now() at time zone 'America/Chicago')::time; d date := (now() at time zone 'America/Chicago')::date; r sup_daily_runs; c sup_daily_steps; h record; j jsonb; a jsonb; b jsonb; rid bigint; v text; s text[]; i integer; f jsonb; lab jsonb; u constant text := 'https://app.supplyit.com';
begin
  if not pg_try_advisory_xact_lock(hashtext('sup_daily')) then return jsonb_build_object('say', 'another run is at it'); end if;
  select * into r from sup_daily_runs where finished_at is null order by id limit 1;
  if r.id is null then return jsonb_build_object('say', 'no run is on'); end if;
  select * into c from sup_daily_steps where run_id = r.id and sent_at is not null and done_at is null order by id limit 1;
  if c.id is not null then
    select q.status_code, q.timed_out, q.content into h from net._http_response q where q.id = c.request_id;
    if not found then
      if c.sent_at > now() - interval '6 minutes' then return jsonb_build_object('say', 'no answer yet', 'step', c.id, 'seconds', round(extract(epoch from now() - c.sent_at))); end if;
      a := jsonb_build_object('outcome', 'failed: no answer');
    else
      -- given up on after 170 seconds while the browser may still be open: wait it out before anything else
      if h.timed_out and c.sent_at > now() - interval '5 minutes' then return jsonb_build_object('say', 'waiting out a late answer', 'step', c.id); end if;
      begin j := h.content::jsonb; exception when others then j := null; end;
      a := sup_daily_judge(c.kind, c.stores, case c.kind when 'templates' then 'sup_tmpl_' else 'sup_day_' end || to_char(r.day, 'YYYYMMDD'), c.from_day, c.to_day, h.status_code, h.timed_out, j);
    end if;
    update sup_daily_steps set done_at = now(), outcome = a->>'outcome', got = a->'got' where id = c.id;
    perform sup_free('morning read');
    if a->>'outcome' like 'refused%' then return sup_daily_end(r.id, substr(a->>'outcome', 1, 260), true); end if;
    if a->>'outcome' like 'failed%' then
      if (select count(*) from sup_daily_steps where run_id = r.id and outcome like 'failed%') >= 2 then return sup_daily_end(r.id, 'two calls did not finish, the last: ' || substr(a->>'outcome', 1, 200)); end if;
      select array_agg(x order by x) into s from unnest(c.stores) x where a->'got'->x is null or a->'got'->>x like 'failed%';
      if s is not null and c.try = 1 then insert into sup_daily_steps (run_id, kind, stores, from_day, to_day, try) values (r.id, c.kind, s, c.from_day, c.to_day, 2); end if;
    end if;
  end if;
  if r.how = 'timer' and (d <> r.day or t >= time '05:48' or t < time '05:08') then return sup_daily_end(r.id, case when exists (select 1 from sup_daily_steps where run_id = r.id and kind = 'orders' and outcome is null) then 'out of time before every store was read' end); end if;
  if r.how = 'hand' and t between time '03:50' and time '08:00' then return jsonb_build_object('say', 'a hand run waits until 8:00 AM'); end if;
  select * into c from sup_daily_steps where run_id = r.id and sent_at is null and outcome is null order by case kind when 'orders' then 1 when 'invoices' then 2 else 3 end, id limit 1;
  if c.id is null and r.phase = 'orders' then
    -- the orders are in: file them, then ask for what they show is missing. Invoices first (an invoiced order with no invoice line on file), then the standing orders read longest ago
    begin i := 0; loop f := sup_refresh(); i := i + 1; exit when not (f->>'more')::boolean or i >= 5; end loop; exception when others then return sup_daily_end(r.id, 'filing failed: ' || left(sqlerrm, 160)); end;
    if (f->>'skipped_other_store')::int > 0 then return sup_daily_end(r.id, 'the site answered with another store''s rows: not filed', true); end if;
    select array_agg(distinct o.location_code order by o.location_code) into s from sup_order_lines o where o.day >= r.day - 21 and o.status = 'Invoiced' and o.order_total <> 0 and not exists (select 1 from sup_invoice_items x where x.location_code = o.location_code and x.order_id = o.order_id);
    if s is not null then for i in 0..(cardinality(s) - 1) / 4 loop insert into sup_daily_steps (run_id, kind, stores, from_day, to_day) values (r.id, 'invoices', s[i * 4 + 1:i * 4 + 4], r.day - 21, r.day + 1); end loop; end if;
    select array_agg(q.c order by q.c) into s from (select z.code c from sup_stores z left join (select location_code, max(read_at) m from sup_order_templates group by 1) m on m.location_code = z.code where m.m is null or m.m < now() - interval '5 days 12 hours' order by m.m nulls first, z.code limit 8) q;
    if s is not null then for i in 0..(cardinality(s) - 1) / 4 loop insert into sup_daily_steps (run_id, kind, stores) values (r.id, 'templates', s[i * 4 + 1:i * 4 + 4]); end loop; end if;
    update sup_daily_runs set phase = 'extras' where id = r.id;
    select * into c from sup_daily_steps where run_id = r.id and sent_at is null and outcome is null order by case kind when 'invoices' then 2 else 3 end, id limit 1;
  end if;
  if c.id is null then return sup_daily_end(r.id); end if;
  select jsonb_agg('~(' || x || ')' order by o) into lab from unnest(c.stores) with ordinality q(x, o);
  b := jsonb_build_object('site', 'supplyit', 'mode', 'explore', 'keep', case c.kind when 'templates' then 'sup_tmpl_' else 'sup_day_' end || to_char(r.day, 'YYYYMMDD'), 'urls', jsonb_build_array(u || '/Access/Home/Relocate'), 'each_click', jsonb_build_object('start', u || '/Access/Home/Relocate', 'labels', lab),
    'more_urls', jsonb_build_array(u || '/Location/Exchange/' || case c.kind when 'orders' then 'ExportOrders' when 'invoices' then 'ExportInvoices' else 'ExportOrderTemplates' end), 'press', 'Build Report', 'post_form', true, 'rows', 12000);
  if c.kind <> 'templates' then b := b || jsonb_build_object('pick_option', jsonb_build_object('DateRangeList.SelectedOptionValue', 'Custom'), 'date_boxes', jsonb_build_object('DateRangeList.DoubleTextBox.StartDate', to_char(c.from_day, 'MM/DD/YYYY'), 'DateRangeList.DoubleTextBox.EndDate', to_char(c.to_day, 'MM/DD/YYYY'))); end if;
  if c.kind = 'invoices' then b := b || jsonb_build_object('set_checks', jsonb_build_object('WithDetails', 'on')); end if;
  rid := sup_send(b, 'morning read');
  if rid is null then return jsonb_build_object('say', 'somebody else is reading: waiting', 'before', a); end if;
  update sup_daily_steps set request_id = rid, sent_at = now() where id = c.id;
  return jsonb_build_object('say', 'sent', 'step', c.id, 'kind', c.kind, 'stores', c.stores, 'before', a, 'left', (select count(*) from sup_daily_steps where run_id = r.id and sent_at is null and outcome is null));
end $$;

-- what the timer calls every minute of the 5 o'clock hour: opens the day's run once, then moves it along
create or replace function public.sup_daily() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t time := (now() at time zone 'America/Chicago')::time; d date := (now() at time zone 'America/Chicago')::date; k integer; h bigint;
begin
  if t < time '05:08' or t >= time '06:00' then return null; end if;
  -- a hand run left open overnight is closed; one with a request still out is waited for
  select id into h from sup_daily_runs where finished_at is null and how = 'hand' order by id limit 1;
  if h is not null then
    if exists (select 1 from sup_daily_steps where run_id = h and sent_at > now() - interval '6 minutes' and done_at is null) then return jsonb_build_object('say', 'a hand run is open'); end if;
    return sup_daily_end(h, 'left open, closed by the morning read');
  end if;
  if not exists (select 1 from sup_daily_runs where finished_at is null) then
    if t >= time '05:30' or exists (select 1 from sup_daily_runs where how = 'timer' and day = d) then return null; end if;
    select count(*) into k from (select refused, started_at from sup_daily_runs where how = 'timer' order by id desc limit 2) q where refused and started_at > coalesce((select cleared_at from sup_reader where one), '-infinity');
    if k >= 2 then return jsonb_build_object('say', 'refused two mornings in a row: waiting for a person'); end if;
    perform sup_daily_start('timer');
  end if;
  return sup_daily_tick();
end $$;
-- a person looked and the sign-in is good again
create or replace function public.sup_daily_clear() returns void language sql security definer set search_path to 'public' as $$ update sup_reader set cleared_at = now(), updated_at = now() where one $$;

-- for Settings > Data. Members only. { allowed, switched_on, waiting, late, last: { day, how, started_at, finished_at, state, why, from, to, stores, stores_in, invoice_stores, template_stores, requests }, today: { stores }, ahead_to, invoiced_to, stores_all }
create or replace function public.dunkin_supplyit_status() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare j jsonb; t timestamp := now() at time zone 'America/Chicago';
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select jsonb_build_object('allowed', true, 'switched_on', exists (select 1 from cron.job where jobname = 'supplyit-daily' and active),
    'waiting', (select count(*) = 2 and bool_and(refused and started_at > coalesce((select cleared_at from sup_reader where one), '-infinity')) from (select refused, started_at from sup_daily_runs where how = 'timer' order by id desc limit 2) q),
    'late', exists (select 1 from cron.job where jobname = 'supplyit-daily' and active) and t::time > time '05:35' and (select min(started_at) from sup_daily_runs) < now() - interval '1 day' and not exists (select 1 from sup_daily_runs where how = 'timer' and day = t::date),
    'last', (select jsonb_build_object('day', day, 'how', how, 'started_at', started_at, 'finished_at', finished_at, 'state', state, 'why', why, 'from', from_day, 'to', to_day, 'stores', summary->'stores', 'stores_in', summary->'stores_in', 'invoice_stores', summary->'invoice_stores', 'template_stores', summary->'templates'->'stores', 'requests', summary->'requests') from sup_daily_runs order by id desc limit 1),
    'today', (select jsonb_build_object('day', t::date, 'stores', count(distinct location_code)) from sup_order_lines where day = t::date), 'ahead_to', (select max(day) from sup_ahead()), 'invoiced_to', (select max(invoice_date) from sup_invoices), 'stores_all', (select count(*) from sup_stores)) into j;
  return j;
end $$;
do $$ declare f text; begin
  foreach f in array array['sup_send(jsonb, text)', 'sup_free(text)', 'sup_ahead_file(bigint, bigint)', 'sup_ahead()', 'sup_daily_judge(text, text[], text, date, date, integer, boolean, jsonb)', 'sup_templates_refresh()', 'sup_daily_start(text, date, date, text[])', 'sup_daily_end(bigint, text, boolean)', 'sup_daily_tick()', 'sup_daily()', 'sup_daily_clear()', 'dunkin_supplyit_status()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role'; end loop;
  grant execute on function public.dunkin_supplyit_status() to authenticated; end $$;
