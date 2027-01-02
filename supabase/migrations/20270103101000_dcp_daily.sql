-- National DCP's bill list, read once a morning. Reading only: it opens the invoice list for each store on the sign-in, ten stores a request.
-- Adds tables and functions. Nothing is deleted. A bill already on file is only brought up to date (paid or not, the amount, the due date).
create table if not exists public.dcp_daily_runs (id bigint generated always as identity primary key, day date not null, how text not null check (how in ('timer', 'hand')), from_pull bigint not null, started_at timestamptz not null default now(), finished_at timestamptz,
  state text not null default 'running' check (state in ('running', 'good', 'partly', 'stopped')), why text, summary jsonb not null default '{}');
create unique index if not exists dcp_daily_runs_timer_day on public.dcp_daily_runs (day) where how = 'timer';
create table if not exists public.dcp_daily_steps (id bigint generated always as identity primary key, run_id bigint not null references public.dcp_daily_runs(id), from_no integer not null, how_many integer not null default 10, try integer not null default 1, request_id bigint, sent_at timestamptz, done_at timestamptz, outcome text, got jsonb);
create index if not exists dcp_daily_steps_run on public.dcp_daily_steps (run_id, id);
do $$ declare t text; begin foreach t in array array['dcp_daily_runs', 'dcp_daily_steps'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on table public.%I from public, anon, authenticated', t); end loop; end $$;

-- an older reading never overwrites a newer one (tidy_refresh goes through every reading ever kept under 'ndcp_invoices')
do $do$ declare s text := pg_get_functiondef('public.tidy_refresh()'::regprocedure); a constant text := 'paid_on = excluded.paid_on, loaded_at = excluded.loaded_at;'; begin
  if (length(s) - length(replace(s, a, ''))) / length(a) <> 1 then raise exception 'tidy_refresh has changed'; end if;
  execute replace(s, a, 'paid_on = excluded.paid_on, loaded_at = excluded.loaded_at where dcp_invoices.loaded_at <= excluded.loaded_at;');
end $do$;

-- the rows of the readings kept after p_after, with the store each was read under
create or replace function public.dcp_bills_read(p_after bigint) returns table (store text, pc text, inv text, po text, ord text, typ text, d date, kind text, amt numeric, due date, pay text, at timestamptz, pull bigint) language sql stable security definer set search_path to 'public' as $$
  select split_part(s->>'option', ' ', 1), r->>1, r->>2, r->>3, r->>4, r->>5, us_date(r->>6), r->>7, us_num(r->>8), us_date(r->>9), coalesce(r->>10, ''), p.pulled_at, p.id
  from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'tables') t, jsonb_array_elements(t->'tables') x, jsonb_array_elements(x->'rows') r
  where p.site = 'ndcp' and p.what = 'dcp_bills_day' and p.id > p_after and jsonb_array_length(r) >= 10 and r->>1 ~ '^\d{5,7}$' and r->>2 ~ '^\d+$' $$;

