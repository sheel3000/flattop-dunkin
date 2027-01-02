-- To claim: two rules tightened after the top rows were read by hand, and what the page and To do ask for.
--   bill_item_name(item)   a product's name, from DCP's price list or an invoice line
--   dunkin_bills()         members: every finding still open or acted on, what was done, the last run of each check, the totals
--   dunkin_bill(id)        members: one finding's lines side by side and its history
--   dunkin_bill_mark(p)    members: {ids, state: asked | credited | right | refused, day, amount, reason, like: store | all, name} or {ids, undo: true}
--   bills_week(n)          for To do (service role): the few things worth asking about this week, in one line
create or replace function public.bill_item_name(p text) returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce((select min(description) from dcp_catalog where item = p), (select regexp_replace(min(description), '\s+\S*[/*]\S*.*$', '') from dcp_invoice_lines where item = p), 'Item ' || p) $$;
do $$ declare f text; begin
  -- a bill sent again on the first bill's own day, with no lines to look at, is one order split in two trucks, not a repeat
  f := pg_get_functiondef('public.bill_check_dcp()'::regprocedure);
  f := replace(f, 'and (j is not null or cr = 0);', 'and (j is not null or cr = 0 and d > fd);');
  f := replace(f, $x$coalesce((select min(k.description) from dcp_catalog k where k.item = y.vendor_item), 'Item ' || y.vendor_item)$x$, 'bill_item_name(y.vendor_item)');
  f := replace(f, $x$coalesce((select min(k.description) from dcp_catalog k where k.item = e.key), 'Item ' || e.key)$x$, 'bill_item_name(e.key)');
  execute f;
  -- a store that had sold on fewer than five of the ten days before was opening: the donuts were for training
  f := pg_get_functiondef('public.bill_check_kitchen()'::regprocedure);
  f := replace(f, 'exists (select 1 from ct_sales_day x where x.location_code = y.s and x.net > 0 and x.day between y.d - 10 and y.d - 1)', '(select count(*) from ct_sales_day x where x.location_code = y.s and x.net > 0 and x.day between y.d - 10 and y.d - 1) >= 5');
  execute f;
end $$;

create or replace function public.dunkin_bills() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select jsonb_build_object('allowed', true, 'today', (now() at time zone 'America/Chicago')::date,
    'run', (select jsonb_build_object('at', b.at, 'checks', b.checks) from bill_runs b order by b.id desc limit 1),
    'years', (select jsonb_build_object('dcp', (select min(invoice_date) from dcp_invoices), 'sup', (select min(invoice_date) from sup_invoices), 'ct', (select min(day) from bill_numbers))),
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'code', q.code, 'reason', q.reason, 'at', q.added_at, 'name', q.added_name) order by q.id desc), '[]') from bill_rules q where q.undone_at is null),
    'totals', (select jsonb_build_object('asked', coalesce(sum(m.asked_amount) filter (where m.asked_on is not null and m.state <> 'right'), 0), 'asked_n', count(*) filter (where m.asked_on is not null and m.state <> 'right'), 'got', coalesce(sum(m.got_amount) filter (where m.state = 'credited'), 0), 'got_n', count(*) filter (where m.state = 'credited')) from bill_marks m join bill_flags e on e.id = m.flag_id where e.side = 'claim'),
    'flags', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', f.id, 'kind', f.kind, 'side', f.side, 'grp', f.grp, 'code', f.code, 'vendor', f.vendor, 'bill', f.bill, 'day', f.bill_day, 'says', f.says, 'should', f.should, 'amount', f.amount, 'sure', f.sure, 'facts', f.facts,
        'seen', f.first_seen, 'gone', f.gone_on, 'state', nullif(m.state, 'new'), 'asked_on', m.asked_on, 'asked', m.asked_amount, 'got_on', m.got_on, 'got', m.got_amount, 'reason', m.reason, 'name', m.by_name)) order by f.amount * f.sure desc, f.id), '[]')
      from bill_flags f left join bill_marks m on m.flag_id = f.id where coalesce(m.state, 'new') <> 'new' or f.gone_on is null and f.quiet_by is null)) into r;
  return r;
