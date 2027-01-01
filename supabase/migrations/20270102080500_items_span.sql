-- keep_items() again, one change: a read is written down when it is asked for and its lines land a little later, so a day worked out within five minutes of a read is worked out once more.
create or replace function public.keep_items(p_days integer default 12) returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $$
declare t timestamptz := clock_timestamp(); v_now timestamptz := now(); d date; m date; done date[] := '{}'; left_ integer := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('keep_items')) then return jsonb_build_object('did', 'nothing', 'why', 'already running'); end if;
  -- every day with item lines on file, one look at the index a day
  for d, left_ in
    with recursive days as (select min(day) as day from ct_items_day union all select (select min(i.day) from ct_items_day i where i.day > days.day) from days where days.day is not null),
    seen as (select l.day, max(l.asked_at) as at from ct_history_log l where l.what = 'items' and l.status = 200 group by 1),
    kept as (select k.day, min(k.made_at) as at from item_days_on k group by 1),
    todo as (select days.day from days left join seen using (day) left join kept using (day) where days.day is not null and (kept.at is null or seen.at > kept.at - interval '5 minutes'))
    select todo.day, (count(*) over ())::integer from todo order by todo.day desc limit greatest(p_days, 1)
  loop
    insert into item_days_kept as k (day, grp, item, part, stores, qty, amount, made_at)
      select d, coalesce(l.state, 'No state') || case when s.code is null then '' else '|kitchen' end, i.item, i.part, count(distinct i.location_code), coalesce(sum(i.qty), 0), coalesce(sum(i.amount), 0), v_now
      from ct_items_day i join ct_locations l on l.code = i.location_code left join sup_stores s on s.code = i.location_code where i.day = d and l.active and l.code <> '000000' group by 2, 3, 4
      on conflict (day, grp, item, part) do update set stores = excluded.stores, qty = excluded.qty, amount = excluded.amount, made_at = excluded.made_at;
    update item_days_kept set stores = 0, qty = 0, amount = 0, made_at = v_now where day = d and made_at < v_now and (qty <> 0 or amount <> 0 or stores <> 0);
    insert into item_days_on as k (day, grp, codes, lines, amount, made_at)
      select d, x.grp, array_agg(x.code order by x.code), sum(x.n), sum(x.a), v_now
      from (select coalesce(l.state, 'No state') || case when s.code is null then '' else '|kitchen' end as grp, l.code, count(*) n, coalesce(sum(i.amount), 0) a
            from ct_items_day i join ct_locations l on l.code = i.location_code left join sup_stores s on s.code = i.location_code where i.day = d and l.active and l.code <> '000000' group by 1, 2) x group by 2
      on conflict (day, grp) do update set codes = excluded.codes, lines = excluded.lines, amount = excluded.amount, made_at = excluded.made_at;
    update item_days_on set codes = '{}', lines = 0, amount = 0, made_at = v_now where day = d and made_at < v_now;
    done := done || d;
  end loop;
  for m in select distinct date_trunc('month', x)::date from unnest(done) x loop
    insert into item_months_kept as k (month, grp, item, part, qty, amount, made_at)
      select m, grp, item, part, sum(qty), sum(amount), v_now from item_days_kept where day >= m and day < (m + interval '1 month')::date group by 2, 3, 4
      on conflict (month, grp, item, part) do update set qty = excluded.qty, amount = excluded.amount, made_at = excluded.made_at;
  end loop;
  return jsonb_build_object('did', cardinality(done), 'left', greatest(coalesce(left_, 0) - cardinality(done), 0), 'days', to_jsonb(done), 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;

-- What sold over p_from..p_to, beside another stretch. Every total is for the days on file only, and the answer says which they are.
-- The comparison is a store a day: only groups of stores with item lines in both stretches count, and the other stretch is scaled to this one's store days
-- (so 9 days on file are never held against 31). days: [day, stores with items, stores that traded, item dollars].
-- cmp: null when nothing matches; same_days is true when each store had as many days on both sides.
create or replace function public.dunkin_items_span(p_from date, p_to date, p_cmp_from date default null, p_cmp_to date default null, p_state text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare r jsonb; a0 date; a1 date; b0 date; b1 date; v_long constant integer := 45;
begin
  if auth.uid() is null or not exists (select 1 from members x where x.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 800 then return jsonb_build_object('allowed', true, 'error', 'dates'); end if;
  -- the whole months inside a long stretch are read by month, the days around them by day
  if p_to - p_from > v_long then
    a0 := (date_trunc('month', p_from - 1) + interval '1 month')::date; a1 := (date_trunc('month', p_to + 1))::date - 1; if a1 < a0 then a0 := null; a1 := null; end if;
  end if;
  if p_cmp_to - p_cmp_from > v_long then
    b0 := (date_trunc('month', p_cmp_from - 1) + interval '1 month')::date; b1 := (date_trunc('month', p_cmp_to + 1))::date - 1; if b1 < b0 then b0 := null; b1 := null; end if;
  end if;
  with don as materialized (select o.* from item_days_on o where o.day >= p_from and o.day <= p_to and o.lines > 0 and (p_state is null or split_part(o.grp, '|', 1) = p_state)),
  pon as materialized (select o.* from item_days_on o where o.day >= p_cmp_from and o.day <= p_cmp_to and o.lines > 0 and (p_state is null or split_part(o.grp, '|', 1) = p_state)),
  g1 as (select grp, sum(cardinality(codes)) sd, count(*) n from don group by 1), g0 as (select grp, sum(cardinality(codes)) sd from pon group by 1),
  f as materialized (select g1.grp, g1.sd sd1, g0.sd sd0, g1.sd::numeric / g0.sd k from g1 join g0 using (grp) where g0.sd > 0),
  c as materialized (select x.item, x.part, sum(x.qty) q, sum(x.amount) a, sum(x.qty) filter (where f.grp is not null) cq, sum(x.amount) filter (where f.grp is not null) ca
        from (select k.grp, k.item, k.part, k.qty, k.amount from item_months_kept k where k.month >= a0 and k.month <= a1 and (p_state is null or split_part(k.grp, '|', 1) = p_state)
              union all select k.grp, k.item, k.part, sum(k.qty), sum(k.amount) from item_days_kept k where k.day >= p_from and k.day <= p_to and (a0 is null or k.day < a0 or k.day > a1) and (p_state is null or split_part(k.grp, '|', 1) = p_state) group by 1, 2, 3) x
        left join f using (grp) group by 1, 2),
  p as materialized (select x.item, x.part, sum(x.qty * f.k) q, sum(x.amount * f.k) a
        from (select k.grp, k.item, k.part, k.qty, k.amount from item_months_kept k where k.month >= b0 and k.month <= b1
              union all select k.grp, k.item, k.part, sum(k.qty), sum(k.amount) from item_days_kept k where k.day >= p_cmp_from and k.day <= p_cmp_to and (b0 is null or k.day < b0 or k.day > b1) group by 1, 2, 3) x
        join f using (grp) group by 1, 2),
  it as materialized (select coalesce(c.item, p.item) item, coalesce(c.q, 0) q, coalesce(c.a, 0) a, coalesce(c.cq, 0) cq, coalesce(c.ca, 0) ca, coalesce(p.q, 0) pq, coalesce(p.a, 0) pa, item_category(coalesce(c.item, p.item)) cat
        from (select * from c where not part) c full join (select * from p where not part) p on p.item = c.item),
  rk as (select it.*, row_number() over (order by a desc) ra, row_number() over (order by q desc) rq from it where cat <> 'Discounts' and (q <> 0 or a <> 0)),
  top as materialized (select * from rk where ra <= 60 or rq <= 60),
  sd as (select day, sum(cardinality(codes)) n from don group by 1),
  -- each item's best day a store, and the most stores that sold it in one day, when the stretch is short enough to read by day
  tk as materialized (select k.item, k.day, sum(k.amount) v, sum(k.stores) n from item_days_kept k where a0 is null and k.day >= p_from and k.day <= p_to and not k.part and k.item = any (array(select item from top)) and (p_state is null or split_part(k.grp, '|', 1) = p_state) group by 1, 2),
  bd as (select distinct on (tk.item) tk.item, tk.day, tk.v / sd.n v from tk join sd using (day) where p_to > p_from order by tk.item, tk.v / sd.n desc, tk.day),
  st as (select item, max(n) n from tk group by 1),
  tr as materialized (select s.day, count(*) filter (where s.net >= 100) n, sum(s.net) net, sum(s.checks) tx, sum(s.net) filter (where s.checks > 0) tnet from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.day >= p_from and s.day <= p_to and (p_state is null or coalesce(l.state, 'No state') = p_state) group by 1)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'state', p_state,
    'on_file', (select jsonb_build_object('first', min(day), 'last', max(day), 'days', count(distinct day)) from item_days_on where lines > 0),
    'days', (select coalesce(jsonb_agg(jsonb_build_array(x.day, x.n, coalesce(tr.n, 0), round(x.a)) order by x.day), '[]') from (select day, sum(cardinality(codes)) n, sum(amount) a from don group by 1) x left join tr using (day)),
    'store_days', (select coalesce(sum(sd), 0) from g1), 'traded', (select coalesce(sum(n), 0) from tr), 'stores', (select count(distinct x) from don, unnest(don.codes) x),
    'sales', (select jsonb_build_object('net', round(sum(net)), 'checks', sum(tx), 'average', round(sum(tnet) / nullif(sum(tx), 0), 2), 'days', count(*) filter (where n > 0)) from tr),
    'all', (select jsonb_build_object('amount', round(coalesce(sum(a), 0)), 'qty', round(coalesce(sum(q) filter (where cat <> 'Discounts'), 0)), 'items', count(*) filter (where cat <> 'Discounts' and (q <> 0 or a <> 0))) from it),
    'cmp', (select case when count(*) > 0 then jsonb_build_object('from', p_cmp_from, 'to', p_cmp_to, 'store_days', sum(sd1), 'cmp_store_days', sum(sd0), 'same_days', bool_and(sd1 = sd0), 'days', (select count(distinct day) from pon),
         'stores', (select count(distinct x) from don join f using (grp), unnest(don.codes) x), 'amount', (select round(sum(ca)) from it), 'was', (select round(sum(pa)) from it)) end from f),
    'item_columns', '["item","category","qty","amount","compared_amount","was_amount","compared_qty","was_qty","stores","best_day","best_day_a_store"]'::jsonb,
    'items', (select coalesce(jsonb_agg(jsonb_build_array(t.item, t.cat, round(t.q), round(t.a), round(t.ca), round(t.pa), round(t.cq), round(t.pq), st.n, bd.day, round(bd.v, 2)) order by t.a desc), '[]') from top t left join st using (item) left join bd using (item)),
    'kinds', (select coalesce(jsonb_agg(jsonb_build_array(cat, round(a), round(q), round(ca), round(pa), n) order by a desc), '[]') from (select cat, sum(a) a, sum(q) q, sum(ca) ca, sum(pa) pa, count(*) filter (where a <> 0 or q <> 0) n from it group by 1) z where a <> 0 or pa <> 0),
    'parts', (select coalesce(jsonb_agg(jsonb_build_array(item, round(q), round(a)) order by q desc), '[]') from (select item, q, a from c where part order by q desc limit 30) z)) into r;
  return r;
end $$;

-- Sales by hour added up over a stretch, for the days on file. Rows: [hour, net sales, checks]
create or replace function public.dunkin_hours_span(p_from date, p_to date, p_state text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
begin
  if auth.uid() is null or not exists (select 1 from members x where x.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return (with h as materialized (select h.location_code c, h.day, h.hour, h.amount, h.checks from ct_hours_day h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day >= p_from and h.day <= p_to and (p_state is null or coalesce(l.state, 'No state') = p_state)),
    sd as (select count(*) n, count(distinct day) d from (select distinct c, day from h) q)
    select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'days', (select d from sd), 'store_days', (select n from sd),
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(hour, round(a), k) order by hour), '[]') from (select hour, sum(amount) a, sum(checks) k from h group by 1) q)));
end $$;
revoke all on function public.dunkin_items_span(date, date, date, date, text), public.dunkin_hours_span(date, date, text) from public, anon;
grant execute on function public.dunkin_items_span(date, date, date, date, text), public.dunkin_hours_span(date, date, text) to authenticated, service_role;
analyze public.item_days_kept, public.item_months_kept, public.item_days_on;