-- files them. A store's rows are filed only when every row names that store
create or replace function public.dcp_bills_file(p_after bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n integer; n_mixed integer; n_new integer; v_ok text[];
begin
  select coalesce(array_agg(q.store) filter (where q.same and exists (select 1 from ct_locations l where l.code = q.store)), '{}'), count(*) filter (where not q.same) into v_ok, n_mixed from (select f.store, bool_and(f.pc = f.store) same from dcp_bills_read(p_after) f group by 1) q;
  select count(*) into n_new from (select distinct f.pc, f.inv from dcp_bills_read(p_after) f where f.store = any (v_ok) and not exists (select 1 from dcp_invoices i where i.location_code = f.pc and i.invoice = f.inv)) q;
  insert into dcp_invoices (location_code, invoice, po, order_no, order_type, invoice_date, kind, amount, due, paid, paid_on, loaded_at)
  select distinct on (f.pc, f.inv) f.pc, f.inv, f.po, f.ord, f.typ, f.d, f.kind, f.amt, f.due, f.pay ~ '\d{1,2}/\d{1,2}/\d{4}', us_date(substring(f.pay from '(\d{1,2}/\d{1,2}/\d{4})')), f.at from dcp_bills_read(p_after) f
  where f.store = any (v_ok) order by f.pc, f.inv, f.pull desc
  on conflict (location_code, invoice) do update set po = excluded.po, order_no = excluded.order_no, order_type = excluded.order_type, invoice_date = excluded.invoice_date, kind = excluded.kind, amount = excluded.amount, due = excluded.due, paid = excluded.paid, paid_on = excluded.paid_on, loaded_at = excluded.loaded_at
    where dcp_invoices.loaded_at <= excluded.loaded_at;
  get diagnostics n = row_count;
  return jsonb_build_object('bills', n, 'new', n_new, 'mixed_stores', n_mixed, 'stores', to_jsonb(v_ok));
end $$;

-- how a request went: 'ok', 'refused: ...' (stop for the day) or 'failed: ...' (asked once more)
create or replace function public.dcp_daily_judge(p_status integer, p_timed_out boolean, j jsonb) returns jsonb language plpgsql immutable set search_path to 'public' as $$
declare e text := coalesce(j->>'error', ''); g jsonb; bad integer;
begin
  if p_timed_out or j is null then return jsonb_build_object('outcome', 'failed: no readable answer'); end if;
  if p_status = 401 then return jsonb_build_object('outcome', 'refused: our own reader turned the request away'); end if;
  if j->>'stopped' ~* 'password|signed out' or e ~* 'asked for a password|signed out' then return jsonb_build_object('outcome', 'refused: National DCP asks for a sign-in'); end if;
  if j->>'stopped' is not null then return jsonb_build_object('outcome', 'refused: ' || left(j->>'stopped', 160)); end if;
  if e <> '' then return jsonb_build_object('outcome', 'failed: ' || left(e, 160)); end if;
  if j->>'kept' is distinct from 'dcp_bills_day' then return jsonb_build_object('outcome', 'failed: not kept'); end if;
  if jsonb_array_length(coalesce(j->'sets', '[]')) = 0 then return jsonb_build_object('outcome', 'refused: National DCP is signed out. Sign in again on Kernel'); end if;
  select jsonb_object_agg(split_part(s->>'option', ' ', 1), case when s->>'err' is not null then to_jsonb('failed'::text) else coalesce(s->'rows', '0') end), count(*) filter (where s->>'err' is not null or coalesce((s->>'rows')::int, 0) = 0) into g, bad from jsonb_array_elements(j->'sets') s;
  return jsonb_build_object('outcome', case when bad > 0 then 'failed: ' || bad || ' stores did not show' else 'ok' end, 'got', g, 'options', (j->'did'->>'options')::int);
end $$;

-- the only door: one vendor page at a time, and never in front of the morning reads' own requests
create or replace function public.dcp_send(p_body jsonb) returns bigint language plpgsql security definer set search_path to 'public' as $$
begin
  if p_body->>'site' is distinct from 'ndcp' then raise exception 'dcp_send is for National DCP only'; end if;
  if exists (select 1 from orc_night_state s where s.busy_until > now()) or exists (select 1 from sup_reader s where s.busy_until > now()) or exists (select 1 from net.http_request_queue) then return null; end if;
  return night_call('site-look', p_body, 170000);
end $$;

create or replace function public.dcp_daily_start(p_how text default 'hand') returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t date := (now() at time zone 'America/Chicago')::date; rid bigint;
begin
  perform pg_advisory_xact_lock(hashtext('dcp_daily'));
  if exists (select 1 from dcp_daily_runs where finished_at is null) then return jsonb_build_object('ok', false, 'why', 'a run is on'); end if;
  if p_how = 'timer' and exists (select 1 from dcp_daily_runs where how = 'timer' and day = t) then return jsonb_build_object('ok', false, 'why', 'already run today'); end if;
  insert into dcp_daily_runs (day, how, from_pull) values (t, p_how, coalesce((select max(id) from raw_pulls), 0)) returning id into rid;
  insert into dcp_daily_steps (run_id, from_no) select rid, g from generate_series(1, 101, 10) g;
  return jsonb_build_object('ok', true, 'run', rid);
end $$;

create or replace function public.dcp_daily_end(p_run bigint, p_why text default null, p_stop boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r dcp_daily_runs; f jsonb := '{}'; v text := p_why; n_open integer; n_miss jsonb; n_all integer; n_in integer; j jsonb;
begin
  select * into r from dcp_daily_runs where id = p_run;
  begin f := dcp_bills_file(r.from_pull); exception when others then v := coalesce(v || '; ', '') || 'filing failed: ' || left(sqlerrm, 120); end;
  select count(*) into n_open from dcp_daily_steps where run_id = p_run and outcome is null;
  update dcp_daily_steps set outcome = 'not sent', done_at = now() where run_id = p_run and outcome is null;
  -- a store with bills on file is missed when this run brought none of them
  select count(distinct location_code) into n_all from dcp_invoices;
  select coalesce(jsonb_agg(c order by c), '[]') into n_miss from (select distinct location_code c from dcp_invoices) q where not coalesce(f->'stores', '[]') ? c;
  n_in := n_all - jsonb_array_length(n_miss);
  if coalesce((f->>'mixed_stores')::int, 0) > 0 then v := coalesce(v || '; ', '') || (f->>'mixed_stores') || ' stores came back with another store''s bills: not filed'; end if;
  j := (f - 'stores') || jsonb_build_object('stores', n_all, 'stores_in', n_in, 'missed', n_miss, 'not_sent', n_open, 'requests', (select count(*) from dcp_daily_steps where run_id = p_run and sent_at is not null));
  update dcp_daily_runs set finished_at = clock_timestamp(), why = v, summary = j, state = case when p_stop then 'stopped' when v is not null or n_in < n_all then 'partly' else 'good' end where id = p_run;
  return jsonb_build_object('say', 'done', 'run', p_run, 'why', v, 'summary', j);
end $$;

create or replace function public.dcp_daily_tick() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t time := (now() at time zone 'America/Chicago')::time; d date := (now() at time zone 'America/Chicago')::date; r dcp_daily_runs; c dcp_daily_steps; h record; j jsonb; a jsonb; rid bigint; top integer;
begin
  if not pg_try_advisory_xact_lock(hashtext('dcp_daily')) then return jsonb_build_object('say', 'another run is at it'); end if;
  select * into r from dcp_daily_runs where finished_at is null order by id limit 1;
  if r.id is null then return jsonb_build_object('say', 'no run is on'); end if;
  select * into c from dcp_daily_steps where run_id = r.id and sent_at is not null and done_at is null order by id limit 1;
  if c.id is not null then
    select q.status_code, q.timed_out, q.content into h from net._http_response q where q.id = c.request_id;
    if not found then
      if c.sent_at > now() - interval '6 minutes' then return jsonb_build_object('say', 'no answer yet', 'step', c.id, 'seconds', round(extract(epoch from now() - c.sent_at))); end if;
      a := jsonb_build_object('outcome', 'failed: no answer');
    else
      if h.timed_out and c.sent_at > now() - interval '5 minutes' then return jsonb_build_object('say', 'waiting out a late answer', 'step', c.id); end if;
      begin j := h.content::jsonb; exception when others then j := null; end;
      a := dcp_daily_judge(h.status_code, h.timed_out, j);
    end if;
    update dcp_daily_steps set done_at = now(), outcome = a->>'outcome', got = a->'got' where id = c.id;
    if a->>'outcome' like 'refused%' then return dcp_daily_end(r.id, substr(a->>'outcome', 10, 260), true); end if;
    if a->>'outcome' like 'failed%' then
      if (select count(*) from dcp_daily_steps where run_id = r.id and outcome like 'failed%') >= 3 then return dcp_daily_end(r.id, 'three requests did not finish, the last: ' || substr(a->>'outcome', 9, 200)); end if;
      if c.try = 1 then insert into dcp_daily_steps (run_id, from_no, how_many, try) values (r.id, c.from_no, c.how_many, 2); end if;
    end if;
    -- the store list has grown past what was planned
    select max(from_no + how_many - 1) into top from dcp_daily_steps where run_id = r.id;
    if (a->>'options')::int - 1 > top and top < 150 then insert into dcp_daily_steps (run_id, from_no) values (r.id, top + 1); end if;
  end if;
  select * into c from dcp_daily_steps where run_id = r.id and sent_at is null and outcome is null order by try, id limit 1;
  if c.id is null then return dcp_daily_end(r.id); end if;
  if r.how = 'timer' and (d <> r.day or t >= time '05:00' or t < time '04:00') then return dcp_daily_end(r.id, 'out of time before every store was read'); end if;
  if r.how = 'hand' and (t between time '04:55' and time '05:55' or t between time '06:55' and time '07:42') then return jsonb_build_object('say', 'a hand run waits for the morning reads'); end if;
  rid := dcp_send(jsonb_build_object('site', 'ndcp', 'mode', 'explore', 'keep', 'dcp_bills_day', 'urls', jsonb_build_array('https://natdcp.com/MyNDCP', 'https://ndcp-zend.natdcp.com/invoices'), 'rows', 600, 'each', jsonb_build_object('name', 'pcid', 'from', c.from_no, 'count', c.how_many)));
  if rid is null then return jsonb_build_object('say', 'somebody else is reading: waiting', 'before', a); end if;
  update dcp_daily_steps set request_id = rid, sent_at = now() where id = c.id;
  return jsonb_build_object('say', 'sent', 'step', c.id, 'from', c.from_no, 'before', a);
end $$;

-- the timer's door: opens the day's run at 4:00 AM Central, and moves on a run somebody started by hand
create or replace function public.dcp_daily() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t time := (now() at time zone 'America/Chicago')::time; d date := (now() at time zone 'America/Chicago')::date;
begin
  if exists (select 1 from dcp_daily_runs where finished_at is null) then return dcp_daily_tick(); end if;
  if t < time '04:00' or t >= time '04:15' or exists (select 1 from dcp_daily_runs where how = 'timer' and day = d) then return null; end if;
  perform dcp_daily_start('timer');
  return dcp_daily_tick();
end $$;

-- for the app: how the last read went (members only)
create or replace function public.dunkin_dcp_status() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare t timestamp := now() at time zone 'America/Chicago'; on_ boolean;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  on_ := exists (select 1 from cron.job where jobname = 'dcp-daily' and active);
  return jsonb_build_object('allowed', true, 'switched_on', on_,
    'late', on_ and t::time > time '05:05' and t::date >= date '2027-01-03' and not exists (select 1 from dcp_daily_runs where how = 'timer' and day = t::date),
    'last', (select jsonb_build_object('day', day, 'how', how, 'started_at', started_at, 'finished_at', finished_at, 'state', state, 'why', why, 'stores', summary->'stores', 'stores_in', summary->'stores_in', 'new', summary->'new', 'missed', (select coalesce(jsonb_agg(l.name order by l.name), '[]') from ct_locations l where summary->'missed' ? l.code)) from dcp_daily_runs order by id desc limit 1),
    'read_at', (select max(loaded_at) from dcp_invoices), 'newest', (select max(invoice_date) from dcp_invoices));
end $$;
do $$ declare f text; begin
  foreach f in array array['dcp_bills_read(bigint)', 'dcp_bills_file(bigint)', 'dcp_daily_judge(integer, boolean, jsonb)', 'dcp_send(jsonb)', 'dcp_daily_start(text)', 'dcp_daily_end(bigint, text, boolean)', 'dcp_daily_tick()', 'dcp_daily()', 'dunkin_dcp_status()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role'; end loop;
  grant execute on function public.dunkin_dcp_status() to authenticated; end $$;