end $$;

create or replace function public.dunkin_bill(p_id text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true, 'id', p_id, 'rows', (select f.rows from bill_flags f where f.id = p_id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('at', c.at, 'name', c.by_name, 'what', c.what, 'amount', coalesce(c.became->'got_amount', c.became->'asked_amount'), 'reason', c.became->'reason') order by c.id desc), '[]') from bill_mark_changes c where c.flag_id = p_id));
end $$;

create or replace function public.dunkin_bill_mark(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare no constant jsonb := '{"allowed":true,"saved":false}'; v_today date := (now() at time zone 'America/Chicago')::date; v_ids text[]; k text; v_state text; v_undo boolean; v_day date; v_amount numeric; v_reason text; v_like text; v_name text; v_all numeric; v_left numeric; v_rule bigint; x record; o bill_marks; n bill_marks; v_last jsonb; v_what text;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 40000 then return no || '{"why":"shape"}'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('ids', 'state', 'undo', 'day', 'amount', 'reason', 'like', 'name') or jsonb_typeof(p->k) <> 'null' and jsonb_typeof(p->k) <> (case k when 'ids' then 'array' when 'undo' then 'boolean' when 'amount' then 'number' else 'string' end) then return no || '{"why":"shape"}'; end if;
  end loop;
  if jsonb_typeof(p->'ids') is distinct from 'array' or jsonb_array_length(p->'ids') not between 1 and 300 then return no || '{"why":"shape"}'; end if;
  select array_agg(distinct z) into v_ids from jsonb_array_elements_text(p->'ids') z;
  if (select count(*) from bill_flags f where f.id = any (v_ids)) <> cardinality(v_ids) then return no || '{"why":"gone"}'; end if;
  v_undo := coalesce((p->>'undo')::boolean, false); v_state := p->>'state'; v_reason := nullif(btrim(p->>'reason'), ''); v_like := p->>'like'; v_name := left(nullif(btrim(p->>'name'), ''), 60); v_amount := (p->>'amount')::numeric;
  begin v_day := coalesce((p->>'day')::date, v_today); exception when others then return no || '{"why":"date"}'; end;
  if not v_undo then
    if v_state is null or v_state not in ('asked', 'credited', 'right', 'refused') then return no || '{"why":"state"}'; end if;
    if v_day > v_today or v_day < date '2025-01-01' then return no || '{"why":"date"}'; end if;
    if length(v_reason) > 300 or v_state = 'right' and v_reason is null then return no || '{"why":"reason"}'; end if;
    if v_state = 'credited' and (v_amount is null or v_amount < 0.01 or v_amount > 1000000) then return no || '{"why":"amount"}'; end if;
    if v_like is not null and (v_state <> 'right' or v_like not in ('store', 'all')) then return no || '{"why":"like"}'; end if;
    if v_like is not null then
      -- what people say is right teaches the checks: the same kind, at this store or at every store, is left alone from now on
      if (select count(distinct (f.kind, case when v_like = 'store' then f.code end)) from bill_flags f where f.id = any (v_ids)) <> 1 then return no || '{"why":"like"}'; end if;
      insert into bill_rules (kind, code, reason, added_by, added_name) select f.kind, case when v_like = 'store' then f.code end, v_reason, auth.uid(), v_name from bill_flags f where f.id = v_ids[1] returning id into v_rule;
    end if;
  end if;
  select sum(f.amount) into v_all from bill_flags f where f.id = any (v_ids); v_left := round(v_amount, 2);
  for x in select f.*, row_number() over (order by f.id desc) rn from bill_flags f where f.id = any (v_ids) order by f.id loop
    select * into o from bill_marks q where q.flag_id = x.id for update;
    if not found then o := null; o.flag_id := x.id; o.state := 'new'; end if;
    n := o;
    if v_undo then
      -- one step back, to what it was before the last change. The step itself stays in the history
      select c.was into v_last from bill_mark_changes c where c.flag_id = x.id order by c.id desc limit 1;
      if v_last is null then continue; end if;
      if o.rule_id is not null then update bill_rules q set undone_at = now(), undone_by = auth.uid(), undone_name = v_name where q.id = o.rule_id and q.undone_at is null; end if;
      n := jsonb_populate_record(null::bill_marks, v_last); n.flag_id := x.id; n.rule_id := null; n.state := coalesce(n.state, 'new'); v_what := 'Taken back';
    else
      n.state := v_state; n.reason := v_reason; n.rule_id := v_rule;
      if v_state = 'asked' then n.asked_on := v_day; n.asked_amount := x.amount; n.got_on := null; n.got_amount := null; v_what := 'Asked the vendor';
      elsif v_state = 'credited' then
        -- one credit for several bills is shared out by what each was worth; the last one takes the odd cent
        n.got_on := v_day; n.got_amount := case when x.rn = 1 then v_left else round(v_amount * x.amount / v_all, 2) end; v_left := v_left - n.got_amount;
        if n.got_amount <= 0 then n.got_amount := 0.01; end if;
        if n.asked_on is null then n.asked_on := v_day; n.asked_amount := x.amount; end if; v_what := 'Credit came';
      elsif v_state = 'refused' then v_what := 'The vendor said no'; else v_what := 'It''s right'; end if;
    end if;
    n.by := auth.uid(); n.by_name := v_name; n.updated_at := clock_timestamp();
    insert into bill_marks values (n.*) on conflict (flag_id) do update set state = excluded.state, asked_on = excluded.asked_on, asked_amount = excluded.asked_amount, got_on = excluded.got_on, got_amount = excluded.got_amount, reason = excluded.reason, rule_id = excluded.rule_id, by = excluded.by, by_name = excluded.by_name, updated_at = excluded.updated_at;
    insert into bill_mark_changes (flag_id, by, by_name, what, was, became) values (x.id, auth.uid(), v_name, v_what, to_jsonb(o), to_jsonb(n));
  end loop;
  update bill_flags f set quiet_by = (select min(q.id) from bill_rules q where q.kind = f.kind and (q.code is null or q.code = f.code) and q.undone_at is null) where f.kind in (select g.kind from bill_flags g where g.id = any (v_ids));
  return jsonb_build_object('allowed', true, 'saved', true, 'n', cardinality(v_ids));
end $$;

-- One task a week, not one a bill: the few asks with the most dollars times how sure, from bills of the last twelve months. A group that goes to the vendor as one ask (61 credits of one day) counts as one.
create or replace function public.bills_week(p_n int default 3) returns jsonb language sql stable security definer set search_path to 'public' as $$
  with g as (select f.grp, count(*) n, sum(f.amount) a, sum(f.amount * f.sure) w, jsonb_agg(f.id order by f.id) ids from bill_flags f left join bill_marks m on m.flag_id = f.id
    where f.side = 'claim' and f.gone_on is null and f.quiet_by is null and coalesce(m.state, 'new') = 'new' and f.bill_day >= (now() at time zone 'America/Chicago')::date - 365 group by 1 order by 4 desc, 1 limit greatest(1, least(p_n, 10))),
  t as (select count(*) n, coalesce(sum(n), 0) bills, coalesce(sum(a), 0) a, coalesce(jsonb_agg(ids), '[]') ids from g)
  select jsonb_build_object('n', n, 'bills', bills, 'amount', a, 'groups', ids, 'page', 'claims', 'text', case when n = 0 then null else n || case when n = 1 then ' thing' else ' things' end || ' to ask vendors about, $' || to_char(round(a), 'FM999,999,999') end) from t $$;
revoke all on function public.bill_item_name(text), public.bills_week(int) from public, anon, authenticated;
revoke all on function public.dunkin_bills(), public.dunkin_bill(text), public.dunkin_bill_mark(jsonb) from public, anon;
grant execute on function public.dunkin_bills(), public.dunkin_bill(text), public.dunkin_bill_mark(jsonb) to authenticated;
