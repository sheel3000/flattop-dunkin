-- What sold over p_from..p_to, beside another stretch. Every total is for the days on file only, and the answer says which they are.
-- One change from 20270102080500: the comparison is on matching days. Two days match when they are as far into their own stretch and the same group of stores has item lines on both,
-- so Thursday to Sunday is never held against a whole week. The other side is scaled to this one's store days, which takes out stores that weren't open then. days: [day, stores with items, stores that traded, item dollars].
-- cmp: null when nothing matches; days is how many days matched; same_days is true when each group had as many stores on both sides.
create or replace function public.dunkin_items_span(p_from date, p_to date, p_cmp_from date default null, p_cmp_to date default null, p_state text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare r jsonb; a0 date; a1 date; b0 date; b1 date; v_long constant integer := 45; v_off integer := p_from - p_cmp_from; n1 integer; n0 integer; nb integer;
begin
  if auth.uid() is null or not exists (select 1 from members x where x.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 800 then return jsonb_build_object('allowed', true, 'error', 'dates'); end if;
  select count(*) into n1 from item_days_on o where o.day >= p_from and o.day <= p_to and o.lines > 0 and (p_state is null or split_part(o.grp, '|', 1) = p_state);
  select count(*) into n0 from item_days_on o where o.day >= p_cmp_from and o.day <= p_cmp_to and o.lines > 0 and (p_state is null or split_part(o.grp, '|', 1) = p_state);
  select count(*) into nb from item_days_on o join item_days_on x on x.grp = o.grp and x.day = o.day - v_off and x.lines > 0 and x.day >= p_cmp_from and x.day <= p_cmp_to where o.day >= p_from and o.day <= p_to and o.lines > 0 and (p_state is null or split_part(o.grp, '|', 1) = p_state);
  -- the whole months inside a long stretch are read by month, the days around them by day. When only some days match, every day is read on its own
  if p_to - p_from > v_long and (nb = 0 or (nb = n1 and nb = n0)) then
    a0 := (date_trunc('month', p_from - 1) + interval '1 month')::date; a1 := (date_trunc('month', p_to + 1))::date - 1; if a1 < a0 then a0 := null; a1 := null; end if;
  end if;
  if p_cmp_to - p_cmp_from > v_long and nb > 0 and nb = n1 and nb = n0 then
    b0 := (date_trunc('month', p_cmp_from - 1) + interval '1 month')::date; b1 := (date_trunc('month', p_cmp_to + 1))::date - 1; if b1 < b0 then b0 := null; b1 := null; end if;
  end if;
  with don as materialized (select o.* from item_days_on o where o.day >= p_from and o.day <= p_to and o.lines > 0 and (p_state is null or split_part(o.grp, '|', 1) = p_state)),
  pon as materialized (select o.* from item_days_on o where o.day >= p_cmp_from and o.day <= p_cmp_to and o.lines > 0 and (p_state is null or split_part(o.grp, '|', 1) = p_state)),
  pr as materialized (select d.day, d.grp, cardinality(d.codes) s1, cardinality(p.codes) s0 from don d join pon p on p.grp = d.grp and p.day = d.day - v_off),
  f as materialized (select grp, sum(s1) sd1, sum(s0) sd0, sum(s1)::numeric / nullif(sum(s0), 0) k from pr group by 1),
  c as materialized (select x.item, x.part, sum(x.qty) q, sum(x.amount) a, sum(x.cq) cq, sum(x.ca) ca
        from (select k.item, k.part, k.qty, k.amount, case when f.grp is not null then k.qty end cq, case when f.grp is not null then k.amount end ca from item_months_kept k left join f using (grp) where k.month >= a0 and k.month <= a1 and (p_state is null or split_part(k.grp, '|', 1) = p_state)
              union all select k.item, k.part, sum(k.qty), sum(k.amount), sum(k.qty) filter (where pr.day is not null), sum(k.amount) filter (where pr.day is not null) from item_days_kept k left join pr on pr.day = k.day and pr.grp = k.grp where k.day >= p_from and k.day <= p_to and (a0 is null or k.day < a0 or k.day > a1) and (p_state is null or split_part(k.grp, '|', 1) = p_state) group by 1, 2) x
        group by 1, 2),
  p as materialized (select x.item, x.part, sum(x.qty * f.k) q, sum(x.amount * f.k) a
        from (select k.grp, k.item, k.part, k.qty, k.amount from item_months_kept k where k.month >= b0 and k.month <= b1
              union all select k.grp, k.item, k.part, sum(k.qty), sum(k.amount) from item_days_kept k join pr on pr.grp = k.grp and k.day = pr.day - v_off where k.day >= p_cmp_from and k.day <= p_cmp_to and (b0 is null or k.day < b0 or k.day > b1) group by 1, 2, 3) x
        join f using (grp) group by 1, 2),
  it as materialized (select coalesce(c.item, p.item) item, coalesce(c.q, 0) q, coalesce(c.a, 0) a, coalesce(c.cq, 0) cq, coalesce(c.ca, 0) ca, coalesce(p.q, 0) pq, coalesce(p.a, 0) pa, item_category(coalesce(c.item, p.item)) cat
        from (select * from c where not part) c full join (select * from p where not part) p on p.item = c.item),
  rk as (select it.*, row_number() over (order by a desc) ra, row_number() over (order by q desc) rq from it where cat <> 'Discounts' and (q <> 0 or a <> 0)),
  top as materialized (select * from rk where ra <= 60 or rq <= 60),
  sd as (select day, sum(cardinality(codes)) n from don group by 1),
  -- each item's best day a store, and the most stores that sold it in one day, when the stretch is short enough to read by day
  tk as materialized (select k.item, k.day, sum(k.amount) v, sum(k.stores) n from item_days_kept k where p_to - p_from <= v_long and k.day >= p_from and k.day <= p_to and not k.part and k.item = any (array(select item from top)) and (p_state is null or split_part(k.grp, '|', 1) = p_state) group by 1, 2),
  bd as (select distinct on (tk.item) tk.item, tk.day, tk.v / sd.n v from tk join sd using (day) where p_to > p_from order by tk.item, tk.v / sd.n desc, tk.day),
  st as (select item, max(n) n from tk group by 1),
  tr as materialized (select s.day, count(*) filter (where s.net >= 100) n, sum(s.net) net, sum(s.checks) tx, sum(s.net) filter (where s.checks > 0) tnet from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.day >= p_from and s.day <= p_to and (p_state is null or coalesce(l.state, 'No state') = p_state) group by 1)
  select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'state', p_state,
    'on_file', (select jsonb_build_object('first', min(day), 'last', max(day), 'days', count(distinct day)) from item_days_on where lines > 0),
    'days', (select coalesce(jsonb_agg(jsonb_build_array(x.day, x.n, coalesce(tr.n, 0), round(x.a)) order by x.day), '[]') from (select day, sum(cardinality(codes)) n, sum(amount) a from don group by 1) x left join tr using (day)),
    'store_days', (select coalesce(sum(cardinality(codes)), 0) from don), 'traded', (select coalesce(sum(n), 0) from tr), 'stores', (select count(distinct x) from don, unnest(don.codes) x),
    'sales', (select jsonb_build_object('net', round(sum(net)), 'checks', sum(tx), 'average', round(sum(tnet) / nullif(sum(tx), 0), 2), 'days', count(*) filter (where n > 0)) from tr),
    'all', (select jsonb_build_object('amount', round(coalesce(sum(a), 0)), 'qty', round(coalesce(sum(q) filter (where cat <> 'Discounts'), 0)), 'items', count(*) filter (where cat <> 'Discounts' and (q <> 0 or a <> 0))) from it),
    'cmp', (select case when count(*) > 0 then jsonb_build_object('from', p_cmp_from, 'to', p_cmp_to, 'store_days', sum(sd1), 'cmp_store_days', sum(sd0), 'same_days', bool_and(sd1 = sd0), 'days', (select count(distinct day) from pr), 'last', (select max(day) from pr),
         'stores', (select count(distinct x) from don join f using (grp), unnest(don.codes) x), 'amount', (select round(sum(ca)) from it), 'was', (select round(sum(pa)) from it)) end from f),
    'item_columns', '["item","category","qty","amount","compared_amount","was_amount","compared_qty","was_qty","stores","best_day","best_day_a_store"]'::jsonb,
    'items', (select coalesce(jsonb_agg(jsonb_build_array(t.item, t.cat, round(t.q), round(t.a), round(t.ca), round(t.pa), round(t.cq), round(t.pq), st.n, bd.day, round(bd.v, 2)) order by t.a desc), '[]') from top t left join st using (item) left join bd using (item)),
    'kinds', (select coalesce(jsonb_agg(jsonb_build_array(cat, round(a), round(q), round(ca), round(pa), n) order by a desc), '[]') from (select cat, sum(a) a, sum(q) q, sum(ca) ca, sum(pa) pa, count(*) filter (where a <> 0 or q <> 0) n from it group by 1) z where a <> 0 or pa <> 0),
    'parts', (select coalesce(jsonb_agg(jsonb_build_array(item, round(q), round(a)) order by q desc), '[]') from (select item, q, a from c where part order by q desc limit 30) z)) into r;
  return r;
end $$;
revoke all on function public.dunkin_items_span(date, date, date, date, text) from public, anon;
grant execute on function public.dunkin_items_span(date, date, date, date, text) to authenticated, service_role;

-- keep_items() had caught up (28 of 28 days), so its timer goes from every ten minutes to 7:45 AM Central, after the morning read: 12:45 UTC in summer, 13:45 in winter. The other
-- of the two runs finds nothing to do. It adds up to 12 days a run, newest first. After a big load of history: select public.keep_items(40), as often as it says days are left.
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'items-kept'), schedule := '45 12,13 * * *');
